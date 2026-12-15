package org.group17.websocket;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.arc.Arc;
import io.quarkus.websockets.next.HandshakeRequest;
import io.quarkus.websockets.next.OnClose;
import io.quarkus.websockets.next.OnOpen;
import io.quarkus.websockets.next.OnTextMessage;
import io.quarkus.websockets.next.UserData;
import io.quarkus.websockets.next.WebSocket;
import io.quarkus.websockets.next.WebSocketConnection;
import jakarta.inject.Inject;
import jakarta.transaction.UserTransaction;
import org.eclipse.microprofile.context.ManagedExecutor;
import org.group17.dto.SocketEvent;
import org.group17.dto.response.FeedAuthorResponse;
import org.group17.dto.response.GroupMessageResponse;
import org.group17.dto.response.NotificationResponse;
import org.group17.entity.ChatGroup;
import org.group17.entity.Message;
import org.group17.entity.User;
import org.group17.security.AuthenticatedSession;
import org.group17.security.CurrentUser;
import org.group17.entity.Message;
import org.group17.repository.GroupMemberRepository;
import org.group17.service.ChatGroupService;
import org.group17.service.NotificationService;
import org.group17.service.UserService;
import org.jboss.logging.Logger;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

@WebSocket(path = "/ws")
public class GlobalSocket {

    private static final Logger LOG = Logger.getLogger(GlobalSocket.class);

    private static final ConcurrentHashMap<Long, String> PENDING_OFFERS = new ConcurrentHashMap<>();

    private static final UserData.TypedKey<AuthenticatedSession> SESSION_KEY = new UserData.TypedKey<>("auth-session");

    @Inject
    ObjectMapper objectMapper;

    @Inject
    UserService userService;

    @Inject
    ManagedExecutor managedExecutor;

    @Inject
    CurrentUser currentUser;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Inject
    NotificationService notificationService;

    @Inject
    ChatGroupService chatGroupService;

    @Inject
    GroupMemberRepository groupMemberRepository;

    @Inject
    UserTransaction userTransaction;

    @OnOpen
    public void onOpen(WebSocketConnection connection, HandshakeRequest request) {
        try {
            String token = getCookieValue(request, "token");
            if (token == null) {
                token = getQueryParam(request, "token");
            }

            if (token == null) {
                LOG.warn("Connection rejected: Missing token");
                connection.closeAndAwait();
                return;
            }

            AuthenticatedSession session = userService.requireActiveSession(token);

            connection.userData().put(SESSION_KEY, session);
            Long userId = session.userId();

            boolean wasOffline = !connectionRegistry.isUserOnline(userId);
            connectionRegistry.register(userId, connection);
            Map<Long, Boolean> snapshot = new HashMap<>();
            for (User peer : User.<User>listAll()) snapshot.put(peer.getId(), connectionRegistry.isUserOnline(peer.getId()));
            for (Long id : connectionRegistry.onlineUserIds()) snapshot.put(id,true);
            connection.sendTextAndAwait(objectMapper.writeValueAsString(Map.of("type","presenceSnapshot","statuses",snapshot)));

            if (wasOffline) {
                broadcastToFriends(userId, Map.of("type", "userOnline", "userId", userId));
            }

            String pendingOffer = PENDING_OFFERS.remove(userId);
            if (pendingOffer != null) {
                connection.sendText(pendingOffer).subscribe().with(
                    success -> {},
                    failure -> LOG.warnf("Failed to deliver pending offer to user %d", userId)
                );
            }

            LOG.infof("User %d connected. Online: %d", userId, connectionRegistry.getOnlineUserCount());
        } catch (Exception e) {
            LOG.error("Authentication failed during WebSocket handshake: " + e.getMessage());
            connection.closeAndAwait();

        }
    }

