package org.group17.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.request.CreateChatGroupRequest;
import org.group17.dto.request.UpdateChatGroupNameRequest;
import org.group17.dto.response.ChatGroupNameUpdateResponse;
import org.group17.dto.response.ChatGroupResponse;
import org.group17.dto.response.FeedAuthorResponse;
import org.group17.dto.response.GroupMemberResponse;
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
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@ApplicationScoped
public class ChatGroupService {

    private static final Logger LOG = Logger.getLogger(ChatGroupService.class);
    private static final String MESSAGE_IMAGE_CLOUDINARY_FOLDER = "social-network/chat-images";
    private static final java.util.Set<String> ALLOWED_MESSAGE_IMAGE_EXTENSIONS = java.util.Set.of("jpg", "jpeg", "png", "gif", "webp");

    @Inject
    GroupMemberRepository groupMemberRepository;

    @Inject
    CloudinaryService cloudinaryService;

    @Inject
    MessageRepository messageRepository;

    @Inject
    UserRepository userRepository;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Inject org.group17.websocket.RealtimePublisher realtimePublisher;
    @Inject NotificationService mentionNotifications;

    @Inject
    ObjectMapper objectMapper;

    @Inject
    PrivacyService privacyService;

    @Inject
    EverLinkAiService aiService;

    @Transactional
    public List<ChatGroupResponse> getChatGroups(Long userId) {
        if (aiService != null) {
            try {
                aiService.ensureAiConversation(userId);
            } catch (Exception e) {
                LOG.warnf("Cannot ensure EverLink AI conversation for user %d: %s", userId, e.getMessage());
            }
        }
        List<GroupMember> memberships = groupMemberRepository.findByUserId(userId);
        List<Long> groupIds = memberships.stream()
                .map(m -> m.getGroup().getId())
                .toList();

        Map<Long, Message> latestMessageMap = messageRepository.findLatestByGroupIds(groupIds).stream()
                .collect(Collectors.toMap(m -> m.getGroup().getId(), m -> m));

        return memberships.stream()
                .map(m -> {
                    ChatGroup group = m.getGroup();
                    String name = resolveGroupName(group, userId);
                    String avatarUrl = resolveGroupAvatar(group, userId);
                    Message latest = latestMessageMap.get(group.getId());
                    boolean isAi = isAiGroup(group);
                    return ChatGroupResponse.builder()
                            .id(group.getId())
                            .name(name)
                            .isPrivate(group.getIsPrivate())
                            .avatarUrl(avatarUrl)
                            .latestMessage(resolveLatestMessage(latest))
                            .latestMessageAt(latest != null ? toUtcOffset(latest.getCreatedAt()).toString() : null)
                            .latestMessageSenderId(latest != null && latest.getSender() != null ? latest.getSender().getId() : null)
                            .latestMessageSender(latest != null && latest.getSender() != null ? latest.getSender().getFullName() : null)
                            .online(isAi || (resolveOtherUserId(group,userId)!=null && connectionRegistry.isUserOnline(resolveOtherUserId(group,userId))))
                            .otherUserId(resolveOtherUserId(group, userId))
                            .lastSeen(resolveLastSeen(group, userId))
                            .unreadCount(countUnread(group.getId(), userId))
                            .pinned(Boolean.TRUE.equals(m.getPinned()) || isAi)
                            .isAi(isAi)
                            .build();
                })
                .sorted(Comparator
                        .comparing((ChatGroupResponse r) -> Boolean.TRUE.equals(r.getIsAi()) ? 0 : (r.isPinned() ? 1 : 2))
                        .thenComparing((a, b) -> {
                            boolean aUnread = a.getUnreadCount() > 0;
                            boolean bUnread = b.getUnreadCount() > 0;
                            if (aUnread != bUnread) return aUnread ? -1 : 1;
                            String aAt = a.getLatestMessageAt();
                            String bAt = b.getLatestMessageAt();
                            if (aAt == null && bAt == null) return 0;
                            if (aAt == null) return 1;
                            if (bAt == null) return -1;
                            return bAt.compareTo(aAt);
                        }))
                .toList();
    }

