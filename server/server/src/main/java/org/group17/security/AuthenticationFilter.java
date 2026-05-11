package org.group17.security;

import jakarta.annotation.Priority;
import jakarta.inject.Inject;
import jakarta.ws.rs.Priorities;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.container.ContainerRequestFilter;
import jakarta.ws.rs.core.Cookie;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.ext.Provider;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.exception.ErrorResponseFactory;
import org.group17.service.UserService;

import java.io.IOException;

@Provider
@Authenticated
@Priority(Priorities.AUTHENTICATION)
public class AuthenticationFilter implements ContainerRequestFilter {

    private static final String AUTH_COOKIE_NAME = "token";

    @Inject
    UserService userService;

    @Inject
    CurrentUser currentUser;

    @Override
    public void filter(ContainerRequestContext requestContext) throws IOException {
        String token = resolveToken(requestContext);

        if (token == null) {
            abort(requestContext, ErrorCode.MISSING_AUTH_COOKIE);
            return;
        }

        try {
            AuthenticatedSession session = userService.requireActiveSession(token);
            currentUser.setAuthenticatedSession(session);
        } catch (AppException exception) {
            abort(requestContext, exception.getErrorCode(), exception.getMessage());
        }
    }

    private String resolveToken(ContainerRequestContext requestContext) {
        Cookie cookie = requestContext.getCookies().get(AUTH_COOKIE_NAME);
        if (cookie != null && !cookie.getValue().isBlank()) {
            return cookie.getValue();
        }

        return null;
    }

    private void abort(ContainerRequestContext requestContext, ErrorCode errorCode) {
        abort(requestContext, errorCode, errorCode.getDefaultMessage());
    }

    private void abort(ContainerRequestContext requestContext, ErrorCode errorCode, String message) {
        requestContext.abortWith(Response
                .status(errorCode.getStatus())
                .entity(ErrorResponseFactory.from(errorCode, message, requestContext.getUriInfo().getPath()))
                .build());
    }
}
