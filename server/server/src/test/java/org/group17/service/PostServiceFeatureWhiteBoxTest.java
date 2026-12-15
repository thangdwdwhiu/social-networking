package org.group17.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.group17.entity.*;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.*;
import org.group17.testutil.WhiteBoxTestSupport;
import org.group17.websocket.ConnectionRegistry;
import org.jboss.resteasy.reactive.multipart.FileUpload;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostServiceFeatureWhiteBoxTest {

    @Mock PostRepository postRepository;
    @Mock UserRepository userRepository;
    @Mock LikeRepository likeRepository;
    @Mock CommentRepository commentRepository;
    @Mock FriendshipRepository friendshipRepository;
    @Mock CloudinaryService cloudinaryService;
    @Mock NotificationService notificationService;
    @Mock ConnectionRegistry connectionRegistry;
    @Mock ObjectMapper objectMapper;
    @InjectMocks PostService service;

    private User user(long id) {
        return User.builder()
                .id(id)
                .fullName("User " + id)
                .sentFriendRequests(new ArrayList<>())
                .receivedFriendRequests(new ArrayList<>())
                .build();
    }

    private Post post(long id, long ownerId, PostVisibility visibility) {
        return Post.builder()
                .id(id)
                .user(User.builder().id(ownerId).fullName("Owner " + ownerId).build())
                .content("old")
                .visibility(visibility)
                .build();
    }

    private void stubInteractionsEmpty() {
        when(likeRepository.listByPostsWithUser(anyList())).thenReturn(List.of());
        when(commentRepository.listByPostsWithAuthor(anyList())).thenReturn(List.of());
    }

    @Test
    void textOnlyPostIsAllowedWithoutMedia() {
        User owner = user(1L);
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(owner));

        var response = service.createPost(1L, "  Xin chao  ", List.of(), "PUBLIC", List.of());

        assertEquals("Xin chao", response.getContent());
        assertEquals(PostVisibility.PUBLIC, response.getVisibility());
        assertTrue(response.getMedia().isEmpty());
        verify(postRepository).persist(any(Post.class));
        verifyNoInteractions(cloudinaryService);
    }

    @Test
    void blankPostWithoutMediaIsRejected() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L)));

        AppException error = assertThrows(AppException.class,
                () -> service.createPost(1L, "   ", List.of(), "PUBLIC", List.of()));

        assertEquals(ErrorCode.VALIDATION_ERROR, error.getErrorCode());
        verify(postRepository, never()).persist(any(Post.class));
    }

    @Test
    void imageOnlyPostAllowsNullContent() {
        User owner = user(1L);
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(owner));
        FileUpload image = WhiteBoxTestSupport.mockFileUpload("a.png", 1024);
        when(cloudinaryService.uploadImage(eq(image), eq("social-network/posts"),
                startsWith("post-1-"), eq("a.png"))).thenReturn("https://cdn.test/a.png");

        var response = service.createPost(1L, null, List.of(image), "PUBLIC", List.of());

        assertNull(response.getContent());
        assertEquals(1, response.getMedia().size());
        assertEquals(PostMediaType.IMAGE, response.getMedia().get(0).getType());
        assertEquals("https://cdn.test/a.png", response.getMedia().get(0).getUrl());
        assertEquals("https://cdn.test/a.png", response.getImageUrl());
        verify(postRepository).persist(any(Post.class));
    }

    @Test
    void multipleMixedMediaKeepOrderAndMetadata() {
        User owner = user(1L);
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(owner));
        FileUpload image1 = WhiteBoxTestSupport.mockFileUpload("1.png", 100);
        FileUpload video = WhiteBoxTestSupport.mockFileUpload("clip.mp4", 1000);
        FileUpload image2 = WhiteBoxTestSupport.mockFileUpload("2.jpg", 200);
        when(cloudinaryService.uploadImage(eq(image1), anyString(), anyString(), eq("1.png")))
                .thenReturn("img-1");
        when(cloudinaryService.uploadImage(eq(image2), anyString(), anyString(), eq("2.jpg")))
                .thenReturn("img-2");
        when(cloudinaryService.uploadVideo(eq(video), anyString(), anyString(), eq("clip.mp4")))
                .thenReturn(new CloudinaryService.CloudinaryVideoResult("vid-1", "thumb-1", 12.5));

        var response = service.createPost(1L, "hello", List.of(image1, video, image2), "PUBLIC", List.of());

        assertEquals(3, response.getMedia().size());
        assertEquals(PostMediaType.IMAGE, response.getMedia().get(0).getType());
        assertEquals(PostMediaType.VIDEO, response.getMedia().get(1).getType());
        assertEquals(PostMediaType.IMAGE, response.getMedia().get(2).getType());
        assertEquals("img-1", response.getMedia().get(0).getUrl());
        assertEquals("vid-1", response.getMedia().get(1).getUrl());
        assertEquals("thumb-1", response.getMedia().get(1).getThumbnailUrl());
        assertEquals(12.5, response.getMedia().get(1).getDuration());
        assertEquals(0, response.getMedia().get(0).getPosition());
        assertEquals(2, response.getMedia().get(2).getPosition());
        assertEquals("img-1", response.getImageUrl());
        assertEquals("vid-1", response.getVideoUrl());
        verify(cloudinaryService, times(2)).uploadImage(any(), anyString(), anyString(), anyString());
        verify(cloudinaryService).uploadVideo(any(), anyString(), anyString(), anyString());
    }

    @Test
    void tooManyMediaItemsAreRejected() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L)));
        List<FileUpload> files = new ArrayList<>();
        for (int i = 0; i < 11; i++) {
            files.add(WhiteBoxTestSupport.mockFileUpload("p" + i + ".png", 100));
        }

        AppException error = assertThrows(AppException.class,
                () -> service.createPost(1L, "x", files, "PUBLIC", List.of()));

        assertEquals(ErrorCode.VALIDATION_ERROR, error.getErrorCode());
        verify(postRepository, never()).persist(any(Post.class));
        verifyNoInteractions(cloudinaryService);
    }

    @Test
    void invalidMediaExtensionIsRejected() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L)));
        FileUpload gif = WhiteBoxTestSupport.mockFileUpload("photo.gif", 100);

        AppException error = assertThrows(AppException.class,
                () -> service.createPost(1L, null, List.of(gif), "PUBLIC", List.of()));

        assertEquals(ErrorCode.VALIDATION_ERROR, error.getErrorCode());
        verify(postRepository, never()).persist(any(Post.class));
    }

    @Test
    void invalidVisibilityIsRejected() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L)));

        AppException error = assertThrows(AppException.class,
                () -> service.createPost(1L, "x", List.of(), "SECRET", List.of()));

        assertEquals(ErrorCode.VALIDATION_ERROR, error.getErrorCode());
    }

    @Test
    void customVisibilityRequiresAtLeastOneOtherAudience() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L)));

        assertEquals(ErrorCode.VALIDATION_ERROR, assertThrows(AppException.class,
                () -> service.createPost(1L, "x", List.of(), "CUSTOM", List.of())).getErrorCode());
        assertEquals(ErrorCode.VALIDATION_ERROR, assertThrows(AppException.class,
                () -> service.createPost(1L, "x", List.of(), "CUSTOM", List.of(1L))).getErrorCode());
        verify(postRepository, never()).persist(any(Post.class));
    }

    @Test
    void customVisibilityNotifiesOnlySelectedAudience() throws Exception {
        User owner = user(1L);
        User selected = user(2L);
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(owner));
        when(userRepository.findByIdOptional(2L)).thenReturn(Optional.of(selected));
        when(objectMapper.writeValueAsString(any())).thenReturn("{}");

        var response = service.createPost(1L, "x", List.of(), "CUSTOM", List.of(2L));

        assertEquals(PostVisibility.CUSTOM, response.getVisibility());
        verify(notificationService).createNotification(eq("newPost"), eq(selected), eq(owner), any());
        verifyNoMoreInteractions(notificationService);
    }

    @Test
    void privateVisibilityDoesNotNotifyAnyone() {
        User owner = user(1L);
        owner.getSentFriendRequests().add(Friendship.builder()
                .requester(owner)
                .addressee(User.builder().id(2L).build())
                .status("accepted")
                .build());
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(owner));

        var response = service.createPost(1L, "x", List.of(), "PRIVATE", List.of());

        assertEquals(PostVisibility.PRIVATE, response.getVisibility());
        verifyNoInteractions(notificationService);
    }

    @Test
    void friendsVisibilityNotifiesAcceptedFriends() throws Exception {
        User owner = user(1L);
        User friend = user(2L);
        owner.getSentFriendRequests().add(Friendship.builder()
                .requester(owner)
                .addressee(friend)
                .status("accepted")
                .build());
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(owner));
        when(userRepository.findByIdOptional(2L)).thenReturn(Optional.of(friend));
        when(objectMapper.writeValueAsString(any())).thenReturn("{}");

        service.createPost(1L, "x", List.of(), "FRIENDS", List.of());

        verify(notificationService).createNotification(eq("newPost"), eq(friend), eq(owner), any());
    }

    @Test
    void updateWithMediaAllowsEmptyContent() {
        Post existing = post(10L, 1L, PostVisibility.PUBLIC);
        existing.setMedia(List.of(PostMedia.builder()
                .type(PostMediaType.IMAGE).url("https://cdn.test/x.png").position(0).build()));
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(existing));

        var result = service.updatePostContent(10L, 1L, "   ");

        assertTrue(result.isSuccess());
        assertNull(existing.getContent());
        verify(postRepository).persist(existing);
    }

    @Test
    void deletePostDeletesAllMediaAssetsOnlyOnce() {
        Post existing = post(10L, 1L, PostVisibility.PUBLIC);
        existing.setImageUrl("img-1");
        existing.setMedia(List.of(
                PostMedia.builder().type(PostMediaType.IMAGE).url("img-1").position(0).build(),
                PostMedia.builder().type(PostMediaType.IMAGE).url("img-2").position(1).build(),
                PostMedia.builder().type(PostMediaType.VIDEO).url("vid-1").position(2).build()
        ));
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(existing));

        assertTrue(service.deletePost(10L, 1L).isSuccess());

        verify(cloudinaryService, times(1)).deleteAsset("img-1");
        verify(cloudinaryService).deleteAsset("img-2");
        verify(cloudinaryService).deleteAsset("vid-1");
        verifyNoMoreInteractions(cloudinaryService);
    }

    @Test
    void privatePostIsHiddenFromOtherUsersForAllInteractions() {
        Post privatePost = post(10L, 1L, PostVisibility.PRIVATE);
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(privatePost));

        assertEquals(ErrorCode.POST_NOT_FOUND, assertThrows(AppException.class,
                () -> service.getPostById(10L, 2L)).getErrorCode());
        assertEquals(ErrorCode.POST_NOT_FOUND, assertThrows(AppException.class,
                () -> service.likePost(10L, 2L)).getErrorCode());
        assertEquals(ErrorCode.POST_NOT_FOUND, assertThrows(AppException.class,
                () -> service.reactToPost(10L, 2L, PostReaction.LOVE)).getErrorCode());
        assertEquals(ErrorCode.POST_NOT_FOUND, assertThrows(AppException.class,
                () -> service.unlikePost(10L, 2L)).getErrorCode());
        assertEquals(ErrorCode.POST_NOT_FOUND, assertThrows(AppException.class,
                () -> service.createComment(10L, 2L, "hi")).getErrorCode());
        assertEquals(ErrorCode.POST_NOT_FOUND, assertThrows(AppException.class,
                () -> service.getPostLikers(10L, 2L, 1, 10)).getErrorCode());

        verify(likeRepository, never()).lockPost(any());
        verify(commentRepository, never()).persist(any(Comment.class));
    }

    @Test
    void friendsPostIsOnlyVisibleToAcceptedFriends() {
        Post friendsPost = post(10L, 1L, PostVisibility.FRIENDS);
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(friendsPost));
        when(friendshipRepository.findAnyBetween(2L, 1L)).thenReturn(Optional.of(
                Friendship.builder().status("accepted").build()));
        when(friendshipRepository.findAnyBetween(3L, 1L)).thenReturn(Optional.of(
                Friendship.builder().status("pending").build()));
        when(likeRepository.listByPostsWithUser(anyList())).thenReturn(List.of());
        when(commentRepository.listByPostsWithAuthor(anyList())).thenReturn(List.of());

        var visible = service.getPostById(10L, 2L);
        assertEquals(10L, visible.getId());

        assertEquals(ErrorCode.POST_NOT_FOUND, assertThrows(AppException.class,
                () -> service.getPostById(10L, 3L)).getErrorCode());
    }

    @Test
    void customPostIsOnlyVisibleToOwnerAndSelectedAudience() {
        Post customPost = post(10L, 1L, PostVisibility.CUSTOM);
        customPost.setAudiences(List.of(new PostAudience(customPost, User.builder().id(2L).build())));
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(customPost));
        when(likeRepository.listByPostsWithUser(anyList())).thenReturn(List.of());
        when(commentRepository.listByPostsWithAuthor(anyList())).thenReturn(List.of());

        assertEquals(10L, service.getPostById(10L, 2L).getId());
        assertEquals(10L, service.getPostById(10L, 1L).getId());
        assertEquals(ErrorCode.POST_NOT_FOUND, assertThrows(AppException.class,
                () -> service.getPostById(10L, 3L)).getErrorCode());
    }

    @Test
    void feedQueriesUseViewerIdForVisibilityFiltering() {
        Post visiblePost = post(10L, 1L, PostVisibility.PUBLIC);
        when(postRepository.listFeedPosts(2L, 1, 10)).thenReturn(List.of(visiblePost));
        stubInteractionsEmpty();

        var feed = service.getFeedPosts(2L, 1, 10);

        assertEquals(1, ((List<?>) feed.get("posts")).size());
        verify(postRepository).listFeedPosts(2L, 1, 10);

        when(postRepository.searchByContent("hello", 2L)).thenReturn(List.of(visiblePost));
        assertEquals(1, service.searchPosts("hello", 2L).size());
        verify(postRepository).searchByContent("hello", 2L);

        when(postRepository.findByUserIdOrderByCreatedAtDesc(1L, 2L)).thenReturn(List.of(visiblePost));
        assertEquals(1, service.getUserPosts(1L, 2L).size());
        verify(postRepository).findByUserIdOrderByCreatedAtDesc(1L, 2L);
    }

    @Test
    void createPostNormalizesAndDeduplicatesHashtags() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L)));

        var response = service.createPost(
                1L, "hello", List.of(), "PUBLIC", List.of(),
                "#Hello, #hello, Xin_chào, bad!tag"
        );

        assertEquals(List.of("hello", "xin_chào", "badtag"), response.getHashtags());
        verify(postRepository).persist(any(Post.class));
    }

    @Test
    void updatePostChangesVisibilityHashtagsAndMedia() {
        User owner = user(1L);
        User audience = user(2L);
        Post existing = post(10L, 1L, PostVisibility.PUBLIC);
        existing.setMedia(new ArrayList<>(List.of(
                PostMedia.builder().id(5L).type(PostMediaType.IMAGE).url("old-keep").position(0).build(),
                PostMedia.builder().id(6L).type(PostMediaType.IMAGE).url("old-remove").position(1).build()
        )));
        existing.setAudiences(new ArrayList<>());
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(existing));
        when(userRepository.findByIdOptional(2L)).thenReturn(Optional.of(audience));
        FileUpload newImage = WhiteBoxTestSupport.mockFileUpload("new.png", 100);
        when(cloudinaryService.uploadImage(eq(newImage), anyString(), anyString(), eq("new.png")))
                .thenReturn("new-url");
        stubInteractionsEmpty();

        var response = service.updatePost(
                10L, 1L, "  noi dung moi  ", List.of(newImage),
                "CUSTOM", List.of(2L), " #Java, Spring Boot ", "5"
        );

        assertEquals("noi dung moi", response.getContent());
        assertEquals(PostVisibility.CUSTOM, response.getVisibility());
        assertEquals(List.of("java", "spring", "boot"), response.getHashtags());
        assertEquals(List.of(2L), response.getAudienceUserIds());
        assertEquals(2, response.getMedia().size());
        assertEquals("old-keep", response.getMedia().get(0).getUrl());
        assertEquals("new-url", response.getMedia().get(1).getUrl());
        verify(cloudinaryService).deleteAsset("old-remove");
        verify(cloudinaryService, never()).deleteAsset("old-keep");
        verify(postRepository).persist(existing);
    }

    @Test
    void updatePostRejectsEmptyTextAndNoMedia() {
        Post existing = post(10L, 1L, PostVisibility.PUBLIC);
        existing.setMedia(new ArrayList<>());
        existing.setAudiences(new ArrayList<>());
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(existing));

        AppException error = assertThrows(AppException.class, () -> service.updatePost(
                10L, 1L, "   ", List.of(), "PUBLIC", List.of(), "", ""
        ));

        assertEquals(ErrorCode.VALIDATION_ERROR, error.getErrorCode());
    }

    @Test
    void updatePostRejectsCustomVisibilityWithoutAudience() {
        Post existing = post(10L, 1L, PostVisibility.PUBLIC);
        existing.setMedia(new ArrayList<>());
        existing.setAudiences(new ArrayList<>());
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(existing));

        AppException error = assertThrows(AppException.class, () -> service.updatePost(
                10L, 1L, "text", List.of(), "CUSTOM", List.of(), "", ""
        ));

        assertEquals(ErrorCode.VALIDATION_ERROR, error.getErrorCode());
    }

    @Test
    void adminPostQueryFiltersByKeywordAndVisibilityWithPagination() {
        Post visiblePost = post(10L, 1L, PostVisibility.FRIENDS);
        when(postRepository.findAdminPosts("hello", PostVisibility.FRIENDS, 1, 10))
                .thenReturn(List.of(visiblePost));
        when(postRepository.countAdminPosts("hello", PostVisibility.FRIENDS)).thenReturn(25L);
        stubInteractionsEmpty();

        var result = service.getAdminFeedPosts("hello", "FRIENDS", 1, 10, 99L);

        assertEquals(25L, result.get("total"));
        assertEquals(3, result.get("totalPages"));
        assertEquals(Boolean.FALSE, result.get("hasMore"));
        assertEquals(1, ((List<?>) result.get("posts")).size());
        verify(postRepository).findAdminPosts("hello", PostVisibility.FRIENDS, 1, 10);
        verify(postRepository).countAdminPosts("hello", PostVisibility.FRIENDS);
    }

    @Test
    void updatePostKeepsLegacyMediaWhenLegacyTokenProvided() {
        Post existing = post(10L, 1L, PostVisibility.PUBLIC);
        existing.setImageUrl("old-legacy-image");
        existing.setMedia(new ArrayList<>());
        existing.setAudiences(new ArrayList<>());
        when(postRepository.findByIdOptional(10L)).thenReturn(Optional.of(existing));
        stubInteractionsEmpty();

        var response = service.updatePost(
                10L, 1L, "text", List.of(), "PUBLIC", List.of(), "tag1", "legacy"
        );

        assertEquals(1, response.getMedia().size());
        assertEquals("old-legacy-image", response.getMedia().get(0).getUrl());
        assertEquals(List.of("tag1"), response.getHashtags());
        verify(cloudinaryService, never()).deleteAsset(anyString());
    }
}
