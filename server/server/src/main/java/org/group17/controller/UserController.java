package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.NewCookie;
import jakarta.ws.rs.core.Response;
import org.group17.dto.request.CreateUserRequest;
import org.group17.dto.request.LoginUserRequest;
import org.group17.dto.response.AuthResponse;
import org.group17.dto.response.FeedPostResponse;
import org.group17.dto.response.ProfileResponse;
import org.group17.dto.response.UserResponse;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.PostService;
import org.group17.service.UserService;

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
        return Response.ok(postService.getUserPosts(userId)).build();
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

    private NewCookie buildAuthCookie(String token) {

        return new NewCookie.Builder(AUTH_COOKIE_NAME)
                .value(token)
                .path(AUTH_COOKIE_PATH)
                .httpOnly(true)
                .secure(false) // localhost để false
                .sameSite(NewCookie.SameSite.LAX)
                .maxAge(userService.getSessionCookieMaxAge())
                .build();
    }

    private NewCookie expireAuthCookie() {

        return new NewCookie.Builder(AUTH_COOKIE_NAME)
                .value("")
                .path(AUTH_COOKIE_PATH)
                .httpOnly(true)
                .secure(false)
                .sameSite(NewCookie.SameSite.LAX)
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
