package org.group17.service;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.ForbiddenException;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.NotFoundException;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.group17.entity.User;
import java.util.*;

@ApplicationScoped
public class AdminService {
    @ConfigProperty(name="app.admin.emails") Optional<String> adminEmails;
    @Transactional
    public User requireAdmin(Long id) {
        User user = User.findById(id);
        if (user == null) throw new ForbiddenException("Administrator access required");
        // Initial provisioning is opt-in server configuration; never trust a client role.
        boolean configured = Arrays.stream(adminEmails.orElse("").split(",")).map(String::trim)
            .filter(s -> !s.isEmpty()).anyMatch(s -> s.equalsIgnoreCase(user.getEmail()));
        if (configured) user.setRole("ADMIN");
        if (!"ADMIN".equals(user.getRole())) throw new ForbiddenException("Administrator access required");
        return user;
    }
    @Transactional
    public void setRole(Long actorId, Long targetId, String role) {
        requireAdmin(actorId);
        if (!Set.of("USER", "ADMIN").contains(role)) throw new BadRequestException("Invalid role");
        if (actorId.equals(targetId) && !"ADMIN".equals(role)) throw new BadRequestException("Cannot demote your own account");
        User target = User.findById(targetId);
        if (target == null) throw new NotFoundException();
        target.setRole(role);
    }
}
