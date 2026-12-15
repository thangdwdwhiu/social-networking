package org.group17.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.group17.dto.request.CreateUserRequest;
import org.group17.dto.request.LoginUserRequest;
import org.group17.dto.response.AuthResponse;
import org.group17.dto.response.AvatarUpdateResponse;
import org.group17.dto.response.BioUpdateResponse;
import org.group17.dto.response.NameUpdateResponse;
import org.group17.dto.response.PasswordChangeResponse;
import org.group17.dto.response.ProfileResponse;
import org.group17.dto.response.SessionActionResponse;
import org.group17.dto.response.SessionResponse;
import org.group17.dto.response.UserResponse;
import org.group17.entity.Friendship;
import org.group17.entity.Session;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.FriendshipRepository;
import org.group17.repository.SessionRepository;
import org.group17.repository.UserRepository;
import org.group17.security.AuthenticatedSession;
import org.group17.testutil.WhiteBoxTestSupport;
import org.group17.websocket.ConnectionRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mindrot.jbcrypt.BCrypt;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * White-box unit tests for {@link UserService} (module: Authentication & Session).
 * Branch / boundary / path analysis with mocked repositories (no DB, no CDI).
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("UserService — White-box")
class UserServiceWhiteBoxTest {

    @Mock UserRepository userRepository;
    @Mock SessionRepository sessionRepository;
    @Mock FriendshipRepository friendshipRepository;
    @Mock ConnectionRegistry connectionRegistry;
    @Mock ObjectMapper objectMapper;
    @Mock CloudinaryService cloudinaryService;

    @InjectMocks
    UserService userService;

    @BeforeEach
    void setUp() {
        WhiteBoxTestSupport.setField(userService, "defaultAvatarUrl", "https://default-avatar.example.png");
    }

    // ------------------------------------------------------------------
    // register()
    // ------------------------------------------------------------------

