package org.group17.service;

import org.group17.dto.request.UpdateStorageSettingsRequest;
import org.group17.dto.response.StorageSettingsResponse;
import org.group17.entity.AppSetting;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.AppSettingRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StorageSettingsServiceTest {

    @Mock
    AppSettingRepository appSettingRepository;

    @InjectMocks
    StorageSettingsService service;

    private Map<String, AppSetting> stubStore() {
        Map<String, AppSetting> store = new HashMap<>();
        lenient().when(appSettingRepository.find(anyString(), anyString()))
                .thenAnswer(inv -> {
                    String key = inv.getArgument(1);
                    AppSetting value = store.get(key);
                    var query = mock(io.quarkus.hibernate.orm.panache.PanacheQuery.class);
                    lenient().when(query.firstResult()).thenReturn(value);
                    return query;
                });
        lenient().doAnswer(inv -> {
            AppSetting setting = inv.getArgument(0);
            store.put(setting.getSettingKey(), setting);
            return null;
        }).when(appSettingRepository).persist(any(AppSetting.class));
        return store;
    }

    @Test
    void defaultsToServerPrimaryAndCloudinaryEnabled() {
        stubStore();
        StorageSettingsResponse settings = service.getSettings();
        assertEquals(StorageSettingsService.PRIMARY_SERVER, settings.getPrimaryStorage());
        assertTrue(settings.isCloudinaryEnabled());
    }

    @Test
    void updatePersistsPrimaryAndCloudinaryToggle() {
        stubStore();
        UpdateStorageSettingsRequest request = new UpdateStorageSettingsRequest();
        request.setPrimaryStorage("cloudinary");
        request.setCloudinaryEnabled(true);

        StorageSettingsResponse updated = service.updateSettings(request);
        assertEquals(StorageSettingsService.PRIMARY_CLOUDINARY, updated.getPrimaryStorage());
        assertTrue(updated.isCloudinaryEnabled());

        StorageSettingsResponse loaded = service.getSettings();
        assertEquals(StorageSettingsService.PRIMARY_CLOUDINARY, loaded.getPrimaryStorage());
    }

    @Test
    void disablingCloudinaryFallsBackPrimaryToServer() {
        stubStore();
        UpdateStorageSettingsRequest request = new UpdateStorageSettingsRequest();
        request.setPrimaryStorage(StorageSettingsService.PRIMARY_CLOUDINARY);
        request.setCloudinaryEnabled(false);

        StorageSettingsResponse updated = service.updateSettings(request);
        assertEquals(StorageSettingsService.PRIMARY_SERVER, updated.getPrimaryStorage());
        assertFalse(updated.isCloudinaryEnabled());
    }

    @Test
    void invalidPrimaryIsRejected() {
        stubStore();
        UpdateStorageSettingsRequest request = new UpdateStorageSettingsRequest();
        request.setPrimaryStorage("DROPBOX");
        AppException ex = assertThrows(AppException.class, () -> service.updateSettings(request));
        assertEquals(ErrorCode.VALIDATION_ERROR, ex.getErrorCode());
    }
}
