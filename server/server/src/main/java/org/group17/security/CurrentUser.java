package org.group17.security;

import jakarta.enterprise.context.RequestScoped;

@RequestScoped
public class CurrentUser {

    private String token;
    private Long sessionId;
    private Long userId;

    public void setAuthenticatedSession(AuthenticatedSession session) {
        this.token = session.token();
        this.sessionId = session.sessionId();
        this.userId = session.userId();
    }

    public boolean isAuthenticated() {
        return token != null && userId != null;
    }

    public String getToken() {
        return token;
    }

    public Long getSessionId() {
        return sessionId;
    }

    public Long getUserId() {
        return userId;
    }
}
