package org.group17.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.response.FeedAuthorResponse;
import org.group17.dto.response.FriendRequestResponse;
import org.group17.dto.response.FriendResponse;
import org.group17.dto.response.NotificationResponse;
import org.group17.dto.response.SuggestionResponse;
import org.group17.dto.response.UserFriendResponse;
import org.group17.entity.Friendship;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.FriendshipRepository;
import org.group17.repository.UserRepository;
import org.group17.websocket.ConnectionRegistry;
import org.jboss.logging.Logger;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

@ApplicationScoped
public class FriendshipService {

    private static final Logger LOG = Logger.getLogger(FriendshipService.class);

    @Inject
    FriendshipRepository friendshipRepository;

    @Inject
    UserRepository userRepository;

    @Inject
    NotificationService notificationService;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Inject
    ObjectMapper objectMapper;

    @Inject
    PrivacyService privacyService;

    @Transactional
    public List<FriendRequestResponse> getPendingRequests(Long userId) {
        return friendshipRepository.findPendingRequests(userId).stream()
                .map(f -> FriendRequestResponse.builder()
                        .requesterId(f.getRequester().getId())
                        .status(f.getStatus())
                        .user(mapToAuthor(f.getRequester()))
                        .build())
                .toList();
    }

    @Transactional
    public List<FriendResponse> getFriends(Long userId) {
        return friendshipRepository.findAcceptedFriends(userId).stream()
                .sorted((a, b) -> friendshipTime(b).compareTo(friendshipTime(a)))
                .map(f -> {
                    User friend = f.getRequester().getId().equals(userId) ? f.getAddressee() : f.getRequester();
                    var time = f.getAcceptedAt() != null ? f.getAcceptedAt() : f.getCreatedAt();
                    return FriendResponse.builder()
                            .friendId(friend.getId())
                            .user(mapToAuthor(friend))
                            .acceptedAt(time != null ? time.atOffset(ZoneOffset.UTC) : null)
                            .build();
                })
                .toList();
    }

    private java.time.LocalDateTime friendshipTime(Friendship friendship) {
        if (friendship.getAcceptedAt() != null) return friendship.getAcceptedAt();
        if (friendship.getCreatedAt() != null) return friendship.getCreatedAt();
        return java.time.LocalDateTime.MIN;
    }

    @Transactional
    public List<UserFriendResponse> getUserFriends(Long userId) {
        userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found"));

        return friendshipRepository.findAcceptedFriends(userId).stream()
                .map(f -> {
                    User friend = f.getRequester().getId().equals(userId) ? f.getAddressee() : f.getRequester();
                    return UserFriendResponse.builder()
                            .id(friend.getId())
                            .fullName(friend.getFullName())
                            .avatarUrl(friend.getAvatarUrl())
                            .bio(friend.getBio())
                            .friendSince((f.getAcceptedAt() != null ? f.getAcceptedAt() : f.getCreatedAt()) != null
                                    ? (f.getAcceptedAt() != null ? f.getAcceptedAt() : f.getCreatedAt()).atOffset(ZoneOffset.UTC)
                                    : null)
                            .build();
                })
                .toList();
    }

    @Transactional
    public Map<String, Object> sendRequest(Long currentUserId, Long targetUserId) {
        if (currentUserId.equals(targetUserId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "không được gửi lời mời cho chính bản thân");
        }

        User target = userRepository.findByIdOptional(targetUserId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "Không tìm thấy người dùng"));

        User sender = userRepository.findByIdOptional(currentUserId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        if (privacyService != null && !privacyService.canSendFriendRequest(currentUserId, targetUserId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    "Người dùng này hiện không nhận lời mời kết bạn");
        }

        friendshipRepository.findAnyBetween(currentUserId, targetUserId).ifPresent(f -> {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Yêu cầu kết bạn đã tồn tại");
        });

        Friendship friendship = Friendship.builder()
                .requester(sender)
                .addressee(target)
                .status("pending")
                .build();
        friendshipRepository.persist(friendship);

        var notification = notificationService.createNotification("friendRequest", target, sender, sender.getId());
        broadcast(targetUserId, "friendRequest", null, sender, sender.getId(),
                notification != null ? notification.getId() : null);

        return Map.of("success", true, "status", "pending");
    }

