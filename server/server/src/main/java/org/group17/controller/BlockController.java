package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.PrivacyService;

import java.util.Map;

@Path("/api/v1/blocks")
@Authenticated
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class BlockController {

    @Inject
    CurrentUser currentUser;

    @Inject
    PrivacyService privacyService;

    @GET
    public Response getBlockedUsers() {
        return Response.ok(privacyService.getBlockedUsers(currentUser.getUserId())).build();
    }

    @POST
    @Path("/{userId}")
    public Response blockUser(@PathParam("userId") Long userId) {
        boolean success = privacyService.blockUser(currentUser.getUserId(), userId);
        return Response.ok(Map.of("success", success)).build();
    }

    @DELETE
    @Path("/{userId}")
    public Response unblockUser(@PathParam("userId") Long userId) {
        boolean success = privacyService.unblockUser(currentUser.getUserId(), userId);
        return Response.ok(Map.of("success", success)).build();
    }
}
