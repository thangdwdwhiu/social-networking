package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.group17.dto.response.FeedPostResponse;
import org.group17.dto.response.SearchUserResponse;
import org.group17.repository.FriendshipRepository;
import org.group17.repository.UserRepository;

import java.util.List;

@ApplicationScoped
public class SearchService {

    @Inject
    UserRepository userRepository;

    @Inject
    FriendshipRepository friendshipRepository;

    @Inject
    PostService postService;

    @Inject
    org.group17.repository.UserBlockRepository userBlockRepository;

    public List<SearchUserResponse> searchUsers(Long currentUserId, String keyword) {
        if (keyword == null || keyword.isBlank()) return List.of();
        return userRepository.searchByFullName(keyword.trim()).stream()
                .filter(u -> !u.getId().equals(currentUserId))
                .filter(u -> !"AI".equals(u.getRole()))
                .filter(u -> userBlockRepository == null
                        || !userBlockRepository.existsEitherDirection(currentUserId, u.getId()))
                .map(u -> SearchUserResponse.builder()
                        .id(u.getId())
                        .fullName(u.getFullName())
                        .avatarUrl(u.getAvatarUrl())
                        .friendshipStatus(determineFriendshipStatus(currentUserId, u.getId()))
                        .build())
                .toList();
    }

    public List<FeedPostResponse> searchPosts(String keyword) {
        if (keyword == null || keyword.isBlank()) return List.of();
        return postService.searchPosts(keyword.trim(), null);
    }

    public List<FeedPostResponse> searchPosts(String keyword, Long viewerId) {
        if (keyword == null || keyword.isBlank()) return List.of();
        return postService.searchPosts(keyword.trim(), viewerId);
    }

    private String determineFriendshipStatus(Long currentUserId, Long otherUserId) {
        return friendshipRepository.findAnyBetween(currentUserId, otherUserId)
                .map(f -> {
                    if ("accepted".equals(f.getStatus())) return "accepted";
                    if (f.getRequester().getId().equals(currentUserId)) return "pending";
                    return "received";
                })
                .orElse("none");
    }

}
