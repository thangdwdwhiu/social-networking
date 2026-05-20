package org.group17.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.response.ChatThemeResponse;
import org.group17.entity.ChatGroup;
import org.group17.entity.ChatGroupTheme;
import org.group17.entity.Message;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.ChatGroupThemeRepository;
import org.group17.repository.GroupMemberRepository;
import org.group17.repository.MessageRepository;
import org.group17.repository.UserRepository;
import org.group17.websocket.ConnectionRegistry;
import org.jboss.logging.Logger;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@ApplicationScoped
public class ChatThemeService {

    private static final Logger LOG = Logger.getLogger(ChatThemeService.class);
    private static final String THEMES_CLOUDINARY_FOLDER = "social-network/chat-themes";

    @Inject
    ChatGroupThemeRepository chatGroupThemeRepository;

    @Inject
    GroupMemberRepository groupMemberRepository;

    @Inject
    MessageRepository messageRepository;

    @Inject
    UserRepository userRepository;

    @Inject
    CloudinaryService cloudinaryService;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Inject
    ObjectMapper objectMapper;

    public ChatThemeResponse getTheme(Long groupId, Long userId) {
        validateMembership(groupId, userId);
        return chatGroupThemeRepository.findByGroupId(groupId)
                .map(this::toResponse)
                .orElse(null);
    }

    @Transactional
    public ChatThemeResponse setColorTheme(Long groupId, Long userId, String value) {
        validateMembership(groupId, userId);
        User user = userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));
        ChatGroup group = ChatGroup.findById(groupId);
        if (group == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Group not found");
        }

        ChatGroupTheme theme = chatGroupThemeRepository.findByGroupId(groupId)
                .orElse(ChatGroupTheme.builder()
                        .group(group)
                        .build());
        theme.setType("COLOR");
        theme.setValue(value);
        theme.setUpdatedBy(user);
        theme.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        chatGroupThemeRepository.persist(theme);

        sendSystemMessage(group, user);
        broadcastThemeChanged(group);
        return toResponse(theme);
    }

    @Transactional
    public ChatThemeResponse setImageTheme(Long groupId, Long userId, FileUpload image) {
        validateMembership(groupId, userId);
        User user = userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));
        ChatGroup group = ChatGroup.findById(groupId);
        if (group == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Group not found");
        }

        String imageUrl = cloudinaryService.uploadImage(image, THEMES_CLOUDINARY_FOLDER,
                "theme_" + groupId, image.fileName());

        ChatGroupTheme theme = chatGroupThemeRepository.findByGroupId(groupId)
                .orElse(ChatGroupTheme.builder()
                        .group(group)
                        .build());
        theme.setType("IMAGE");
        theme.setValue(imageUrl);
        theme.setUpdatedBy(user);
        theme.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        chatGroupThemeRepository.persist(theme);

        sendSystemMessage(group, user);
        broadcastThemeChanged(group);
        return toResponse(theme);
    }

    @Transactional
    public void deleteTheme(Long groupId, Long userId) {
        validateMembership(groupId, userId);
        chatGroupThemeRepository.delete("group.id = ?1", groupId);
        ChatGroup group = ChatGroup.findById(groupId);
        if (group != null) {
            broadcastThemeChanged(group);
        }
    }

    private void validateMembership(Long groupId, Long userId) {
        if (!groupMemberRepository.existsByGroupIdAndUserId(groupId, userId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "You are not a member of this group");
        }
    }

    private void sendSystemMessage(ChatGroup group, User user) {
        String content = user.getFullName() + " đã đổi chủ đề hội thoại";
        Message sysMsg = Message.builder()
                .group(group)
                .sender(user)
                .content(content)
                .build();
        messageRepository.persist(sysMsg);

        List<Long> memberIds = group.getMembers().stream()
                .map(m -> m.getUser().getId())
                .toList();

        try {
            Map<String, Object> response = new HashMap<>();
            response.put("id", sysMsg.getId());
            response.put("groupId", group.getId());
            response.put("content", sysMsg.getContent());
            response.put("createdAt", sysMsg.getCreatedAt().atOffset(ZoneOffset.UTC).toString());
            response.put("sender", Map.of(
                    "id", user.getId(),
                    "fullName", user.getFullName(),
                    "avatarUrl", user.getAvatarUrl()
            ));

            for (Long memberId : memberIds) {
                Map<String, Object> payload = new HashMap<>();
                payload.put("type", "chatMessage");
                payload.put("data", response);
                payload.put("unreadCount", 0);
                String json = objectMapper.writeValueAsString(payload);
                connectionRegistry.sendToUser(memberId, json);
            }
        } catch (Exception e) {
            LOG.error("Failed to broadcast theme change message", e);
        }
    }

    private void broadcastThemeChanged(ChatGroup group) {
        List<Long> memberIds = group.getMembers().stream()
                .map(m -> m.getUser().getId())
                .toList();

        chatGroupThemeRepository.findByGroupId(group.getId()).ifPresent(theme -> {
            try {
                Map<String, Object> data = new HashMap<>();
                data.put("type", "themeChanged");
                data.put("groupId", group.getId());

                ChatThemeResponse response = toResponse(theme);
                data.put("data", Map.of(
                        "type", response.getType(),
                        "value", response.getValue()
                ));

                String json = objectMapper.writeValueAsString(data);
                connectionRegistry.broadcastToUsers(memberIds, json);
            } catch (Exception e) {
                LOG.error("Failed to broadcast theme changed", e);
            }
        });
    }

    private ChatThemeResponse toResponse(ChatGroupTheme theme) {
        return ChatThemeResponse.builder()
                .id(theme.getId())
                .groupId(theme.getGroup().getId())
                .type(theme.getType())
                .value(theme.getValue())
                .build();
    }
}
