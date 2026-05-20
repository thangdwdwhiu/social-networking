package org.group17.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.quarkus.mailer.Mail;
import io.quarkus.mailer.Mailer;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.dto.request.CreateUserRequest;
import org.group17.dto.request.LoginUserRequest;
import org.group17.dto.response.AuthResponse;
import org.group17.dto.response.AvatarUpdateResponse;
import org.group17.dto.response.BioUpdateResponse;
import org.group17.dto.response.NameUpdateResponse;
import org.group17.dto.response.PasswordChangeResponse;
import org.group17.dto.response.SessionActionResponse;
import org.group17.dto.response.SessionResponse;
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
import org.group17.websocket.ConnectionRegistry;
import org.jboss.resteasy.reactive.multipart.FileUpload;
import org.mindrot.jbcrypt.BCrypt;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@ApplicationScoped
public class UserService {

    private static final long SESSION_DURATION_DAYS = 7;
    private static final String AVATAR_CLOUDINARY_FOLDER = "social-network/avatars";
    private static final Set<String> ALLOWED_AVATAR_EXTENSIONS = Set.of("jpg", "jpeg", "png", "gif", "webp");

    @Inject
    UserRepository userRepository;

    @Inject
    SessionRepository sessionRepository;

    @Inject
    FriendshipRepository friendshipRepository;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Inject
    ObjectMapper objectMapper;

    @Inject
    CloudinaryService cloudinaryService;

    // Inject Mailer để gửi email
    @Inject
    Mailer mailer;

    @ConfigProperty(name = "app.user.default-avatar-url", defaultValue = "https://ui-avatars.com/api/?name=User&background=e5e7eb&color=111827")
    String defaultAvatarUrl;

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
                .avatarUrl(defaultAvatarUrl)
                .bio(null)
                .build();


        String otp = String.format("%06d", new java.util.Random().nextInt(999999));

        user.setVerified(false);
        user.setVerificationCode(otp);
        user.setCodeExpiresAt(LocalDateTime.now().plusMinutes(10));

        userRepository.persist(user);


        String emailBody = "Chào " + user.getFullName() + ",\n\n"
                + "Mã xác nhận đăng ký tài khoản Mạng xã hội Mini của bạn là: " + otp + "\n"
                + "Mã này sẽ hết hạn sau 10 phút.\n\n"
                + "Trân trọng,\nĐội ngũ Mini Social Network";

        mailer.send(Mail.withText(normalizedEmail, "Mã xác nhận đăng ký - Mini Social Network", emailBody));

