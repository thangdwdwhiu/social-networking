package org.group17.exception;

import jakarta.ws.rs.core.Response;

import java.time.Instant;
import java.util.List;

public final class ErrorResponseFactory {

    private ErrorResponseFactory() {
    }


    public static ErrorResponse from(ErrorCode errorCode, String path) {
        return from(errorCode, errorCode.getDefaultMessage(), path);
    }

    public static ErrorResponse from(ErrorCode errorCode, String message, String path) {
        Response.Status status = errorCode.getStatus();

        return new ErrorResponse(
                Instant.now().toString(),
                status.getStatusCode(),
                status.getReasonPhrase(),
                errorCode.getCode(),
                normalizeMessage(message, errorCode.getDefaultMessage()),
                normalizePath(path),
                null
        );
    }

    public static ErrorResponse validation(String path, List<FieldErrorResponse> errors) {
        Response.Status status = ErrorCode.VALIDATION_ERROR.getStatus();

        return new ErrorResponse(
                Instant.now().toString(),
                status.getStatusCode(),
                status.getReasonPhrase(),
                ErrorCode.VALIDATION_ERROR.getCode(),
                ErrorCode.VALIDATION_ERROR.getDefaultMessage(),
                normalizePath(path),
                errors
        );
    }

    public static ErrorResponse fromStatus(Response.StatusType status, String code, String message, String path) {
        return new ErrorResponse(
                Instant.now().toString(),
                status.getStatusCode(),
                status.getReasonPhrase(),
                code,
                normalizeMessage(message, status.getReasonPhrase()),
                normalizePath(path),
                null
        );
    }

    private static String normalizeMessage(String message, String fallback) {
        return message == null || message.isBlank() ? fallback : message;
    }

    private static String normalizePath(String path) {
        if (path == null || path.isBlank()) {
            return "/";
        }

        return path.startsWith("/") ? path : "/" + path;
    }
}
