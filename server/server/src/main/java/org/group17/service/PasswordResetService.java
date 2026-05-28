package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.dto.response.ResetTokenResponse;
import org.group17.entity.PasswordResetToken;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.PasswordResetTokenRepository;
import org.group17.repository.UserRepository;
import org.mindrot.jbcrypt.BCrypt;

import java.time.LocalDateTime;
import java.util.UUID;

@ApplicationScoped
public class PasswordResetService {

    private static final long RESET_TOKEN_EXPIRY_MINUTES = 15;

    @Inject
    PasswordResetTokenRepository tokenRepository;

    @Inject
    UserRepository userRepository;

    @Inject
    EmailService emailService;

    @ConfigProperty(name = "app.client-url", defaultValue = "http://localhost:3000")
    String clientUrl;

    @Transactional
    public void requestReset(String rawEmail) {
        String email = rawEmail.trim().toLowerCase(java.util.Locale.ROOT);

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AppException(ErrorCode.EMAIL_NOT_FOUND,
                        "Email " + email + " không tồn tại trong hệ thống"));

        if (user.getPasswordHash() == null) {
            throw new AppException(ErrorCode.EMAIL_IS_GOOGLE_ACCOUNT,
                    "Tài khoản " + email + " được đăng nhập bằng Google, không thể đặt lại mật khẩu");
        }

        if (tokenRepository.hasRecentToken(email)) {
            return;
        }

        tokenRepository.deleteByEmail(email);

        String token = UUID.randomUUID().toString();
        PasswordResetToken resetToken = PasswordResetToken.builder()
                .email(email)
                .token(token)
                .isUsed(false)
                .expiresAt(LocalDateTime.now().plusMinutes(RESET_TOKEN_EXPIRY_MINUTES))
                .build();
        tokenRepository.persist(resetToken);

        String resetLink = clientUrl + "/auth/reset-password?token=" + token;
        emailService.sendPasswordResetEmail(email, resetLink);
    }

    @Transactional
    public ResetTokenResponse resetPassword(String token, String newPassword) {
        PasswordResetToken resetToken = tokenRepository.findValidByToken(token)
                .orElseThrow(() -> new AppException(ErrorCode.RESET_TOKEN_INVALID));

        User user = userRepository.findByEmail(resetToken.getEmail())
                .orElseThrow(() -> new AppException(ErrorCode.RESET_TOKEN_INVALID));

        if (user.getPasswordHash() == null) {
            throw new AppException(ErrorCode.GOOGLE_ACCOUNT_ONLY);
        }

        user.setPasswordHash(BCrypt.hashpw(newPassword, BCrypt.gensalt()));
        userRepository.persist(user);

        resetToken.setIsUsed(true);
        tokenRepository.persist(resetToken);

        return ResetTokenResponse.builder()
                .success(true)
                .message("Mật khẩu đã được đặt lại thành công")
                .build();
    }
}
