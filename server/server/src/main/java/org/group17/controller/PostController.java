package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.BeanParam;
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
import org.group17.dto.request.CreateCommentRequest;
import org.group17.dto.request.CreatePostRequest;
import org.group17.dto.request.UpdatePostRequest;
import org.group17.dto.response.FeedPostResponse;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.PostService;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.util.ArrayList;
import java.util.List;

@Path("/api/v1/posts")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class PostController {

    @Inject
    PostService postService;

    @Inject
    CurrentUser currentUser;

    @GET
    @Authenticated
    public Response getFeedPosts(
            @jakarta.ws.rs.QueryParam("sort") String sort,
            @jakarta.ws.rs.QueryParam("page") @jakarta.ws.rs.DefaultValue("1") int page,
            @jakarta.ws.rs.QueryParam("size") @jakarta.ws.rs.DefaultValue("10") int size
    ) {
        if ("trending".equalsIgnoreCase(sort)) {
            return Response.ok(postService.getTrendingPosts(currentUser.getUserId())).build();
        }
        return Response.ok(postService.getFeedPosts(currentUser.getUserId(), page, size)).build();
    }

    @GET
    @Path("/{postId}")
    @Authenticated
    public Response getPostById(@PathParam("postId") Long postId) {
        return Response.ok(postService.getPostById(postId, currentUser.getUserId())).build();
    }

    @POST
    @Authenticated
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    public Response createPost(@Valid @BeanParam CreatePostRequest request) {
        List<FileUpload> media = new ArrayList<>();
        if (request.getMedia() != null) {
            media.addAll(request.getMedia());
        }
        if (request.getImage() != null) {
            media.add(request.getImage());
        }
        if (request.getVideo() != null) {
            media.add(request.getVideo());
        }

        FeedPostResponse post = postService.createPost(
                currentUser.getUserId(),
                request.getContent(),
                media,
                request.getVisibility(),
                parseAudienceIds(request.getAudienceIds()),
                request.getHashtags()
        );

        return Response.ok(post).build();
    }

    private List<Long> parseAudienceIds(String rawAudienceIds) {
        if (rawAudienceIds == null || rawAudienceIds.isBlank()) {
            return List.of();
        }
        List<Long> result = new ArrayList<>();
        for (String part : rawAudienceIds.split(",")) {
            String value = part.trim();
            if (value.isEmpty()) continue;
            try {
                result.add(Long.parseLong(value));
            } catch (NumberFormatException exception) {
                throw new AppException(ErrorCode.VALIDATION_ERROR, "Danh sách người xem không hợp lệ");
            }
        }
        return result;
    }

    @PATCH
    @Path("/{postId}")
    @Authenticated
    public Response updatePost(
            @PathParam("postId") Long postId,
            @Valid UpdatePostRequest request
    ) {
        return Response.ok(postService.updatePostContent(postId, currentUser.getUserId(), request.getContent())).build();
    }

    @PATCH
    @Path("/{postId}")
    @Authenticated
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    public Response updatePostFull(
            @PathParam("postId") Long postId,
            @org.jboss.resteasy.reactive.RestForm("content") String content,
            @org.jboss.resteasy.reactive.RestForm("media") List<FileUpload> media,
            @org.jboss.resteasy.reactive.RestForm("visibility") String visibility,
            @org.jboss.resteasy.reactive.RestForm("audienceIds") String audienceIds,
            @org.jboss.resteasy.reactive.RestForm("hashtags") String hashtags,
            @org.jboss.resteasy.reactive.RestForm("keptMediaIds") String keptMediaIds,
            @org.jboss.resteasy.reactive.RestForm("mediaUpdated") String mediaUpdated
    ) {
        String effectiveKeptMediaIds = keptMediaIds;
        if ("true".equalsIgnoreCase(mediaUpdated) && effectiveKeptMediaIds == null) {
            effectiveKeptMediaIds = "";
        }
        FeedPostResponse updated = postService.updatePost(
                postId,
                currentUser.getUserId(),
                content,
                media == null ? List.of() : media,
                visibility,
                parseAudienceIds(audienceIds),
                hashtags,
                effectiveKeptMediaIds
        );
        return Response.ok(updated).build();
    }

    @DELETE
    @Path("/{postId}")
    @Authenticated
    public Response deletePost(@PathParam("postId") Long postId) {
        return Response.ok(postService.deletePost(postId, currentUser.getUserId())).build();
    }

    @POST
    @Path("/{postId}/comments")
    @Authenticated
    public Response createComment(
            @PathParam("postId") Long postId,
            @Valid CreateCommentRequest request
    ) {
        return Response.ok(postService.createComment(postId, currentUser.getUserId(), request.getContent())).build();
    }

    @POST
    @Path("/{postId}/comments")
    @Authenticated
    @Consumes(MediaType.MULTIPART_FORM_DATA)
    public Response createImageComment(@PathParam("postId") Long postId,
            @org.jboss.resteasy.reactive.RestForm("content") String content,
            @org.jboss.resteasy.reactive.RestForm("image") org.jboss.resteasy.reactive.multipart.FileUpload image) {
        return Response.ok(postService.createComment(postId, currentUser.getUserId(), content, image)).build();
    }

    @DELETE
    @Path("/{postId}/comments/{commentId}")
    @Authenticated
    public Response deleteComment(
            @PathParam("postId") Long postId,
            @PathParam("commentId") Long commentId
    ) {
        return Response.ok(postService.deleteComment(postId, commentId, currentUser.getUserId())).build();
    }
}
