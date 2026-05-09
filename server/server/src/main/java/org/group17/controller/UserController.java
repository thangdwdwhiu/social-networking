package org.group17.controller;

import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;

import org.group17.dto.request.CreateUserRequest;
import org.group17.dto.response.UserResponse;
import org.group17.service.UserService;

import java.util.List;

@Path("/api/v1/users")
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
public class UserController {

    @Inject
    UserService userService;

    @GET
    public Response getUser() {

        List<UserResponse> users = userService.getAllUsers();

        return Response.ok(users).build();

    }

    @POST
    public Response register(@Valid CreateUserRequest request) {

        UserResponse response = userService.register(request);

        return Response
                .status(Response.Status.CREATED)
                .entity(response)
                .build();
    }
}