    @OnClose
    public void onClose(WebSocketConnection connection) {
        AuthenticatedSession session = connection.userData().get(SESSION_KEY);
        if (session != null) {
            Long userId = session.userId();

            connectionRegistry.unregister(userId, connection);

            if (!connectionRegistry.isUserOnline(userId)) {
                LocalDateTime now = LocalDateTime.now();
                try {
                    managedExecutor.execute(() -> {
                        try {
                            userService.updateLastSeen(userId, now);
                        } catch (Exception e) {
                            LOG.error("Failed to persist lastSeen for user " + userId, e);
                        }
                    });
                } catch (java.util.concurrent.RejectedExecutionException e) {
                    LOG.warnf("Executor rejected lastSeen update for user %d (likely shutting down)", userId);
                }

                try {
                    broadcastToFriends(userId, Map.of(
                        "type", "userOffline",
                        "userId", userId,
                        "lastSeen", now.toString()
                    ));
                } catch (Exception e) {
                    LOG.warnf("Failed to broadcast offline status for user %d: %s", userId, e.getMessage());
                }
            }

            LOG.infof("User %d disconnected. Online: %d", userId, connectionRegistry.getOnlineUserCount());
        }
    }

    @OnTextMessage
    public void onMessage(SocketEvent incomingEvent, WebSocketConnection connection) {
        AuthenticatedSession session = connection.userData().get(SESSION_KEY);
        if (session == null) return;

        managedExecutor.execute(() -> {
            Arc.container().requestContext().activate();
            try {
                currentUser.setAuthenticatedSession(session);

                userTransaction.begin();
                try {
                    userService.requireActiveSession(session.token());
                    processEvent(incomingEvent, connection, session.userId());
                    userTransaction.commit();
                } catch (Exception e) {
                    userTransaction.rollback();
                    throw e;
                }
            } catch (Exception e) {
                LOG.error("Error processing socket event", e);
            } finally {
                Arc.container().requestContext().terminate();
            }
        });
    }

    protected void processEvent(SocketEvent incomingEvent, WebSocketConnection connection, Long userId) throws Exception {
        User sender = User.findById(userId);
        if (sender == null) return;

        switch (incomingEvent.getType()) {
            case "CHAT_MSG":
                handleChatMessage(incomingEvent, connection, sender);
                break;

            case "FRIEND_REQ":
                handleFriendRequest(incomingEvent, connection, sender);
                break;

            case "NEW_POST":
                handleNewPost(incomingEvent, connection, sender);
                break;

            case "ping":
                break;

            case "video:call_ended":
                handleVideoCallEnded(incomingEvent, sender);
                break;

            case "video:offer":
                incomingEvent.setSenderName(sender.getFullName());
                incomingEvent.setAvatarUrl(sender.getAvatarUrl());
                if (incomingEvent.getTargetId() != null) {
                    Long calleeId = incomingEvent.getTargetId();
                    incomingEvent.setTargetId(userId);
                    String json = objectMapper.writeValueAsString(incomingEvent);
                    PENDING_OFFERS.put(calleeId, json);
                    connectionRegistry.sendToUser(calleeId, json);
                }
                break;

            case "video:answer":
            case "video:reject":
                if (incomingEvent.getTargetId() != null) {
                    Long callerId = incomingEvent.getTargetId();
                    PENDING_OFFERS.remove(userId);
                    incomingEvent.setTargetId(userId);
                    String json = objectMapper.writeValueAsString(incomingEvent);
                    connectionRegistry.sendToUser(callerId, json);
                }
                break;

            case "video:ice":
                if (incomingEvent.getTargetId() != null) {
                    Long recipientId = incomingEvent.getTargetId();
                    incomingEvent.setTargetId(userId);
                    String json = objectMapper.writeValueAsString(incomingEvent);
                    connectionRegistry.sendToUser(recipientId, json);
                }
                break;

            case "video:end":
                if (incomingEvent.getTargetId() != null) {
                    Long recipientId = incomingEvent.getTargetId();
                    PENDING_OFFERS.remove(userId);
                    PENDING_OFFERS.remove(recipientId);
                    incomingEvent.setTargetId(userId);
                    String json = objectMapper.writeValueAsString(incomingEvent);
                    connectionRegistry.sendToUser(recipientId, json);
                }
                break;

            default:
                LOG.warnf("Unknown event type: %s", incomingEvent.getType());
        }
    }

    private String getCookieValue(HandshakeRequest request, String name) {
        String cookieHeader = request.header("Cookie");
        if (cookieHeader != null) {
            for (String cookie : cookieHeader.split(";")) {
                String[] parts = cookie.trim().split("=");
                if (parts.length >= 2 && parts[0].equals(name)) {
                    return parts[1];
                }
            }
        }
        return null;
    }

