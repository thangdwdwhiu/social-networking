package org.group17.exception;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

@JsonInclude(JsonInclude.Include.NON_EMPTY)
public record ErrorResponse(
        String timestamp,
        int status,
        String error,
        String code,
        String message,
        String path,
        List<FieldErrorResponse> errors
) {
}
