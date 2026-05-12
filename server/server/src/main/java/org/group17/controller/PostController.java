package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.group17.dto.response.FeedPostResponse;
import org.group17.service.PostService;

import java.util.List;

@Path("/api/v1/posts")
@Produces(MediaType.APPLICATION_JSON)
public class PostController {

    @Inject
    PostService postService;


    @GET
    public Response getFeedPosts() {
        List<FeedPostResponse> posts = postService.getFeedPosts();

        return Response.ok(posts).build();
    }
}