    private List<GroupMember> membersOf(ChatGroup group) {
        if (group == null || group.getId() == null) return List.of();
        try {
            if (group.getMembers() != null && !group.getMembers().isEmpty()) {
                return group.getMembers();
            }
        } catch (Exception ignored) { }
        List<GroupMember> loaded = groupMemberRepository.findByGroupId(group.getId());
        return loaded != null ? loaded : List.of();
    }

    private boolean isAiGroup(ChatGroup group) {
        return membersOf(group).stream().anyMatch(m ->
                m.getUser() != null && EverLinkAiService.AI_ROLE.equals(m.getUser().getRole()));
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
        List<Long> allMemberIds = new ArrayList<>(request.getMemberIds());
        if (!allMemberIds.contains(userId)) {
            allMemberIds.add(userId);
        }

        for (Long memberId : request.getMemberIds()) {
            if (memberId.equals(userId)) continue;
            User member = userRepository.findByIdOptional(memberId)
                    .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found: " + memberId));
            addMember(group, member, "member");
        }

        String systemContent = creator.getFullName() + " vừa tạo nhóm \"" + groupName + "\"";
        Message sysMsg = Message.builder()
                .group(group)
                .sender(creator)
                .content(systemContent)
                .build();
        messageRepository.persist(sysMsg);

        broadcastNewGroup(group.getId(), groupName, false, null, allMemberIds);
        broadcastMessage(allMemberIds, mapToGroupMessage(sysMsg), userId);

        return ChatGroupResponse.builder()
                .id(group.getId())
                .name(groupName)
                .isPrivate(false)
                .avatarUrl(null)
                .latestMessage(systemContent)
                .otherUserId(null)
                .pinned(false)
                .build();
    }

    @Transactional
    public ChatGroupNameUpdateResponse updateGroupName(Long groupId, Long userId, UpdateChatGroupNameRequest request) {
        GroupMember manager=groupMemberRepository.findByGroupIdAndUserId(groupId,userId).orElseThrow(()->new AppException(ErrorCode.CHAT_GROUP_ACCESS_FORBIDDEN));
        if(!"admin".equals(manager.getRole()))throw new AppException(ErrorCode.CHAT_GROUP_ACCESS_FORBIDDEN);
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
        if (privacyService != null && privacyService.isBlockedEitherDirection(userId, otherId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, PrivacyService.BLOCKED_CONTACT_MESSAGE);
        }
        if (privacyService != null && !privacyService.canMessage(userId, otherId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    "Người dùng này hiện không thể nhận tin nhắn từ bạn");
        }

        User other = userRepository.findByIdOptional(otherId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found"));

        if (EverLinkAiService.AI_ROLE.equals(other.getRole()) && aiService != null) {
            ChatGroup aiGroup = aiService.ensureAiConversation(userId);
            if (aiGroup != null) {
                boolean pinned = groupMemberRepository.findByGroupIdAndUserId(aiGroup.getId(), userId)
                        .map(m -> Boolean.TRUE.equals(m.getPinned()))
                        .orElse(true);
                return aiService.toAiConversationResponse(aiGroup, other, userId, pinned);
            }
        }

        Long existingId = groupMemberRepository.findExistingPrivateChatId(userId, otherId).orElse(null);
        if (existingId != null) {
            boolean pinned = groupMemberRepository.findByGroupIdAndUserId(existingId, userId)
                    .map(m -> Boolean.TRUE.equals(m.getPinned()))
                    .orElse(false);
            return ChatGroupResponse.builder()
                    .id(existingId)
                    .name(other.getFullName())
                    .isPrivate(true)
                    .avatarUrl(other.getAvatarUrl())
                    .latestMessage(null)
                    .otherUserId(otherId)
                    .lastSeen(other.getLastSeen() != null ? other.getLastSeen().toString() : null)
                    .pinned(pinned)
                    .build();
        }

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
                .pinned(false)
                .build();
    }

    @Transactional
    public List<GroupMemberResponse> getGroupMembers(Long groupId, Long userId) {
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group");
        }
        ChatGroup group = ChatGroup.findById(groupId);
        if (group == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Group not found");
        }
        return membersOf(group).stream()
                .map(m -> GroupMemberResponse.builder()
                        .id(m.getUser().getId())
                        .fullName(m.getUser().getFullName())
                        .avatarUrl(m.getUser().getAvatarUrl())
                        .isOnline(connectionRegistry.isUserOnline(m.getUser().getId()))
                        .role(m.getRole())
                        .build())
                .toList();
    }

