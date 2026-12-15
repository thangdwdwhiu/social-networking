package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.NewCookie;
import jakarta.ws.rs.core.NewCookie.SameSite;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.dto.request.ChangePasswordRequest;
import org.group17.dto.request.CreateUserRequest;
import org.group17.dto.request.LoginUserRequest;
import org.group17.dto.request.UpdateBioRequest;
import org.group17.dto.request.UpdateNameRequest;
import org.group17.dto.request.UpdatePrivacyRequest;
import org.group17.dto.response.AuthResponse;
import org.group17.dto.response.AvatarUpdateResponse;
import org.group17.dto.response.BioUpdateResponse;
import org.group17.dto.response.FeedPostResponse;
import org.group17.dto.response.NameUpdateResponse;
import org.group17.dto.response.UserFriendResponse;
import org.group17.dto.response.PasswordChangeResponse;
import org.group17.dto.response.ProfileResponse;
import org.group17.dto.response.UserResponse;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.FriendshipService;
import org.group17.service.PostService;
import org.group17.service.PrivacyService;
import org.group17.service.UserService;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.util.List;

@Path("/api/v1/users")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class UserController {

    private static final String AUTH_COOKIE_NAME = "token";
    private static final String AUTH_COOKIE_PATH = "/";

    @Inject
    UserService userService;

    @Inject
    CurrentUser currentUser;

    @Inject
    PostService postService;

    @Inject
    FriendshipService friendshipService;

    @Inject
    PrivacyService privacyService;

    @ConfigProperty(name = "app.cookie.secure", defaultValue = "false")
    boolean cookieSecure;

    @GET
    @Path("/{userId}")
    @Authenticated
    public Response getProfile(@PathParam("userId") Long userId) {
        return Response.ok(userService.getProfile(currentUser.getUserId(), userId)).build();
    }

    @GET
    @Path("/{userId}/posts")
    @Authenticated
    public Response getUserPosts(@PathParam("userId") Long userId) {
        return Response.ok(postService.getUserPosts(userId, currentUser.getUserId())).build();
    }

    @GET
    @Path("/{userId}/friends")
    @Authenticated
    public Response getUserFriends(@PathParam("userId") Long userId) {
        if (privacyService.isBlockedEitherDirection(currentUser.getUserId(), userId)) {
            throw new org.group17.exception.AppException(org.group17.exception.ErrorCode.PROFILE_UNAVAILABLE);
        }
        List<UserFriendResponse> friends = friendshipService.getUserFriends(userId);
        return Response.ok(friends).build();
    }

    @GET
    @Authenticated
    public Response getUser() {

        List<UserResponse> users = userService.getAllUsers();

        return Response.ok(users).build();
    }

    @POST
    @Path("/register")
    public Response register(@Valid CreateUserRequest request) {

        UserResponse response = userService.register(request);

        return Response
                .status(Response.Status.CREATED)
                .entity(response)
                .build();
    }

    @POST
    @Path("/login")
    public Response login(
            @Valid LoginUserRequest request,
            @HeaderParam("User-Agent") String userAgent,
            @HeaderParam("X-Forwarded-For") String forwardedFor,
            @HeaderParam("X-Real-IP") String realIp
    ) {

        AuthResponse response = userService.login(
                request,
                userAgent,
                extractClientIp(forwardedFor, realIp)
        );

        return Response.ok(response)
                .cookie(buildAuthCookie(response.getToken()))
                .build();
    }

    @POST
    @Path("/logout")
    @Authenticated
    public Response logout() {

        userService.logout(currentUser.getToken());

        return Response.ok()
                .cookie(expireAuthCookie())
                .build();
    }

    @PUT
    @Path("/me/avatar")
    @Authenticated
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    public Response updateAvatar(@RestForm("image") FileUpload image) {
        AvatarUpdateResponse response = userService.updateAvatar(currentUser.getUserId(), image);
        return Response.ok(response).build();
    }

    @PUT
    @Path("/me/name")
    @Authenticated
    public Response updateName(UpdateNameRequest request) {
        NameUpdateResponse response = userService.updateName(currentUser.getUserId(), request.getFullName());
        return Response.ok(response).build();
    }

    @PUT
    @Path("/me/bio")
    @Authenticated
    public Response updateBio(UpdateBioRequest request) {
        BioUpdateResponse response = userService.updateBio(currentUser.getUserId(), request.getBio());
        return Response.ok(response).build();
    }

    @PUT
    @Path("/me/password")
    @Authenticated
    public Response changePassword(ChangePasswordRequest request) {
        PasswordChangeResponse response = userService.changePassword(
                currentUser.getUserId(),
                request.getOldPassword(),
                request.getNewPassword()
        );
        return Response.ok(response).build();
    }

    @GET
    @Path("/me/privacy")
    @Authenticated
    public Response getPrivacySettings() {
        return Response.ok(privacyService.getSettings(currentUser.getUserId())).build();
    }

    @PUT
    @Path("/me/privacy")
    @Authenticated
    public Response updatePrivacySettings(UpdatePrivacyRequest request) {
        return Response.ok(privacyService.updateSettings(currentUser.getUserId(), request)).build();
    }

    private NewCookie buildAuthCookie(String token) {
        SameSite sameSite = cookieSecure ? SameSite.NONE : SameSite.LAX;

        return new NewCookie.Builder(AUTH_COOKIE_NAME)
                .value(token)
                .path(AUTH_COOKIE_PATH)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(sameSite)
                .maxAge(userService.getSessionCookieMaxAge())
                .build();
    }

    private NewCookie expireAuthCookie() {
        SameSite sameSite = cookieSecure ? SameSite.NONE : SameSite.LAX;

        return new NewCookie.Builder(AUTH_COOKIE_NAME)
                .value("")
                .path(AUTH_COOKIE_PATH)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(sameSite)
                .maxAge(0)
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
