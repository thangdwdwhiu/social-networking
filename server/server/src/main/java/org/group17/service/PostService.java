package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.response.ActionMessageResponse;
import org.group17.dto.response.FeedAuthorResponse;
import org.group17.dto.response.FeedCommentResponse;
import org.group17.dto.response.FeedLikeResponse;
import org.group17.dto.response.FeedPostResponse;
import org.group17.dto.response.LikerResponse;
import org.group17.dto.response.PostLikeActionResponse;
import org.group17.dto.response.PostUpdateResponse;
import org.group17.entity.Comment;
import org.group17.entity.Like;
import org.group17.entity.PostReaction;
import org.group17.entity.Post;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.CommentRepository;
import org.group17.repository.LikeRepository;
import org.group17.repository.PostRepository;
import org.group17.repository.UserRepository;
import org.group17.dto.response.NotificationResponse;
import org.group17.service.NotificationService;
import org.group17.websocket.ConnectionRegistry;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.jboss.logging.Logger;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@ApplicationScoped
public class PostService {

    private static final Logger LOG = Logger.getLogger(PostService.class);
    private static final String POST_CLOUDINARY_FOLDER = "social-network/posts";
    private static final Set<String> ALLOWED_POST_IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png");
    private static final Set<String> ALLOWED_POST_VIDEO_EXTENSIONS = Set.of("mp4", "webm", "mov");
    private static final int MAX_VIDEO_SIZE_MB = 50;
    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("HH:mm");
    private static final double HN_GRAVITY = 1.8;
    private static final int TRENDING_LOOKBACK_DAYS = 7;
    private static final int TRENDING_MAX_RESULTS = 50;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Inject
    NotificationService notificationService;

    @Inject
    ObjectMapper objectMapper;

    @Inject
    PostRepository postRepository;

    @Inject
    CommentRepository commentRepository;

    @Inject
    LikeRepository likeRepository;

    @Inject
    UserRepository userRepository;

    @Inject
    CloudinaryService cloudinaryService;

    @Transactional
    public Map<String, Object> getFeedPosts(int page, int size) {
        List<Post> posts = postRepository.listFeedPosts(page, size);

        boolean hasMore = posts.size() > size;
        if (hasMore) {
            posts = posts.subList(0, size);
        }

        Map<Long, List<Comment>> commentsByPostId = commentRepository.listByPostsWithAuthor(posts).stream()
                .collect(Collectors.groupingBy(comment -> comment.getPost().getId()));

        Map<Long, List<Like>> likesByPostId = likeRepository.listByPostsWithUser(posts).stream()
                .collect(Collectors.groupingBy(like -> like.getPost().getId()));

        List<FeedPostResponse> postResponses = posts.stream()
                .map(post -> mapToFeedPost(
                        post,
                        likesByPostId.getOrDefault(post.getId(), List.of()),
                        commentsByPostId.getOrDefault(post.getId(), List.of())
                ))
                .toList();

        Map<String, Object> result = new HashMap<>();
        result.put("posts", postResponses);
        result.put("hasMore", hasMore);
        return result;
    }

    @Transactional
    public FeedPostResponse getPostById(Long postId) {
        Post post = findPostOrThrow(postId);
        List<Like> likes = likeRepository.listByPostsWithUser(List.of(post));
        List<Comment> comments = commentRepository.listByPostsWithAuthor(List.of(post));
        return mapToFeedPost(post, likes, comments);
    }

