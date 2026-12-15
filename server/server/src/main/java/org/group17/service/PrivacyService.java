package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.request.UpdatePrivacyRequest;
import org.group17.dto.response.BlockedUserResponse;
import org.group17.dto.response.PrivacySettingsResponse;
import org.group17.entity.Friendship;
import org.group17.entity.User;
import org.group17.entity.UserBlock;
import org.group17.entity.UserPrivacySetting;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.FriendshipRepository;
import org.group17.repository.UserBlockRepository;
import org.group17.repository.UserPrivacySettingRepository;
import org.group17.repository.UserRepository;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@ApplicationScoped
public class PrivacyService {

    public static final String EVERYONE = "EVERYONE";
    public static final String FRIENDS = "FRIENDS";
    public static final String FRIENDS_OF_FRIENDS = "FRIENDS_OF_FRIENDS";
    public static final String NOBODY = "NOBODY";
    public static final String BLOCKED_CONTACT_MESSAGE = "Thuê bao quý khách vừa gọi, người dùng hiện tại không liên lạc được";

    private static final Set<String> MESSAGE_PRIVACY_VALUES = Set.of(EVERYONE, FRIENDS, NOBODY);
    private static final Set<String> FRIEND_REQUEST_PRIVACY_VALUES = Set.of(EVERYONE, FRIENDS_OF_FRIENDS, NOBODY);

    @Inject
    UserPrivacySettingRepository privacySettingRepository;

    @Inject
    UserBlockRepository userBlockRepository;

    @Inject
    FriendshipRepository friendshipRepository;

    @Inject
    UserRepository userRepository;

    public PrivacySettingsResponse getSettings(Long userId) {
        UserPrivacySetting setting = privacySettingRepository.findById(userId);
        if (setting == null) {
            return PrivacySettingsResponse.builder()
                    .whoCanMessage(EVERYONE)
                    .whoCanFriendRequest(EVERYONE)
                    .showOnlineStatus(true)
                    .build();
        }
        return toResponse(setting);
    }

    @Transactional
    public PrivacySettingsResponse updateSettings(Long userId, UpdatePrivacyRequest request) {
        if (request == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Dữ liệu quyền riêng tư không hợp lệ");
        }
        String messagePrivacy = request.getWhoCanMessage() == null
                ? EVERYONE : request.getWhoCanMessage().trim().toUpperCase();
        String friendRequestPrivacy = request.getWhoCanFriendRequest() == null
                ? EVERYONE : request.getWhoCanFriendRequest().trim().toUpperCase();
        if (!MESSAGE_PRIVACY_VALUES.contains(messagePrivacy)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Thiết lập nhắn tin không hợp lệ");
        }
        if (!FRIEND_REQUEST_PRIVACY_VALUES.contains(friendRequestPrivacy)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Thiết lập lời mời kết bạn không hợp lệ");
        }

        UserPrivacySetting setting = privacySettingRepository.findById(userId);
        if (setting == null) {
            setting = UserPrivacySetting.builder().userId(userId).build();
        }
        setting.setWhoCanMessage(messagePrivacy);
        setting.setWhoCanFriendRequest(friendRequestPrivacy);
        setting.setShowOnlineStatus(request.getShowOnlineStatus() == null ? Boolean.TRUE : request.getShowOnlineStatus());
        setting.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        privacySettingRepository.persist(setting);
        return toResponse(setting);
    }

    public boolean isBlockedEitherDirection(Long userId1, Long userId2) {
        if (userId1 == null || userId2 == null || userId1.equals(userId2)) return false;
        if (userBlockRepository == null) return false;
        return userBlockRepository.existsEitherDirection(userId1, userId2);
    }

    public boolean hasBlocked(Long blockerId, Long blockedId) {
        if (blockerId == null || blockedId == null || blockerId.equals(blockedId)) return false;
        if (userBlockRepository == null) return false;
        return userBlockRepository.existsByBlockerIdAndBlockedId(blockerId, blockedId);
    }

    /**
     * Kiểm tra người gửi có được phép nhắn tin cho người nhận hay không:
     * - Không bị chặn theo bất kỳ chiều nào.
     * - Tôn trọng thiết lập "ai có thể nhắn tin" của người nhận.
     */
    public boolean canMessage(Long senderId, Long recipientId) {
        if (senderId == null || recipientId == null || senderId.equals(recipientId)) {
            return true;
        }
        if (isBlockedEitherDirection(senderId, recipientId)) return false;
        if (privacySettingRepository == null) return true;
        UserPrivacySetting setting = privacySettingRepository.findById(recipientId);
        String who = setting == null || setting.getWhoCanMessage() == null
                ? EVERYONE : setting.getWhoCanMessage();
        if (NOBODY.equals(who)) return false;
        if (FRIENDS.equals(who)) {
            if (friendshipRepository == null) return true;
            return friendshipRepository.findAnyBetween(senderId, recipientId)
                    .map(f -> "accepted".equals(f.getStatus()))
                    .orElse(false);
        }
        return true;
    }

