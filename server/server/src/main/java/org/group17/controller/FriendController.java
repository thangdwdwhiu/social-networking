package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.FriendshipService;

@Path("/api/v1/friendships")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class FriendController {

    @Inject
    FriendshipService friendshipService;

    @Inject
    CurrentUser currentUser;

    @GET
    @Path("/suggestions")
    @Authenticated
    public Response getSuggestions() {
        return Response.ok(friendshipService.getSuggestions(currentUser.getUserId())).build();
    }

    @GET
    @Path("/requests")
    @Authenticated
    public Response getPendingRequests() {
        return Response.ok(friendshipService.getPendingRequests(currentUser.getUserId())).build();
    }

    @GET
    @Authenticated
    public Response getFriends() {
        return Response.ok(friendshipService.getFriends(currentUser.getUserId())).build();
    }

    @POST
    @Path("/{targetUserId}")
    @Authenticated
    public Response sendRequest(@PathParam("targetUserId") Long targetUserId) {
        return Response.ok(friendshipService.sendRequest(currentUser.getUserId(), targetUserId)).build();
    }

    @PUT
    @Path("/{requesterId}/accept")
    @Authenticated
    public Response acceptRequest(@PathParam("requesterId") Long requesterId) {
        return Response.ok(friendshipService.acceptRequest(currentUser.getUserId(), requesterId)).build();
    }

    @DELETE
    @Path("/{targetUserId}")
    @Authenticated
    public Response deleteFriendship(@PathParam("targetUserId") Long targetUserId) {
        return Response.ok(friendshipService.deleteFriendship(currentUser.getUserId(), targetUserId)).build();
    }

}