    @Transactional
    public List<FeedPostResponse> getTrendingPosts() {
        LocalDateTime since = LocalDateTime.now().minusDays(TRENDING_LOOKBACK_DAYS);
        List<Post> posts = postRepository.findPostsSince(since, TRENDING_MAX_RESULTS);

        if (posts.isEmpty()) return List.of();

        Map<Long, List<Comment>> commentsByPostId = commentRepository.listByPostsWithAuthor(posts).stream()
                .collect(Collectors.groupingBy(comment -> comment.getPost().getId()));

        Map<Long, List<Like>> likesByPostId = likeRepository.listByPostsWithUser(posts).stream()
                .collect(Collectors.groupingBy(like -> like.getPost().getId()));

        LocalDateTime now = LocalDateTime.now();

        return posts.stream()
                .map(post -> {
                    int likeCount = likesByPostId.getOrDefault(post.getId(), List.of()).size();
                    int commentCount = commentsByPostId.getOrDefault(post.getId(), List.of()).size();
                    double score = computeHnScore(likeCount, commentCount, post.getCreatedAt(), now);
                    FeedPostResponse response = mapToFeedPost(
                            post,
                            likesByPostId.getOrDefault(post.getId(), List.of()),
                            commentsByPostId.getOrDefault(post.getId(), List.of())
                    );
                    return Map.entry(post, Map.entry(score, response));
                })
                .sorted((a, b) -> Double.compare(b.getValue().getKey(), a.getValue().getKey()))
                .map(entry -> {
                    var pair = entry.getValue();
                    FeedPostResponse resp = pair.getValue();
                    return FeedPostResponse.builder()
                            .id(resp.getId())
                            .content(resp.getContent())
                            .imageUrl(resp.getImageUrl())
                            .videoUrl(resp.getVideoUrl())
                            .videoThumbnail(resp.getVideoThumbnail())
                            .videoDuration(resp.getVideoDuration())
                            .createdAt(resp.getCreatedAt())
                            .author(resp.getAuthor())
                            .likes(resp.getLikes())
                            .comments(resp.getComments())
                            .trendingScore(pair.getKey())
                            .build();
                })
                .toList();
    }

    @Transactional
    public FeedPostResponse createPost(Long userId, String content, FileUpload image, FileUpload video) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        User user = findUserOrThrowInvalidSession(authenticatedUserId);
        String normalizedContent = normalizePostContent(content);
        String imageUrl = storePostImage(authenticatedUserId, image);

        String videoUrl = null;
        String videoThumbnail = null;
        Double videoDuration = null;
        if (hasVideo(video)) {
            CloudinaryService.CloudinaryVideoResult result = storePostVideo(authenticatedUserId, video);
            videoUrl = result.url();
            videoThumbnail = result.thumbnailUrl();
            videoDuration = result.duration();
        }

        Post post = Post.builder()
                .user(user)
                .content(normalizedContent)
                .imageUrl(imageUrl)
                .videoUrl(videoUrl)
                .videoThumbnail(videoThumbnail)
                .videoDuration(videoDuration)
                .build();

        postRepository.persist(post);
        postRepository.flush();

        // Broadcast new post notification to online friends
        List<Long> friendIds = new ArrayList<>();
        friendIds.addAll(user.getSentFriendRequests().stream()
                .filter(f -> "accepted".equals(f.getStatus()))
                .map(f -> f.getAddressee().getId())
                .toList());
        friendIds.addAll(user.getReceivedFriendRequests().stream()
                .filter(f -> "accepted".equals(f.getStatus()))
                .map(f -> f.getRequester().getId())
                .toList());

        if (!friendIds.isEmpty()) {
            for (Long friendId : friendIds) {
                User friend = userRepository.findByIdOptional(friendId).orElse(null);
                if (friend != null) {
                    notificationService.createNotification("newPost", friend, user, post.getId());
                }
            }

            NotificationResponse event = NotificationResponse.builder()
                    .id(null)
                    .type("newPost")
                    .targetId(post.getId())
                    .isRead(false)
                    .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
                    .actor(FeedAuthorResponse.builder()
                            .id(user.getId())
                            .fullName(user.getFullName())
                            .avatarUrl(user.getAvatarUrl())
                            .isOnline(connectionRegistry.isUserOnline(user.getId()))
                            .build())
                    .content(null)
                    .build();
            try {
                String json = objectMapper.writeValueAsString(event);
                CompletableFuture.runAsync(() -> {
                    try {
                        connectionRegistry.broadcastToUsers(friendIds, json);
                    } catch (Exception ex) {
                        LOG.error("Failed to broadcast new post notification", ex);
                    }
                });
            } catch (Exception e) {
                LOG.error("Failed to serialize new post notification", e);
            }
        }

