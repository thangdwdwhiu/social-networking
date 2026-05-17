package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.core.Response;
import org.group17.dto.request.CreateUserRequest;
import org.group17.dto.request.LoginUserRequest;
import org.group17.dto.response.AuthResponse;
import org.group17.dto.response.UserResponse;
import org.group17.entity.Session;
import org.group17.entity.User;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.dto.response.ProfileResponse;
import org.group17.repository.FriendshipRepository;
import org.group17.repository.SessionRepository;
import org.group17.repository.UserRepository;
import org.group17.security.AuthenticatedSession;
import org.mindrot.jbcrypt.BCrypt;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@ApplicationScoped
public class UserService {

    private static final long SESSION_DURATION_DAYS = 7;

    @Inject
    UserRepository userRepository;

    @Inject
    SessionRepository sessionRepository;

    @Inject
    FriendshipRepository friendshipRepository;

    public List<UserResponse> getAllUsers() {

        List<User> users = userRepository.listAll();


        return users.stream().map(user -> UserResponse.builder()
                .id(user.getId())
                .bio(user.getBio())
                .createdAt(user.getCreatedAt())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .build()
        ).toList();
    }

    @Transactional
    public UserResponse register(CreateUserRequest request) {

        String normalizedEmail = normalizeEmail(request.getEmail());

        boolean emailExists = userRepository
                .findByEmail(normalizedEmail)
                .isPresent();

        if (emailExists) {

            throw new AppException(ErrorCode.EMAIL_ALREADY_EXISTS);
        }

        User user = User.builder()
                .fullName(request.getFullName().trim())
                .email(normalizedEmail)
                .passwordHash(hashPassword(request.getPassword()))
                .avatarUrl("/images/avatar.jpg")
                .bio(null)
                .build();

        userRepository.persist(user);

        return mapToResponse(user);
    }

    @Transactional
    public AuthResponse login(LoginUserRequest request, String deviceInfo, String ipAddress) {

        String normalizedEmail = normalizeEmail(request.getEmail());

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_CREDENTIALS));

        if (!BCrypt.checkpw(request.getPassword(), user.getPasswordHash())) {
            throw new AppException(ErrorCode.INVALID_CREDENTIALS);
        }


        LocalDateTime now = LocalDateTime.now();

        //  Khóa các session cũ trên cùng một thiết bị trước khi cấp cái mới
        // Việc này ngăn chặn tình trạng rác Session khi user login đi login lại nhiều lần
        sessionRepository.update("isActive = false, lastActiveAt = ?1 WHERE user = ?2 AND deviceInfo = ?3 AND isActive = true",
                now, user, deviceInfo);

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

        return AuthResponse.builder()
                .token(token)
                .user(mapToResponse(user))
                .build();
    }

    public AuthenticatedSession requireActiveSession(String token) {

        if (token == null || token.isBlank()) {
            throw new AppException(ErrorCode.MISSING_AUTH_TOKEN);
        }

        Session session = sessionRepository.findActiveByToken(token)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        if (session.getExpiresAt() != null && !session.getExpiresAt().isAfter( LocalDateTime.now())) {
            throw new AppException(ErrorCode.SESSION_EXPIRED);
        }

        return new AuthenticatedSession(token, session.getId(), session.getUser().getId());
    }

    @Transactional
    public void logout(String token) {

        Session session = sessionRepository.findActiveByToken(token)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        session.setIsActive(false);
        session.setLastActiveAt(LocalDateTime.now());
    }
    @Transactional
    public void logoutAllOtherDevices(String currentToken) {

        // 1. Tìm session hiện tại để biết user là ai
        Session currentSession = sessionRepository.findActiveByToken(currentToken)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        User currentUser = currentSession.getUser();

        // 2. Tắt TẤT CẢ các session khác đang active của user này, TRỪ cái hiện tại
        long deactivatedCount = sessionRepository.update(
                "isActive = false, lastActiveAt = ?1 WHERE user = ?2 AND token != ?3 AND isActive = true",
                LocalDateTime.now(), currentUser, currentToken
        );

        System.out.println("Đã đóng " + deactivatedCount + " phiên đăng nhập lạ của user " + currentUser.getId());

        // Ghi chú: Nếu bạn dùng WebSocket, bạn có thể gọi Event Bus ở đây để
        // bắn tín hiệu sang GlobalSocket, ép các Socket có ID tương ứng phải văng ra.
    }

    public ProfileResponse getProfile(Long currentUserId, Long targetUserId) {
        User user = userRepository.findByIdOptional(targetUserId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found"));

        String friendshipStatus = friendshipRepository.findAnyBetween(currentUserId, targetUserId)
                .map(f -> {
                    if ("accepted".equals(f.getStatus())) return "accepted";
                    if ("blocked".equals(f.getStatus())) return "blocked";
                    if (f.getRequester().getId().equals(currentUserId)) return "pending";
                    return "received";
                })
                .orElse("none");

        return ProfileResponse.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .avatarUrl(user.getAvatarUrl())
                .bio(user.getBio())
                .createdAt(toUtcOffset(user.getCreatedAt()))
                .friendshipStatus(friendshipStatus)
                .build();
    }

    public int getSessionCookieMaxAge() {
        return (int) (SESSION_DURATION_DAYS * 24 * 60 * 60);
    }

    private OffsetDateTime toUtcOffset(LocalDateTime value) {
        if (value == null) return null;
        return value.atOffset(ZoneOffset.UTC);
    }

    private UserResponse mapToResponse(User user) {

        return UserResponse.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .avatarUrl(user.getAvatarUrl())
                .bio(user.getBio())
                .createdAt(user.getCreatedAt())
                .build();
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private String hashPassword(String rawPassword) {
        return BCrypt.hashpw(rawPassword, BCrypt.gensalt());
    }

    private String generateUniqueToken() {
        String token;
        do {
            token = UUID.randomUUID().toString();
        } while (sessionRepository.existsByToken(token));
        return token;
    }
}
