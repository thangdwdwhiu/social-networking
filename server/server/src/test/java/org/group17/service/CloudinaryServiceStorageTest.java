package org.group17.service;

import org.group17.dto.response.StorageSettingsResponse;
import org.group17.entity.MediaAsset;
import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.group17.repository.MediaAssetRepository;
import org.jboss.resteasy.reactive.multipart.FileUpload;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CloudinaryServiceStorageTest {

    @Mock LocalStorageService localStorageService;
    @Mock StorageSettingsService storageSettingsService;
    @Mock MediaAssetRepository mediaAssetRepository;
    @Mock FileUpload file;
    @Spy @InjectMocks CloudinaryService service;

    private void settings(String primary, boolean cloudEnabled) {
        when(storageSettingsService.getSettings()).thenReturn(StorageSettingsResponse.builder()
                .primaryStorage(primary).cloudinaryEnabled(cloudEnabled).build());
    }

    private LocalStorageService.LocalStoredFile local(String url) {
        return new LocalStorageService.LocalStoredFile("D:/uploads/test.png", url);
    }

    @BeforeEach
    void baseStubs() {
        lenient().when(file.size()).thenReturn(100L);
    }

    @Test
    void serverPrimaryStoresBothAndReturnsLocalUrl() {
        settings("SERVER", true);
        when(localStorageService.storeImage(file, "posts", "id", "a.png"))
                .thenReturn(local("/uploads/posts/a.png"));
        doReturn("https://res.cloudinary.com/demo/a.png")
                .when(service).uploadImageToCloudinary(file, "posts", "id", "a.png");

        String url = service.uploadImage(file, "posts", "id", "a.png");
        assertEquals("/uploads/posts/a.png", url);

        ArgumentCaptor<MediaAsset> captor = ArgumentCaptor.forClass(MediaAsset.class);
        verify(mediaAssetRepository).persist(captor.capture());
        assertEquals("/uploads/posts/a.png", captor.getValue().getLocalUrl());
        assertEquals("https://res.cloudinary.com/demo/a.png", captor.getValue().getCloudinaryUrl());
        assertEquals("IMAGE", captor.getValue().getAssetType());
    }

    @Test
    void cloudinaryPrimaryReturnsCloudUrlButStillMirrorsLocal() {
        settings("CLOUDINARY", true);
        when(localStorageService.storeImage(file, "posts", "id", "a.png"))
                .thenReturn(local("/uploads/posts/a.png"));
        doReturn("https://res.cloudinary.com/demo/a.png")
                .when(service).uploadImageToCloudinary(file, "posts", "id", "a.png");

        String url = service.uploadImage(file, "posts", "id", "a.png");
        assertEquals("https://res.cloudinary.com/demo/a.png", url);
        verify(localStorageService).storeImage(file, "posts", "id", "a.png");
    }

    @Test
    void fallsBackToCloudinaryWhenLocalFails() {
        settings("SERVER", true);
        when(localStorageService.storeImage(file, "posts", "id", "a.png"))
                .thenThrow(new AppException(ErrorCode.INTERNAL_ERROR, "disk full"));
        doReturn("https://res.cloudinary.com/demo/a.png")
                .when(service).uploadImageToCloudinary(file, "posts", "id", "a.png");

        String url = service.uploadImage(file, "posts", "id", "a.png");
        assertEquals("https://res.cloudinary.com/demo/a.png", url);
        verify(mediaAssetRepository).persist(any(MediaAsset.class));
    }

    @Test
    void fallsBackToLocalWhenCloudinaryFails() {
        settings("CLOUDINARY", true);
        when(localStorageService.storeImage(file, "posts", "id", "a.png"))
                .thenReturn(local("/uploads/posts/a.png"));
        doThrow(new AppException(ErrorCode.INTERNAL_ERROR, "cloud down"))
                .when(service).uploadImageToCloudinary(file, "posts", "id", "a.png");

        String url = service.uploadImage(file, "posts", "id", "a.png");
        assertEquals("/uploads/posts/a.png", url);
    }

    @Test
    void throwsWhenBothStoresFail() {
        settings("SERVER", true);
        when(localStorageService.storeImage(file, "posts", "id", "a.png"))
                .thenThrow(new AppException(ErrorCode.INTERNAL_ERROR, "disk full"));
        doThrow(new AppException(ErrorCode.INTERNAL_ERROR, "cloud down"))
                .when(service).uploadImageToCloudinary(file, "posts", "id", "a.png");

        AppException ex = assertThrows(AppException.class,
                () -> service.uploadImage(file, "posts", "id", "a.png"));
        assertEquals(ErrorCode.INTERNAL_ERROR, ex.getErrorCode());
        verify(mediaAssetRepository, never()).persist(any(MediaAsset.class));
    }

    @Test
    void cloudinaryDisabledOnlyUsesServer() {
        settings("SERVER", false);
        when(localStorageService.storeImage(file, "posts", "id", "a.png"))
                .thenReturn(local("/uploads/posts/a.png"));

        String url = service.uploadImage(file, "posts", "id", "a.png");
        assertEquals("/uploads/posts/a.png", url);
        verify(service, never()).uploadImageToCloudinary(any(), anyString(), anyString(), anyString());
    }

    @Test
    void videoServerPrimaryUsesCloudinaryMetadataWhenAvailable() {
        settings("SERVER", true);
        when(localStorageService.storeVideo(file, "posts", "id", "clip.mp4"))
                .thenReturn(new LocalStorageService.LocalStoredFile("D:/uploads/clip.mp4", "/uploads/posts/clip.mp4"));
        doReturn(new CloudinaryService.CloudinaryVideoResult(
                "https://res.cloudinary.com/demo/video.mp4", "https://res.cloudinary.com/demo/thumb.jpg", 12.5))
                .when(service).uploadVideoToCloudinary(file, "posts", "id", "clip.mp4");

        var result = service.uploadVideo(file, "posts", "id", "clip.mp4");
        assertEquals("/uploads/posts/clip.mp4", result.url());
        assertEquals("https://res.cloudinary.com/demo/thumb.jpg", result.thumbnailUrl());
        assertEquals(12.5, result.duration());
    }

    @Test
    void deleteAssetRemovesBothLocalAndCloudinaryCopies() {
        MediaAsset asset = MediaAsset.builder()
                .id(5L)
                .localPath("D:/uploads/posts/a.png")
                .localUrl("/uploads/posts/a.png")
                .cloudinaryUrl("https://res.cloudinary.com/demo/a.png")
                .assetType("IMAGE")
                .build();
        when(mediaAssetRepository.findByAnyUrl("/uploads/posts/a.png")).thenReturn(Optional.of(asset));

        service.deleteAsset("/uploads/posts/a.png");

        verify(localStorageService).deleteByPath("D:/uploads/posts/a.png");
        verify(service).deleteAssetFromCloudinary("https://res.cloudinary.com/demo/a.png");
        verify(mediaAssetRepository).delete(asset);
    }

    @Test
    void deleteLegacyCloudinaryUrlStillWorks() {
        when(mediaAssetRepository.findByAnyUrl("https://res.cloudinary.com/demo/old.png"))
                .thenReturn(Optional.empty());

        service.deleteAsset("https://res.cloudinary.com/demo/old.png");

        verify(service).deleteAssetFromCloudinary("https://res.cloudinary.com/demo/old.png");
        verify(localStorageService, never()).deleteByPath(anyString());
    }

    @Test
    void deleteLocalOnlyUrlDeletesLocalFile() {
        when(mediaAssetRepository.findByAnyUrl("/uploads/avatars/only.png")).thenReturn(Optional.empty());

        service.deleteAsset("/uploads/avatars/only.png");

        verify(localStorageService).deleteByUrl("/uploads/avatars/only.png");
        verify(service, never()).deleteAssetFromCloudinary(anyString());
    }
}
