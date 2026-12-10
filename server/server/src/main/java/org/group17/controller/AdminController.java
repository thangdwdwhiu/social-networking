package org.group17.controller;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import org.group17.security.*;
import org.group17.service.*;
import org.group17.entity.*;
import java.util.*;

@Path("/api/v1/admin") @Authenticated
@Produces(MediaType.APPLICATION_JSON) @Consumes(MediaType.APPLICATION_JSON)
public class AdminController {
    @Inject CurrentUser currentUser;
    @Inject AdminService admin;
    @Inject PostService posts;
    public record UserRow(Long id,String fullName,String email,String role) {}
    public record RoleRequest(String role) {}
    @GET @Path("/overview") @Transactional
    public Map<String,Object> overview() {
        admin.requireAdmin(currentUser.getUserId());
        return Map.of("users",User.count(),"posts",Post.count(),"groups",ChatGroup.count());
    }
    @GET @Path("/users") @Transactional
    public List<UserRow> users(@QueryParam("page") @DefaultValue("0") int page) {
        admin.requireAdmin(currentUser.getUserId());
        return User.<User>find("order by id").page(Math.max(0,page),50).list().stream()
            .map(u -> new UserRow(u.getId(),u.getFullName(),u.getEmail(),u.getRole())).toList();
    }
    @PATCH @Path("/users/{id}/role") @Transactional
    public Map<String,Boolean> role(@PathParam("id") Long id,RoleRequest request) {
        if(request == null || request.role() == null) throw new BadRequestException();
        admin.setRole(currentUser.getUserId(),id,request.role()); return Map.of("success",true);
    }
    @GET @Path("/posts") @Transactional
    public Object posts(@QueryParam("page") @DefaultValue("1") int page) {
        admin.requireAdmin(currentUser.getUserId());return posts.getFeedPosts(Math.max(1,page),20);
    }
    @DELETE @Path("/posts/{id}") @Transactional
    public Object delete(@PathParam("id") Long id) {
        admin.requireAdmin(currentUser.getUserId());
        Post post=Post.findById(id);if(post==null)throw new NotFoundException();
        return posts.deletePost(id,post.getUser().getId());
    }
}