        return mapToFeedPost(post, List.of(), List.of());
    }

    @Transactional
    public List<FeedPostResponse> searchPosts(String keyword) {
        List<Post> posts = postRepository.searchByContent(keyword);
        Map<Long, List<Comment>> commentsByPostId = commentRepository.listByPostsWithAuthor(posts).stream()
                .collect(Collectors.groupingBy(comment -> comment.getPost().getId()));
        Map<Long, List<Like>> likesByPostId = likeRepository.listByPostsWithUser(posts).stream()
                .collect(Collectors.groupingBy(like -> like.getPost().getId()));
        return posts.stream()
                .map(post -> mapToFeedPost(post,
                        likesByPostId.getOrDefault(post.getId(), List.of()),
                        commentsByPostId.getOrDefault(post.getId(), List.of())))
                .toList();
    }

    @Transactional
    public List<FeedPostResponse> getUserPosts(Long userId) {
        List<Post> posts = postRepository.findByUserIdOrderByCreatedAtDesc(userId);

        Map<Long, List<Comment>> commentsByPostId = commentRepository.listByPostsWithAuthor(posts).stream()
                .collect(Collectors.groupingBy(comment -> comment.getPost().getId()));

        Map<Long, List<Like>> likesByPostId = likeRepository.listByPostsWithUser(posts).stream()
                .collect(Collectors.groupingBy(like -> like.getPost().getId()));

        return posts.stream()
                .map(post -> mapToFeedPost(
                        post,
                        likesByPostId.getOrDefault(post.getId(), List.of()),
                        commentsByPostId.getOrDefault(post.getId(), List.of())
                ))
                .toList();
    }

    @Transactional
    public PostLikeActionResponse likePost(Long postId, Long userId) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findPostOrThrow(postId);

        likeRepository.lockPost(post);
        boolean alreadyLiked = likeRepository
                .findByPostIdAndUserId(postId, authenticatedUserId)
                .isPresent();

        if (!alreadyLiked) {
            createReaction(post, authenticatedUserId, PostReaction.LIKE);
        }

        return PostLikeActionResponse.builder()
                .success(true)
                .action("liked")
                .build();
    }

    @Transactional
    public PostLikeActionResponse reactToPost(Long postId, Long userId, PostReaction reaction) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findPostOrThrow(postId);
        likeRepository.lockPost(post);
        likeRepository.findByPostIdAndUserId(postId, authenticatedUserId).ifPresentOrElse(
                like -> like.setReaction(reaction),
                () -> createReaction(post, authenticatedUserId, reaction)
        );

        return PostLikeActionResponse.builder()
                .success(true)
                .action("reacted")
                .reaction(reaction)
                .build();
    }

    private void createReaction(Post post, Long userId, PostReaction reaction) {
        User user = userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));
        likeRepository.persist(Like.builder().post(post).user(user).reaction(reaction).build());
        notifyPostOwner(post, user, "like", null);
    }

    @Transactional
    public PostLikeActionResponse unlikePost(Long postId, Long userId) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        likeRepository.lockPost(findPostOrThrow(postId));

        likeRepository.listByPostIdAndUserId(postId, authenticatedUserId)
                .forEach(likeRepository::delete);

        return PostLikeActionResponse.builder()
                .success(true)
                .action("unliked")
                .build();
    }

    @Transactional
    public Map<String, Object> getPostLikers(Long postId, int page, int size) {
        findPostOrThrow(postId);
        List<Like> likes = likeRepository.listLikersByPostId(postId, page, size);
        boolean hasMore = likes.size() > size;
        if (hasMore) likes = likes.subList(0, size);

        List<LikerResponse> likers = likes.stream().map(l -> {
            User u = l.getUser();
            return LikerResponse.builder()
                    .userId(u.getId())
                    .fullName(u.getFullName())
                    .avatarUrl(u.getAvatarUrl())
                    .reaction(l.getReaction())
                    .build();
        }).toList();

        Map<String, Object> result = new HashMap<>();
        result.put("likers", likers);
        result.put("hasMore", hasMore);
        return result;
    }

    @Transactional
    public PostUpdateResponse updatePostContent(Long postId, Long userId, String content) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findPostOrThrow(postId);
        requirePostOwner(post, authenticatedUserId);

        String normalizedContent = normalizePostContent(content);
        post.setContent(normalizedContent);
        postRepository.persist(post);

        return PostUpdateResponse.builder()
                .success(true)
                .id(post.getId())
                .content(post.getContent())
                .build();
    }

    @Transactional
    public ActionMessageResponse deletePost(Long postId, Long userId) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findPostOrThrow(postId);
        requirePostOwner(post, authenticatedUserId);

        if (post.getImageUrl() != null) {
            cloudinaryService.deleteAsset(post.getImageUrl());
        }
        if (post.getVideoUrl() != null) {
            cloudinaryService.deleteAsset(post.getVideoUrl());
        }

        likeRepository.lockPost(post);
        likeRepository.deleteByPostId(postId);
        commentRepository.deleteByPostId(postId);
        postRepository.delete(post);

        return ActionMessageResponse.builder()
                .success(true)
                .message("Đã xóa bài viết thành công")
                .build();
    }

    @Transactional
    public FeedCommentResponse createComment(Long postId, Long userId, String content) {
        return createComment(postId, userId, content, null);
    }

    @Transactional
    public FeedCommentResponse createComment(Long postId, Long userId, String content, FileUpload image) {
        if ((content == null || content.isBlank()) && !hasPostImage(image)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Comment content or image is required");
        }
        if (image != null && image.size() > 5 * 1024 * 1024L) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Comment image cannot exceed 5 MB");
        }
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findPostOrThrow(postId);
        User user = findUserOrThrowInvalidSession(authenticatedUserId);

        Comment comment = Comment.builder()
                .post(post)
                .user(user)
                .content(content == null ? "" : content.trim())
                .imageUrl(storePostImage(authenticatedUserId, image))
                .build();

        commentRepository.persist(comment);
        commentRepository.flush();

        notifyPostOwner(post, user, "comment", comment.getContent());

        return mapToComment(comment);
    }

    @Transactional
    public ActionMessageResponse deleteComment(Long postId, Long commentId, Long userId) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        findPostOrThrow(postId);

        Comment comment = commentRepository.findByIdAndPostId(commentId, postId)
                .orElseThrow(() -> new AppException(ErrorCode.COMMENT_NOT_FOUND));

        User commentAuthor = comment.getUser();
        if (commentAuthor == null || !authenticatedUserId.equals(commentAuthor.getId())) {
            throw new AppException(ErrorCode.COMMENT_DELETE_FORBIDDEN);
        }

        commentRepository.delete(comment);

        return ActionMessageResponse.builder()
                .success(true)
                .message("\u0110\u00e3 x\u00f3a b\u00ecnh lu\u1eadn th\u00e0nh c\u00f4ng")
                .build();
    }

    private double computeHnScore(int likeCount, int commentCount, LocalDateTime createdAt, LocalDateTime now) {
        long ageInHours = java.time.Duration.between(createdAt, now).toHours();
        double numerator = likeCount + (commentCount * 3.0);
        double denominator = Math.pow(ageInHours + 2, HN_GRAVITY);
        return denominator > 0 ? numerator / denominator : 0.0;
    }

    private Long requireAuthenticatedUserId(Long userId) {
        if (userId == null) {
            throw new AppException(ErrorCode.INVALID_SESSION);
        }

        return userId;
    }

    private String normalizePostContent(String content) {
        if (content == null || content.isBlank()) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Post content is required");
        }

        return content.trim();
    }

    private void requirePostOwner(Post post, Long userId) {
        User postOwner = post.getUser();
        if (postOwner == null || !userId.equals(postOwner.getId())) {
            throw new AppException(ErrorCode.POST_MODIFY_FORBIDDEN);
        }
    }

    private String storePostImage(Long userId, FileUpload image) {
        if (!hasPostImage(image)) {
            return null;
        }

        String safeFileName = sanitizeFileName(image.fileName());
        validatePostImageExtension(safeFileName);

        return cloudinaryService.uploadImage(
                image,
                POST_CLOUDINARY_FOLDER,
                "post-" + userId + "-" + UUID.randomUUID(),
                safeFileName
        );
    }

    private boolean hasPostImage(FileUpload image) {
        return image != null
                && image.filePath() != null
                && image.fileName() != null
                && !image.fileName().isBlank()
                && image.size() > 0;
    }

    private CloudinaryService.CloudinaryVideoResult storePostVideo(Long userId, FileUpload video) {
        String safeFileName = sanitizeFileName(video.fileName());
        validatePostVideoExtension(safeFileName);

        if (video.size() > MAX_VIDEO_SIZE_MB * 1024 * 1024L) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    "Video cannot exceed " + MAX_VIDEO_SIZE_MB + "MB");
        }

        return cloudinaryService.uploadVideo(
                video,
                POST_CLOUDINARY_FOLDER,
                "post-video-" + userId + "-" + UUID.randomUUID(),
                safeFileName
        );
    }

    private boolean hasVideo(FileUpload video) {
        return video != null
                && video.filePath() != null
                && video.fileName() != null
                && !video.fileName().isBlank()
                && video.size() > 0;
    }

    private void validatePostVideoExtension(String fileName) {
        String extension = extensionOf(fileName);
        if (!ALLOWED_POST_VIDEO_EXTENSIONS.contains(extension)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Video phải có dạng .mp4, .webm hoặc .mov");
        }
    }

    private void notifyPostOwner(Post post, User actor, String type, String content) {
        User postOwner = post.getUser();
        if (postOwner == null
                || postOwner.getId() == null
                || actor == null
                || actor.getId() == null
                || postOwner.getId().equals(actor.getId())) {
            return;
        }

        var notification = notificationService.createNotification(type, postOwner, actor, post.getId());

        NotificationResponse event = NotificationResponse.builder()
                .id(notification.getId())
                .type(type)
                .targetId(post.getId())
                .isRead(false)
                .createdAt(OffsetDateTime.now(ZoneOffset.UTC))
                .actor(mapToAuthor(actor))
                .content(content)
                .build();

        try {
            String json = objectMapper.writeValueAsString(event);
            Long ownerId = postOwner.getId();
            CompletableFuture.runAsync(() -> connectionRegistry.sendToUser(ownerId, json));
        } catch (Exception exception) {
            LOG.error("Failed to broadcast " + type + " notification", exception);
        }
    }

    private String sanitizeFileName(String fileName) {
        String normalizedFileName = fileName.replace('\\', '/');
        int separatorIndex = normalizedFileName.lastIndexOf('/');
        if (separatorIndex >= 0) {
            normalizedFileName = normalizedFileName.substring(separatorIndex + 1);
        }

        String safeFileName = normalizedFileName.replaceAll("[^A-Za-z0-9._-]", "_");
        while (safeFileName.startsWith(".")) {
            safeFileName = safeFileName.substring(1);
        }

        return safeFileName.isBlank() ? "image" : safeFileName;
    }

    private void validatePostImageExtension(String fileName) {
        String extension = extensionOf(fileName);
        if (!ALLOWED_POST_IMAGE_EXTENSIONS.contains(extension)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "ảnh phải có dạng .jpg, .jpeg, or .png file");
        }
    }

    private String extensionOf(String fileName) {
        int dotIndex = fileName.lastIndexOf('.');
        if (dotIndex < 0 || dotIndex == fileName.length() - 1) {
            return "";
        }

        return fileName.substring(dotIndex + 1).toLowerCase(Locale.ROOT);
    }

    private User findUserOrThrowInvalidSession(Long userId) {
        return userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));
    }

    private Post findPostOrThrow(Long postId) {
        return postRepository.findByIdOptional(postId)
                .orElseThrow(() -> new AppException(ErrorCode.POST_NOT_FOUND));
    }

    private FeedPostResponse mapToFeedPost(Post post, List<Like> likes, List<Comment> comments) {
        return FeedPostResponse.builder()
                .id(post.getId())
                .content(post.getContent())
                .imageUrl(post.getImageUrl())
                .videoUrl(post.getVideoUrl())
                .videoThumbnail(post.getVideoThumbnail())
                .videoDuration(post.getVideoDuration())
                .createdAt(toUtcOffset(post.getCreatedAt()))
                .author(mapToAuthor(post.getUser()))
                .likes(likes.stream()
                        .map(this::mapToLike)
                        .toList())
                .comments(comments.stream()
                        .map(this::mapToComment)
                        .toList())
                .build();
    }

    private FeedCommentResponse mapToComment(Comment comment) {
        return FeedCommentResponse.builder()
                .imageUrl(comment.getImageUrl())
                .id(comment.getId())
                .content(comment.getContent())
                .createdAt(toUtcOffset(comment.getCreatedAt()))
                .author(mapToAuthor(comment.getUser()))
                .build();
    }

    private FeedLikeResponse mapToLike(Like like) {
        User user = like.getUser();

        return FeedLikeResponse.builder()
                .userId(user == null ? null : user.getId())
                .reaction(like.getReaction())
                .build();
    }

    private FeedAuthorResponse mapToAuthor(User user) {
        if (user == null) {
            return null;
        }

        return FeedAuthorResponse.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .avatarUrl(user.getAvatarUrl())
                .isOnline(connectionRegistry.isUserOnline(user.getId()))
                .build();
    }

    private OffsetDateTime toUtcOffset(LocalDateTime value) {
        if (value == null) {
            return null;
        }

        return value.atOffset(ZoneOffset.UTC);
    }
}
