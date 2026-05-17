package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.group17.dto.response.SessionActionResponse;
import org.group17.dto.response.SessionResponse;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.UserService;

import java.util.List;

@Path("/api/v1/auth")
@Produces(MediaType.APPLICATION_JSON)
public class AuthController {

    @Inject
    UserService userService;

    @Inject
    CurrentUser currentUser;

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
}
