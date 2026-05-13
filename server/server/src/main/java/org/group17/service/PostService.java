package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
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

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@ApplicationScoped
public class PostService {

    @Inject
    PostRepository postRepository;

    @Inject
    CommentRepository commentRepository;

    @Inject
    LikeRepository likeRepository;

    @Inject
    UserRepository userRepository;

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
