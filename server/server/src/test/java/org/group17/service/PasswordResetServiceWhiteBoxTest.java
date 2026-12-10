package org.group17.service;

import org.group17.dto.response.ResetTokenResponse;
import org.group17.entity.PasswordResetToken;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.PasswordResetTokenRepository;
import org.group17.repository.UserRepository;
import org.group17.testutil.WhiteBoxTestSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mindrot.jbcrypt.BCrypt;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * White-box unit tests for {@link PasswordResetService} (module: Authentication & Session).
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("PasswordResetService — White-box")
class PasswordResetServiceWhiteBoxTest {

    @Mock PasswordResetTokenRepository tokenRepository;
    @Mock UserRepository userRepository;
    @Mock EmailService emailService;

    @InjectMocks
    PasswordResetService passwordResetService;

    @BeforeEach
    void setUp() {
        WhiteBoxTestSupport.setField(passwordResetService, "clientUrl", "http://localhost:3000");
    }

    @Test
    void requestReset_whenEmailNotFound_throwsEmailNotFound() {
        when(userRepository.findByEmail("nobody@x.com")).thenReturn(Optional.empty());
        AppException exception = assertThrows(AppException.class,
                () -> passwordResetService.requestReset(" nobody@x.com "));
        assertEquals(ErrorCode.EMAIL_NOT_FOUND, exception.getErrorCode());
    }

    @Test
    void requestReset_whenGoogleAccount_throwsEmailIsGoogleAccount() {
        User user = User.builder().id(1L).email("g@x.com").passwordHash(null).build();
        when(userRepository.findByEmail("g@x.com")).thenReturn(Optional.of(user));
        AppException exception = assertThrows(AppException.class,
                () -> passwordResetService.requestReset("g@x.com"));
        assertEquals(ErrorCode.EMAIL_IS_GOOGLE_ACCOUNT, exception.getErrorCode());
    }

    @Test
    void requestReset_whenRecentTokenExists_returnsEarlyWithoutEmail() {
        User user = User.builder().id(1L).email("a@x.com")
                .passwordHash(BCrypt.hashpw("p", BCrypt.gensalt())).build();
        when(userRepository.findByEmail("a@x.com")).thenReturn(Optional.of(user));
        when(tokenRepository.hasRecentToken("a@x.com")).thenReturn(true);
        passwordResetService.requestReset("a@x.com");
        verify(emailService, never()).sendPasswordResetEmail(anyString(), anyString());
        verify(tokenRepository, never()).persist(any(PasswordResetToken.class));
    }

    @Test
    void requestReset_success_persistsTokenAndSendsEmailWithLink() {
        User user = User.builder().id(1L).email("a@x.com")
                .passwordHash(BCrypt.hashpw("p", BCrypt.gensalt())).build();
        when(userRepository.findByEmail("a@x.com")).thenReturn(Optional.of(user));
        when(tokenRepository.hasRecentToken("a@x.com")).thenReturn(false);
        passwordResetService.requestReset("a@x.com");
        verify(tokenRepository).persist(any(PasswordResetToken.class));
        verify(emailService).sendPasswordResetEmail(anyString(), anyString());
    }

    @Test
    void resetPassword_whenTokenInvalid_throwsResetTokenInvalid() {
        when(tokenRepository.findValidByToken("bad")).thenReturn(Optional.empty());
        AppException exception = assertThrows(AppException.class,
                () -> passwordResetService.resetPassword("bad", "newpass1"));
        assertEquals(ErrorCode.RESET_TOKEN_INVALID, exception.getErrorCode());
    }

    @Test
    void resetPassword_whenUserNotFound_throwsResetTokenInvalid() {
        PasswordResetToken resetToken = PasswordResetToken.builder().token("t").email("a@x.com").build();
        when(tokenRepository.findValidByToken("t")).thenReturn(Optional.of(resetToken));
        when(userRepository.findByEmail("a@x.com")).thenReturn(Optional.empty());
        AppException exception = assertThrows(AppException.class,
                () -> passwordResetService.resetPassword("t", "newpass1"));
        assertEquals(ErrorCode.RESET_TOKEN_INVALID, exception.getErrorCode());
    }

    @Test
    void resetPassword_whenGoogleAccount_throwsGoogleAccountOnly() {
        PasswordResetToken resetToken = PasswordResetToken.builder().token("t").email("a@x.com").build();
        User user = User.builder().id(1L).email("a@x.com").passwordHash(null).build();
        when(tokenRepository.findValidByToken("t")).thenReturn(Optional.of(resetToken));
        when(userRepository.findByEmail("a@x.com")).thenReturn(Optional.of(user));
        AppException exception = assertThrows(AppException.class,
                () -> passwordResetService.resetPassword("t", "newpass1"));
        assertEquals(ErrorCode.GOOGLE_ACCOUNT_ONLY, exception.getErrorCode());
    }

    @Test
    void resetPassword_success_updatesHashAndMarksTokenUsed() {
        PasswordResetToken resetToken = PasswordResetToken.builder().token("t").email("a@x.com")
                .isUsed(false).build();
        User user = User.builder().id(1L).email("a@x.com")
                .passwordHash(BCrypt.hashpw("old", BCrypt.gensalt())).build();
        when(tokenRepository.findValidByToken("t")).thenReturn(Optional.of(resetToken));
        when(userRepository.findByEmail("a@x.com")).thenReturn(Optional.of(user));
        ResetTokenResponse response = passwordResetService.resetPassword("t", "newpass1");
        assertTrue(response.isSuccess());
        assertNotEquals("old", user.getPasswordHash());
        assertTrue(BCrypt.checkpw("newpass1", user.getPasswordHash()));
        assertTrue(resetToken.getIsUsed());
        verify(userRepository).persist(user);
        verify(tokenRepository).persist(resetToken);
    }
}
