package org.group17.service;

import org.group17.exception.AppException;
import org.group17.exception.ErrorCode;
import org.jboss.resteasy.reactive.multipart.FileUpload;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class LocalStorageServiceTest {

    @TempDir
    Path tempDir;

    private LocalStorageService serviceWithBase(Path base) {
        LocalStorageService service = new LocalStorageService();
        service.localDir = base.toString();
        return service;
    }

    private FileUpload upload(Path file, String name, long size) {
        FileUpload upload = mock(FileUpload.class);
        when(upload.filePath()).thenReturn(file);
        when(upload.fileName()).thenReturn(name);
        when(upload.size()).thenReturn(size);
        return upload;
    }

    @Test
    void storeImageSavesFileAndReturnsRelativeUrl() throws Exception {
        byte[] png = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
        Path source = tempDir.resolve("source.png");
        Files.write(source, png);
        LocalStorageService service = serviceWithBase(tempDir.resolve("uploads"));

        var stored = service.storeImage(upload(source, "photo.png", png.length),
                "social-network/posts", "post-1", "photo.png");

        assertTrue(stored.url().startsWith("/uploads/posts/post-1-"));
        assertTrue(stored.url().endsWith(".png"));
        Path target = Path.of(stored.localPath());
        assertTrue(Files.exists(target));
        assertArrayEquals(png, Files.readAllBytes(target));
        assertTrue(target.startsWith(tempDir.resolve("uploads").toAbsolutePath().normalize()));
    }

    @Test
    void storeImageRejectsFakeExtension() throws Exception {
        Path source = tempDir.resolve("fake.png");
        Files.writeString(source, "this is not a png file");
        LocalStorageService service = serviceWithBase(tempDir.resolve("uploads"));

        AppException ex = assertThrows(AppException.class, () -> service.storeImage(
                upload(source, "fake.png", Files.size(source)), "posts", "id", "fake.png"));
        assertEquals(ErrorCode.VALIDATION_ERROR, ex.getErrorCode());
        assertFalse(Files.exists(tempDir.resolve("uploads/posts")));
    }

    @Test
    void storeVideoAcceptsMp4SignatureAndRejectsUnsupportedExtension() throws Exception {
        byte[] mp4 = new byte[]{0, 0, 0, 24, 'f', 't', 'y', 'p', 'i', 's', 'o', 'm'};
        Path source = tempDir.resolve("clip.mp4");
        Files.write(source, mp4);
        LocalStorageService service = serviceWithBase(tempDir.resolve("uploads"));

        var stored = service.storeVideo(upload(source, "clip.mp4", mp4.length),
                "social-network/posts", "video-1", "clip.mp4");
        assertTrue(stored.url().startsWith("/uploads/posts/video-1-"));
        assertTrue(Files.exists(Path.of(stored.localPath())));

        AppException ex = assertThrows(AppException.class, () -> service.storeVideo(
                upload(source, "clip.avi", mp4.length), "social-network/posts", "video-2", "clip.avi"));
        assertEquals(ErrorCode.VALIDATION_ERROR, ex.getErrorCode());
    }

    @Test
    void deleteByUrlDeletesStoredFileAndBlocksTraversal() throws Exception {
        byte[] jpg = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10};
        Path source = tempDir.resolve("a.jpg");
        Files.write(source, jpg);
        Path base = tempDir.resolve("uploads");
        LocalStorageService service = serviceWithBase(base);
        var stored = service.storeImage(upload(source, "a.jpg", jpg.length), "avatars", "user-1", "a.jpg");
        Path saved = Path.of(stored.localPath());
        assertTrue(Files.exists(saved));

        service.deleteByUrl("/uploads/avatars/../../outside.jpg");
        service.deleteByUrl(stored.url());
        assertFalse(Files.exists(saved));
        assertTrue(Files.exists(source));
    }

    @Test
    void signatureHelperRecognizesCommonFormats() {
        assertTrue(LocalStorageService.matchesSignature(new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF}, "jpg"));
        assertTrue(LocalStorageService.matchesSignature("GIF89a".getBytes(), "gif"));
        assertTrue(LocalStorageService.matchesSignature("RIFF0000WEBP".getBytes(), "webp"));
        assertFalse(LocalStorageService.matchesSignature("not-an-image".getBytes(), "jpeg"));
        assertFalse(LocalStorageService.matchesSignature(new byte[0], "png"));
    }
}