    @Transactional
    public Map<String, Object> acceptRequest(Long currentUserId, Long requesterId) {
        Friendship friendship = friendshipRepository.findByRequesterAndAddressee(requesterId, currentUserId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "Friend request not found"));

        if (!"pending".equals(friendship.getStatus())) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Friend request is not pending");
        }

        friendship.setStatus("accepted");
        friendship.setAcceptedAt(java.time.LocalDateTime.now(ZoneOffset.UTC));

        User currentUser = userRepository.findByIdOptional(currentUserId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        var notification = notificationService.createNotification("friendAccepted", friendship.getRequester(), currentUser, currentUserId);
        broadcast(requesterId, "friendAccepted", null, currentUser, currentUserId,
                notification != null ? notification.getId() : null);

        return Map.of("success", true, "status", "accepted");
    }

    @Transactional
    public Map<String, Object> deleteFriendship(Long currentUserId, Long targetUserId) {
        Friendship friendship = friendshipRepository.findAnyBetween(currentUserId, targetUserId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "Friendship not found"));

        friendshipRepository.delete(friendship);

        return Map.of("success", true);
    }

    @Transactional
    public List<SuggestionResponse> getSuggestions(Long userId) {
        List<Friendship> myFriendships = friendshipRepository.findAcceptedFriends(userId);
        Set<Long> friendIds = myFriendships.stream()
                .map(f -> f.getRequester().getId().equals(userId) ? f.getAddressee().getId() : f.getRequester().getId())
                .collect(Collectors.toSet());

        Set<Long> excludeIds = new HashSet<>(friendIds);
        excludeIds.add(userId);

        List<Friendship> allRelations = friendshipRepository.findAllByUserId(userId);
        for (Friendship f : allRelations) {
            if (!"accepted".equals(f.getStatus())) {
                Long otherId = f.getRequester().getId().equals(userId) ? f.getAddressee().getId() : f.getRequester().getId();
                excludeIds.add(otherId);
            }
        }

        Map<Long, Long> mutualCount = new HashMap<>();
        for (Long friendId : friendIds) {
            List<Friendship> friendFriendships = friendshipRepository.findAcceptedFriends(friendId);
            for (Friendship ff : friendFriendships) {
                Long candidateId = ff.getRequester().getId().equals(friendId) ? ff.getAddressee().getId() : ff.getRequester().getId();
                if (!excludeIds.contains(candidateId)) {
                    mutualCount.merge(candidateId, 1L, Long::sum);
                }
            }
        }

        List<Long> sorted = mutualCount.entrySet().stream()
                .sorted(Map.Entry.<Long, Long>comparingByValue().reversed())
                .limit(20)
                .map(Map.Entry::getKey)
                .toList();

        List<SuggestionResponse> result = new ArrayList<>();
        for (Long id : sorted) {
            if (privacyService != null && privacyService.isBlockedEitherDirection(userId, id)) {
                continue;
            }
            User user = userRepository.findByIdOptional(id).orElse(null);
            if (user != null) {
                result.add(SuggestionResponse.builder()
                        .id(user.getId())
                        .fullName(user.getFullName())
                        .avatarUrl(user.getAvatarUrl())
                        .mutualCount(mutualCount.get(id).intValue())
                        .isOnline(connectionRegistry.isUserOnline(user.getId()))
                        .build());
            }
        }
        return result;
    }

    private void broadcast(Long userId, String type, String content, User actor, Long targetId, Long notificationId) {
        try {
            NotificationResponse event = NotificationResponse.builder()
                    .id(notificationId)
                    .type(type)
                    .targetId(targetId)
                    .isRead(false)
                    .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
                    .actor(mapToAuthor(actor))
                    .content(content)
                    .build();
            String json = objectMapper.writeValueAsString(event);
            CompletableFuture.runAsync(() -> connectionRegistry.sendToUser(userId, json));
        } catch (Exception e) {
            LOG.error("Failed to broadcast " + type, e);
        }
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

}
