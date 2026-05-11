package org.group17.exception;

import jakarta.ws.rs.WebApplicationException;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;

@Provider
public class WebApplicationExceptionMapper implements ExceptionMapper<WebApplicationException> {

    @Context
    UriInfo uriInfo;

    @Override
    public Response toResponse(WebApplicationException exception) {
        Response originalResponse = exception.getResponse();
        Response.StatusType status = originalResponse == null
                ? Response.Status.INTERNAL_SERVER_ERROR
                : originalResponse.getStatusInfo();

        return Response
                .status(status)
                .entity(ErrorResponseFactory.fromStatus(status, codeFor(status.getStatusCode()), status.getReasonPhrase(), path()))
                .build();
    }

    private String codeFor(int statusCode) {
        return switch (statusCode) {
            case 400 -> "BAD_REQUEST";
            case 401 -> "UNAUTHORIZED";
            case 403 -> "FORBIDDEN";
            case 404 -> "NOT_FOUND";
            case 405 -> "METHOD_NOT_ALLOWED";
            case 415 -> "UNSUPPORTED_MEDIA_TYPE";
            default -> ErrorCode.HTTP_ERROR.getCode();
        };
    }

    private String path() {
        return uriInfo == null ? "/" : uriInfo.getPath();
    }
}
