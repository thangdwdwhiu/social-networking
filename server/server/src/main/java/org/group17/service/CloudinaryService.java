package org.group17.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.exception.AppException;
import org.group17.dto.response.StorageSettingsResponse;
import org.group17.entity.MediaAsset;
import org.group17.exception.ErrorCode;
import org.group17.repository.MediaAssetRepository;
import org.jboss.logging.Logger;
import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.StringJoiner;
import java.util.TreeMap;
import java.util.UUID;

@ApplicationScoped
public class CloudinaryService {

    private static final Logger LOG = Logger.getLogger(CloudinaryService.class);
    private static final String CLOUDINARY_SCHEME = "cloudinary";
    private static final String CRLF = "\r\n";

    @Inject
    ObjectMapper objectMapper;

    @Inject
    LocalStorageService localStorageService;

    @Inject
    StorageSettingsService storageSettingsService;

    @Inject
    MediaAssetRepository mediaAssetRepository;

    @ConfigProperty(name = "cloudinary.url", defaultValue = "")
    String cloudinaryUrl;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    private volatile CloudinaryConfig cachedConfig;

    /**
     * Lưu ảnh đồng thời lên server (mặc định) và Cloudinary (nếu bật).
     * Nơi lưu chính do admin cấu hình; nếu một nơi lỗi sẽ tự chuyển sang nơi còn lại.
     */
    @Transactional
    public String uploadImage(FileUpload image, String folder, String publicId, String fileName) {
        StorageSettingsResponse settings = resolveStorageSettings();
        boolean cloudEnabled = settings.isCloudinaryEnabled();
        boolean serverPrimary = !cloudEnabled
                || !StorageSettingsService.PRIMARY_CLOUDINARY.equals(settings.getPrimaryStorage());

        LocalStorageService.LocalStoredFile local = null;
        String cloudUrl = null;
        Exception localError = null;
        Exception cloudError = null;

        try {
            local = localStorageService.storeImage(image, folder, publicId, fileName);
        } catch (Exception exception) {
            localError = exception;
            LOG.warnf("Local image upload failed for %s: %s", fileName, exception.getMessage());
        }

        if (cloudEnabled) {
            try {
                cloudUrl = uploadImageToCloudinary(image, folder, publicId, fileName);
            } catch (Exception exception) {
                cloudError = exception;
                LOG.warnf("Cloudinary image upload failed for %s: %s", fileName, exception.getMessage());
            }
        }

        if (local == null && cloudUrl == null) {
            LOG.error("Both local and Cloudinary image upload failed", cloudError != null ? cloudError : localError);
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Không thể lưu ảnh lên server hoặc Cloudinary");
        }

        recordMediaAsset(local, cloudUrl, "IMAGE");

        if (serverPrimary) {
            return local != null ? local.url() : cloudUrl;
        }
        return cloudUrl != null ? cloudUrl : local.url();
    }

    @Transactional
    public CloudinaryVideoResult uploadVideo(FileUpload video, String folder, String publicId, String fileName) {
        StorageSettingsResponse settings = resolveStorageSettings();
        boolean cloudEnabled = settings.isCloudinaryEnabled();
        boolean serverPrimary = !cloudEnabled
                || !StorageSettingsService.PRIMARY_CLOUDINARY.equals(settings.getPrimaryStorage());

        LocalStorageService.LocalStoredFile local = null;
        CloudinaryVideoResult cloudResult = null;
        Exception localError = null;
        Exception cloudError = null;

        try {
            local = localStorageService.storeVideo(video, folder, publicId, fileName);
        } catch (Exception exception) {
            localError = exception;
            LOG.warnf("Local video upload failed for %s: %s", fileName, exception.getMessage());
        }

        if (cloudEnabled) {
            try {
                cloudResult = uploadVideoToCloudinary(video, folder, publicId, fileName);
            } catch (Exception exception) {
                cloudError = exception;
                LOG.warnf("Cloudinary video upload failed for %s: %s", fileName, exception.getMessage());
            }
        }

        if (local == null && cloudResult == null) {
            LOG.error("Both local and Cloudinary video upload failed", cloudError != null ? cloudError : localError);
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Không thể lưu video lên server hoặc Cloudinary");
        }

        recordMediaAsset(local, cloudResult == null ? null : cloudResult.url(), "VIDEO");

        if (serverPrimary && local != null) {
            String thumbnail = cloudResult != null ? cloudResult.thumbnailUrl() : null;
            double duration = cloudResult != null ? cloudResult.duration() : 0;
            return new CloudinaryVideoResult(local.url(), thumbnail, duration);
        }
        if (cloudResult != null) {
            return cloudResult;
        }
        return new CloudinaryVideoResult(local.url(), null, 0);
    }