    @Test
    void register_whenEmailAlreadyExists_throwsEmailAlreadyExists() {
        CreateUserRequest request = new CreateUserRequest();
        request.setFullName("Đào Xuân Thắng");
        request.setEmail("  Test@Example.COM ");
        request.setPassword("secret123");
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(new User()));
        AppException exception = assertThrows(AppException.class, () -> userService.register(request));
        assertEquals(ErrorCode.EMAIL_ALREADY_EXISTS, exception.getErrorCode());
    }

    @Test
    void register_success_normalizesEmailHashesPasswordAndPersists() {
        CreateUserRequest request = new CreateUserRequest();
        request.setFullName("  Đào Xuân Thắng ");
        request.setEmail("Test@Example.COM");
        request.setPassword("secret123");
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.empty());
        UserResponse response = userService.register(request);
        assertEquals("Đào Xuân Thắng", response.getFullName());
        assertEquals("test@example.com", response.getEmail());
        assertTrue(response.isHasPassword());
        verify(userRepository).persist(any(User.class));
    }

    // ------------------------------------------------------------------
    // login()
    // ------------------------------------------------------------------

    @Test
    void login_whenUserNotFound_throwsInvalidCredentials() {
        when(userRepository.findByEmail("a@b.com")).thenReturn(Optional.empty());
        AppException exception = assertThrows(AppException.class,
                () -> userService.login(loginRequest("a@b.com", "x"), "UA", "1.2.3.4"));
        assertEquals(ErrorCode.INVALID_CREDENTIALS, exception.getErrorCode());
    }

    @Test
    void login_whenGoogleOnlyAccount_throwsGoogleAccountOnly() {
        User user = user(1L, "Alice", "a@b.com").passwordHash(null).build();
        when(userRepository.findByEmail("a@b.com")).thenReturn(Optional.of(user));
        AppException exception = assertThrows(AppException.class,
                () -> userService.login(loginRequest("a@b.com", "x"), "UA", "1.2.3.4"));
        assertEquals(ErrorCode.GOOGLE_ACCOUNT_ONLY, exception.getErrorCode());
    }

    @Test
    void login_whenWrongPassword_throwsInvalidCredentials() {
        User user = user(1L, "Alice", "a@b.com")
                .passwordHash(BCrypt.hashpw("right", BCrypt.gensalt())).build();
        when(userRepository.findByEmail("a@b.com")).thenReturn(Optional.of(user));
        AppException exception = assertThrows(AppException.class,
                () -> userService.login(loginRequest("a@b.com", "wrong"), "UA", "1.2.3.4"));
        assertEquals(ErrorCode.INVALID_CREDENTIALS, exception.getErrorCode());
    }

    @Test
    void login_success_createsActiveSessionAndReturnsToken() {
        User user = user(1L, "Alice", "a@b.com")
                .passwordHash(BCrypt.hashpw("secret123", BCrypt.gensalt())).build();
        when(userRepository.findByEmail("a@b.com")).thenReturn(Optional.of(user));
        when(sessionRepository.existsByToken(anyString())).thenReturn(false);
        AuthResponse response = userService.login(loginRequest("a@b.com", "secret123"), "Chrome", "10.0.0.1");
        assertNotNull(response.getToken());
        assertEquals("Alice", response.getUser().getFullName());
        verify(sessionRepository).update(anyString(), any(), any(), anyString());
        verify(sessionRepository).persist(any(Session.class));
    }

    // ------------------------------------------------------------------
    // requireActiveSession()
    // ------------------------------------------------------------------

    @Test
    void requireActiveSession_whenTokenNull_throwsMissingAuthToken() {
        AppException exception = assertThrows(AppException.class, () -> userService.requireActiveSession(null));
        assertEquals(ErrorCode.MISSING_AUTH_TOKEN, exception.getErrorCode());
    }

    @Test
    void requireActiveSession_whenTokenBlank_throwsMissingAuthToken() {
        AppException exception = assertThrows(AppException.class, () -> userService.requireActiveSession("   "));
        assertEquals(ErrorCode.MISSING_AUTH_TOKEN, exception.getErrorCode());
    }

    @Test
    void requireActiveSession_whenSessionNotFound_throwsInvalidSession() {
        when(sessionRepository.findActiveByToken("t1")).thenReturn(Optional.empty());
        AppException exception = assertThrows(AppException.class, () -> userService.requireActiveSession("t1"));
        assertEquals(ErrorCode.INVALID_SESSION, exception.getErrorCode());
    }

    @Test
    void requireActiveSession_whenExpired_throwsSessionExpired() {
        Session session = Session.builder().token("t1")
                .user(user(1L, "Alice", "a@b.com").build())
                .expiresAt(LocalDateTime.now(ZoneOffset.UTC).minusMinutes(1)).build();
        when(sessionRepository.findActiveByToken("t1")).thenReturn(Optional.of(session));
        AppException exception = assertThrows(AppException.class, () -> userService.requireActiveSession("t1"));
        assertEquals(ErrorCode.SESSION_EXPIRED, exception.getErrorCode());
    }

    @Test
    void requireActiveSession_success_returnsAuthenticatedSession() {
        Session session = Session.builder().id(7L).token("t1")
                .user(user(1L, "Alice", "a@b.com").build())
                .expiresAt(LocalDateTime.now(ZoneOffset.UTC).plusDays(2)).build();
        when(sessionRepository.findActiveByToken("t1")).thenReturn(Optional.of(session));
        AuthenticatedSession authenticated = userService.requireActiveSession("t1");
        assertEquals("t1", authenticated.token());
        assertEquals(7L, authenticated.sessionId());
        assertEquals(1L, authenticated.userId());
    }

    // ------------------------------------------------------------------
    // logout() / logoutAllOtherDevices()
    // ------------------------------------------------------------------

    @Test
    void logout_whenSessionNotFound_throwsInvalidSession() {
        when(sessionRepository.findActiveByToken("bad")).thenReturn(Optional.empty());
        AppException exception = assertThrows(AppException.class, () -> userService.logout("bad"));
        assertEquals(ErrorCode.INVALID_SESSION, exception.getErrorCode());
    }

    @Test
    void logout_success_deactivatesSession() {
        Session session = Session.builder().token("t1").user(user(1L, "A", "a").build()).build();
        when(sessionRepository.findActiveByToken("t1")).thenReturn(Optional.of(session));
        userService.logout("t1");
        assertFalse(session.getIsActive());
    }

    @Test
    void logoutAllOtherDevices_success_deactivatesOtherActiveSessions() {
        Session current = Session.builder().token("c").user(user(1L, "A", "a").build()).build();
        when(sessionRepository.findActiveByToken("c")).thenReturn(Optional.of(current));
        userService.logoutAllOtherDevices("c");
        verify(sessionRepository).update(anyString(), any(), any(), anyString());
    }

    // ------------------------------------------------------------------
    // getFriendIds()
    // ------------------------------------------------------------------

    @Test
    void getFriendIds_returnsOnlyAcceptedFriendsBothDirections() {
        User me = user(1L, "Me", "me@x.com").build();
        User friendA = user(2L, "A", "a@x.com").build();
        User friendB = user(3L, "B", "b@x.com").build();
        User stranger = user(4L, "S", "s@x.com").build();
        me.setSentFriendRequests(List.of(friendship(me, friendA, "accepted"), friendship(me, stranger, "pending")));
        me.setReceivedFriendRequests(List.of(friendship(friendB, me, "accepted")));
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(me));
        List<Long> ids = userService.getFriendIds(1L);
        assertEquals(List.of(2L, 3L), ids);
    }

    // ------------------------------------------------------------------
    // getProfile()
    // ------------------------------------------------------------------

    @Test
    void getProfile_whenUserNotFound_throwsValidationError() {
        when(userRepository.findByIdOptional(9L)).thenReturn(Optional.empty());
        AppException exception = assertThrows(AppException.class, () -> userService.getProfile(1L, 9L));
        assertEquals(ErrorCode.VALIDATION_ERROR, exception.getErrorCode());
    }

    @Test
    void getProfile_mapsAcceptedFriendshipStatus() {
        User target = user(2L, "Alice", "alice@x.com").bio("Hello")
                .createdAt(LocalDateTime.now()).build();
        Friendship friendship = friendship(user(1L, "Me", "m").build(), target, "accepted");
        when(userRepository.findByIdOptional(2L)).thenReturn(Optional.of(target));
        when(friendshipRepository.findAnyBetween(1L, 2L)).thenReturn(Optional.of(friendship));
        ProfileResponse profile = userService.getProfile(1L, 2L);
        assertEquals("accepted", profile.getFriendshipStatus());
        assertEquals("Alice", profile.getFullName());
        assertNotNull(profile.getCreatedAt());
        assertFalse(profile.getIsOnline());
    }

    @Test
    void getProfile_whenNoRelation_returnsNone() {
        User target = user(2L, "Alice", "alice@x.com").build();
        when(userRepository.findByIdOptional(2L)).thenReturn(Optional.of(target));
        when(friendshipRepository.findAnyBetween(1L, 2L)).thenReturn(Optional.empty());
        ProfileResponse profile = userService.getProfile(1L, 2L);
        assertEquals("none", profile.getFriendshipStatus());
    }

    // ------------------------------------------------------------------
    // updateAvatar()
    // ------------------------------------------------------------------

    @Test
    void updateAvatar_whenNoImage_throwsValidationError() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L, "Me", "m").build()));
        AppException noFile = assertThrows(AppException.class, () -> userService.updateAvatar(1L, null));
        assertEquals(ErrorCode.VALIDATION_ERROR, noFile.getErrorCode());
        AppException emptyFile = assertThrows(AppException.class,
                () -> userService.updateAvatar(1L, WhiteBoxTestSupport.mockEmptyFileUpload()));
        assertEquals(ErrorCode.VALIDATION_ERROR, emptyFile.getErrorCode());
    }

    @Test
    void updateAvatar_whenUnsupportedExtension_throwsValidationError() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L, "Me", "m").build()));
        AppException exception = assertThrows(AppException.class,
                () -> userService.updateAvatar(1L, WhiteBoxTestSupport.mockFileUpload("avatar.bmp", 1024)));
        assertEquals(ErrorCode.VALIDATION_ERROR, exception.getErrorCode());
    }

    @Test
    void updateAvatar_success_uploadsAndPersists() {
        User target = user(1L, "Me", "m").build();
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(target));
        when(cloudinaryService.uploadImage(any(), anyString(), anyString(), anyString()))
                .thenReturn("https://cloud.xyz/avatar/png");
        AvatarUpdateResponse response =
                userService.updateAvatar(1L, WhiteBoxTestSupport.mockFileUpload("avatar.png", 2048));
        assertTrue(response.isSuccess());
        assertEquals("https://cloud.xyz/avatar/png", response.getAvatarUrl());
        verify(userRepository).persist(target);
    }

    // ------------------------------------------------------------------
    // updateName() / updateBio() / changePassword()
    // ------------------------------------------------------------------

    @Test
    void updateName_success_trimsAndPersists() {
        User target = user(1L, "Old", "m").build();
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(target));
        NameUpdateResponse response = userService.updateName(1L, "  Đao Xuân  ");
        assertTrue(response.isSuccess());
        assertEquals("Đao Xuân", response.getFullName());
    }

    @Test
    void updateBio_blankClearsBio() {
        User target = user(1L, "Me", "m").bio("old bio").build();
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(target));
        BioUpdateResponse response = userService.updateBio(1L, "   ");
        assertNull(response.getBio());
    }

    @Test
    void changePassword_whenGoogleAccount_throwsGoogleAccountOnly() {
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(user(1L, "Me", "m").build()));
        AppException exception = assertThrows(AppException.class,
                () -> userService.changePassword(1L, "old", "new"));
        assertEquals(ErrorCode.GOOGLE_ACCOUNT_ONLY, exception.getErrorCode());
    }

    @Test
    void changePassword_whenOldPasswordWrong_throwsOldPasswordIncorrect() {
        User target = user(1L, "Me", "m")
                .passwordHash(BCrypt.hashpw("old1", BCrypt.gensalt())).build();
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(target));
        AppException exception = assertThrows(AppException.class,
                () -> userService.changePassword(1L, "wrong", "new1"));
        assertEquals(ErrorCode.OLD_PASSWORD_INCORRECT, exception.getErrorCode());
    }

    @Test
    void changePassword_success_updatesHash() {
        User target = user(1L, "Me", "m")
                .passwordHash(BCrypt.hashpw("old1", BCrypt.gensalt())).build();
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(target));
        PasswordChangeResponse response = userService.changePassword(1L, "old1", "new123");
        assertTrue(response.isSuccess());
        verify(userRepository).persist(target);
    }

    // ------------------------------------------------------------------
    // getActiveSessions() / revokeSession() / logoutAllSessions()
    // ------------------------------------------------------------------

    @Test
    void getActiveSessions_marksCurrentDeviceByToken() {
        Session current = Session.builder().id(1L).token("cur").deviceInfo("Chrome")
                .ipAddress("1.1.1.1").user(user(1L, "Me", "m").build()).build();
        Session other = Session.builder().id(2L).token("oth").deviceInfo("Safari")
                .ipAddress("2.2.2.2").user(user(1L, "Me", "m").build()).build();
        when(sessionRepository.listActiveByUserId(1L)).thenReturn(List.of(current, other));
        List<SessionResponse> sessions = userService.getActiveSessions(1L, "cur");
        assertEquals(2, sessions.size());
        assertTrue(sessions.get(0).isCurrentDevice());
        assertFalse(sessions.get(1).isCurrentDevice());
    }

    @Test
    void revokeSession_whenNotFound_throwsValidationError() {
        when(sessionRepository.findByIdOptional(99L)).thenReturn(Optional.empty());
        AppException exception = assertThrows(AppException.class,
                () -> userService.revokeSession(1L, 99L, "cur"));
        assertEquals(ErrorCode.VALIDATION_ERROR, exception.getErrorCode());
    }

    @Test
    void revokeSession_whenBelongsToAnotherUser_throwsValidationError() {
        Session session = Session.builder().id(5L).token("t").user(user(2L, "Other", "o").build()).build();
        when(sessionRepository.findByIdOptional(5L)).thenReturn(Optional.of(session));
        AppException exception = assertThrows(AppException.class,
                () -> userService.revokeSession(1L, 5L, "cur"));
        assertEquals(ErrorCode.VALIDATION_ERROR, exception.getErrorCode());
    }

    @Test
    void revokeSession_selfRevoke_returnsDeviceMessage() {
        Session session = Session.builder().id(5L).token("cur").user(user(1L, "Me", "m").build()).build();
        when(sessionRepository.findByIdOptional(5L)).thenReturn(Optional.of(session));
        SessionActionResponse response = userService.revokeSession(1L, 5L, "cur");
        assertTrue(response.isSuccess());
        assertTrue(response.getMessage().contains("thiết"));
    }

    @Test
    void logoutAllSessions_deactivatesOthersAndBroadcastsLogout() {
        Session other = Session.builder().id(2L).token("oth").user(user(1L, "Me", "m").build()).build();
        when(sessionRepository.listActiveByUserIdExcludingToken(1L, "cur")).thenReturn(List.of(other));
        SessionActionResponse response = userService.logoutAllSessions(1L, "cur");
        assertTrue(response.isSuccess());
        assertFalse(other.getIsActive());
        verify(connectionRegistry).sendToUser(1L, null);
    }

    @Test
    void getSessionCookieMaxAge_returnsSevenDaysInSeconds() {
        assertEquals(7 * 24 * 60 * 60, userService.getSessionCookieMaxAge());
    }

    // ------------------------------------------------------------------
    // private helpers via reflection (boundary analysis)
    // ------------------------------------------------------------------

    @Test
    void sanitizeFileName_handlesNullPathsAndDotOnlyNames() {
        assertEquals("avatar", WhiteBoxTestSupport.invoke(userService, "sanitizeFileName", (Object) null));
        assertEquals("avatar", WhiteBoxTestSupport.invoke(userService, "sanitizeFileName", "..."));
        assertEquals("a_b.png", WhiteBoxTestSupport.invoke(userService, "sanitizeFileName", "C:\\x\\a b.png"));
    }

    @Test
    void extensionOf_handlesMissingAndTrailingDot() {
        assertEquals("png", WhiteBoxTestSupport.invoke(userService, "extensionOf", "a.PNG"));
        assertEquals("", WhiteBoxTestSupport.invoke(userService, "extensionOf", "noext"));
        assertEquals("", WhiteBoxTestSupport.invoke(userService, "extensionOf", "noext."));
    }

    @Test
    void validateImageExtension_acceptsAllowedAndRejectsOthers() {
        assertDoesNotThrow(() -> WhiteBoxTestSupport.invoke(userService, "validateImageExtension", "a.GIF"));
        AppException exception = assertThrows(AppException.class,
                () -> WhiteBoxTestSupport.invoke(userService, "validateImageExtension", "a.svg"));
        assertEquals(ErrorCode.VALIDATION_ERROR, exception.getErrorCode());
    }

    @Test
    void hasAvatarImage_checksNullAndOrEmptyUpload() {
        assertFalse((Boolean) WhiteBoxTestSupport.invoke(userService, "hasAvatarImage", new Object[]{null}));
        assertFalse((Boolean) WhiteBoxTestSupport.invoke(
                userService, "hasAvatarImage", WhiteBoxTestSupport.mockEmptyFileUpload()));
        assertTrue((Boolean) WhiteBoxTestSupport.invoke(
                userService, "hasAvatarImage", WhiteBoxTestSupport.mockFileUpload("a.png", 100)));
    }

    @Test
    void normalizeEmail_trimsAndLowercases() {
        assertEquals("a@b.com", WhiteBoxTestSupport.invoke(userService, "normalizeEmail", "  A@B.COM  "));
    }

    @Test
    void toUtcOffset_handlesNull() {
        assertNull(WhiteBoxTestSupport.invoke(userService, "toUtcOffset", new Object[]{null}));
        assertNotNull(WhiteBoxTestSupport.invoke(userService, "toUtcOffset", LocalDateTime.now()));
    }

    @Test
    void generateUniqueToken_retriesOnCollision() {
        when(sessionRepository.existsByToken(anyString())).thenReturn(true).thenReturn(false);
        String token = (String) WhiteBoxTestSupport.invoke(userService, "generateUniqueToken");
        assertNotNull(token);
        verify(sessionRepository, org.mockito.Mockito.times(2)).existsByToken(anyString());
    }

    // ------------------------------------------------------------------
    // builders
    // ------------------------------------------------------------------

    private LoginUserRequest loginRequest(String email, String password) {
        LoginUserRequest request = new LoginUserRequest();
        request.setEmail(email);
        request.setPassword(password);
        return request;
    }

    private User.UserBuilder user(Long id, String fullName, String email) {
        return User.builder().id(id).fullName(fullName).email(email);
    }

    private Friendship friendship(User requester, User addressee, String status) {
        return Friendship.builder().requester(requester).addressee(addressee).status(status).build();
    }

    private static void assertDoesNotThrow(ThrowingCallable callable) {
        try {
            callable.run();
        } catch (Throwable e) {
            throw new AssertionError("Expected no exception but got " + e, e);
        }
    }

    @FunctionalInterface
    private interface ThrowingCallable {
        void run() throws Throwable;
    }
}
