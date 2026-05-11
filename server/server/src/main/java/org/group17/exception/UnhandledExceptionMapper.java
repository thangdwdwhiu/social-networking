package org.group17.exception;

import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.UriInfo;
import jakarta.ws.rs.ext.ExceptionMapper;
import jakarta.ws.rs.ext.Provider;
import org.jboss.logging.Logger;

@Provider
public class UnhandledExceptionMapper implements ExceptionMapper<Throwable> {

    private static final Logger LOG = Logger.getLogger(UnhandledExceptionMapper.class);

    @Context
    UriInfo uriInfo;

    @Override
    public Response toResponse(Throwable exception) {
        LOG.error("Unhandled server error", exception);

        return Response
                .status(Response.Status.INTERNAL_SERVER_ERROR)
                .entity(ErrorResponseFactory.from(ErrorCode.INTERNAL_ERROR, path()))
                .build();
    }

    private String path() {
        return uriInfo == null ? "/" : uriInfo.getPath();
    }
}
