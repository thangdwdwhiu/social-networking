package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.PostService;

@Path("/api/v1/posts")
@Produces(MediaType.APPLICATION_JSON)
public class PostLikeController {

    @Inject
    PostService postService;

    @Inject
    CurrentUser currentUser;

    @GET
    @Path("/{postId}/likes")
    @Authenticated
    public Response getPostLikers(
            @PathParam("postId") Long postId,
            @QueryParam("page") @DefaultValue("1") int page,
            @QueryParam("size") @DefaultValue("20") int size
    ) {
        return Response.ok(postService.getPostLikers(postId, page, size)).build();
    }

    @POST
    @Path("/{postId}/like")
    @Authenticated
    public Response likePost(@PathParam("postId") Long postId) {
        return Response.ok(postService.likePost(postId, currentUser.getUserId())).build();
    }

    @POST
    @Path("/{postId}/unlike")
    @Authenticated
    public Response unlikePost(@PathParam("postId") Long postId) {
        return Response.ok(postService.unlikePost(postId, currentUser.getUserId())).build();
    }
}
