package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.group17.security.Authenticated;
import org.group17.security.CurrentUser;
import org.group17.service.SearchService;

@Path("/api/v1/search")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class SearchController {

    @Inject
    SearchService searchService;

    @Inject
    CurrentUser currentUser;

    @GET
    @Path("/users")
    @Authenticated
    public Response searchUsers(@QueryParam("q") String q) {
        return Response.ok(searchService.searchUsers(currentUser.getUserId(), q)).build();
    }

    @GET
    @Path("/posts")
    @Authenticated
    public Response searchPosts(@QueryParam("q") String q) {
        return Response.ok(searchService.searchPosts(q, currentUser.getUserId())).build();
    }

}
