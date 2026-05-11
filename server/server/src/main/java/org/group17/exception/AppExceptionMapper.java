package org.group17.exception;

import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;

@Provider
public class AppExceptionMapper implements ExceptionMapper<AppException> {

    @Context
    UriInfo uriInfo;

    @Override
    public Response toResponse(AppException exception) {
        ErrorCode errorCode = exception.getErrorCode();

        return Response
                .status(errorCode.getStatus())
                .entity(ErrorResponseFactory.from(errorCode, exception.getMessage(), path()))
                .build();
    }

    private String path() {
        return uriInfo == null ? "/" : uriInfo.getPath();
    }
}
