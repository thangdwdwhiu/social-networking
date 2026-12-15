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
import org.group17.dto.response.NotificationResponse;
import org.group17.dto.response.PostLikeActionResponse;
import org.group17.dto.response.PostMediaResponse;
import org.group17.dto.response.PostUpdateResponse;
import org.group17.entity.Comment;
import org.group17.entity.Like;
import org.group17.entity.Post;
import org.group17.entity.PostAudience;
import org.group17.entity.PostMedia;
import org.group17.entity.PostMediaType;
import org.group17.entity.PostReaction;
import org.group17.entity.PostVisibility;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.CommentRepository;
import org.group17.repository.FriendshipRepository;
import org.group17.repository.LikeRepository;
import org.group17.repository.PostRepository;
import org.group17.repository.UserRepository;
import org.group17.websocket.ConnectionRegistry;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.jboss.logging.Logger;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.stream.Collectors;

@ApplicationScoped
public class PostService {

    private static final Logger LOG = Logger.getLogger(PostService.class);
    private static final String POST_CLOUDINARY_FOLDER = "social-network/posts";
    private static final Set<String> ALLOWED_POST_IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png");
    private static final Set<String> ALLOWED_POST_VIDEO_EXTENSIONS = Set.of("mp4", "webm", "mov");
    private static final int MAX_VIDEO_SIZE_MB = 50;
    private static final int MAX_POST_MEDIA = 10;
    private static final int MAX_HASHTAG_COUNT = 10;
    private static final int MAX_HASHTAG_LENGTH = 50;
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
    FriendshipRepository friendshipRepository;

    @Inject
    CloudinaryService cloudinaryService;

    @Inject
    PrivacyService privacyService;

    @Transactional
    public Map<String, Object> getFeedPosts(int page, int size) {
        List<Post> posts = postRepository.listFeedPosts(page, size);
        return buildFeedPage(posts, size, null);
    }

    @Transactional
    public Map<String, Object> getAdminFeedPosts(String keyword, String visibilityValue,
                                                 int page, int size, Long viewerId) {
        int safePage = Math.max(1, page);
        int safeSize = Math.min(Math.max(1, size), 50);
        PostVisibility visibility = null;
        if (visibilityValue != null && !visibilityValue.isBlank()) {
            visibility = parseVisibility(visibilityValue);
        }
        List<Post> posts = postRepository.findAdminPosts(keyword, visibility, safePage, safeSize);
        boolean hasMore = posts.size() > safeSize;
        if (hasMore) {
            posts = posts.subList(0, safeSize);
        }
        long total = postRepository.countAdminPosts(keyword, visibility);
        List<FeedPostResponse> responses = mapPostsWithInteractions(posts, viewerId);

        Map<String, Object> result = new HashMap<>();
        result.put("posts", responses);
        result.put("hasMore", hasMore);
        result.put("total", total);
        result.put("page", safePage);
        result.put("size", safeSize);
        result.put("totalPages", (int) Math.max(1, Math.ceil((double) total / safeSize)));
        return result;
    }

    @Transactional
    public Map<String, Object> getFeedPosts(Long viewerId, int page, int size) {
        List<Post> posts = postRepository.listFeedPosts(viewerId, page, size);
        return buildFeedPage(posts, size, viewerId);
    }

