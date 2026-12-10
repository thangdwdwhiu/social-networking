package org.group17.controller;

import jakarta.ws.rs.core.NewCookie;
import jakarta.ws.rs.core.NewCookie.SameSite;
import jakarta.ws.rs.core.Response;
import org.group17.dto.request.ForgotPasswordRequest;
import org.group17.dto.request.ResetPasswordRequest;
import org.group17.dto.response.ResetTokenResponse;
import org.group17.dto.response.SessionResponse;
import org.group17.security.CurrentUser;
import org.group17.service.GoogleAuthService;
import org.group17.service.PasswordResetService;
import org.group17.service.UserService;
import org.group17.testutil.WhiteBoxTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

/**
 * White-box unit tests for {@link AuthController} (module: Authentication & Session).
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("AuthController — White-box")
class AuthControllerWhiteBoxTest {

    @Mock UserService userService;
    @Mock GoogleAuthService googleAuthService;
    @Mock PasswordResetService passwordResetService;
    @Mock CurrentUser currentUser;

    @InjectMocks
    AuthController controller;

    @Test
    void getSessions_returnsOkWithSessions() {
        when(currentUser.getUserId()).thenReturn(1L);
        when(currentUser.getToken()).thenReturn("tok");
        SessionResponse session = SessionResponse.builder().id(1L).deviceInfo("Chrome").build();
        when(userService.getActiveSessions(1L, "tok")).thenReturn(List.of(session));

        Response response = controller.getSessions();

        assertEquals(200, response.getStatus());
        assertEquals(List.of(session), response.getEntity());
    }

    @Test
    void forgotPassword_returnsOk() {
        ForgotPasswordRequest request = new ForgotPasswordRequest();
        request.setEmail("a@b.com");
        Response response = controller.forgotPassword(request);
        assertEquals(200, response.getStatus());
        ResetTokenResponse entity = (ResetTokenResponse) response.getEntity();
        assertTrue(entity.isSuccess());
    }

    @Test
    void resetPassword_returnsOk() {
        ResetPasswordRequest request = new ResetPasswordRequest();
        request.setToken("tok");
        request.setNewPassword("newpass1");
        when(passwordResetService.resetPassword("tok", "newpass1"))
                .thenReturn(ResetTokenResponse.builder().success(true).build());
        Response response = controller.resetPassword(request);
        assertEquals(200, response.getStatus());
        assertTrue(((ResetTokenResponse) response.getEntity()).isSuccess());
    }

    @Test
    void buildAuthCookie_whenSecure_usesSameSiteNone() {
        WhiteBoxTestSupport.setField(controller, "cookieSecure", true);
        NewCookie cookie = (NewCookie) WhiteBoxTestSupport.invoke(controller, "buildAuthCookie", "tok");
        assertEquals(SameSite.NONE, cookie.getSameSite());
        assertTrue(cookie.isSecure());
        assertTrue(cookie.isHttpOnly());
        assertEquals("tok", cookie.getValue());
    }

    @Test
    void buildAuthCookie_whenNotSecure_usesSameSiteLax() {
        WhiteBoxTestSupport.setField(controller, "cookieSecure", false);
        NewCookie cookie = (NewCookie) WhiteBoxTestSupport.invoke(controller, "buildAuthCookie", "tok");
        assertEquals(SameSite.LAX, cookie.getSameSite());
        assertEquals("tok", cookie.getValue());
    }

    @Test
    void extractClientIp_prefersForwardedForFirstEntry() {
        assertEquals("10.0.0.1", WhiteBoxTestSupport.invoke(controller, "extractClientIp", "10.0.0.1, 10.0.0.2", "8.8.8.8"));
    }

    @Test
    void extractClientIp_fallsBackToRealIp() {
        assertEquals("8.8.8.8", WhiteBoxTestSupport.invoke(controller, "extractClientIp", "  ", " 8.8.8.8 "));
    }

    @Test
    void extractClientIp_returnsNullWhenBothMissing() {
        assertNull(WhiteBoxTestSupport.invoke(controller, "extractClientIp", (Object) null, (Object) null));
    }
}
