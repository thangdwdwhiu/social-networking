package org.group17.controller;

import io.quarkus.hibernate.orm.panache.PanacheQuery;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.*;
import jakarta.ws.rs.core.MediaType;
import org.group17.dto.request.UpdateStorageSettingsRequest;
import org.group17.dto.response.StorageSettingsResponse;
import org.group17.entity.*;
import org.group17.security.*;
import org.group17.service.*;
import org.group17.websocket.ConnectionRegistry;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Path("/api/v1/admin")
@Authenticated
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
public class AdminController {

    @Inject
    CurrentUser currentUser;

    @Inject
    AdminService admin;

    @Inject
    PostService posts;

    @Inject
    ConnectionRegistry connectionRegistry;

    @Inject
    StorageSettingsService storageSettingsService;

    @Inject
    CloudinaryService cloudinaryService;

    public record UserRow(
            Long id,
            String fullName,
            String email,
            String role,
            String avatarUrl,
            LocalDateTime createdAt,
            boolean googleAccount,
            long postCount
    ) {}

    public record RoleRequest(String role) {}

    public record GroupRow(
            Long id,
            String name,
            boolean isPrivate,
            LocalDateTime createdAt,
            long memberCount,
            long messageCount
    ) {}

    @GET
    @Path("/overview")
    @Transactional
    public Map<String, Object> overview() {
        admin.requireAdmin(currentUser.getUserId());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("users", User.count());
        result.put("posts", Post.count());
        result.put("groups", ChatGroup.count());
        result.put("comments", Comment.count());
        result.put("likes", Like.count());
        result.put("messages", Message.count());
        result.put("notifications", Notification.count());
        result.put("activeSessions", Session.count("isActive = true"));
        result.put("onlineUsers", connectionRegistry.getOnlineUserCount());

        LocalDateTime weekAgo = LocalDateTime.now().minusDays(7);
        result.put("newUsers7d", User.count("createdAt >= ?1", weekAgo));
        result.put("newPosts7d", Post.count("createdAt >= ?1", weekAgo));

        List<Map<String, Object>> activity = new ArrayList<>();
        LocalDate today = LocalDate.now();
        DateTimeFormatter labelFormatter = DateTimeFormatter.ofPattern("dd/MM");
        for (int i = 6; i >= 0; i--) {
            LocalDate day = today.minusDays(i);
            LocalDateTime start = day.atStartOfDay();
            LocalDateTime end = day.plusDays(1).atStartOfDay();
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("date", day.toString());
            item.put("label", day.format(labelFormatter));
            item.put("users", User.count("createdAt >= ?1 and createdAt < ?2", start, end));
            item.put("posts", Post.count("createdAt >= ?1 and createdAt < ?2", start, end));
            activity.add(item);
        }
        result.put("activity", activity);
        return result;
    }

    @GET
    @Path("/users")
    @Transactional
    public Map<String, Object> users(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("size") @DefaultValue("20") int size,
            @QueryParam("q") String q,
            @QueryParam("role") String role
    ) {
        admin.requireAdmin(currentUser.getUserId());

        int pageIndex = Math.max(0, page);
        int pageSize = Math.min(Math.max(1, size), 100);
        StringBuilder where = new StringBuilder("1 = 1");
        Map<String, Object> params = new HashMap<>();

        String keyword = q == null ? "" : q.trim();
        if (!keyword.isEmpty()) {
            where.append(" and (lower(fullName) like :keyword or lower(email) like :keyword)");
            params.put("keyword", "%" + keyword.toLowerCase(Locale.ROOT) + "%");
        }
        String roleFilter = role == null ? "" : role.trim().toUpperCase(Locale.ROOT);
        if (!roleFilter.isEmpty()) {
            where.append(" and role = :role");
            params.put("role", roleFilter);
        }

        String condition = where.toString();
        PanacheQuery<User> query = User.find(condition + " order by id desc", params);
        long total = query.count();
        List<UserRow> rows = query.page(pageIndex, pageSize).list().stream()
                .map(user -> new UserRow(
                        user.getId(),
                        user.getFullName(),
                        user.getEmail(),
                        user.getRole(),
                        user.getAvatarUrl(),
                        user.getCreatedAt(),
                        user.getGoogleId() != null,
                        Post.count("user.id", user.getId())
                ))
                .toList();

        int totalPages = (int) Math.max(1, Math.ceil((double) total / pageSize));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("users", rows);
        result.put("total", total);
        result.put("page", pageIndex);
        result.put("size", pageSize);
        result.put("totalPages", totalPages);
        return result;
    }

