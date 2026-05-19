package org.group17.service;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.jackson2.JacksonFactory;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.dto.response.GoogleAuthResponse;
import org.group17.dto.response.UserResponse;
import org.group17.entity.Session;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.SessionRepository;
import org.group17.repository.UserRepository;
import org.jboss.logging.Logger;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class GoogleAuthService {

    private static final Logger LOG = Logger.getLogger(GoogleAuthService.class);
    private static final long SESSION_DURATION_DAYS = 7;

    @Inject
    UserRepository userRepository;

    @Inject
    SessionRepository sessionRepository;

    @ConfigProperty(name = "app.google.client-id")
    String clientId;

    @ConfigProperty(name = "app.user.default-avatar-url", defaultValue = "https://ui-avatars.com/api/?name=User&background=e5e7eb&color=111827")
    String defaultAvatarUrl;

    @Transactional
    public GoogleAuthResponse authenticate(String idTokenString, String deviceInfo, String ipAddress) {
        try {
            GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(
                    new NetHttpTransport(),
                    JacksonFactory.getDefaultInstance()
            )
                    .setAudience(Collections.singletonList(clientId))
                    .build();

            GoogleIdToken idToken = verifier.verify(idTokenString);
            if (idToken == null) {
                throw new AppException(ErrorCode.GOOGLE_AUTH_FAILED, "ID token không hợp lệ hoặc đã hết hạn");
            }

            GoogleIdToken.Payload payload = idToken.getPayload();
            String googleId = payload.getSubject();
            String email = payload.getEmail();
            boolean emailVerified = Boolean.TRUE.equals(payload.getEmailVerified());
            String name = (String) payload.get("name");
            String pictureUrl = (String) payload.get("picture");

            if (!emailVerified) {
                throw new AppException(ErrorCode.GOOGLE_EMAIL_NOT_VERIFIED);
            }

            boolean isNewUser = false;
            User user = userRepository.findByGoogleId(googleId).orElse(null);

            if (user == null) {
                Optional<User> existingByEmail = userRepository.findByEmail(email);
                if (existingByEmail.isPresent()) {
                    user = existingByEmail.get();
                    user.setGoogleId(googleId);
                    if (pictureUrl != null) user.setAvatarUrl(pictureUrl);
                    if (name != null) user.setFullName(name);
                } else {
                    user = User.builder()
                            .fullName(name != null ? name : email.split("@")[0])
                            .email(email)
                            .passwordHash(null)
                            .googleId(googleId)
                            .avatarUrl(pictureUrl != null ? pictureUrl : defaultAvatarUrl)
                            .bio(null)
                            .build();
                    isNewUser = true;
                }
            } else {
                if (name != null) user.setFullName(name);
                if (pictureUrl != null) user.setAvatarUrl(pictureUrl);
            }

            userRepository.persist(user);

            LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
            String token = generateUniqueToken();
            Session session = Session.builder()
                    .user(user)
                    .token(token)
                    .deviceInfo(deviceInfo)
                    .ipAddress(ipAddress)
                    .isActive(true)
                    .expiresAt(now.plusDays(SESSION_DURATION_DAYS))
                    .lastActiveAt(now)
                    .build();
            sessionRepository.persist(session);

            return GoogleAuthResponse.builder()
                    .token(token)
                    .user(UserResponse.builder()
                            .id(user.getId())
                            .fullName(user.getFullName())
                            .email(user.getEmail())
                            .avatarUrl(user.getAvatarUrl())
                            .bio(user.getBio())
                            .createdAt(user.getCreatedAt() != null ? user.getCreatedAt().atOffset(ZoneOffset.UTC).toLocalDateTime() : null)
                            .hasPassword(user.getPasswordHash() != null)
                            .build())
                    .isNewUser(isNewUser)
                    .build();

        } catch (AppException e) {
            throw e;
        } catch (Exception e) {
            LOG.error("Google authentication failed", e);
            throw new AppException(ErrorCode.GOOGLE_AUTH_FAILED, e.getMessage());
        }
    }

    private String generateUniqueToken() {
        String token;
        do {
            token = UUID.randomUUID().toString();
        } while (sessionRepository.existsByToken(token));
        return token;
    }
}
