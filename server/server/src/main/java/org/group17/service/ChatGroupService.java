package org.group17.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.request.ChatMessageRequest;
import org.group17.dto.request.CreateChatGroupRequest;
import org.group17.dto.request.UpdateChatGroupNameRequest;
import org.group17.dto.response.ChatGroupNameUpdateResponse;
import org.group17.dto.response.ChatGroupResponse;
import org.group17.dto.response.FeedAuthorResponse;
import org.group17.dto.response.GroupMessageResponse;
import org.group17.entity.ChatGroup;
import org.group17.entity.GroupMember;
import org.group17.entity.Message;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.GroupMemberRepository;
import org.group17.repository.MessageRepository;
import org.group17.repository.UserRepository;
import org.group17.websocket.ConnectionRegistry;
import org.jboss.logging.Logger;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@ApplicationScoped
public class ChatGroupService {

    private static final Logger LOG = Logger.getLogger(ChatGroupService.class);

    @Inject
    GroupMemberRepository groupMemberRepository;

    @Inject
    MessageRepository messageRepository;

    @Inject
    UserRepository userRepository;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Inject
    ObjectMapper objectMapper;

    @Transactional
    public List<ChatGroupResponse> getChatGroups(Long userId) {
        List<GroupMember> memberships = groupMemberRepository.findByUserId(userId);
        List<Long> groupIds = memberships.stream()
                .map(m -> m.getGroup().getId())
                .toList();

        Map<Long, String> latestMessages = messageRepository.findLatestByGroupIds(groupIds).stream()
                .collect(Collectors.toMap(m -> m.getGroup().getId(), Message::getContent));

        return memberships.stream()
                .map(m -> {
                    ChatGroup group = m.getGroup();
                    String name = resolveGroupName(group, userId);
                    String avatarUrl = resolveGroupAvatar(group, userId);
                    return ChatGroupResponse.builder()
                            .id(group.getId())
                            .name(name)
                            .isPrivate(group.getIsPrivate())
                            .avatarUrl(avatarUrl)
                            .latestMessage(latestMessages.get(group.getId()))
                            .otherUserId(resolveOtherUserId(group, userId))
                            .lastSeen(resolveLastSeen(group, userId))
                            .unreadCount(countUnread(group.getId(), userId))
                            .build();
                })
                .toList();
    }