    /**
     * Xóa media trên tất cả các nơi đã lưu (server + Cloudinary) để tránh file mồ côi.
     */
    @Transactional
    public void deleteAsset(String url) {
        if (url == null || url.isBlank()) return;

        MediaAsset asset = null;
        if (mediaAssetRepository != null) {
            try {
                asset = mediaAssetRepository.findByAnyUrl(url).orElse(null);
            } catch (Exception exception) {
                LOG.warnf("Could not look up media asset %s: %s", url, exception.getMessage());
            }
        }

        if (asset != null) {
            try {
                if (asset.getLocalPath() != null && !asset.getLocalPath().isBlank()) {
                    localStorageService.deleteByPath(asset.getLocalPath());
                } else if (asset.getLocalUrl() != null) {
                    localStorageService.deleteByUrl(asset.getLocalUrl());
                }
            } catch (Exception exception) {
                LOG.warnf("Local media delete error for %s: %s", url, exception.getMessage());
            }
            if (asset.getCloudinaryUrl() != null && !asset.getCloudinaryUrl().isBlank()) {
                try {
                    deleteAssetFromCloudinary(asset.getCloudinaryUrl());
                } catch (Exception exception) {
                    LOG.warnf("Cloudinary media delete error for %s: %s", asset.getCloudinaryUrl(), exception.getMessage());
                }
            }
            if (mediaAssetRepository != null) {
                try {
                    mediaAssetRepository.delete(asset);
                } catch (Exception exception) {
                    LOG.warnf("Could not delete media asset row for %s: %s", url, exception.getMessage());
                }
            }
            return;
        }

        if (url.startsWith(LocalStorageService.URL_PREFIX)) {
            try {
                localStorageService.deleteByUrl(url);
            } catch (Exception exception) {
                LOG.warnf("Local media delete error for %s: %s", url, exception.getMessage());
            }
            return;
        }

        try {
            deleteAssetFromCloudinary(url);
        } catch (Exception exception) {
            LOG.warnf("Cloudinary media delete error for %s: %s", url, exception.getMessage());
        }
    }

    private StorageSettingsResponse resolveStorageSettings() {
        if (storageSettingsService == null) {
            return StorageSettingsResponse.builder()
                    .primaryStorage(StorageSettingsService.PRIMARY_SERVER)
                    .cloudinaryEnabled(true)
                    .build();
        }
        try {
            StorageSettingsResponse settings = storageSettingsService.getSettings();
            if (settings != null) return settings;
        } catch (Exception exception) {
            LOG.warnf("Could not read storage settings, using SERVER default: %s", exception.getMessage());
        }
        return StorageSettingsResponse.builder()
                .primaryStorage(StorageSettingsService.PRIMARY_SERVER)
                .cloudinaryEnabled(true)
                .build();
    }

    private void recordMediaAsset(LocalStorageService.LocalStoredFile local, String cloudinaryUrl, String assetType) {
        if (mediaAssetRepository == null) return;
        if (local == null && (cloudinaryUrl == null || cloudinaryUrl.isBlank())) return;
        try {
            mediaAssetRepository.persist(MediaAsset.builder()
                    .localPath(local != null ? local.localPath() : null)
                    .localUrl(local != null ? local.url() : null)
                    .cloudinaryUrl(cloudinaryUrl)
                    .assetType(assetType)
                    .build());
        } catch (Exception exception) {
            LOG.warnf("Could not record media asset metadata: %s", exception.getMessage());
        }
    }

