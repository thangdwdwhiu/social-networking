package org.group17.exception;

import io.quarkus.hibernate.validator.runtime.jaxrs.ResteasyReactiveViolationException;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Path;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;

import java.util.Comparator;
import java.util.List;

@Provider
public class ValidationExceptionMapper implements ExceptionMapper<ResteasyReactiveViolationException> {

    @Context
    UriInfo uriInfo;

    @Override
    public Response toResponse(ResteasyReactiveViolationException exception) {
        List<FieldErrorResponse> errors = exception.getConstraintViolations()
                .stream()
                .map(this::toFieldError)
                .distinct()
                .sorted(Comparator.comparing(FieldErrorResponse::field).thenComparing(FieldErrorResponse::message))
                .toList();

        return Response
                .status(Response.Status.BAD_REQUEST)
                .entity(ErrorResponseFactory.validation(path(), errors))
                .build();
    }

    private FieldErrorResponse toFieldError(ConstraintViolation<?> violation) {
        return new FieldErrorResponse(extractFieldName(violation.getPropertyPath()), violation.getMessage());
    }

    private String extractFieldName(Path propertyPath) {
        String fieldName = null;

        for (Path.Node node : propertyPath) {
            if (node.getName() != null && !node.getName().isBlank()) {
                fieldName = node.getName();
            }
        }

        return fieldName == null ? "request" : fieldName;
    }

    private String path() {
        return uriInfo == null ? "/" : uriInfo.getPath();
    }
}