    private Map<String, Object> buildFeedPage(List<Post> posts, int size, Long viewerId) {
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
                        commentsByPostId.getOrDefault(post.getId(), List.of()),
                        viewerId
                ))
                .toList();

        Map<String, Object> result = new HashMap<>();
        result.put("posts", postResponses);
        result.put("hasMore", hasMore);
        return result;
    }

    @Transactional
    public FeedPostResponse getPostById(Long postId, Long viewerId) {
        Post post = findAccessiblePostOrThrow(postId, viewerId);
        List<Like> likes = likeRepository.listByPostsWithUser(List.of(post));
        List<Comment> comments = commentRepository.listByPostsWithAuthor(List.of(post));
        return mapToFeedPost(post, likes, comments, viewerId);
    }

    @Transactional
    public List<FeedPostResponse> getTrendingPosts() {
        return getTrendingPosts(null);
    }

    @Transactional
    public List<FeedPostResponse> getTrendingPosts(Long viewerId) {
        LocalDateTime since = LocalDateTime.now().minusDays(TRENDING_LOOKBACK_DAYS);
        List<Post> posts = viewerId == null
                ? postRepository.findPostsSince(since, TRENDING_MAX_RESULTS)
                : postRepository.findPostsSince(since, TRENDING_MAX_RESULTS, viewerId);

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
                            commentsByPostId.getOrDefault(post.getId(), List.of()),
                            viewerId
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
                            .visibility(resp.getVisibility())
                            .media(resp.getMedia())
                            .hashtags(resp.getHashtags())
                            .audienceUserIds(resp.getAudienceUserIds())
                            .createdAt(resp.getCreatedAt())
                            .author(resp.getAuthor())
                            .likes(resp.getLikes())
                            .comments(resp.getComments())
                            .trendingScore(pair.getKey())
                            .build();
                })
                .toList();
    }

    /**
     * Giu tuong thich voi client cu: mot anh va/hoac mot video, cong khai.
     */
    @Transactional
    public FeedPostResponse createPost(Long userId, String content, FileUpload image, FileUpload video) {
        List<FileUpload> media = new ArrayList<>();
        if (hasPostImage(image)) media.add(image);
        if (hasVideo(video)) media.add(video);
        return createPost(userId, content, media, PostVisibility.PUBLIC.name(), List.of());
    }

    @Transactional
    public FeedPostResponse createPost(Long userId, String content, List<FileUpload> mediaFiles,
                                       String visibilityValue, List<Long> audienceIds) {
        return createPost(userId, content, mediaFiles, visibilityValue, audienceIds, null);
    }

    @Transactional
    public FeedPostResponse createPost(Long userId, String content, List<FileUpload> mediaFiles,
                                       String visibilityValue, List<Long> audienceIds, String hashtagsRaw) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        User user = findUserOrThrowInvalidSession(authenticatedUserId);

        String normalizedContent = normalizeOptionalPostContent(content);
        List<FileUpload> validMedia = normalizeMediaFiles(mediaFiles);
        if (normalizedContent == null && validMedia.isEmpty()) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    "Bài viết phải có nội dung, ảnh hoặc video");
        }
        if (validMedia.size() > MAX_POST_MEDIA) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    "Mỗi bài viết chỉ được đăng tối đa " + MAX_POST_MEDIA + " ảnh/video");
        }

        PostVisibility visibility = parseVisibility(visibilityValue);
        List<PostAudience> audiences = resolveAudiences(visibility, audienceIds, authenticatedUserId);

        List<PostMedia> mediaList = new ArrayList<>();
        String firstImageUrl = null;
        String firstVideoUrl = null;
        String firstVideoThumbnail = null;
        Double firstVideoDuration = null;
        int position = 0;
        for (FileUpload file : validMedia) {
            String safeFileName = sanitizeFileName(file.fileName());
            String extension = extensionOf(safeFileName);
            if (ALLOWED_POST_VIDEO_EXTENSIONS.contains(extension)) {
                CloudinaryService.CloudinaryVideoResult result = storePostVideo(authenticatedUserId, file);
                mediaList.add(PostMedia.builder()
                        .type(PostMediaType.VIDEO)
                        .url(result.url())
                        .thumbnailUrl(result.thumbnailUrl())
                        .duration(result.duration())
                        .position(position++)
                        .build());
                if (firstVideoUrl == null) {
                    firstVideoUrl = result.url();
                    firstVideoThumbnail = result.thumbnailUrl();
                    firstVideoDuration = result.duration();
                }
            } else {
                String imageUrl = storePostImage(authenticatedUserId, file);
                mediaList.add(PostMedia.builder()
                        .type(PostMediaType.IMAGE)
                        .url(imageUrl)
                        .position(position++)
                        .build());
                if (firstImageUrl == null) {
                    firstImageUrl = imageUrl;
                }
            }
        }

        Post post = Post.builder()
                .user(user)
                .content(normalizedContent)
                .imageUrl(firstImageUrl)
                .videoUrl(firstVideoUrl)
                .videoThumbnail(firstVideoThumbnail)
                .videoDuration(firstVideoDuration)
                .visibility(visibility)
                .hashtags(joinHashtags(parseHashtags(hashtagsRaw)))
                .build();

        if (!mediaList.isEmpty()) {
            for (PostMedia media : mediaList) {
                media.setPost(post);
            }
            post.setMedia(mediaList);
        } else {
            post.setMedia(new ArrayList<>());
        }
        if (!audiences.isEmpty()) {
            for (PostAudience audience : audiences) {
                audience.setPost(post);
            }
            post.setAudiences(audiences);
        } else {
            post.setAudiences(new ArrayList<>());
        }

        postRepository.persist(post);
        postRepository.flush();

        // Thong bao bai moi chi gui cho nhung nguoi duoc phep xem.
        List<Long> recipientIds = resolveNewPostRecipients(user, visibility, audiences, authenticatedUserId);
        if (!recipientIds.isEmpty()) {
            for (Long friendId : recipientIds) {
                User friend = userRepository.findByIdOptional(friendId).orElse(null);
                if (friend == null) continue;
                var notification = notificationService.createNotification("newPost", friend, user, post.getId());
                NotificationResponse event = NotificationResponse.builder()
                        .id(notification != null ? notification.getId() : null)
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
                            connectionRegistry.sendToUser(friendId, json);
                        } catch (Exception ex) {
                            LOG.error("Failed to broadcast new post notification", ex);
                        }
                    });
                } catch (Exception e) {
                    LOG.error("Failed to serialize new post notification", e);
                }
            }
        }

        return mapToFeedPost(post, List.of(), List.of(), authenticatedUserId);
    }

    @Transactional
    public List<FeedPostResponse> searchPosts(String keyword, Long viewerId) {
        List<Post> posts = postRepository.searchByContent(keyword, viewerId);
        return mapPostsWithInteractions(posts, viewerId);
    }

    private List<FeedPostResponse> mapPostsWithInteractions(List<Post> posts, Long viewerId) {
        Map<Long, List<Comment>> commentsByPostId = commentRepository.listByPostsWithAuthor(posts).stream()
                .collect(Collectors.groupingBy(comment -> comment.getPost().getId()));

        Map<Long, List<Like>> likesByPostId = likeRepository.listByPostsWithUser(posts).stream()
                .collect(Collectors.groupingBy(like -> like.getPost().getId()));

        return posts.stream()
                .map(post -> mapToFeedPost(post,
                        likesByPostId.getOrDefault(post.getId(), List.of()),
                        commentsByPostId.getOrDefault(post.getId(), List.of()),
                        viewerId))
                .toList();
    }

    @Transactional
    public List<FeedPostResponse> getUserPosts(Long userId, Long viewerId) {
        List<Post> posts = postRepository.findByUserIdOrderByCreatedAtDesc(userId, viewerId);
        return mapPostsWithInteractions(posts, viewerId);
    }

    @Transactional
    public PostLikeActionResponse likePost(Long postId, Long userId) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findAccessiblePostOrThrow(postId, authenticatedUserId);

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
        Post post = findAccessiblePostOrThrow(postId, authenticatedUserId);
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
        Post post = findAccessiblePostOrThrow(postId, authenticatedUserId);
        likeRepository.lockPost(post);

        likeRepository.listByPostIdAndUserId(postId, authenticatedUserId)
                .forEach(likeRepository::delete);

        return PostLikeActionResponse.builder()
                .success(true)
                .action("unliked")
                .build();
    }

    @Transactional
    public Map<String, Object> getPostLikers(Long postId, int page, int size) {
        return getPostLikers(postId, null, page, size);
    }

    @Transactional
    public Map<String, Object> getPostLikers(Long postId, Long viewerId, int page, int size) {
        findAccessiblePostOrThrow(postId, viewerId);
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

        boolean hasExistingMedia = (post.getMedia() != null && !post.getMedia().isEmpty())
                || post.getImageUrl() != null
                || post.getVideoUrl() != null;
        String normalizedContent;
        if (content == null || content.isBlank()) {
            if (!hasExistingMedia) {
                throw new AppException(ErrorCode.VALIDATION_ERROR, "Post content is required");
            }
            normalizedContent = null;
        } else {
            normalizedContent = content.trim();
        }
        post.setContent(normalizedContent);
        postRepository.persist(post);

        return PostUpdateResponse.builder()
                .success(true)
                .id(post.getId())
                .content(post.getContent())
                .build();
    }

    /**
     * Sua day du bai viet: noi dung, quyen rieng tu, hashtag, media giu lai va media moi.
     */
    @Transactional
    public FeedPostResponse updatePost(Long postId, Long userId, String content,
                                       List<FileUpload> newMediaFiles, String visibilityValue,
                                       List<Long> audienceIds, String hashtagsRaw, String keptMediaIdsRaw) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findPostOrThrow(postId);
        requirePostOwner(post, authenticatedUserId);

        PostVisibility visibility = (visibilityValue == null || visibilityValue.isBlank())
                ? (post.getVisibility() == null ? PostVisibility.PUBLIC : post.getVisibility())
                : parseVisibility(visibilityValue);
        List<PostAudience> audiences = resolveAudiences(visibility, audienceIds, authenticatedUserId);
        if (post.getAudiences() != null) {
            post.getAudiences().clear();
            for (PostAudience audience : audiences) {
                audience.setPost(post);
                post.getAudiences().add(audience);
            }
        } else if (!audiences.isEmpty()) {
            for (PostAudience audience : audiences) {
                audience.setPost(post);
            }
            post.setAudiences(new ArrayList<>(audiences));
        }
        post.setVisibility(visibility);

        List<PostMedia> mediaList = post.getMedia();
        if (mediaList == null) {
            mediaList = new ArrayList<>();
            post.setMedia(mediaList);
        }
        boolean legacyMediaPresent = mediaList.isEmpty()
                && (post.getImageUrl() != null || post.getVideoUrl() != null);
        if (legacyMediaPresent) {
            int legacyPosition = 0;
            if (post.getImageUrl() != null) {
                mediaList.add(PostMedia.builder()
                        .post(post)
                        .type(PostMediaType.IMAGE)
                        .url(post.getImageUrl())
                        .position(legacyPosition++)
                        .build());
            }
            if (post.getVideoUrl() != null) {
                mediaList.add(PostMedia.builder()
                        .post(post)
                        .type(PostMediaType.VIDEO)
                        .url(post.getVideoUrl())
                        .thumbnailUrl(post.getVideoThumbnail())
                        .duration(post.getVideoDuration())
                        .position(legacyPosition)
                        .build());
            }
        }

        Set<Long> keptIds = new HashSet<>();
        boolean keepLegacy = false;
        if (keptMediaIdsRaw != null) {
            String normalized = keptMediaIdsRaw.trim();
            if (!normalized.isEmpty()) {
                for (String token : normalized.split(",")) {
                    String value = token.trim();
                    if (value.isEmpty()) continue;
                    if ("legacy".equalsIgnoreCase(value)) {
                        keepLegacy = true;
                    } else {
                        try {
                            keptIds.add(Long.parseLong(value));
                        } catch (NumberFormatException ignored) {
                            // Bo qua token khong hop le
                        }
                    }
                }
            }
        } else {
            for (PostMedia media : mediaList) {
                if (media.getId() != null) keptIds.add(media.getId());
            }
            keepLegacy = true;
        }

        List<FileUpload> validNewMedia = normalizeMediaFiles(newMediaFiles);
        for (FileUpload file : validNewMedia) {
            validateNewMediaFile(file);
        }

        int keptExistingCount = 0;
        for (PostMedia media : mediaList) {
            boolean keep;
            if (media.getId() != null) {
                keep = keptIds.contains(media.getId());
            } else if (legacyMediaPresent) {
                keep = keepLegacy;
            } else {
                keep = false;
            }
            if (keep) keptExistingCount++;
        }
        if (keptExistingCount + validNewMedia.size() > MAX_POST_MEDIA) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    "Mỗi bài viết chỉ được đăng tối đa " + MAX_POST_MEDIA + " ảnh/video");
        }
        boolean hasTextContent = content != null && !content.isBlank();
        if (!hasTextContent && keptExistingCount + validNewMedia.size() == 0) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    "Bài viết phải có nội dung, ảnh hoặc video");
        }

        if (keptMediaIdsRaw != null) {
            Iterator<PostMedia> iterator = mediaList.iterator();
            while (iterator.hasNext()) {
                PostMedia media = iterator.next();
                boolean keep;
                if (media.getId() != null) {
                    keep = keptIds.contains(media.getId());
                } else if (legacyMediaPresent) {
                    keep = keepLegacy;
                } else {
                    keep = false;
                }
                if (!keep) {
                    if (media.getUrl() != null) {
                        cloudinaryService.deleteAsset(media.getUrl());
                    }
                    iterator.remove();
                }
            }
        }

        for (FileUpload file : validNewMedia) {
            String safeFileName = sanitizeFileName(file.fileName());
            String extension = extensionOf(safeFileName);
            if (ALLOWED_POST_VIDEO_EXTENSIONS.contains(extension)) {
                CloudinaryService.CloudinaryVideoResult result = storePostVideo(authenticatedUserId, file);
                mediaList.add(PostMedia.builder()
                        .post(post)
                        .type(PostMediaType.VIDEO)
                        .url(result.url())
                        .thumbnailUrl(result.thumbnailUrl())
                        .duration(result.duration())
                        .position(mediaList.size())
                        .build());
            } else {
                String imageUrl = storePostImage(authenticatedUserId, file);
                mediaList.add(PostMedia.builder()
                        .post(post)
                        .type(PostMediaType.IMAGE)
                        .url(imageUrl)
                        .position(mediaList.size())
                        .build());
            }
        }

        String firstImageUrl = null;
        String firstVideoUrl = null;
        String firstVideoThumbnail = null;
        Double firstVideoDuration = null;
        int position = 0;
        for (PostMedia media : mediaList) {
            media.setPosition(position++);
            if (media.getType() == PostMediaType.IMAGE && firstImageUrl == null) {
                firstImageUrl = media.getUrl();
            } else if (media.getType() == PostMediaType.VIDEO && firstVideoUrl == null) {
                firstVideoUrl = media.getUrl();
                firstVideoThumbnail = media.getThumbnailUrl();
                firstVideoDuration = media.getDuration();
            }
        }
        post.setImageUrl(firstImageUrl);
        post.setVideoUrl(firstVideoUrl);
        post.setVideoThumbnail(firstVideoThumbnail);
        post.setVideoDuration(firstVideoDuration);

        String normalizedContent;
        if (content == null || content.isBlank()) {
            if (mediaList.isEmpty()) {
                throw new AppException(ErrorCode.VALIDATION_ERROR,
                        "Bài viết phải có nội dung, ảnh hoặc video");
            }
            normalizedContent = null;
        } else {
            normalizedContent = content.trim();
        }
        post.setContent(normalizedContent);
        post.setHashtags(joinHashtags(parseHashtags(hashtagsRaw)));

        postRepository.persist(post);
        postRepository.flush();

        List<Like> likes = likeRepository.listByPostsWithUser(List.of(post));
        List<Comment> comments = commentRepository.listByPostsWithAuthor(List.of(post));
        return mapToFeedPost(post, likes, comments, authenticatedUserId);
    }

    @Transactional
    public ActionMessageResponse deletePost(Long postId, Long userId) {
        Long authenticatedUserId = requireAuthenticatedUserId(userId);
        Post post = findPostOrThrow(postId);
        requirePostOwner(post, authenticatedUserId);

        Set<String> assetUrls = new LinkedHashSet<>();
        if (post.getMedia() != null) {
            for (PostMedia media : post.getMedia()) {
                if (media != null && media.getUrl() != null && !media.getUrl().isBlank()) {
                    assetUrls.add(media.getUrl());
                }
            }
        }
        if (post.getImageUrl() != null) {
            assetUrls.add(post.getImageUrl());
        }
        if (post.getVideoUrl() != null) {
            assetUrls.add(post.getVideoUrl());
        }
        for (String assetUrl : assetUrls) {
            cloudinaryService.deleteAsset(assetUrl);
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
        Post post = findAccessiblePostOrThrow(postId, authenticatedUserId);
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
        findAccessiblePostOrThrow(postId, authenticatedUserId);

        Comment comment = commentRepository.findByIdAndPostId(commentId, postId)
                .orElseThrow(() -> new AppException(ErrorCode.COMMENT_NOT_FOUND));

        User commentAuthor = comment.getUser();
        if (commentAuthor == null || !authenticatedUserId.equals(commentAuthor.getId())) {
            throw new AppException(ErrorCode.COMMENT_DELETE_FORBIDDEN);
        }

        if (comment.getImageUrl() != null && !comment.getImageUrl().isBlank()) {
            try {
                cloudinaryService.deleteAsset(comment.getImageUrl());
            } catch (Exception ignored) {
                // Không chặn xóa bình luận nếu xóa ảnh thất bại.
            }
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

    private String normalizeOptionalPostContent(String content) {
        if (content == null || content.isBlank()) {
            return null;
        }
        return content.trim();
    }

    private List<String> parseHashtags(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        List<String> result = new ArrayList<>();
        for (String token : raw.split("[,\\s]+")) {
            String tag = token.trim();
            while (tag.startsWith("#")) {
                tag = tag.substring(1);
            }
            tag = tag.replaceAll("[^\\p{L}\\p{N}_]", "");
            if (tag.isBlank()) continue;
            if (tag.length() > MAX_HASHTAG_LENGTH) {
                tag = tag.substring(0, MAX_HASHTAG_LENGTH);
            }
            tag = tag.toLowerCase(Locale.ROOT);
            if (!result.contains(tag)) {
                result.add(tag);
            }
            if (result.size() >= MAX_HASHTAG_COUNT) break;
        }
        return result;
    }

    private String joinHashtags(List<String> hashtags) {
        if (hashtags == null || hashtags.isEmpty()) return null;
        return String.join(",", hashtags);
    }

    private List<String> parseStoredHashtags(String stored) {
        if (stored == null || stored.isBlank()) return List.of();
        return Arrays.stream(stored.split(","))
                .map(String::trim)
                .filter(tag -> !tag.isEmpty())
                .toList();
    }

    private List<Long> mapAudienceUserIds(Post post, Long viewerId) {
        if (viewerId == null || post.getUser() == null || !viewerId.equals(post.getUser().getId())) {
            return List.of();
        }
        if (post.getAudiences() == null || post.getAudiences().isEmpty()) {
            return List.of();
        }
        return post.getAudiences().stream()
                .filter(audience -> audience != null && audience.getUser() != null)
                .map(audience -> audience.getUser().getId())
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }

    private void validateNewMediaFile(FileUpload file) {
        String safeFileName = sanitizeFileName(file.fileName());
        String extension = extensionOf(safeFileName);
        if (ALLOWED_POST_VIDEO_EXTENSIONS.contains(extension)) {
            validatePostVideoExtension(safeFileName);
            if (file.size() > MAX_VIDEO_SIZE_MB * 1024 * 1024L) {
                throw new AppException(ErrorCode.VALIDATION_ERROR,
                        "Video cannot exceed " + MAX_VIDEO_SIZE_MB + "MB");
            }
        } else {
            validatePostImageExtension(safeFileName);
        }
    }

    private List<FileUpload> normalizeMediaFiles(List<FileUpload> mediaFiles) {
        if (mediaFiles == null || mediaFiles.isEmpty()) {
            return List.of();
        }
        List<FileUpload> result = new ArrayList<>();
        for (FileUpload upload : mediaFiles) {
            if (upload != null && (hasPostImage(upload) || hasVideo(upload))) {
                result.add(upload);
            }
        }
        return result;
    }

    private PostVisibility parseVisibility(String visibilityValue) {
        if (visibilityValue == null || visibilityValue.isBlank()) {
            return PostVisibility.PUBLIC;
        }
        try {
            return PostVisibility.valueOf(visibilityValue.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Quyền riêng tư không hợp lệ");
        }
    }

    private List<PostAudience> resolveAudiences(PostVisibility visibility, List<Long> audienceIds, Long authorId) {
        if (visibility != PostVisibility.CUSTOM) {
            return List.of();
        }
        List<Long> requested = audienceIds == null
                ? List.of()
                : audienceIds.stream().filter(Objects::nonNull).distinct().toList();
        List<Long> withoutAuthor = requested.stream()
                .filter(id -> !id.equals(authorId))
                .toList();
        if (withoutAuthor.isEmpty()) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    "Vui lòng chọn ít nhất một người được xem bài viết");
        }
        List<PostAudience> audiences = new ArrayList<>();
        for (Long id : withoutAuthor) {
            User user = userRepository.findByIdOptional(id)
                    .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR,
                            "Người dùng không tồn tại: " + id));
            audiences.add(new PostAudience(null, user));
        }
        return audiences;
    }

    private List<Long> resolveNewPostRecipients(User user, PostVisibility visibility,
                                                List<PostAudience> audiences, Long authorId) {
        if (visibility == PostVisibility.PRIVATE) {
            return List.of();
        }
        if (visibility == PostVisibility.CUSTOM) {
            return audiences.stream()
                    .map(audience -> audience.getUser() == null ? null : audience.getUser().getId())
                    .filter(Objects::nonNull)
                    .filter(id -> !id.equals(authorId))
                    .distinct()
                    .toList();
        }
        List<Long> friendIds = new ArrayList<>();
        if (user.getSentFriendRequests() != null) {
            friendIds.addAll(user.getSentFriendRequests().stream()
                    .filter(f -> "accepted".equals(f.getStatus()))
                    .map(f -> f.getAddressee().getId())
                    .toList());
        }
        if (user.getReceivedFriendRequests() != null) {
            friendIds.addAll(user.getReceivedFriendRequests().stream()
                    .filter(f -> "accepted".equals(f.getStatus()))
                    .map(f -> f.getRequester().getId())
                    .toList());
        }
        return friendIds.stream().distinct().toList();
    }

    private Post findAccessiblePostOrThrow(Long postId, Long viewerId) {
        Post post = findPostOrThrow(postId);
        if (!canViewPost(post, viewerId)) {
            throw new AppException(ErrorCode.POST_NOT_FOUND);
        }
        return post;
    }

    private boolean canViewPost(Post post, Long viewerId) {
        if (post == null) return false;
        User owner = post.getUser();
        if (owner != null && owner.getId() != null && owner.getId().equals(viewerId)) {
            return true;
        }
        PostVisibility visibility = post.getVisibility() == null
                ? PostVisibility.PUBLIC
                : post.getVisibility();
        if (visibility == PostVisibility.PUBLIC) {
            return true;
        }
        if (viewerId == null || owner == null || owner.getId() == null) {
            return false;
        }
        if (privacyService != null && privacyService.isBlockedEitherDirection(viewerId, owner.getId())) {
            return false;
        }
        if (visibility == PostVisibility.PRIVATE) {
            return false;
        }
        if (visibility == PostVisibility.FRIENDS) {
            if (friendshipRepository == null) return false;
            return friendshipRepository.findAnyBetween(viewerId, owner.getId())
                    .map(friendship -> "accepted".equals(friendship.getStatus()))
                    .orElse(false);
        }
        if (visibility == PostVisibility.CUSTOM) {
            if (post.getAudiences() == null) return false;
            return post.getAudiences().stream()
                    .anyMatch(audience -> audience != null
                            && audience.getUser() != null
                            && viewerId.equals(audience.getUser().getId()));
        }
        return false;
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
        return mapToFeedPost(post, likes, comments, null);
    }

    private FeedPostResponse mapToFeedPost(Post post, List<Like> likes, List<Comment> comments, Long viewerId) {
        List<PostMediaResponse> media = mapMedia(post);
        PostMediaResponse firstImage = media.stream()
                .filter(item -> item.getType() == PostMediaType.IMAGE)
                .findFirst().orElse(null);
        PostMediaResponse firstVideo = media.stream()
                .filter(item -> item.getType() == PostMediaType.VIDEO)
                .findFirst().orElse(null);

        return FeedPostResponse.builder()
                .id(post.getId())
                .content(post.getContent())
                .imageUrl(firstImage != null ? firstImage.getUrl() : post.getImageUrl())
                .videoUrl(firstVideo != null ? firstVideo.getUrl() : post.getVideoUrl())
                .videoThumbnail(firstVideo != null ? firstVideo.getThumbnailUrl() : post.getVideoThumbnail())
                .videoDuration(firstVideo != null ? firstVideo.getDuration() : post.getVideoDuration())
                .visibility(post.getVisibility() == null ? PostVisibility.PUBLIC : post.getVisibility())
                .media(media)
                .hashtags(parseStoredHashtags(post.getHashtags()))
                .audienceUserIds(mapAudienceUserIds(post, viewerId))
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

    private List<PostMediaResponse> mapMedia(Post post) {
        List<PostMediaResponse> result = new ArrayList<>();
        if (post.getMedia() != null && !post.getMedia().isEmpty()) {
            for (PostMedia media : post.getMedia()) {
                if (media == null) continue;
                result.add(PostMediaResponse.builder()
                        .id(media.getId())
                        .type(media.getType())
                        .url(media.getUrl())
                        .thumbnailUrl(media.getThumbnailUrl())
                        .duration(media.getDuration())
                        .position(media.getPosition())
                        .build());
            }
            return result;
        }
        if (post.getImageUrl() != null) {
            result.add(PostMediaResponse.builder()
                    .type(PostMediaType.IMAGE)
                    .url(post.getImageUrl())
                    .position(0)
                    .build());
        }
        if (post.getVideoUrl() != null) {
            result.add(PostMediaResponse.builder()
                    .type(PostMediaType.VIDEO)
                    .url(post.getVideoUrl())
                    .thumbnailUrl(post.getVideoThumbnail())
                    .duration(post.getVideoDuration())
                    .position(result.size())
                    .build());
        }
        return result;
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