        return mapToResponse(user);
    }

    @Transactional
    public void verifyOtp(String email, String otp) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "Không tìm thấy tài khoản với email này."));

        if (user.isVerified()) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Tài khoản này đã được xác thực trước đó.");
        }

        if (user.getVerificationCode() == null || !user.getVerificationCode().equals(otp)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Mã xác nhận không hợp lệ hoặc đã nhập sai.");
        }

        if (user.getCodeExpiresAt() == null || user.getCodeExpiresAt().isBefore(LocalDateTime.now())) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Mã xác nhận đã hết hạn. Vui lòng thử đăng ký lại.");
        }

        // Cập nhật trạng thái thành công
        user.setVerified(true);
        user.setVerificationCode(null);
        user.setCodeExpiresAt(null);
        userRepository.persist(user);
    }

    @Transactional
    public AuthResponse login(LoginUserRequest request, String deviceInfo, String ipAddress) {

        String normalizedEmail = normalizeEmail(request.getEmail());

        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_CREDENTIALS));

        if (user.getPasswordHash() == null || user.getPasswordHash().startsWith("__GOOGLE_AUTH__")) {
            throw new AppException(ErrorCode.GOOGLE_ACCOUNT_ONLY);
        }

        if (!BCrypt.checkpw(request.getPassword(), user.getPasswordHash())) {
            throw new AppException(ErrorCode.INVALID_CREDENTIALS);
        }

        // Kiểm tra xem tài khoản đã được xác thực OTP chưa
        if (!user.isVerified()) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Tài khoản chưa được xác thực email. Vui lòng kiểm tra hộp thư của bạn.");
        }

        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);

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

        if (session.getExpiresAt() != null && !session.getExpiresAt().isAfter( LocalDateTime.now(ZoneOffset.UTC))) {
            throw new AppException(ErrorCode.SESSION_EXPIRED);
        }

        return new AuthenticatedSession(token, session.getId(), session.getUser().getId());
    }

    @Transactional
    public void logout(String token) {

        Session session = sessionRepository.findActiveByToken(token)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        session.setIsActive(false);
        session.setLastActiveAt(LocalDateTime.now(ZoneOffset.UTC));
    }

    @Transactional
    public void logoutAllOtherDevices(String currentToken) {

        Session currentSession = sessionRepository.findActiveByToken(currentToken)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));

        User currentUser = currentSession.getUser();

        long deactivatedCount = sessionRepository.update(
                "isActive = false, lastActiveAt = ?1 WHERE user = ?2 AND token != ?3 AND isActive = true",
                LocalDateTime.now(ZoneOffset.UTC), currentUser, currentToken
        );

        System.out.println("Đã đóng " + deactivatedCount + " phiên đăng nhập lạ của user " + currentUser.getId());
    }

    @Transactional
    public List<Long> getFriendIds(Long userId) {
        User user = userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "User not found"));
        List<Long> ids = user.getSentFriendRequests().stream()
                .filter(f -> "accepted".equals(f.getStatus()))
                .map(f -> f.getAddressee().getId())
                .collect(Collectors.toList());
        ids.addAll(user.getReceivedFriendRequests().stream()
                .filter(f -> "accepted".equals(f.getStatus()))
                .map(f -> f.getRequester().getId())
                .toList());
        return ids;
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
                .isOnline(connectionRegistry.isUserOnline(targetUserId))
                .lastSeen(user.getLastSeen() != null ? user.getLastSeen().toString() : null)
                .build();
    }

    @Transactional
    public AvatarUpdateResponse updateAvatar(Long userId, FileUpload image) {
        User user = findUserOrThrow(userId);

        if (!hasAvatarImage(image)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Avatar image is required");
        }

        String safeFileName = sanitizeFileName(image.fileName());
        validateImageExtension(safeFileName);

        String avatarUrl = cloudinaryService.uploadImage(
                image,
                AVATAR_CLOUDINARY_FOLDER,
                "user-" + userId + "-" + UUID.randomUUID(),
                safeFileName
        );

        user.setAvatarUrl(avatarUrl);
        userRepository.persist(user);

        return AvatarUpdateResponse.builder()
                .success(true)
                .avatarUrl(avatarUrl)
                .build();
    }

    @Transactional
    public NameUpdateResponse updateName(Long userId, String fullName) {
        User user = findUserOrThrow(userId);
        user.setFullName(fullName.trim());
        userRepository.persist(user);

        return NameUpdateResponse.builder()
                .success(true)
                .fullName(user.getFullName())
                .build();
    }

    @Transactional
    public BioUpdateResponse updateBio(Long userId, String bio) {
        User user = findUserOrThrow(userId);
        user.setBio(bio == null || bio.isBlank() ? null : bio.trim());
        userRepository.persist(user);

        return BioUpdateResponse.builder()
                .success(true)
                .bio(user.getBio())
                .build();
    }

    @Transactional
    public PasswordChangeResponse changePassword(Long userId, String oldPassword, String newPassword) {
        User user = findUserOrThrow(userId);

        if (user.getPasswordHash() == null) {
            throw new AppException(ErrorCode.GOOGLE_ACCOUNT_ONLY);
        }

        if (!BCrypt.checkpw(oldPassword, user.getPasswordHash())) {
            throw new AppException(ErrorCode.OLD_PASSWORD_INCORRECT);
        }

        user.setPasswordHash(hashPassword(newPassword));
        userRepository.persist(user);

        return PasswordChangeResponse.builder()
                .success(true)
                .build();
    }

    @Transactional
    public void updateLastSeen(Long userId, LocalDateTime lastSeen) {
        User.update("lastSeen = ?1 where id = ?2", lastSeen, userId);
    }

    public List<SessionResponse> getActiveSessions(Long userId, String currentToken) {
        List<Session> sessions = sessionRepository.listActiveByUserId(userId);
        return sessions.stream().map(s -> SessionResponse.builder()
                .id(s.getId())
                .deviceInfo(s.getDeviceInfo())
                .ipAddress(s.getIpAddress())
                .lastActiveAt(s.getLastActiveAt() != null ? s.getLastActiveAt().atOffset(ZoneOffset.UTC) : null)
                .isCurrentDevice(s.getToken().equals(currentToken))
                .build()
        ).toList();
    }

    @Transactional
    public SessionActionResponse revokeSession(Long userId, Long sessionId, String currentToken) {
        Session session = sessionRepository.findByIdOptional(sessionId)
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "Session not found"));

        if (!session.getUser().getId().equals(userId)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Session does not belong to user");
        }

        boolean isSelfRevoke = session.getToken().equals(currentToken);

        session.setIsActive(false);
        session.setLastActiveAt(LocalDateTime.now(ZoneOffset.UTC));
        sessionRepository.persist(session);

        return SessionActionResponse.builder()
                .success(true)
                .message(isSelfRevoke ? "Đã đăng xuất thiết bị này." : "Đã đăng xuất thiết bị thành công.")
                .build();
    }

    @Transactional
    public SessionActionResponse logoutAllSessions(Long userId, String currentToken) {
        List<Session> otherSessions = sessionRepository.listActiveByUserIdExcludingToken(userId, currentToken);
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        for (Session s : otherSessions) {
            s.setIsActive(false);
            s.setLastActiveAt(now);
        }
        sessionRepository.persist(otherSessions);

        sendLogoutWebSocket(userId);

        return SessionActionResponse.builder()
                .success(true)
                .message("Đã đăng xuất khỏi tất cả các thiết bị.")
                .build();
    }

    private void sendLogoutWebSocket(Long userId) {
        try {
            String json = objectMapper.writeValueAsString(Map.of("type", "logout"));
            connectionRegistry.sendToUser(userId, json);
        } catch (Exception e) {
            // silently ignore
        }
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
                .hasPassword(user.getPasswordHash() != null)
                .build();
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }

    private String hashPassword(String rawPassword) {
        return BCrypt.hashpw(rawPassword, BCrypt.gensalt());
    }

    private User findUserOrThrow(Long userId) {
        return userRepository.findByIdOptional(userId)
                .orElseThrow(() -> new AppException(ErrorCode.INVALID_SESSION));
    }

    private String sanitizeFileName(String fileName) {
        if (fileName == null) return "avatar";
        String normalized = fileName.replace('\\', '/');
        int separatorIndex = normalized.lastIndexOf('/');
        if (separatorIndex >= 0) {
            normalized = normalized.substring(separatorIndex + 1);
        }
        String safe = normalized.replaceAll("[^A-Za-z0-9._-]", "_");
        while (safe.startsWith(".")) {
            safe = safe.substring(1);
        }
        return safe.isBlank() ? "avatar" : safe;
    }

    private boolean hasAvatarImage(FileUpload image) {
        return image != null
                && image.filePath() != null
                && image.fileName() != null
                && !image.fileName().isBlank()
                && image.size() > 0;
    }

    private void validateImageExtension(String fileName) {
        String ext = extensionOf(fileName);
        if (!ALLOWED_AVATAR_EXTENSIONS.contains(ext)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "ảnh phải có dạng .jpg, .jpeg, .png, .gif, or .webp");
        }
    }

    private String extensionOf(String fileName) {
        int dotIndex = fileName.lastIndexOf('.');
        if (dotIndex < 0 || dotIndex == fileName.length() - 1) {
            return "";
        }
        return fileName.substring(dotIndex + 1).toLowerCase(Locale.ROOT);
    }

    private String generateUniqueToken() {
        String token;
        do {
            token = UUID.randomUUID().toString();
        } while (sessionRepository.existsByToken(token));
        return token;
    }
    @Transactional
    public void requestPasswordReset(String email) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "Không tìm thấy tài khoản nào với email này."));

        // Chặn người dùng đăng nhập bằng Google (vì họ không có mật khẩu)
        if (user.getPasswordHash() == null || user.getPasswordHash().startsWith("__GOOGLE_AUTH__")) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Tài khoản này được đăng nhập bằng Google, không thể đổi mật khẩu.");
        }

        // Tạo mã OTP 6 số
        String otp = String.format("%06d", new java.util.Random().nextInt(999999));

        user.setVerificationCode(otp);
        user.setCodeExpiresAt(LocalDateTime.now().plusMinutes(10));
        userRepository.persist(user);

        // Gửi email
        String emailBody = "Chào " + user.getFullName() + ",\n\n"
                + "Bạn đã yêu cầu đặt lại mật khẩu. Mã xác nhận (OTP) của bạn là: " + otp + "\n"
                + "Mã này sẽ hết hạn sau 10 phút. Nếu bạn không yêu cầu đổi mật khẩu, vui lòng bỏ qua email này.\n\n"
                + "Trân trọng,\nĐội ngũ Mini Social Network";

        mailer.send(Mail.withText(user.getEmail(), "Yêu cầu đặt lại mật khẩu", emailBody));
    }

    @Transactional
    public void resetPassword(String email, String otp, String newPassword) {
        User user = userRepository.findByEmail(normalizeEmail(email))
                .orElseThrow(() -> new AppException(ErrorCode.VALIDATION_ERROR, "Không tìm thấy tài khoản."));

        if (user.getVerificationCode() == null || !user.getVerificationCode().equals(otp)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Mã xác nhận không hợp lệ hoặc đã nhập sai.");
        }

        if (user.getCodeExpiresAt() == null || user.getCodeExpiresAt().isBefore(LocalDateTime.now())) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Mã xác nhận đã hết hạn. Vui lòng thử lại.");
        }

        // Cập nhật mật khẩu mới và xóa mã OTP
        user.setPasswordHash(hashPassword(newPassword));
        user.setVerificationCode(null);
        user.setCodeExpiresAt(null);
        userRepository.persist(user);

        // (Tùy chọn bảo mật) Đăng xuất mọi thiết bị cũ để bắt đăng nhập lại bằng mật khẩu mới
        sessionRepository.update("isActive = false WHERE user = ?1", user);
    }
}