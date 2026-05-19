package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.NewCookie;
import jakarta.ws.rs.core.NewCookie.SameSite;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.dto.request.GoogleLoginRequest;
import org.group17.dto.response.GoogleAuthResponse;
import org.group17.dto.response.SessionActionResponse;
import org.group17.dto.response.SessionResponse;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.GoogleAuthService;
import org.group17.service.UserService;

import java.util.List;
import java.util.Map;

@Path("/api/v1/auth")
@Produces(MediaType.APPLICATION_JSON)
public class AuthController {

    private static final String AUTH_COOKIE_NAME = "token";
    private static final String AUTH_COOKIE_PATH = "/";

    @Inject
    UserService userService;

    @Inject
    GoogleAuthService googleAuthService;

    @Inject
    CurrentUser currentUser;

    @ConfigProperty(name = "app.cookie.secure", defaultValue = "false")
    boolean cookieSecure;

    @GET
    @Path("/sessions")
    @Authenticated
    public Response getSessions() {
        List<SessionResponse> sessions = userService.getActiveSessions(
                currentUser.getUserId(),
                currentUser.getToken()
        );
        return Response.ok(sessions).build();
    }

    @DELETE
    @Path("/sessions/{sessionId}")
    @Authenticated
    public Response revokeSession(@PathParam("sessionId") Long sessionId) {
        SessionActionResponse response = userService.revokeSession(
                currentUser.getUserId(),
                sessionId,
                currentUser.getToken()
        );
        return Response.ok(response).build();
    }

    @POST
    @Path("/sessions/logout-all")
    @Authenticated
    public Response logoutAllSessions() {
        SessionActionResponse response = userService.logoutAllSessions(
                currentUser.getUserId(),
                currentUser.getToken()
        );
        return Response.ok(response).build();
    }

    @POST
    @Path("/google")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response googleLogin(
            @Valid GoogleLoginRequest request,
            @HeaderParam("User-Agent") String userAgent,
            @HeaderParam("X-Forwarded-For") String forwardedFor,
            @HeaderParam("X-Real-IP") String realIp
    ) {
        GoogleAuthResponse response = googleAuthService.authenticate(
                request.getIdToken(),
                userAgent,
                extractClientIp(forwardedFor, realIp)
        );

        return Response.ok(response)
                .cookie(buildAuthCookie(response.getToken()))
                .build();
    }

    @POST
    @Path("/verify-otp")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response verifyOtp(Map<String, String> body) {
        String email = body.get("email");
        String otp = body.get("otp");

        if (email == null || otp == null) {
            return Response.status(Response.Status.BAD_REQUEST)
                    .entity(Map.of("error", "Email và mã OTP không được để trống"))
                    .build();
        }

        userService.verifyOtp(email, otp);
        return Response.ok(Map.of("success", true, "message", "Xác thực tài khoản thành công")).build();
    }
    @POST
    @Path("/forgot-password")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response forgotPassword(Map<String, String> body) {
        String email = body.get("email");
        if (email == null || email.isBlank()) {
            return Response.status(Response.Status.BAD_REQUEST)
                    .entity(Map.of("error", "Vui lòng nhập địa chỉ email."))
                    .build();
        }
        userService.requestPasswordReset(email);
        return Response.ok(Map.of("success", true, "message", "Mã xác nhận đã được gửi đến email của bạn.")).build();
    }

    @POST
    @Path("/reset-password")
    @Consumes(MediaType.APPLICATION_JSON)
    public Response resetPassword(Map<String, String> body) {
        String email = body.get("email");
        String otp = body.get("otp");
        String newPassword = body.get("newPassword");

        if (email == null || otp == null || newPassword == null) {
            return Response.status(Response.Status.BAD_REQUEST)
                    .entity(Map.of("error", "Vui lòng điền đầy đủ thông tin."))
                    .build();
        }

        userService.resetPassword(email, otp, newPassword);
        return Response.ok(Map.of("success", true, "message", "Đổi mật khẩu thành công.")).build();
    }

    private NewCookie buildAuthCookie(String token) {
        SameSite sameSite = cookieSecure ? SameSite.NONE : SameSite.LAX;

        return new NewCookie.Builder(AUTH_COOKIE_NAME)
                .value(token)
                .path(AUTH_COOKIE_PATH)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(sameSite)
                .maxAge((int) (7 * 24 * 60 * 60))
                .build();
    }

    private String extractClientIp(String forwardedFor, String realIp) {
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            return forwardedFor.split(",")[0].trim();
        }

        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }

        return null;
    }
}