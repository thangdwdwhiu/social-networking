package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import org.group17.dto.request.UpdateStorageSettingsRequest;
import org.group17.dto.response.StorageSettingsResponse;
import org.group17.entity.AppSetting;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.AppSettingRepository;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.Set;

@ApplicationScoped
public class StorageSettingsService {

    public static final String PRIMARY_SERVER = "SERVER";
    public static final String PRIMARY_CLOUDINARY = "CLOUDINARY";
    private static final String KEY_PRIMARY = "storage.primary";
    private static final String KEY_CLOUDINARY_ENABLED = "storage.cloudinary_enabled";
    private static final Set<String> VALID_PRIMARY = Set.of(PRIMARY_SERVER, PRIMARY_CLOUDINARY);

    @Inject
    AppSettingRepository appSettingRepository;

    public StorageSettingsResponse getSettings() {
        if (appSettingRepository == null) {
            return StorageSettingsResponse.builder()
                    .primaryStorage(PRIMARY_SERVER)
                    .cloudinaryEnabled(true)
                    .build();
        }
        String primary = readValue(KEY_PRIMARY, PRIMARY_SERVER).toUpperCase(Locale.ROOT);
        if (!VALID_PRIMARY.contains(primary)) primary = PRIMARY_SERVER;
        boolean cloudinaryEnabled = Boolean.parseBoolean(readValue(KEY_CLOUDINARY_ENABLED, "true"));
        return StorageSettingsResponse.builder()
                .primaryStorage(primary)
                .cloudinaryEnabled(cloudinaryEnabled)
                .build();
    }

    @Transactional
    public StorageSettingsResponse updateSettings(UpdateStorageSettingsRequest request) {
        if (request == null) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Thiết lập lưu trữ không hợp lệ");
        }
        StorageSettingsResponse current = getSettings();
        String primary = request.getPrimaryStorage() == null
                ? current.getPrimaryStorage()
                : request.getPrimaryStorage().trim().toUpperCase(Locale.ROOT);
        if (!VALID_PRIMARY.contains(primary)) {
            throw new AppException(ErrorCode.VALIDATION_ERROR, "Nơi lưu chính không hợp lệ");
        }
        boolean cloudinaryEnabled = request.getCloudinaryEnabled() == null
                ? current.isCloudinaryEnabled()
                : request.getCloudinaryEnabled();
        if (!cloudinaryEnabled && PRIMARY_CLOUDINARY.equals(primary)) {
            // Không thể chọn Cloudinary làm nơi lưu chính khi đã tắt Cloudinary.
            primary = PRIMARY_SERVER;
        }
        setValue(KEY_PRIMARY, primary);
        setValue(KEY_CLOUDINARY_ENABLED, String.valueOf(cloudinaryEnabled));
        return StorageSettingsResponse.builder()
                .primaryStorage(primary)
                .cloudinaryEnabled(cloudinaryEnabled)
                .build();
    }

    private String readValue(String key, String fallback) {
        AppSetting setting = appSettingRepository.find("settingKey", key).firstResult();
        if (setting == null || setting.getSettingValue() == null || setting.getSettingValue().isBlank()) {
            return fallback;
        }
        return setting.getSettingValue().trim();
    }

    private void setValue(String key, String value) {
        AppSetting setting = appSettingRepository.find("settingKey", key).firstResult();
        if (setting == null) {
            setting = AppSetting.builder().settingKey(key).build();
        }
        setting.setSettingValue(value);
        setting.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        appSettingRepository.persist(setting);
    }
}