    @Transactional
    public Map<String, Object> getMessages(Long groupId, Long userId, int page, int size) {
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group");
        }
        List<Message> messages = messageRepository.findByGroupIdOrderByCreatedAtDesc(groupId, page, size);
        boolean hasMore = messages.size() > size;
        if (hasMore) {
            messages = messages.subList(0, size);
        }
        List<GroupMessageResponse> responses = messages.stream()
                .map(this::mapToGroupMessage)
                .toList();
        Map<String, Object> result = new HashMap<>();
        result.put("messages", responses);
        result.put("hasMore", hasMore);
        return result;
    }

    @Transactional
    public ChatGroupResponse createGroup(CreateChatGroupRequest request, Long userId) {
        User creator = userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        if (request.getMemberIds() == null || request.getMemberIds().isEmpty()) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "memberIds is required");
        }

        if (Boolean.TRUE.equals(request.getIsPrivate())) {
            Long otherId = request.getMemberIds().get(0);
            return createOrGetPrivateChat(userId, otherId, creator);
        }

        validateGroupMembersExist(request.getMemberIds());
        String groupName = (request.getName() == null || request.getName().isBlank())
                ? "Group Chat" : request.getName().trim();

        ChatGroup group = ChatGroup.builder()
                .name(groupName)
                .isPrivate(false)
                .build();
        group.persist();

        addMember(group, creator, "admin");

        for (Long memberId : request.getMemberIds()) {
            if (memberId.equals(userId)) continue;
            User member = userRepository.findByIdOptional(memberId)
                    .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found: " + memberId));
            addMember(group, member, "member");
        }

        broadcastNewGroup(group.getId(), groupName, false, null, request.getMemberIds());
        return ChatGroupResponse.builder()
                .id(group.getId())
                .name(groupName)
                .isPrivate(false)
                .avatarUrl(null)
                .latestMessage(null)
                .otherUserId(null)
                .build();
    }

    @Transactional
    public ChatGroupNameUpdateResponse updateGroupName(Long groupId, Long userId, UpdateChatGroupNameRequest request) {
        if (request == null || request.getName() == null || request.getName().isBlank()) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Group name is required");
        }

        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new AppException(ErrorCode.CHAT_GROUP_ACCESS_FORBIDDEN);
        }

        ChatGroup group = ChatGroup.findById(groupId);
        if (group == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Group not found");
        }

        if (Boolean.TRUE.equals(group.getIsPrivate())) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Không thể đổi tên đối với cuộc trò chuyện cá nhân");
        }

        group.setName(request.getName().trim());
        group.persist();

        ChatGroupNameUpdateResponse response = ChatGroupNameUpdateResponse.builder()
                .success(true)
                .id(group.getId())
                .name(group.getName())
                .isPrivate(group.getIsPrivate())
                .build();

        List<Long> memberIds = group.getMembers().stream()
                .map(m -> m.getUser().getId())
                .toList();
        broadcastGroupNameChanged(memberIds, response);

        return response;
    }

    private ChatGroupResponse createOrGetPrivateChat(Long userId, Long otherId, User creator) {
        if (otherId == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "memberIds must contain the other user's ID for private chat");
        }
        if (userId.equals(otherId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Cannot create private chat with yourself");
        }

        Long existingId = groupMemberRepository.findExistingPrivateChatId(userId, otherId).orElse(null);
        if (existingId != null) {
            User other = userRepository.findByIdOptional(otherId)
                    .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found"));
            return ChatGroupResponse.builder()
                    .id(existingId)
                    .name(other.getFullName())
                    .isPrivate(true)
                    .avatarUrl(other.getAvatarUrl())
                    .latestMessage(null)
                    .otherUserId(otherId)
                    .lastSeen(other.getLastSeen() != null ? other.getLastSeen().toString() : null)
                    .build();
        }

        User other = userRepository.findByIdOptional(otherId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found"));

        Long minId = Math.min(userId, otherId);
        Long maxId = Math.max(userId, otherId);
        ChatGroup group = ChatGroup.builder()
                .name("Chat_" + minId + "_" + maxId)
                .isPrivate(true)
                .build();
        group.persist();

        addMember(group, creator, "member");
        addMember(group, other, "member");

        broadcastNewGroup(group.getId(), other.getFullName(), true, other.getAvatarUrl(), List.of(otherId));
        return ChatGroupResponse.builder()
                .id(group.getId())
                .name(other.getFullName())
                .isPrivate(true)
                .avatarUrl(other.getAvatarUrl())
                .latestMessage(null)
                .otherUserId(otherId)
                .lastSeen(other.getLastSeen() != null ? other.getLastSeen().toString() : null)
                .build();
    }

    @Transactional
    public void markAsRead(Long groupId, Long userId) {
        GroupMember member = groupMemberRepository.findByGroupIdAndUserId(groupId, userId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group"));
        member.setLastReadAt(LocalDateTime.now(ZoneOffset.UTC));
    }

    public long countUnread(Long groupId, Long userId) {
        GroupMember member = groupMemberRepository.findByGroupIdAndUserId(groupId, userId).orElse(null);
        if (member == null || member.getLastReadAt() == null) {
            return messageRepository.count("group.id = ?1", groupId);
        }
        return messageRepository.count("group.id = ?1 AND createdAt > ?2", groupId, member.getLastReadAt());
    }

    @Transactional
    public GroupMessageResponse sendMessage(Long groupId, Long userId, ChatMessageRequest request) {
        if (request.getContent() == null || request.getContent().isBlank()) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Content is required");
        }

        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group");
        }

        ChatGroup group = ChatGroup.findById(groupId);
        if (group == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Group not found");
        }

        User sender = userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        Message msg = Message.builder()
                .group(group)
                .sender(sender)
                .content(request.getContent().trim())
                .build();
        messageRepository.persist(msg);

        List<Long> memberIds = group.getMembers().stream()
                .map(m -> m.getUser().getId())
                .toList();

        GroupMessageResponse response = mapToGroupMessage(msg);
        broadcastMessage(memberIds, response, userId);

        return response;
    }

    private void addMember(ChatGroup group, User user, String role) {
        GroupMember member = GroupMember.builder()
                .group(group)
                .user(user)
                .role(role)
                .build();
        member.persist();
    }

    private void validateGroupMembersExist(List<Long> memberIds) {
        for (Long id : memberIds) {
            if (!userRepository.findByIdOptional(id).isPresent()) {
                throw new AppException(ErrorCode.VALIDATION_ERROR, "User not found: " + id);
            }
        }
    }

    private String resolveGroupName(ChatGroup group, Long userId) {
        if (!Boolean.TRUE.equals(group.getIsPrivate())) return group.getName();
        return group.getMembers().stream()
                .filter(m -> !m.getUser().getId().equals(userId))
                .findFirst()
                .map(m -> m.getUser().getFullName())
                .orElse(group.getName());
    }

    private String resolveGroupAvatar(ChatGroup group, Long userId) {
        if (!Boolean.TRUE.equals(group.getIsPrivate())) return null;
        return group.getMembers().stream()
                .filter(m -> !m.getUser().getId().equals(userId))
                .findFirst()
                .map(m -> m.getUser().getAvatarUrl())
                .orElse(null);
    }

    private Long resolveOtherUserId(ChatGroup group, Long userId) {
        if (!Boolean.TRUE.equals(group.getIsPrivate())) return null;
        return group.getMembers().stream()
                .filter(m -> !m.getUser().getId().equals(userId))
                .findFirst()
                .map(m -> m.getUser().getId())
                .orElse(null);
    }

    private String resolveLastSeen(ChatGroup group, Long userId) {
        if (!Boolean.TRUE.equals(group.getIsPrivate())) return null;
        return group.getMembers().stream()
                .filter(m -> !m.getUser().getId().equals(userId))
                .findFirst()
                .map(m -> m.getUser().getLastSeen())
                .filter(ls -> ls != null)
                .map(ls -> ls.toString())
                .orElse(null);
    }

    private GroupMessageResponse mapToGroupMessage(Message msg) {
        User sender = msg.getSender();
        return GroupMessageResponse.builder()
                .id(msg.getId())
                .groupId(msg.getGroup().getId())
                .content(msg.getContent())
                .createdAt(toUtcOffset(msg.getCreatedAt()))
                .sender(FeedAuthorResponse.builder()
                        .id(sender.getId())
                        .fullName(sender.getFullName())
                        .avatarUrl(sender.getAvatarUrl())
                        .isOnline(connectionRegistry.isUserOnline(sender.getId()))
                        .build())
                .build();
    }

    private OffsetDateTime toUtcOffset(java.time.LocalDateTime value) {
        if (value == null) return null;
        return value.atOffset(ZoneOffset.UTC);
    }

    private void broadcastMessage(List<Long> memberIds, GroupMessageResponse response, Long senderId) {
        try {
            for (Long memberId : memberIds) {
                long unread = memberId.equals(senderId) ? 0 : countUnread(response.getGroupId(), memberId);
                Map<String, Object> payload = new HashMap<>();
                payload.put("type", "chatMessage");
                payload.put("data", response);
                payload.put("unreadCount", unread);
                String json = objectMapper.writeValueAsString(payload);
                connectionRegistry.sendToUser(memberId, json);
            }
        } catch (Exception e) {
            LOG.error("Failed to broadcast chat message", e);
        }
    }

    private void broadcastNewGroup(Long groupId, String name, Boolean isPrivate, String avatarUrl, List<Long> memberIds) {
        try {
            ChatGroupResponse payload = ChatGroupResponse.builder()
                    .id(groupId)
                    .name(name)
                    .isPrivate(isPrivate)
                    .avatarUrl(avatarUrl)
                    .build();
            String json = objectMapper.writeValueAsString(Map.of("type", "newGroup", "data", payload));
            connectionRegistry.broadcastToUsers(memberIds, json);
        } catch (Exception e) {
            LOG.error("Failed to broadcast new group", e);
        }
    }

    private void broadcastGroupNameChanged(List<Long> memberIds, ChatGroupNameUpdateResponse response) {
        try {
            String json = objectMapper.writeValueAsString(Map.of("type", "changeNameGroup", "data", response));
            connectionRegistry.broadcastToUsers(memberIds, json);
        } catch (Exception e) {
            LOG.error("Failed to broadcast group name change", e);
        }
    }

}
