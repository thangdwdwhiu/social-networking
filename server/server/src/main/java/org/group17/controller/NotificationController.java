package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.NotificationService;

import java.util.List;
import java.util.Map;

@Path("/api/v1/notifications")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class NotificationController {

    @Inject
    NotificationService notificationService;

    @Inject
    CurrentUser currentUser;

    @GET
    @Authenticated
    public Response getNotifications() {
        return Response.ok(notificationService.getNotifications(currentUser.getUserId())).build();
    }

    @PUT
    @Path("/{id}/read")
    @Authenticated
    public Response markAsRead(@PathParam("id") Long id) {
        boolean success = notificationService.markAsRead(id, currentUser.getUserId());
        return Response.ok(Map.of("success", success)).build();
    }

    @DELETE
    @Path("/{id}")
    @Authenticated
    public Response deleteNotification(@PathParam("id") Long id) {
        boolean success = notificationService.deleteNotification(id, currentUser.getUserId());
        return Response.ok(Map.of("success", success)).build();
    }

    @PUT
    @Path("/read-all")
    @Authenticated
    public Response markAllAsRead() {
        int count = notificationService.markAllAsRead(currentUser.getUserId());
        return Response.ok(Map.of("success", true, "updated", count)).build();
    }

}