    private String getQueryParam(HandshakeRequest request, String name) {
        String query = request.query();
        if (query != null) {
            for (String param : query.split("&")) {
                String[] parts = param.split("=");
                if (parts.length >= 2 && parts[0].equals(name)) {
                    return parts[1];
                }
            }
        }
        return null;
    }

    private void handleChatMessage(SocketEvent incomingEvent, WebSocketConnection connection, User sender) throws Exception {
        if (!groupMemberRepository.existsByGroupIdAndUserId(incomingEvent.getTargetId(), sender.getId())) return;
        ChatGroup group = ChatGroup.findById(incomingEvent.getTargetId());
        if (group == null) return;

        Message msg = new Message();
        msg.setContent(incomingEvent.getContent());
        msg.setSender(sender);
        msg.setGroup(group);
        msg.persist();

        GroupMessageResponse response = GroupMessageResponse.builder()
                .id(msg.getId())
                .groupId(group.getId())
                .content(msg.getContent())
                .imageUrl(msg.getImageUrl())
                .createdAt(msg.getCreatedAt() != null
                        ? msg.getCreatedAt().atOffset(ZoneOffset.UTC)
                        : OffsetDateTime.now())
                .sender(FeedAuthorResponse.builder()
                        .id(sender.getId())
                        .fullName(sender.getFullName())
                        .avatarUrl(sender.getAvatarUrl())
                        .isOnline(connectionRegistry.isUserOnline(sender.getId()))
                        .build())
                .build();

        List<Long> memberIds = group.getMembers().stream()
                .map(m -> m.getUser().getId())
                .collect(Collectors.toList());

        Long senderId = sender.getId();
        for (Long memberId : memberIds) {
            long unread = memberId.equals(senderId) ? 0 : chatGroupService.countUnread(response.getGroupId(), memberId);
            Map<String, Object> payload = new HashMap<>();
            payload.put("type", "chatMessage");
            payload.put("data", response);
            payload.put("unreadCount", unread);
            String jsonPerUser = objectMapper.writeValueAsString(payload);
            connectionRegistry.sendToUser(memberId, jsonPerUser);
        }
    }

    private void handleFriendRequest(SocketEvent incomingEvent, WebSocketConnection connection, User sender) throws Exception {
        Long receiverId = incomingEvent.getTargetId();
        User receiver = User.findById(receiverId);
        if (receiver == null) return;

        var notification = notificationService.createNotification("friend_request", receiver, sender, sender.getId());

        NotificationResponse outgoing = NotificationResponse.builder()
                .id(notification != null ? notification.getId() : null)
                .type("friendRequest")
                .targetId(sender.getId())
                .isRead(false)
                .createdAt(OffsetDateTime.now())
                .actor(FeedAuthorResponse.builder()
                        .id(sender.getId())
                        .fullName(sender.getFullName())
                        .avatarUrl(sender.getAvatarUrl())
                        .isOnline(connectionRegistry.isUserOnline(sender.getId()))
                        .build())
                .content(null)
                .build();

        String jsonNotif = objectMapper.writeValueAsString(outgoing);
        broadcastToUsers(List.of(receiverId), jsonNotif);
    }

    private void handleNewPost(SocketEvent incomingEvent, WebSocketConnection connection, User sender) throws Exception {
        List<Long> friendIds = sender.getSentFriendRequests().stream()
                .filter(f -> "accepted".equals(f.getStatus()))
                .map(f -> f.getAddressee().getId())
                .collect(Collectors.toList());
        friendIds.addAll(sender.getReceivedFriendRequests().stream()
                .filter(f -> "accepted".equals(f.getStatus()))
                .map(f -> f.getRequester().getId())
                .toList());

        for (Long friendId : friendIds) {
            User friend = User.findById(friendId);
            if (friend != null) {
                var notification = notificationService.createNotification("new_post", friend, sender, incomingEvent.getTargetId());
                NotificationResponse outgoing = NotificationResponse.builder()
                        .id(notification != null ? notification.getId() : null)
                        .type("newPost")
                        .targetId(incomingEvent.getTargetId())
                        .isRead(false)
                        .createdAt(OffsetDateTime.now())
                        .actor(FeedAuthorResponse.builder()
                                .id(sender.getId())
                                .fullName(sender.getFullName())
                                .avatarUrl(sender.getAvatarUrl())
                                .isOnline(connectionRegistry.isUserOnline(sender.getId()))
                                .build())
                        .content(null)
                        .build();
                String jsonNotif = objectMapper.writeValueAsString(outgoing);
                broadcastToUsers(List.of(friendId), jsonNotif);
            }
        }
    }

