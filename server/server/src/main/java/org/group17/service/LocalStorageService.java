package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.jboss.logging.Logger;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Lưu file người dùng (ảnh/video) trực tiếp trên ổ đĩa của server.
 * File được phục vụ qua Caddy tại đường dẫn /uploads/* với URL tương đối.
 */
@ApplicationScoped
public class LocalStorageService {

    private static final Logger LOG = Logger.getLogger(LocalStorageService.class);

    public static final String URL_PREFIX = "/uploads/";

    private static final Set<String> IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "gif", "webp");
    private static final Set<String> VIDEO_EXTENSIONS = Set.of("mp4", "webm", "mov");
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "jpg", "jpeg", "png", "gif", "webp", "mp4", "webm", "mov");

    @ConfigProperty(name = "app.storage.local-dir", defaultValue = "uploads")
    String localDir;

    public String getBaseDir() {
        String configured = localDir == null ? "" : localDir.trim();
        if (configured.isEmpty()) {
            configured = "uploads";
        }
        return Path.of(configured).toAbsolutePath().normalize().toString();
    }

    public LocalStoredFile storeImage(FileUpload image, String folder, String publicId, String fileName) {
        return store(image, folder, publicId, fileName, false);
    }

    public LocalStoredFile storeVideo(FileUpload video, String folder, String publicId, String fileName) {
        return store(video, folder, publicId, fileName, true);
    }

    private LocalStoredFile store(FileUpload file, String folder, String publicId, String fileName, boolean video) {
        if (file == null || file.filePath() == null || file.size() <= 0) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "File không hợp lệ");
        }

        String safeFileName = sanitizeFileName(fileName, video ? "video.mp4" : "image.jpg");
        String extension = extensionOf(safeFileName);
        if (!ALLOWED_EXTENSIONS.contains(extension) || (video ? !VIDEO_EXTENSIONS.contains(extension)
                : !IMAGE_EXTENSIONS.contains(extension))) {
            throw new AppException(ErrorCode.VALIDATION_ERROR,
                    video ? "Video phải có dạng .mp4, .webm hoặc .mov" : "Chỉ chấp nhận ảnh JPG, PNG, GIF, WEBP");
        }

        validateFileSignature(file.filePath(), extension);

        String normalizedFolder = normalizeFolder(folder);
        String normalizedId = sanitizePublicId(publicId);
        String storedName = normalizedId + "-" + UUID.randomUUID().toString().substring(0, 8) + "." + extension;
        String relativePath = normalizedFolder.isEmpty() ? storedName : normalizedFolder + "/" + storedName;

        Path baseDir = Path.of(getBaseDir());
        Path target = baseDir.resolve(relativePath).normalize();
        if (!target.startsWith(baseDir)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Đường dẫn lưu file không hợp lệ");
        }

        try {
            Files.createDirectories(target.getParent());
            Files.copy(file.filePath(), target, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException exception) {
            LOG.errorf(exception, "Could not store local media file at %s", target);
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Không thể lưu file lên server");
        }

        String url = URL_PREFIX + relativePath.replace('\\', '/');
        return new LocalStoredFile(target.toString(), url);
    }

    public void deleteByPath(String localPath) {
        if (localPath == null || localPath.isBlank()) return;
        try {
            Path baseDir = Path.of(getBaseDir());
            Path target = Path.of(localPath).toAbsolutePath().normalize();
            if (!target.startsWith(baseDir)) {
                LOG.warnf("Refusing to delete file outside uploads dir: %s", localPath);
                return;
            }
            Files.deleteIfExists(target);
        } catch (Exception exception) {
            LOG.warnf("Could not delete local media file %s: %s", localPath, exception.getMessage());
        }
    }

    public void deleteByUrl(String url) {
        if (url == null || !url.startsWith(URL_PREFIX)) return;
        String relativePath = url.substring(URL_PREFIX.length());
        if (relativePath.isBlank()) return;
        Path baseDir = Path.of(getBaseDir());
        Path target = baseDir.resolve(relativePath).normalize();
        if (!target.startsWith(baseDir)) {
            LOG.warnf("Refusing to delete file outside uploads dir: %s", url);
            return;
        }
        deleteByPath(target.toString());
    }

    private void validateFileSignature(Path filePath, String extension) {
        try (InputStream input = Files.newInputStream(filePath)) {
            byte[] header = input.readNBytes(16);
            if (!matchesSignature(header, extension)) {
                throw new AppException(ErrorCode.VALIDATION_ERROR,
                        "Nội dung tệp không đúng định dạng " + extension);
            }
        } catch (AppException exception) {
            throw exception;
        } catch (IOException exception) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Không thể đọc tệp tải lên");
        }
    }

    static boolean matchesSignature(byte[] header, String extension) {
        if (header == null) return false;
        String ext = extension == null ? "" : extension.toLowerCase(Locale.ROOT);
        return switch (ext) {
            case "jpg", "jpeg" -> header.length >= 3
                    && (header[0] & 0xFF) == 0xFF && (header[1] & 0xFF) == 0xD8 && (header[2] & 0xFF) == 0xFF;
            case "png" -> header.length >= 8
                    && (header[0] & 0xFF) == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47
                    && header[4] == 0x0D && header[5] == 0x0A && header[6] == 0x1A && header[7] == 0x0A;
            case "gif" -> header.length >= 6
                    && header[0] == 'G' && header[1] == 'I' && header[2] == 'F' && header[3] == '8'
                    && (header[4] == '7' || header[4] == '9') && header[5] == 'a';
            case "webp" -> header.length >= 12
                    && header[0] == 'R' && header[1] == 'I' && header[2] == 'F' && header[3] == 'F'
                    && header[8] == 'W' && header[9] == 'E' && header[10] == 'B' && header[11] == 'P';
            case "mp4", "mov" -> header.length >= 8
                    && header[4] == 'f' && header[5] == 't' && header[6] == 'y' && header[7] == 'p';
            case "webm" -> header.length >= 4
                    && (header[0] & 0xFF) == 0x1A && (header[1] & 0xFF) == 0x45
                    && (header[2] & 0xFF) == 0xDF && (header[3] & 0xFF) == 0xA3;
            default -> false;
        };
    }

    private String normalizeFolder(String folder) {
        String normalized = folder == null ? "" : folder.trim().replace('\\', '/');
        normalized = normalized.replaceAll("[^A-Za-z0-9_/-]", "_");
        normalized = normalized.replaceAll("/+", "/");
        normalized = normalized.replaceAll("^/|/$", "");
        if (normalized.contains("..")) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Thư mục lưu file không hợp lệ");
        }
        if (normalized.startsWith("social-network/")) {
            normalized = normalized.substring("social-network/".length());
        }
        return normalized;
    }

    private String sanitizePublicId(String publicId) {
        String normalized = publicId == null ? "" : publicId.trim().replaceAll("[^A-Za-z0-9_-]", "_");
        normalized = normalized.replaceAll("_+", "_");
        if (normalized.isBlank() || normalized.equals("_")) {
            return "media";
        }
        return normalized.length() > 80 ? normalized.substring(0, 80) : normalized;
    }

    private String sanitizeFileName(String fileName, String fallback) {
        if (fileName == null || fileName.isBlank()) return fallback;
        String normalized = fileName.replace('\\', '/');
        int slash = normalized.lastIndexOf('/');
        if (slash >= 0) normalized = normalized.substring(slash + 1);
        normalized = normalized.replaceAll("[^A-Za-z0-9._-]", "_");
        while (normalized.startsWith(".")) {
            normalized = normalized.substring(1);
        }
        return normalized.isBlank() ? fallback : normalized;
    }

    private String extensionOf(String fileName) {
        int dot = fileName.lastIndexOf('.');
        if (dot < 0 || dot == fileName.length() - 1) return "";
        return fileName.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    public record LocalStoredFile(String localPath, String url) {
    }
}
