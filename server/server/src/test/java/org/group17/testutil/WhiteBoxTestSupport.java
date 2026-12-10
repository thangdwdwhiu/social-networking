package org.group17.testutil;

import org.jboss.resteasy.reactive.multipart.FileUpload;

import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.nio.file.Path;
import java.util.Arrays;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

/**
 * White-box test support: reflection-based invocation of private methods
 * and manual injection of CDI fields (services use package-private @Inject
 * fields, so plain JUnit + Mockito cannot rely on the CDI container).
 */
public final class WhiteBoxTestSupport {

    private WhiteBoxTestSupport() {
    }

    /** Instantiate a service with its no-arg constructor (skips CDI/DB wiring). */
    public static <T> T instantiate(Class<T> type) {
        try {
            Constructor<T> constructor = type.getDeclaredConstructor();
            constructor.setAccessible(true);
            return constructor.newInstance();
        } catch (Exception e) {
            throw new IllegalStateException("Cannot instantiate " + type.getName(), e);
        }
    }

    /** Set a field by name, regardless of visibility. */
    public static void setField(Object target, String fieldName, Object value) {
        try {
            Field field = target.getClass().getDeclaredField(fieldName);
            field.setAccessible(true);
            field.set(target, value);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot set field " + fieldName, e);
        }
    }

    /** Invoke a private/package-private method and unwrap InvocationTargetException. */
    public static Object invoke(Object target, String methodName, Object... args) {
        try {
            Method method = resolveMethod(target.getClass(), methodName, args);
            method.setAccessible(true);
            return method.invoke(target, args);
        } catch (InvocationTargetException e) {
            Throwable cause = e.getCause();
            if (cause instanceof RuntimeException runtimeException) {
                throw runtimeException;
            }
            if (cause instanceof Error error) {
                throw error;
            }
            throw new IllegalStateException("Unexpected checked exception", cause);
        } catch (Exception e) {
            throw new IllegalStateException("Cannot invoke " + methodName, e);
        }
    }

    private static Method resolveMethod(Class<?> type, String name, Object[] args) {
        Class<?>[] argTypes = Arrays.stream(args)
                .map(arg -> arg == null ? Object.class : arg.getClass())
                .toArray(Class[]::new);
        return findMethod(type, name, argTypes);
    }

    private static Method findMethod(Class<?> type, String name, Class<?>[] argTypes) {
        for (Method m : type.getDeclaredMethods()) {
            if (!m.getName().equals(name)) {
                continue;
            }
            Class<?>[] params = m.getParameterTypes();
            if (params.length != argTypes.length) {
                continue;
            }
            boolean match = true;
            for (int i = 0; i < params.length; i++) {
                if (argTypes[i] == Object.class || params[i].isAssignableFrom(argTypes[i])) {
                    continue;
                }
                match = false;
                break;
            }
            if (match) {
                return m;
            }
        }
        if (type.getSuperclass() != null && type.getSuperclass() != Object.class) {
            return findMethod(type.getSuperclass(), name, argTypes);
        }
        throw new IllegalArgumentException("Method " + name + " not found on " + type.getName());
    }

    /** Build a mocked FileUpload with the given name / size / path. */
    public static FileUpload mockFileUpload(String fileName, long size) {
        FileUpload upload = mock(FileUpload.class);
        lenient().when(upload.fileName()).thenReturn(fileName);
        lenient().when(upload.size()).thenReturn(size);
        lenient().when(upload.filePath()).thenReturn(Path.of("C:/tmp/" + fileName));
        lenient().when(upload.contentType()).thenReturn("image/png");
        return upload;
    }

    /** Build a mocked FileUpload that simulates "no file uploaded". */
    public static FileUpload mockEmptyFileUpload() {
        FileUpload upload = mock(FileUpload.class);
        lenient().when(upload.fileName()).thenReturn(null);
        lenient().when(upload.size()).thenReturn(0L);
        lenient().when(upload.filePath()).thenReturn(null);
        return upload;
    }
}
