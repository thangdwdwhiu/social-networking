package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.response.FeedAuthorResponse;
import org.group17.dto.response.NotificationResponse;
import org.group17.entity.Notification;
import org.group17.entity.User;
import org.group17.repository.NotificationRepository;
import org.group17.websocket.ConnectionRegistry;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;

@ApplicationScoped
public class NotificationService {

    @Inject
    NotificationRepository notificationRepository;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Transactional
    public List<NotificationResponse> getNotifications(Long userId) {
        return notificationRepository.findByReceiverIdOrderByCreatedAtDesc(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public Map<String, Object> getNotificationsPage(Long userId, int page, int size) {
        List<Notification> results = notificationRepository.findByReceiverIdOrderByCreatedAtDesc(userId, page, size);
        boolean hasMore = results.size() > size;
        if (hasMore) {
            results = results.subList(0, size);
        }
        List<NotificationResponse> notifications = results.stream()
                .map(this::toResponse)
                .toList();
        return Map.of("notifications", notifications, "hasMore", hasMore);
    }

    @Transactional
    public boolean markAsRead(Long notificationId, Long userId) {
        Notification notification = notificationRepository.findByIdOptional(notificationId).orElse(null);
        if (notification == null) return false;
        if (!notification.getReceiver().getId().equals(userId)) return false;
        notification.setIsRead(true);
        return true;
    }

    @Transactional
    public boolean deleteNotification(Long notificationId, Long userId) {
        Notification notification = notificationRepository.findByIdOptional(notificationId).orElse(null);
        if (notification == null) return false;
        if (!notification.getReceiver().getId().equals(userId)) return false;
        notificationRepository.delete(notification);
        return true;
    }

    @Transactional
    public int markAllAsRead(Long userId) {
        return notificationRepository.update(
                "isRead = true where receiver.id = ?1 and isRead = false",
                userId
        );
    }

    @Transactional
    public int deleteAll(Long userId) {
        return (int) notificationRepository.delete("receiver.id = ?1", userId);
    }

    private NotificationResponse toResponse(Notification notification) {
        return NotificationResponse.builder()
                .id(notification.getId())
                .type(mapType(notification.getType()))
                .targetId(notification.getTargetId())
                .isRead(notification.getIsRead())
                .createdAt(toUtcOffset(notification.getCreatedAt()))
                .actor(mapToAuthor(notification.getActor()))
                .build();
    }

    public NotificationResponse fromEntity(Notification notification, String typeOverride) {
        return NotificationResponse.builder()
                .id(notification.getId())
                .type(typeOverride != null ? typeOverride : mapType(notification.getType()))
                .targetId(notification.getTargetId())
                .isRead(notification.getIsRead())
                .createdAt(toUtcOffset(notification.getCreatedAt()))
                .actor(mapToAuthor(notification.getActor()))
                .build();
    }

    public Notification createNotification(String type, User receiver, User actor, Long targetId) {
        Notification notification = Notification.builder()
                .receiver(receiver)
                .actor(actor)
                .type(type)
                .targetId(targetId)
                .isRead(false)
                .build();
        notificationRepository.persist(notification);
        notificationRepository.flush();
        return notification;
    }

    public NotificationResponse buildSocketResponse(String type, Long targetId, User actor, String content) {
        return NotificationResponse.builder()
                .type(type)
                .targetId(targetId)
                .isRead(false)
                .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
                .actor(FeedAuthorResponse.builder()
                        .id(actor.getId())
                        .fullName(actor.getFullName())
                        .avatarUrl(actor.getAvatarUrl())
                        .isOnline(connectionRegistry.isUserOnline(actor.getId()))
                        .build())
                .content(content)
                .build();
    }

    private String mapType(String type) {
        return switch (type) {
            case "friend_request" -> "friendRequest";
            default -> type;
        };
    }

    private FeedAuthorResponse mapToAuthor(User user) {
        if (user == null) return null;
        return FeedAuthorResponse.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .avatarUrl(user.getAvatarUrl())
                .isOnline(connectionRegistry.isUserOnline(user.getId()))
                .build();
    }

    private OffsetDateTime toUtcOffset(LocalDateTime value) {
        if (value == null) return null;
        return value.atOffset(ZoneOffset.UTC);
    }

}
