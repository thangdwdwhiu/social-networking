package org.group17.service;

import org.group17.dto.request.UpdatePrivacyRequest;
import org.group17.entity.Friendship;
import org.group17.entity.User;
import org.group17.entity.UserPrivacySetting;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.FriendshipRepository;
import org.group17.repository.UserBlockRepository;
import org.group17.repository.UserPrivacySettingRepository;
import org.group17.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PrivacyServiceTest {

    @Mock UserPrivacySettingRepository privacySettingRepository;
    @Mock UserBlockRepository userBlockRepository;
    @Mock FriendshipRepository friendshipRepository;
    @Mock UserRepository userRepository;

    @InjectMocks PrivacyService service;

    private Friendship accepted(User a, User b) {
        return Friendship.builder().requester(a).addressee(b).status("accepted").build();
    }

    @Test
    void getSettingsReturnsDefaultsWhenNoRow() {
        when(privacySettingRepository.findById(1L)).thenReturn(null);
        var settings = service.getSettings(1L);
        assertEquals("EVERYONE", settings.getWhoCanMessage());
        assertEquals("EVERYONE", settings.getWhoCanFriendRequest());
        assertTrue(settings.getShowOnlineStatus());
    }

    @Test
    void updateSettingsValidatesAndPersists() {
        when(privacySettingRepository.findById(1L)).thenReturn(null);
        UpdatePrivacyRequest req = new UpdatePrivacyRequest();
        req.setWhoCanMessage("friends");
        req.setWhoCanFriendRequest("nobody");
        req.setShowOnlineStatus(false);

        var result = service.updateSettings(1L, req);
        assertEquals("FRIENDS", result.getWhoCanMessage());
        assertEquals("NOBODY", result.getWhoCanFriendRequest());
        assertFalse(result.getShowOnlineStatus());
        verify(privacySettingRepository).persist(any(UserPrivacySetting.class));
    }

    @Test
    void updateSettingsRejectsInvalidValue() {
        UpdatePrivacyRequest req = new UpdatePrivacyRequest();
        req.setWhoCanMessage("EVERYBODY");
        AppException ex = assertThrows(AppException.class, () -> service.updateSettings(1L, req));
        assertEquals(ErrorCode.VALIDATION_ERROR, ex.getErrorCode());
    }

    @Test
    void canMessageRespectsBlockAndPrivacy() {
        when(userBlockRepository.existsEitherDirection(1L, 2L)).thenReturn(false);
        when(privacySettingRepository.findById(2L)).thenReturn(UserPrivacySetting.builder()
                .userId(2L).whoCanMessage("NOBODY").build());
        assertFalse(service.canMessage(1L, 2L));

        when(userBlockRepository.existsEitherDirection(1L, 2L)).thenReturn(true);
        assertFalse(service.canMessage(1L, 2L));
    }

    @Test
    void canMessageFriendsOnlyAllowsAcceptedFriend() {
        User a = User.builder().id(1L).build();
        User b = User.builder().id(2L).build();
        when(userBlockRepository.existsEitherDirection(1L, 2L)).thenReturn(false);
        when(privacySettingRepository.findById(2L)).thenReturn(UserPrivacySetting.builder()
                .userId(2L).whoCanMessage("FRIENDS").build());
        when(friendshipRepository.findAnyBetween(1L, 2L)).thenReturn(Optional.of(accepted(a, b)));
        assertTrue(service.canMessage(1L, 2L));

        when(friendshipRepository.findAnyBetween(1L, 2L)).thenReturn(Optional.empty());
        assertFalse(service.canMessage(1L, 2L));
    }

    @Test
    void canSendFriendRequestFriendsOfFriendsRule() {
        User a = User.builder().id(1L).build();
        User b = User.builder().id(2L).build();
        User mid = User.builder().id(3L).build();
        when(userBlockRepository.existsEitherDirection(1L, 2L)).thenReturn(false);
        when(privacySettingRepository.findById(2L)).thenReturn(UserPrivacySetting.builder()
                .userId(2L).whoCanFriendRequest("FRIENDS_OF_FRIENDS").build());
        when(friendshipRepository.findAcceptedFriends(1L)).thenReturn(List.of(accepted(a, mid)));
        when(friendshipRepository.findAcceptedFriends(2L)).thenReturn(List.of(accepted(b, mid)));
        assertTrue(service.canSendFriendRequest(1L, 2L));

        when(friendshipRepository.findAcceptedFriends(2L)).thenReturn(List.of());
        assertFalse(service.canSendFriendRequest(1L, 2L));
    }

    @Test
    void blockUserPersistsBlockAndRemovesFriendship() {
        User blocker = User.builder().id(1L).build();
        User target = User.builder().id(2L).build();
        when(userRepository.findByIdOptional(2L)).thenReturn(Optional.of(target));
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(blocker));
        when(userBlockRepository.existsByBlockerIdAndBlockedId(1L, 2L)).thenReturn(false);

        assertTrue(service.blockUser(1L, 2L));
        verify(userBlockRepository).persist(any(org.group17.entity.UserBlock.class));
        verify(friendshipRepository).delete(anyString(), eq(1L), eq(2L));
    }

    @Test
    void blockSelfIsRejected() {
        AppException ex = assertThrows(AppException.class, () -> service.blockUser(1L, 1L));
        assertEquals(ErrorCode.VALIDATION_ERROR, ex.getErrorCode());
    }
}
