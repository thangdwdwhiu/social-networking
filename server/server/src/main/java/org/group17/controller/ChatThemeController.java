package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.group17.dto.request.ChatThemeRequest;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.ChatThemeService;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.util.Map;

@Path("/api/v1/chat-theme")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChatThemeController {

    @Inject
    ChatThemeService chatThemeService;

    @Inject
    CurrentUser currentUser;

    @GET
    @Path("/{groupId}")
    @Authenticated
    public Response getTheme(@PathParam("groupId") Long groupId) {
        return Response.ok(chatThemeService.getTheme(groupId, currentUser.getUserId())).build();
    }

    @PUT
    @Path("/{groupId}")
    @Authenticated
    public Response setColorTheme(@PathParam("groupId") Long groupId, ChatThemeRequest request) {
        if (request == null || request.getValue() == null || request.getValue().isBlank()) {
            return Response.status(Response.Status.BAD_REQUEST)
                    .entity(Map.of("error", "value is required"))
                    .build();
        }
        return Response.ok(chatThemeService.setColorTheme(groupId, currentUser.getUserId(), request.getValue())).build();
    }

    @PUT
    @Path("/{groupId}/image")
    @Authenticated
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    public Response setImageTheme(@PathParam("groupId") Long groupId, @RestForm("image") FileUpload image) {
        if (image == null) {
            return Response.status(Response.Status.BAD_REQUEST)
                    .entity(Map.of("error", "image is required"))
                    .build();
        }
        return Response.ok(chatThemeService.setImageTheme(groupId, currentUser.getUserId(), image)).build();
    }

    @DELETE
    @Path("/{groupId}")
    @Authenticated
    public Response deleteTheme(@PathParam("groupId") Long groupId) {
        chatThemeService.deleteTheme(groupId, currentUser.getUserId());
        return Response.ok(Map.of("success", true)).build();
    }
}
