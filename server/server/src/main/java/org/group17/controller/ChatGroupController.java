package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PATCH;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.util.Map;
import org.group17.dto.request.AddGroupMembersRequest;
import org.group17.dto.request.CreateChatGroupRequest;
import org.group17.dto.request.UpdateChatGroupNameRequest;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.dto.response.GroupMessageResponse;
import org.group17.service.ChatGroupService;
import org.group17.service.EverLinkAiService;
import org.jboss.resteasy.reactive.RestForm;
import org.jboss.resteasy.reactive.multipart.FileUpload;

@Path("/api/v1/chat-groups")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class ChatGroupController {

    @Inject
    ChatGroupService chatGroupService;

    @Inject
    CurrentUser currentUser;

    @Inject
    EverLinkAiService everLinkAiService;

    @GET
    @Authenticated
    public Response getChatGroups() {
        return Response.ok(chatGroupService.getChatGroups(currentUser.getUserId())).build();
    }

    @GET
    @Path("/{groupId}/messages")
    @Authenticated
    public Response getMessages(
            @PathParam("groupId") Long groupId,
            @jakarta.ws.rs.QueryParam("page") @jakarta.ws.rs.DefaultValue("1") int page,
            @jakarta.ws.rs.QueryParam("size") @jakarta.ws.rs.DefaultValue("30") int size
    ) {
        return Response.ok(chatGroupService.getMessages(groupId, currentUser.getUserId(), page, size)).build();
    }

    @POST
    @Path("/{groupId}/messages")
    @Authenticated
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    public Response sendMessage(
            @PathParam("groupId") Long groupId,
            @RestForm("content") String content,
            @RestForm("image") FileUpload image
    ) {
        Long userId = currentUser.getUserId();
        GroupMessageResponse response = chatGroupService.sendMessage(groupId, userId, content, image);
        if (everLinkAiService != null && everLinkAiService.isAiConversation(groupId)) {
            everLinkAiService.triggerReplyAsync(groupId, userId, content, response.getImageUrl() != null);
        }
        return Response.ok(response).build();
    }

    @POST
    @Authenticated
    public Response createGroup(CreateChatGroupRequest request) {
        return Response.ok(chatGroupService.createGroup(request, currentUser.getUserId())).build();
    }

    @PATCH
    @Path("/{groupId}/name")
    @Authenticated
    public Response updateGroupName(@PathParam("groupId") Long groupId, UpdateChatGroupNameRequest request) {
        return Response.ok(chatGroupService.updateGroupName(groupId, currentUser.getUserId(), request)).build();
    }

    @GET
    @Path("/{groupId}/members")
    @Authenticated
    public Response getGroupMembers(@PathParam("groupId") Long groupId) {
        return Response.ok(chatGroupService.getGroupMembers(groupId, currentUser.getUserId())).build();
    }

    @POST
    @Path("/{groupId}/members")
    @Authenticated
    public Response addMembers(@PathParam("groupId") Long groupId, AddGroupMembersRequest request) {
        return Response.ok(chatGroupService.addMembers(groupId, currentUser.getUserId(), request.getMemberIds())).build();
    }

    @POST
    @Path("/{groupId}/read")
    @Authenticated
    public Response markAsRead(@PathParam("groupId") Long groupId) {
        chatGroupService.markAsRead(groupId, currentUser.getUserId());
        return Response.ok(Map.of("success", true)).build();
    }

    @DELETE
    @Path("/{groupId}")
    @Authenticated
    public Response deleteGroup(@PathParam("groupId") Long groupId) {
        return Response.ok(chatGroupService.deleteGroup(groupId, currentUser.getUserId())).build();
    }

    @POST @Path("/{groupId}/admin/{userId}") @Authenticated
    public Response transferAdmin(@PathParam("groupId") Long groupId,@PathParam("userId") Long userId) {
        chatGroupService.transferAdmin(groupId,currentUser.getUserId(),userId);
        return Response.ok(Map.of("success",true)).build();
    }

    @POST
    @Path("/{groupId}/pin")
    @Authenticated
    public Response togglePin(@PathParam("groupId") Long groupId) {
        return Response.ok(chatGroupService.togglePin(groupId, currentUser.getUserId())).build();
    }

}
