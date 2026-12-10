package org.group17.service;

import org.group17.exception.AppException;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Constructor;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Focused white-box tests for filename and extension branches that do not need
 * a database, network service, or Quarkus runtime.
 */
class WhiteBoxMediaValidationTest {

    @Test
    void avatarFilenameHandlesNullAndDotOnlyNames() throws Exception {
        assertEquals("avatar", invoke(UserService.class, "sanitizeFileName", null));
        assertEquals("avatar", invoke(UserService.class, "sanitizeFileName", "..."));
    }

    @Test
    void avatarFilenameRemovesPathAndReplacesUnsafeCharacters() throws Exception {
        assertEquals("avatar_photo.png", invoke(UserService.class, "sanitizeFileName",
                "C:\\upload\\avatar photo.png"));
    }

    @Test
    void avatarExtensionAcceptsAllowedFormatsCaseInsensitively() throws Exception {
        for (String name : new String[]{"a.JPG", "a.jpeg", "a.PNG", "a.GIF", "a.WEBP"}) {
            assertDoesNotThrow(() -> invoke(UserService.class, "validateImageExtension", name));
        }
    }

    @Test
    void avatarExtensionRejectsUnsupportedAndMissingExtensions() {
        for (String name : new String[]{"a.bmp", "a", "a."}) {
            assertThrows(AppException.class,
                    () -> invoke(UserService.class, "validateImageExtension", name));
        }
    }

    @Test
    void postFilenameRemovesTraversalPrefixAndUsesFallbackForDotOnlyName() throws Exception {
        assertEquals("draft__1.png", invoke(PostService.class, "sanitizeFileName",
                "..\\..\\draft #1.png"));
        assertEquals("image", invoke(PostService.class, "sanitizeFileName", "..."));
    }

    @Test
    void postImageExtensionAcceptsJpegAndPng() throws Exception {
        for (String name : new String[]{"photo.JPG", "photo.JPEG", "photo.PNG"}) {
            assertDoesNotThrow(() -> invoke(PostService.class, "validatePostImageExtension", name));
        }
    }

    @Test
    void postImageExtensionRejectsGifAndMissingExtension() {
        for (String name : new String[]{"photo.gif", "photo", "photo."}) {
            assertThrows(AppException.class,
                    () -> invoke(PostService.class, "validatePostImageExtension", name));
        }
    }

    @Test
    void postVideoExtensionCoversAllowedAndRejectedFormats() throws Exception {
        for (String name : new String[]{"clip.MP4", "clip.WEBM", "clip.MOV"}) {
            assertDoesNotThrow(() -> invoke(PostService.class, "validatePostVideoExtension", name));
        }
        assertThrows(AppException.class,
                () -> invoke(PostService.class, "validatePostVideoExtension", "clip.avi"));
    }

    @Test
    void chatFilenameRemovesPathAndLeadingDots() throws Exception {
        assertEquals("avatar.png", invoke(ChatGroupService.class, "sanitizeFileName",
                "C:\\upload\\..\\avatar.png"));
        assertEquals("image", invoke(ChatGroupService.class, "sanitizeFileName", "..."));
    }

    @Test
    void chatImageExtensionCoversAllowedUnsupportedAndMissingBranches() throws Exception {
        for (String name : new String[]{"a.JPG", "a.JPEG", "a.PNG", "a.GIF", "a.WEBP"}) {
            assertDoesNotThrow(() -> invoke(ChatGroupService.class, "validateMessageImageExtension", name));
        }
        for (String name : new String[]{"a.svg", "a", "a."}) {
            assertThrows(AppException.class,
                    () -> invoke(ChatGroupService.class, "validateMessageImageExtension", name));
        }
    }

    private static Object invoke(Class<?> serviceType, String methodName, String argument) throws Exception {
        Constructor<?> constructor = serviceType.getDeclaredConstructor();
        constructor.setAccessible(true);
        Object service = constructor.newInstance();

        Method method = serviceType.getDeclaredMethod(methodName, String.class);
        method.setAccessible(true);
        try {
            return method.invoke(service, (Object) argument);
        } catch (InvocationTargetException exception) {
            Throwable cause = exception.getCause();
            if (cause instanceof RuntimeException runtimeException) {
                throw runtimeException;
            }
            if (cause instanceof Error error) {
                throw error;
            }
            throw exception;
        }
    }
}
