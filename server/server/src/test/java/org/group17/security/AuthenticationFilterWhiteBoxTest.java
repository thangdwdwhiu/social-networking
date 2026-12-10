package org.group17.security;

import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.Cookie;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.service.UserService;
import org.group17.testutil.WhiteBoxTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.io.IOException;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * White-box unit tests for {@link AuthenticationFilter} (module: Authentication & Session).
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("AuthenticationFilter — White-box")
class AuthenticationFilterWhiteBoxTest {

    @Mock UserService userService;
    @Mock CurrentUser currentUser;

    @InjectMocks
    AuthenticationFilter filter;

    private ContainerRequestContext contextWithCookie(String tokenValue) {
        ContainerRequestContext ctx = mock(ContainerRequestContext.class);
        if (tokenValue == null) {
            when(ctx.getCookies()).thenReturn(Map.of());
        } else {
            when(ctx.getCookies()).thenReturn(Map.of("token", new Cookie("token", tokenValue)));
        }
        return ctx;
    }

    private void stubRequestPath(ContainerRequestContext ctx) {
        UriInfo uriInfo = mock(UriInfo.class);
        when(uriInfo.getPath()).thenReturn("/api/v1/posts");
        when(ctx.getUriInfo()).thenReturn(uriInfo);
    }

    @Test
    void filter_whenNoToken_abortsWithMissingAuthCookie() throws IOException {
        ContainerRequestContext ctx = contextWithCookie(null);
        stubRequestPath(ctx);
        filter.filter(ctx);
        verify(ctx).abortWith(any(Response.class));
        verify(userService, never()).requireActiveSession(any());
    }

    @Test
    void filter_whenTokenValid_setsAuthenticatedSession() throws IOException {
        ContainerRequestContext ctx = contextWithCookie("abc");
        when(userService.requireActiveSession("abc"))
                .thenReturn(new AuthenticatedSession("abc", 1L, 42L));
        filter.filter(ctx);
        verify(currentUser).setAuthenticatedSession(any(AuthenticatedSession.class));
        verify(ctx, never()).abortWith(any(Response.class));
    }

    @Test
    void filter_whenSessionInvalid_abortsWithUnauthorized() throws IOException {
        ContainerRequestContext ctx = contextWithCookie("bad");
        stubRequestPath(ctx);
        when(userService.requireActiveSession("bad"))
                .thenThrow(new AppException(ErrorCode.INVALID_SESSION));
        filter.filter(ctx);
        verify(ctx).abortWith(any(Response.class));
        verify(currentUser, never()).setAuthenticatedSession(any());
    }

    @Test
    void resolveToken_whenNoCookie_returnsNull() {
        ContainerRequestContext ctx = contextWithCookie(null);
        assertNull(WhiteBoxTestSupport.invoke(filter, "resolveToken", ctx));
    }

    @Test
    void resolveToken_whenBlankCookie_returnsNull() {
        ContainerRequestContext ctx = contextWithCookie("   ");
        assertNull(WhiteBoxTestSupport.invoke(filter, "resolveToken", ctx));
    }

    @Test
    void resolveToken_whenCookiePresent_returnsValue() {
        ContainerRequestContext ctx = contextWithCookie("my-token");
        assertEquals("my-token", WhiteBoxTestSupport.invoke(filter, "resolveToken", ctx));
    }
}