    public boolean canSendFriendRequest(Long senderId, Long targetId) {
        if (senderId == null || targetId == null || senderId.equals(targetId)) return false;
        if (isBlockedEitherDirection(senderId, targetId)) return false;
        if (privacySettingRepository == null) return true;
        UserPrivacySetting setting = privacySettingRepository.findById(targetId);
        String who = setting == null || setting.getWhoCanFriendRequest() == null
                ? EVERYONE : setting.getWhoCanFriendRequest();
        if (NOBODY.equals(who)) return false;
        if (FRIENDS_OF_FRIENDS.equals(who)) {
            return areFriendsOfFriends(senderId, targetId);
        }
        return true;
    }

    private boolean areFriendsOfFriends(Long senderId, Long targetId) {
        if (friendshipRepository == null) return false;
        Set<Long> senderFriends = friendIds(senderId);
        Set<Long> targetFriends = friendIds(targetId);
        for (Long id : senderFriends) {
            if (targetFriends.contains(id) && !id.equals(senderId) && !id.equals(targetId)) {
                return true;
            }
        }
        return false;
    }

    private Set<Long> friendIds(Long userId) {
        Set<Long> ids = new HashSet<>();
        for (Friendship friendship : friendshipRepository.findAcceptedFriends(userId)) {
            Long requesterId = friendship.getRequester() == null ? null : friendship.getRequester().getId();
            Long addresseeId = friendship.getAddressee() == null ? null : friendship.getAddressee().getId();
            if (requesterId != null && requesterId.equals(userId) && addresseeId != null) {
                ids.add(addresseeId);
            } else if (addresseeId != null && addresseeId.equals(userId) && requesterId != null) {
                ids.add(requesterId);
            }
        }
        return ids;
    }

    public boolean isOnlineStatusVisible(Long userId) {
        if (privacySettingRepository == null || userId == null) return true;
        UserPrivacySetting setting = privacySettingRepository.findById(userId);
        return setting == null || !Boolean.FALSE.equals(setting.getShowOnlineStatus());
    }

    @Transactional
    public boolean blockUser(Long blockerId, Long blockedId) {
        if (blockedId == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Người dùng không hợp lệ");
        }
        if (blockerId.equals(blockedId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Không thể tự chặn chính mình");
        }
        User target = userRepository.findByIdOptional(blockedId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "Người dùng không tồn tại"));
        User blocker = userRepository.findByIdOptional(blockerId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        if (!userBlockRepository.existsByBlockerIdAndBlockedId(blockerId, blockedId)) {
            userBlockRepository.persist(UserBlock.builder()
                    .blocker(blocker)
                    .blocked(target)
                    .build());
        }
        // Chặn sẽ hủy quan hệ bạn bè hiện có giữa hai người.
        friendshipRepository.delete("(requester.id = ?1 and addressee.id = ?2) or (requester.id = ?2 and addressee.id = ?1)",
                blockerId, blockedId);
        return true;
    }

    @Transactional
    public boolean unblockUser(Long blockerId, Long blockedId) {
        userBlockRepository.deleteByBlockerIdAndBlockedId(blockerId, blockedId);
        return true;
    }

    public List<BlockedUserResponse> getBlockedUsers(Long userId) {
        return userBlockRepository.findByBlockerIdWithUser(userId).stream()
                .map(block -> {
                    User blocked = block.getBlocked();
                    return BlockedUserResponse.builder()
                            .id(blocked.getId())
                            .fullName(blocked.getFullName())
                            .avatarUrl(blocked.getAvatarUrl())
                            .blockedAt(block.getCreatedAt() == null ? null : block.getCreatedAt().atOffset(ZoneOffset.UTC))
                            .build();
                })
                .toList();
    }

    private PrivacySettingsResponse toResponse(UserPrivacySetting setting) {
        return PrivacySettingsResponse.builder()
                .whoCanMessage(setting.getWhoCanMessage() == null ? EVERYONE : setting.getWhoCanMessage())
                .whoCanFriendRequest(setting.getWhoCanFriendRequest() == null ? EVERYONE : setting.getWhoCanFriendRequest())
                .showOnlineStatus(!Boolean.FALSE.equals(setting.getShowOnlineStatus()))
                .build();
    }
}
