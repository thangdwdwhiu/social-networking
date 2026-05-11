package org.group17.security;

public record AuthenticatedSession(String token, Long sessionId, Long userId) {
}