    String uploadImageToCloudinary(FileUpload image, String folder, String publicId, String fileName) {
        CloudinaryConfig config = getConfig();

        Map<String, String> signedParams = new TreeMap<>();
        signedParams.put("folder", normalizeFolder(folder));
        signedParams.put("public_id", normalizePublicId(publicId));
        signedParams.put("timestamp", String.valueOf(Instant.now().getEpochSecond()));

        Map<String, String> fields = new LinkedHashMap<>(signedParams);
        fields.put("api_key", config.apiKey());
        fields.put("signature", sign(signedParams, config.apiSecret()));

        MultipartBody multipartBody;
        try {
            multipartBody = buildMultipartBody(fields, image, fileName);
        } catch (IOException exception) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Could not read image file");
        }

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://api.cloudinary.com/v1_1/" + config.cloudName() + "/image/upload"))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "multipart/form-data; boundary=" + multipartBody.boundary())
                .POST(multipartBody.bodyPublisher())
                .build();

        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                LOG.errorf("Cloudinary upload failed with status %d: %s",
                        response.statusCode(),
                        abbreviate(response.body()));
                throw new AppException(ErrorCode.INTERNAL_ERROR, "Could not upload image to Cloudinary");
            }

            JsonNode responseBody = objectMapper.readTree(response.body());
            String secureUrl = textValue(responseBody, "secure_url");
            if (secureUrl != null) {
                return secureUrl;
            }

            String fallbackUrl = textValue(responseBody, "url");
            if (fallbackUrl != null) {
                return fallbackUrl;
            }

            throw new AppException(ErrorCode.INTERNAL_ERROR, "Cloudinary response did not include an image URL");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Cloudinary upload was interrupted");
        } catch (IOException exception) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Could not upload image to Cloudinary");
        }
    }

    private CloudinaryConfig getConfig() {
        String source = cloudinaryUrl == null ? "" : cloudinaryUrl.trim();
        if (source.isBlank()) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Cloudinary URL is not configured");
        }

        CloudinaryConfig currentConfig = cachedConfig;
        if (currentConfig != null && currentConfig.source().equals(source)) {
            return currentConfig;
        }

        synchronized (this) {
            currentConfig = cachedConfig;
            if (currentConfig != null && currentConfig.source().equals(source)) {
                return currentConfig;
            }

            cachedConfig = parseConfig(source);
            return cachedConfig;
        }
    }

    private CloudinaryConfig parseConfig(String source) {
        URI uri;
        try {
            uri = URI.create(source);
        } catch (IllegalArgumentException exception) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Cloudinary URL is invalid");
        }

        String userInfo = uri.getUserInfo();
        int separatorIndex = userInfo == null ? -1 : userInfo.indexOf(':');
        if (!CLOUDINARY_SCHEME.equalsIgnoreCase(uri.getScheme())
                || isBlank(uri.getHost())
                || separatorIndex <= 0
                || separatorIndex == userInfo.length() - 1) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Cloudinary URL is invalid");
        }

        return new CloudinaryConfig(
                source,
                uri.getHost(),
                userInfo.substring(0, separatorIndex),
                userInfo.substring(separatorIndex + 1)
        );
    }

    private MultipartBody buildMultipartBody(Map<String, String> fields, FileUpload image, String fileName)
            throws IOException {
        String boundary = "----SocialNetworkBoundary" + UUID.randomUUID();
        ArrayList<byte[]> body = new ArrayList<>();

        for (Map.Entry<String, String> field : fields.entrySet()) {
            body.add(("--" + boundary + CRLF).getBytes(StandardCharsets.UTF_8));
            body.add(("Content-Disposition: form-data; name=\"" + field.getKey() + "\"" + CRLF + CRLF)
                    .getBytes(StandardCharsets.UTF_8));
            body.add(field.getValue().getBytes(StandardCharsets.UTF_8));
            body.add(CRLF.getBytes(StandardCharsets.UTF_8));
        }

        body.add(("--" + boundary + CRLF).getBytes(StandardCharsets.UTF_8));
        body.add(("Content-Disposition: form-data; name=\"file\"; filename=\"" + fileName + "\"" + CRLF)
                .getBytes(StandardCharsets.UTF_8));
        body.add(("Content-Type: " + contentTypeFor(fileName) + CRLF + CRLF).getBytes(StandardCharsets.UTF_8));
        body.add(Files.readAllBytes(image.filePath()));
        body.add(CRLF.getBytes(StandardCharsets.UTF_8));
        body.add(("--" + boundary + "--" + CRLF).getBytes(StandardCharsets.UTF_8));

        return new MultipartBody(boundary, HttpRequest.BodyPublishers.ofByteArrays(body));
    }

    private String sign(Map<String, String> params, String apiSecret) {
        StringJoiner payload = new StringJoiner("&");
        params.entrySet().stream()
                .filter(entry -> !isBlank(entry.getValue()))
                .forEach(entry -> payload.add(entry.getKey() + "=" + entry.getValue()));

        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-1");
            byte[] hash = digest.digest((payload + apiSecret).getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte currentByte : hash) {
                hex.append(String.format("%02x", currentByte));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException exception) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Could not sign Cloudinary upload");
        }
    }

    private String normalizeFolder(String folder) {
        String normalizedFolder = folder == null ? "" : folder.trim().replace('\\', '/');
        normalizedFolder = normalizedFolder.replaceAll("[^A-Za-z0-9_/-]", "_");
        normalizedFolder = normalizedFolder.replaceAll("/+", "/");
        normalizedFolder = normalizedFolder.replaceAll("^/|/$", "");

        if (normalizedFolder.isBlank()) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Cloudinary folder is not configured");
        }

        return normalizedFolder;
    }

    private String normalizePublicId(String publicId) {
        String normalizedPublicId = publicId == null ? "" : publicId.trim();
        normalizedPublicId = normalizedPublicId.replaceAll("[^A-Za-z0-9_-]", "_");

        if (normalizedPublicId.isBlank()) {
            return UUID.randomUUID().toString();
        }

        return normalizedPublicId;
    }

    private String contentTypeFor(String fileName) {
        String lowerCaseName = fileName == null ? "" : fileName.toLowerCase();
        if (lowerCaseName.endsWith(".png")) {
            return "image/png";
        }
        if (lowerCaseName.endsWith(".gif")) {
            return "image/gif";
        }
        if (lowerCaseName.endsWith(".webp")) {
            return "image/webp";
        }
        return "image/jpeg";
    }

    private String textValue(JsonNode node, String fieldName) {
        String value = node.path(fieldName).asText(null);
        return isBlank(value) ? null : value;
    }

    CloudinaryVideoResult uploadVideoToCloudinary(FileUpload video, String folder, String publicId, String fileName) {
        CloudinaryConfig config = getConfig();

        Map<String, String> signedParams = new TreeMap<>();
        signedParams.put("folder", normalizeFolder(folder));
        signedParams.put("public_id", normalizePublicId(publicId));
        signedParams.put("timestamp", String.valueOf(Instant.now().getEpochSecond()));

        Map<String, String> fields = new LinkedHashMap<>(signedParams);
        fields.put("api_key", config.apiKey());
        fields.put("resource_type", "video");
        fields.put("signature", sign(signedParams, config.apiSecret()));

        MultipartBody multipartBody;
        try {
            multipartBody = buildMultipartBody(fields, video, fileName);
        } catch (IOException exception) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Could not read video file");
        }

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://api.cloudinary.com/v1_1/" + config.cloudName() + "/video/upload"))
                .timeout(Duration.ofSeconds(60))
                .header("Content-Type", "multipart/form-data; boundary=" + multipartBody.boundary())
                .POST(multipartBody.bodyPublisher())
                .build();

        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                LOG.errorf("Cloudinary video upload failed with status %d: %s",
                        response.statusCode(), abbreviate(response.body()));
                throw new AppException(ErrorCode.INTERNAL_ERROR, "Could not upload video to Cloudinary");
            }

            JsonNode responseBody = objectMapper.readTree(response.body());
            String secureUrl = textValue(responseBody, "secure_url");
            if (secureUrl == null) {
                secureUrl = textValue(responseBody, "url");
            }

            String thumbnail = textValue(responseBody, "thumbnail_url");
            if (thumbnail == null) {
                String videoSecureUrl = textValue(responseBody, "secure_url");
                if (videoSecureUrl != null) {
                    thumbnail = videoSecureUrl.replace("/upload/", "/upload/w_400/");
                    int dot = thumbnail.lastIndexOf('.');
                    if (dot > 0) thumbnail = thumbnail.substring(0, dot) + ".jpg";
                }
            }

            double duration = 0;
            JsonNode durationNode = responseBody.path("duration");
            if (!durationNode.isMissingNode()) {
                duration = durationNode.asDouble(0);
            }

            return new CloudinaryVideoResult(secureUrl, thumbnail, duration);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Cloudinary video upload was interrupted");
        } catch (IOException exception) {
            throw new AppException(ErrorCode.INTERNAL_ERROR, "Could not upload video to Cloudinary");
        }
    }

    void deleteAssetFromCloudinary(String url) {
        if (url == null || url.isBlank()) return;

        CloudinaryConfig config = getConfig();
        String publicId = extractPublicId(url);
        if (publicId == null) return;

        String resourceType = url.contains("/image/upload/") ? "image" : "video";

        Map<String, String> signedParams = new TreeMap<>();
        signedParams.put("public_id", publicId);
        signedParams.put("timestamp", String.valueOf(Instant.now().getEpochSecond()));

        Map<String, String> fields = new LinkedHashMap<>(signedParams);
        fields.put("api_key", config.apiKey());
        fields.put("signature", sign(signedParams, config.apiSecret()));

        MultipartBody multipartBody = buildTextBody(fields);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://api.cloudinary.com/v1_1/" + config.cloudName() + "/" + resourceType + "/destroy"))
                .timeout(Duration.ofSeconds(15))
                .header("Content-Type", "multipart/form-data; boundary=" + multipartBody.boundary())
                .POST(multipartBody.bodyPublisher())
                .build();

        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                LOG.warnf("Cloudinary delete failed for %s: %d %s", publicId, response.statusCode(), abbreviate(response.body()));
            }
        } catch (Exception e) {
            LOG.warnf("Cloudinary delete error for %s: %s", publicId, e.getMessage());
        }
    }

    private String extractPublicId(String url) {
        int uploadIndex = url.indexOf("/upload/");
        if (uploadIndex < 0) return null;

        String afterUpload = url.substring(uploadIndex + 8);
        if (afterUpload.startsWith("v") && afterUpload.length() > 1) {
            int nextSlash = afterUpload.indexOf('/');
            if (nextSlash > 0 && nextSlash < 15) {
                afterUpload = afterUpload.substring(nextSlash + 1);
            }
        }

        int dotIndex = afterUpload.lastIndexOf('.');
        if (dotIndex > 0) {
            afterUpload = afterUpload.substring(0, dotIndex);
        }

        return afterUpload.isBlank() ? null : afterUpload;
    }

    private MultipartBody buildTextBody(Map<String, String> fields) {
        String boundary = "----SocialNetworkBoundary" + UUID.randomUUID();
        ArrayList<byte[]> body = new ArrayList<>();
        String CRLF = "\r\n";
        for (Map.Entry<String, String> field : fields.entrySet()) {
            body.add(("--" + boundary + CRLF).getBytes(StandardCharsets.UTF_8));
            body.add(("Content-Disposition: form-data; name=\"" + field.getKey() + "\"" + CRLF + CRLF)
                    .getBytes(StandardCharsets.UTF_8));
            body.add(field.getValue().getBytes(StandardCharsets.UTF_8));
            body.add(CRLF.getBytes(StandardCharsets.UTF_8));
        }
        body.add(("--" + boundary + "--" + CRLF).getBytes(StandardCharsets.UTF_8));
        return new MultipartBody(boundary, HttpRequest.BodyPublishers.ofByteArrays(body));
    }

    private String abbreviate(String value) {
        if (value == null || value.length() <= 500) {
            return value;
        }

        return value.substring(0, 500);
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private record MultipartBody(String boundary, HttpRequest.BodyPublisher bodyPublisher) {
    }

    private record CloudinaryConfig(String source, String cloudName, String apiKey, String apiSecret) {
    }

    public record CloudinaryVideoResult(String url, String thumbnailUrl, double duration) {
    }
}

