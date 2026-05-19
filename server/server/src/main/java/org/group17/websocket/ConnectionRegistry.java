package org.group17.websocket;

import io.quarkus.websockets.next.WebSocketConnection;
import jakarta.enterprise.context.ApplicationScoped;
import org.jboss.logging.Logger;

import java.util.Collection;
import java.util.Collections;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

@ApplicationScoped
public class ConnectionRegistry {

    private static final Logger LOG = Logger.getLogger(ConnectionRegistry.class);
    private final ConcurrentMap<Long, Set<WebSocketConnection>> connections = new ConcurrentHashMap<>();

    public void register(Long userId, WebSocketConnection connection) {
        connections.computeIfAbsent(userId, k -> ConcurrentHashMap.newKeySet()).add(connection);
    }

    public void unregister(Long userId, WebSocketConnection connection) {
        Set<WebSocketConnection> userConnections = connections.get(userId);
        if (userConnections != null) {
            userConnections.remove(connection);
            if (userConnections.isEmpty()) {
                connections.remove(userId);
            }
        }
    }

    public void sendToUser(Long userId, String message) {
        Set<WebSocketConnection> userConnections = connections.get(userId);
        if (userConnections == null || userConnections.isEmpty()) return;

        for (WebSocketConnection conn : userConnections) {
            try {
                conn.sendTextAndAwait(message);
            } catch (Exception e) {
                LOG.warn("Removing stale connection for user " + userId, e);
                userConnections.remove(conn);
            }
        }
        if (userConnections.isEmpty()) {
            connections.remove(userId);
        }
    }

    public void broadcastToUsers(Collection<Long> userIds, String message) {
        for (Long userId : userIds) {
            sendToUser(userId, message);
        }
    }

    public Set<WebSocketConnection> getConnections(Long userId) {
        return connections.getOrDefault(userId, Collections.emptySet());
    }

    public boolean isUserOnline(Long userId) {
        Set<WebSocketConnection> conns = connections.get(userId);
        return conns != null && !conns.isEmpty();
    }

    public int getOnlineUserCount() {
        return connections.size();
    }

    public int getActiveConnectionCount() {
        return connections.values().stream().mapToInt(Set::size).sum();
    }
}