    @Transactional
    public Map<String, Object> addMembers(Long groupId, Long userId, List<Long> newMemberIds) {
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group");
        }
        ChatGroup group = ChatGroup.findById(groupId);
        if (group == null || Boolean.TRUE.equals(group.getIsPrivate())) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Cannot add members to this conversation");
        }
        User adder = userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        Set<Long> existingIds = group.getMembers().stream()
                .map(m -> m.getUser().getId())
                .collect(Collectors.toSet());

        List<String> addedNames = new ArrayList<>();
        for (Long memberId : newMemberIds) {
            if (existingIds.contains(memberId)) continue;
            User newMember = userRepository.findByIdOptional(memberId)
                    .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found: " + memberId));
            addMember(group, newMember, "member");
            addedNames.add(newMember.getFullName());
            existingIds.add(memberId);
        }

        if (!addedNames.isEmpty()) {
            String content = adder.getFullName() + " đã thêm " + String.join(", ", addedNames);
            Message sysMsg = Message.builder()
                    .group(group)
                    .sender(adder)
                    .content(content)
                    .build();
            messageRepository.persist(sysMsg);

            List<Long> allMemberIds = group.getMembers().stream()
                    .map(m -> m.getUser().getId())
                    .toList();
            broadcastMessage(allMemberIds, mapToGroupMessage(sysMsg), userId);
        }

        return Map.of("success", true, "added", addedNames.size());
    }

    @Transactional
    public Map<String, Object> deleteGroup(Long groupId, Long userId) {
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group");
        }
        ChatGroup group = ChatGroup.findById(groupId, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if (group == null) throw new AppException(ErrorCode.VALIDATION_ERROR, "Group not found");
        List<GroupMember> lockedMembers = GroupMember.list("group.id = ?1 order by id", groupId);
        GroupMember leaving = lockedMembers.stream().filter(m -> m.getUser().getId().equals(userId)).findFirst().orElseThrow();
        if (!Boolean.TRUE.equals(group.getIsPrivate()) && "admin".equals(leaving.getRole())) {
            var remaining = lockedMembers.stream().filter(m -> !m.getUser().getId().equals(userId)).toList();
            if (remaining.stream().noneMatch(m -> "admin".equals(m.getRole())) && !remaining.isEmpty()) {
                remaining.get(0).setRole("admin");
            }
        }
        if (!Boolean.TRUE.equals(group.getIsPrivate())) {
            User leaver = userRepository.findByIdOptional(userId)
                    .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));
            List<Long> allIds = group.getMembers().stream()
                    .map(m -> m.getUser().getId())
                    .toList();
            List<Long> remainingIds = allIds.stream()
                    .filter(id -> !id.equals(userId))
                    .toList();
            String systemContent = leaver.getFullName() + " đã rời nhóm";
            Message sysMsg = Message.builder()
                    .group(group)
                    .sender(leaver)
                    .content(systemContent)
                    .build();
            messageRepository.persist(sysMsg);
            broadcastMessage(remainingIds, mapToGroupMessage(sysMsg), userId);
        }

        groupMemberRepository.delete("group.id = ?1 AND user.id = ?2", groupId, userId);
        LOG.infof("User %d deleted (left) group %d", userId, groupId);
        return Map.of("success", true);
    }

    @Transactional
    public void markAsRead(Long groupId, Long userId) {
        GroupMember member = groupMemberRepository.findByGroupIdAndUserId(groupId, userId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group"));
        member.setLastReadAt(LocalDateTime.now(ZoneOffset.UTC));
    }

    @Transactional
    public Map<String, Object> togglePin(Long groupId, Long userId) {
        GroupMember member = groupMemberRepository.findByGroupIdAndUserId(groupId, userId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group"));
        boolean newPinned = !Boolean.TRUE.equals(member.getPinned());
        member.setPinned(newPinned);
        return Map.of("success", true, "pinned", newPinned);
    }

    public long countUnread(Long groupId, Long userId) {
        GroupMember member = groupMemberRepository.findByGroupIdAndUserId(groupId, userId).orElse(null);
        if (member == null || member.getLastReadAt() == null) {
            return messageRepository.count("group.id = ?1 AND sender.id != ?2", groupId, userId);
        }
        return messageRepository.count("group.id = ?1 AND createdAt > ?2 AND sender.id != ?3",
                groupId, member.getLastReadAt(), userId);
    }

    @Transactional
    public GroupMessageResponse sendMessage(Long groupId, Long userId, String content, FileUpload image) {
        if ((content == null || content.isBlank()) && !hasImage(image)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Content or image is required");
        }

        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group");
        }

        ChatGroup group = ChatGroup.findById(groupId);
        if (group == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Group not found");
        }
        if (Boolean.TRUE.equals(group.getIsPrivate()) && privacyService != null && !isAiGroup(group)) {
            Long otherUserId = membersOf(group).stream()
                    .filter(m -> m.getUser() != null && !userId.equals(m.getUser().getId()))
                    .map(m -> m.getUser().getId())
                    .findFirst()
                    .orElse(null);
            if (otherUserId != null && privacyService.isBlockedEitherDirection(userId, otherUserId)) {
                throw new AppException(ErrorCode.VALIDATION_ERROR, PrivacyService.BLOCKED_CONTACT_MESSAGE);
            }
            if (otherUserId != null && !privacyService.canMessage(userId, otherUserId)) {
                throw new AppException(ErrorCode.VALIDATION_ERROR,
                        "Người dùng này hiện không thể nhận tin nhắn từ bạn");
            }
        }

        User sender = userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        String imageUrl = storeMessageImage(userId, image);

        Message msg = Message.builder()
                .group(group)
                .sender(sender)
                .content(content != null ? content.trim() : null)
                .imageUrl(imageUrl)
                .build();
        messageRepository.persist(msg);

        List<Long> memberIds = membersOf(group).stream()
                .map(m -> m.getUser().getId())
                .toList();

        GroupMessageResponse response = mapToGroupMessage(msg);
        broadcastMessage(memberIds, response, userId);
        java.util.Set<Long> mentioned = new java.util.HashSet<>();
        String text = content == null ? "" : content;
        if (text.contains("@everyone") || text.contains("@mọi người")) mentioned.addAll(memberIds);
        var matcher = java.util.regex.Pattern.compile("@\\[[^\\]]+\\]\\((\\d+)\\)").matcher(text);
        while (matcher.find()) { try { mentioned.add(Long.valueOf(matcher.group(1))); } catch (NumberFormatException ignored) {} }
        mentioned.retainAll(memberIds); mentioned.remove(userId);
        for (Long id : mentioned) {
            User receiver = userRepository.findById(id);
            var notification = mentionNotifications.createNotification("mention", receiver, sender, groupId);
            try {
                String json=objectMapper.writeValueAsString(Map.of("id",notification.getId(),"type","mention","targetId",groupId,
                    "actor",Map.of("id",sender.getId(),"fullName",sender.getFullName()),"isRead",false,"createdAt",java.time.OffsetDateTime.now().toString()));
                realtimePublisher.send(List.of(id),json);
            } catch (Exception ex) { LOG.warn("Cannot serialize mention",ex); }
        }

        return response;
    }

    @Transactional
    public void transferAdmin(Long groupId, Long actorId, Long targetId) {
        ChatGroup group=ChatGroup.findById(groupId,jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if(group==null || Boolean.TRUE.equals(group.getIsPrivate()))throw new AppException(ErrorCode.CHAT_GROUP_ACCESS_FORBIDDEN);
        GroupMember actor=groupMemberRepository.findByGroupIdAndUserId(groupId,actorId).orElseThrow(() -> new AppException(ErrorCode.CHAT_GROUP_ACCESS_FORBIDDEN));
        if(!"admin".equals(actor.getRole()))throw new AppException(ErrorCode.CHAT_GROUP_ACCESS_FORBIDDEN);
        GroupMember target=groupMemberRepository.findByGroupIdAndUserId(groupId,targetId).orElseThrow(() -> new AppException(ErrorCode.CHAT_GROUP_ACCESS_FORBIDDEN));
        target.setRole("admin");if(!actorId.equals(targetId))actor.setRole("member");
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
        return membersOf(group).stream()
                .filter(m -> m.getUser() != null && !m.getUser().getId().equals(userId))
                .findFirst()
                .map(m -> m.getUser().getFullName())
                .orElse(group.getName());
    }

    private String resolveGroupAvatar(ChatGroup group, Long userId) {
        if (!Boolean.TRUE.equals(group.getIsPrivate())) return null;
        return membersOf(group).stream()
                .filter(m -> m.getUser() != null && !m.getUser().getId().equals(userId))
                .findFirst()
                .map(m -> m.getUser().getAvatarUrl())
                .orElse(null);
    }

    private Long resolveOtherUserId(ChatGroup group, Long userId) {
        if (!Boolean.TRUE.equals(group.getIsPrivate())) return null;
        return membersOf(group).stream()
                .filter(m -> m.getUser() != null && !m.getUser().getId().equals(userId))
                .findFirst()
                .map(m -> m.getUser().getId())
                .orElse(null);
    }

    private String resolveLastSeen(ChatGroup group, Long userId) {
        if (!Boolean.TRUE.equals(group.getIsPrivate())) return null;
        return membersOf(group).stream()
                .filter(m -> m.getUser() != null && !m.getUser().getId().equals(userId))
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
                .imageUrl(msg.getImageUrl())
                .createdAt(toUtcOffset(msg.getCreatedAt()))
                .sender(FeedAuthorResponse.builder()
                        .id(sender.getId())
                        .fullName(sender.getFullName())
                        .avatarUrl(sender.getAvatarUrl())
                        .isOnline(connectionRegistry.isUserOnline(sender.getId()))
                        .build())
                .build();
    }

    private String resolveLatestMessage(Message latest) {
        if (latest == null) return null;
        if (latest.getImageUrl() != null && (latest.getContent() == null || latest.getContent().isBlank())) {
            return "📷 Hình ảnh";
        }
        return latest.getContent();
    }

    private String storeMessageImage(Long userId, FileUpload image) {
        if (!hasImage(image)) {
            return null;
        }
        String safeFileName = sanitizeFileName(image.fileName());
        validateMessageImageExtension(safeFileName);
        return cloudinaryService.uploadImage(
                image,
                MESSAGE_IMAGE_CLOUDINARY_FOLDER,
                "chat-" + userId + "-" + java.util.UUID.randomUUID(),
                safeFileName
        );
    }

    private boolean hasImage(FileUpload image) {
        return image != null
                && image.filePath() != null
                && image.fileName() != null
                && !image.fileName().isBlank()
                && image.size() > 0;
    }

    private String sanitizeFileName(String fileName) {
        String normalizedFileName = fileName.replace('\\', '/');
        int separatorIndex = normalizedFileName.lastIndexOf('/');
        if (separatorIndex >= 0) {
            normalizedFileName = normalizedFileName.substring(separatorIndex + 1);
        }
        String safeFileName = normalizedFileName.replaceAll("[^A-Za-z0-9._-]", "_");
        while (safeFileName.startsWith(".")) {
            safeFileName = safeFileName.substring(1);
        }
        return safeFileName.isBlank() ? "image" : safeFileName;
    }

    private void validateMessageImageExtension(String fileName) {
        int dotIndex = fileName.lastIndexOf('.');
        if (dotIndex < 0 || dotIndex == fileName.length() - 1) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Image file must have an extension");
        }
        String extension = fileName.substring(dotIndex + 1).toLowerCase(java.util.Locale.ROOT);
        if (!ALLOWED_MESSAGE_IMAGE_EXTENSIONS.contains(extension)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Only JPG, JPEG, PNG, GIF, WEBP images are allowed");
        }
    }

    private OffsetDateTime toUtcOffset(java.time.LocalDateTime value) {
        if (value == null) return null;
        return value.atOffset(ZoneOffset.UTC);
    }

    private void broadcastMessage(List<Long> memberIds, GroupMessageResponse response, Long senderId) {
        try {
            Map<Long, Long> unreadMap = groupMemberRepository.countUnreadByGroupId(response.getGroupId());
            for (Long memberId : memberIds) {
                long unread = memberId.equals(senderId) ? 0 : unreadMap.getOrDefault(memberId, 0L);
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
                    .pinned(false)
                    .build();
            String json = objectMapper.writeValueAsString(Map.of("type", "newGroup", "data", payload));
            realtimePublisher.send(memberIds, json);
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
