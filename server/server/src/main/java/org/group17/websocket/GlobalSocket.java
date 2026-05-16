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
import org.group17.dto.response.NotificationResponse;
import org.group17.entity.ChatGroup;
import org.group17.entity.Message;
import org.group17.entity.User;
import org.group17.security.AuthenticatedSession;
import org.group17.security.CurrentUser;
import org.group17.service.NotificationService;
import org.group17.service.UserService;
import org.jboss.logging.Logger;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.stream.Collectors;

@WebSocket(path = "/")
public class GlobalSocket {

    private static final Logger LOG = Logger.getLogger(GlobalSocket.class);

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
            connectionRegistry.register(session.userId(), connection);

            LOG.infof("User %d connected. Online: %d", session.userId(), connectionRegistry.getOnlineUserCount());
        } catch (Exception e) {
            LOG.error("Authentication failed during WebSocket handshake: " + e.getMessage());
            connection.closeAndAwait();

        }
    }

    @OnClose
    public void onClose(WebSocketConnection connection) {
        AuthenticatedSession session = connection.userData().get(SESSION_KEY);
        if (session != null) {
            connectionRegistry.unregister(session.userId(), connection);
            LOG.infof("User %d disconnected. Online: %d", session.userId(), connectionRegistry.getOnlineUserCount());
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
        ChatGroup group = ChatGroup.findById(incomingEvent.getTargetId());
        if (group == null) return;

        Message msg = new Message();
        msg.setContent(incomingEvent.getContent());
        msg.setSender(sender);
        msg.setGroup(group);
        msg.persist();

        NotificationResponse outgoing = NotificationResponse.builder()
                .type("chatMessage")
                .targetId(group.getId())
                .content(incomingEvent.getContent())
                .createdAt(OffsetDateTime.now())
                .actor(FeedAuthorResponse.builder()
                        .id(sender.getId())
                        .fullName(sender.getFullName())
                        .avatarUrl(sender.getAvatarUrl())
                        .build())
                .build();

        String jsonResponse = objectMapper.writeValueAsString(outgoing);

        List<Long> memberIds = group.getMembers().stream()
                .map(m -> m.getUser().getId())
                .collect(Collectors.toList());

        broadcastToUsers(memberIds, jsonResponse);
    }

    private void handleFriendRequest(SocketEvent incomingEvent, WebSocketConnection connection, User sender) throws Exception {
        Long receiverId = incomingEvent.getTargetId();
        User receiver = User.findById(receiverId);
        if (receiver == null) return;

        notificationService.createNotification("friend_request", receiver, sender, sender.getId());

        NotificationResponse outgoing = NotificationResponse.builder()
                .type("friendRequest")
                .targetId(sender.getId())
                .isRead(false)
                .createdAt(OffsetDateTime.now())
                .actor(FeedAuthorResponse.builder()
                        .id(sender.getId())
                        .fullName(sender.getFullName())
                        .avatarUrl(sender.getAvatarUrl())
                        .build())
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
                notificationService.createNotification("new_post", friend, sender, incomingEvent.getTargetId());
            }
        }

        NotificationResponse outgoing = NotificationResponse.builder()
                .type("newPost")
                .targetId(incomingEvent.getTargetId())
                .isRead(false)
                .createdAt(OffsetDateTime.now())
                .actor(FeedAuthorResponse.builder()
                        .id(sender.getId())
                        .fullName(sender.getFullName())
                        .avatarUrl(sender.getAvatarUrl())
                        .build())
                .build();

        String jsonNotif = objectMapper.writeValueAsString(outgoing);
        broadcastToUsers(friendIds, jsonNotif);
    }

    private void broadcastToUsers(List<Long> userIds, String message) {
        connectionRegistry.broadcastToUsers(userIds, message);
    }
}