    @PATCH
    @Path("/users/{id}/role")
    @Transactional
    public Map<String, Boolean> role(@PathParam("id") Long id, RoleRequest request) {
        if (request == null || request.role() == null) throw new BadRequestException();
        admin.setRole(currentUser.getUserId(), id, request.role());
        return Map.of("success", true);
    }

    @GET
    @Path("/posts")
    @Transactional
    public Map<String, Object> posts(
            @QueryParam("page") @DefaultValue("1") int page,
            @QueryParam("size") @DefaultValue("10") int size,
            @QueryParam("q") String q,
            @QueryParam("visibility") String visibility
    ) {
        admin.requireAdmin(currentUser.getUserId());
        return posts.getAdminFeedPosts(q, visibility, page, size, currentUser.getUserId());
    }

    @DELETE
    @Path("/posts/{id}")
    @Transactional
    public Object delete(@PathParam("id") Long id) {
        admin.requireAdmin(currentUser.getUserId());
        Post post = Post.findById(id);
        if (post == null) throw new NotFoundException();
        return posts.deletePost(id, post.getUser().getId());
    }

    @GET
    @Path("/groups")
    @Transactional
    public Map<String, Object> groups(
            @QueryParam("page") @DefaultValue("0") int page,
            @QueryParam("size") @DefaultValue("10") int size,
            @QueryParam("q") String q
    ) {
        admin.requireAdmin(currentUser.getUserId());

        int pageIndex = Math.max(0, page);
        int pageSize = Math.min(Math.max(1, size), 100);
        String keyword = q == null ? "" : q.trim();
        String condition = "1 = 1";
        Map<String, Object> params = new HashMap<>();
        if (!keyword.isEmpty()) {
            condition += " and lower(name) like :keyword";
            params.put("keyword", "%" + keyword.toLowerCase(Locale.ROOT) + "%");
        }

        PanacheQuery<ChatGroup> query = ChatGroup.find(condition + " order by createdAt desc, id desc", params);
        long total = query.count();
        List<GroupRow> rows = query.page(pageIndex, pageSize).list().stream()
                .map(group -> new GroupRow(
                        group.getId(),
                        group.getName(),
                        Boolean.TRUE.equals(group.getIsPrivate()),
                        group.getCreatedAt(),
                        GroupMember.count("group.id", group.getId()),
                        Message.count("group.id", group.getId())
                ))
                .toList();

        int totalPages = (int) Math.max(1, Math.ceil((double) total / pageSize));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("groups", rows);
        result.put("total", total);
        result.put("page", pageIndex);
        result.put("size", pageSize);
        result.put("totalPages", totalPages);
        return result;
    }

    @GET
    @Path("/storage-settings")
    @Transactional
    public StorageSettingsResponse getStorageSettings() {
        admin.requireAdmin(currentUser.getUserId());
        return storageSettingsService.getSettings();
    }

    @PATCH
    @Path("/storage-settings")
    @Transactional
    public StorageSettingsResponse updateStorageSettings(UpdateStorageSettingsRequest request) {
        admin.requireAdmin(currentUser.getUserId());
        return storageSettingsService.updateSettings(request);
    }

    @DELETE
    @Path("/groups/{id}")
    @Transactional
    public Map<String, Object> deleteGroup(@PathParam("id") Long id) {
        admin.requireAdmin(currentUser.getUserId());
        ChatGroup group = ChatGroup.findById(id);
        if (group == null) throw new NotFoundException();
        List<String> assetUrls = new ArrayList<>();
        for (Message message : Message.<Message>list("group.id", id)) {
            if (message.getImageUrl() != null && !message.getImageUrl().isBlank()) {
                assetUrls.add(message.getImageUrl());
            }
        }
        ChatGroupTheme theme = ChatGroupTheme.find("group.id", id).firstResult();
        if (theme != null && "IMAGE".equals(theme.getType())
                && theme.getValue() != null && !theme.getValue().isBlank()) {
            assetUrls.add(theme.getValue());
        }
        for (String assetUrl : assetUrls) {
            cloudinaryService.deleteAsset(assetUrl);
        }
        Message.delete("group.id", id);
        GroupMember.delete("group.id", id);
        ChatGroupTheme.delete("group.id", id);
        group.delete();
        return Map.of("success", true);
    }
}
