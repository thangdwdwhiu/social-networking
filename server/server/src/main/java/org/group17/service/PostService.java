package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.dto.response.CommentActionResponse;
import org.group17.dto.response.FeedAuthorResponse;
import org.group17.dto.response.FeedCommentResponse;
import org.group17.dto.response.FeedLikeResponse;
import org.group17.dto.response.FeedPostResponse;
import org.group17.dto.response.PostLikeActionResponse;
import org.group17.entity.Comment;
import org.group17.entity.Like;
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

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@ApplicationScoped
public class PostService {

    private static final Logger LOG = Logger.getLogger(PostService.class);
    private static final String POST_IMAGE_URL_PREFIX = "/images/posts/";
    private static final Set<String> ALLOWED_POST_IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png");
    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("HH:mm");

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

    @ConfigProperty(name = "app.upload.posts-dir", defaultValue = "src/main/resources/META-INF/resources/images/posts")
    String postImagesDirectory;

    @Transactional
    public List<FeedPostResponse> getFeedPosts() {
        List<Post> posts = postRepository.listFeedPosts();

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
    public FeedPostResponse createPost(Long userId, String content, FileUpload image) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        User user = findUserOrThrowInvalidSession(authenticatedUserId);
        String normalizedContent = normalizePostContent(content);
        String imageUrl = storePostImage(image);

        Post post = Post.builder()
                .user(user)
                .content(normalizedContent)
                .imageUrl(imageUrl)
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
                    .type("newPost")
                    .targetId(post.getId())
                    .isRead(false)
                    .createdAt(OffsetDateTime.now())
                    .actor(FeedAuthorResponse.builder()
                            .id(user.getId())
                            .fullName(user.getFullName())
                            .avatarUrl(user.getAvatarUrl())
                            .build())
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

        boolean alreadyLiked = likeRepository
                .findByPostIdAndUserId(postId, authenticatedUserId)
                .isPresent();

        if (!alreadyLiked) {
            User user = userRepository.findByIdOptional(authenticatedUserId)
                    .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

            Like like = Like.builder()
                    .post(post)
                    .user(user)
                    .build();

            likeRepository.persist(like);
        }

        return PostLikeActionResponse.builder()
                .success(true)
                .action("liked")
                .build();
    }

    @Transactional
    public PostLikeActionResponse unlikePost(Long postId, Long userId) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        findPostOrThrow(postId);

        likeRepository.listByPostIdAndUserId(postId, authenticatedUserId)
                .forEach(likeRepository::delete);

        return PostLikeActionResponse.builder()
                .success(true)
                .action("unliked")
                .build();
    }

    @Transactional
    public FeedCommentResponse createComment(Long postId, Long userId, String content) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findPostOrThrow(postId);
        User user = findUserOrThrowInvalidSession(authenticatedUserId);

        Comment comment = Comment.builder()
                .post(post)
                .user(user)
                .content(content.trim())
                .build();

        commentRepository.persist(comment);
        commentRepository.flush();

        return mapToComment(comment);
    }

    @Transactional
    public CommentActionResponse deleteComment(Long postId, Long commentId, Long userId) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        findPostOrThrow(postId);

        Comment comment = commentRepository.findByIdAndPostId(commentId, postId)
                .orElseThrow(() -> new AppException(ErrorCode.COMMENT_NOT_FOUND));

        User commentAuthor = comment.getUser();
        if (commentAuthor == null || !authenticatedUserId.equals(commentAuthor.getId())) {
            throw new AppException(ErrorCode.COMMENT_DELETE_FORBIDDEN);
        }

        commentRepository.delete(comment);

        return CommentActionResponse.builder()
                .success(true)
                .action("deleted")
                .build();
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

    private String storePostImage(FileUpload image) {
        if (!hasPostImage(image)) {
            return null;
        }

        String safeFileName = sanitizeFileName(image.fileName());
        validatePostImageExtension(safeFileName);

        Path uploadDirectory = Paths.get(postImagesDirectory).toAbsolutePath().normalize();

        try {
            Files.createDirectories(uploadDirectory);
            Path targetPath = resolveUniquePostImagePath(uploadDirectory, safeFileName);
            Files.copy(image.filePath(), targetPath);

            return POST_IMAGE_URL_PREFIX + targetPath.getFileName();
        } catch (IOException exception) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Could not save post image");
        }
    }

    private boolean hasPostImage(FileUpload image) {
        return image != null
                && image.filePath() != null
                && image.fileName() != null
                && !image.fileName().isBlank()
                && image.size() > 0;
    }

    private Path resolveUniquePostImagePath(Path uploadDirectory, String safeFileName) {
        String timestamp = String.valueOf(Instant.now().getEpochSecond());
        String storedFileName = timestamp + "_" + safeFileName;
        Path targetPath = uploadDirectory.resolve(storedFileName).normalize();
        int suffix = 1;

        while (Files.exists(targetPath)) {
            storedFileName = timestamp + "_" + suffix + "_" + safeFileName;
            targetPath = uploadDirectory.resolve(storedFileName).normalize();
            suffix++;
        }

        if (!targetPath.startsWith(uploadDirectory)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Invalid post image file name");
        }

        return targetPath;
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
                .build();
    }

    private OffsetDateTime toUtcOffset(LocalDateTime value) {
        if (value == null) {
            return null;
        }

        return value.atOffset(ZoneOffset.UTC);
    }
}