    private void handleVideoCallEnded(SocketEvent event, User sender) throws Exception {
        Long otherUserId = event.getTargetId();
        if (otherUserId == null) return;

        String callData = event.getContent();
        if (callData == null) return;

        com.fasterxml.jackson.databind.JsonNode callJson = objectMapper.readTree(callData);
        String status = callJson.has("status") ? callJson.get("status").asText() : "missed";
        int duration = callJson.has("duration") ? callJson.get("duration").asInt() : 0;

        Optional<Long> groupIdOpt = groupMemberRepository.findExistingPrivateChatId(sender.getId(), otherUserId);
        if (groupIdOpt.isEmpty()) return;

        ChatGroup group = ChatGroup.findById(groupIdOpt.get());
        if (group == null) return;

        String messageContent;
        if ("missed".equals(status)) {
            messageContent = "\uD83D\uDCF9 Cuộc gọi video nhỡ";
        } else {
            long minutes = duration / 60;
            long seconds = duration % 60;
            if (minutes > 0 && seconds > 0) {
                messageContent = String.format("\uD83D\uDCF9 Cuộc gọi video %d ph\u00FAt %d gi\u00E2y", minutes, seconds);
            } else if (minutes > 0) {
                messageContent = String.format("\uD83D\uDCF9 Cuộc gọi video %d ph\u00FAt", minutes);
            } else {
                messageContent = String.format("\uD83D\uDCF9 Cuộc gọi video %d gi\u00E2y", seconds);
            }
        }

        Message msg = Message.builder()
                .group(group)
                .sender(sender)
                .content(messageContent)
                .build();
        msg.persist();

        List<Long> memberIds = group.getMembers().stream()
                .map(m -> m.getUser().getId())
                .collect(Collectors.toList());

        Long senderId = sender.getId();
        for (Long memberId : memberIds) {
            long unread = memberId.equals(senderId) ? 0 : chatGroupService.countUnread(group.getId(), memberId);
            GroupMessageResponse response = GroupMessageResponse.builder()
                    .id(msg.getId())
                    .groupId(group.getId())
                    .content(msg.getContent())
                    .createdAt(msg.getCreatedAt() != null
                            ? msg.getCreatedAt().atOffset(ZoneOffset.UTC)
                            : OffsetDateTime.now())
                    .sender(FeedAuthorResponse.builder()
                            .id(sender.getId())
                            .fullName(sender.getFullName())
                            .avatarUrl(sender.getAvatarUrl())
                            .isOnline(connectionRegistry.isUserOnline(sender.getId()))
                            .build())
                    .build();

            Map<String, Object> payload = new HashMap<>();
            payload.put("type", "chatMessage");
            payload.put("data", response);
            payload.put("unreadCount", unread);
            String json = objectMapper.writeValueAsString(payload);
            connectionRegistry.sendToUser(memberId, json);
        }
    }

    private void broadcastToUsers(List<Long> userIds, String message) {
        connectionRegistry.broadcastToUsers(userIds, message);
    }

    private void broadcastToFriends(Long userId, Map<String, Object> payload) {
        try {
            String json = objectMapper.writeValueAsString(payload);
            List<Long> friendIds = java.util.stream.Stream.concat(userService.getFriendIds(userId).stream(),connectionRegistry.onlineUserIds().stream()).distinct().toList();
            if (!friendIds.isEmpty()) {
                managedExecutor.execute(() -> broadcastToUsers(friendIds, json));
            }
        } catch (Exception e) {
            LOG.error("Failed to broadcast status broadcast", e);
        }
    }
}
