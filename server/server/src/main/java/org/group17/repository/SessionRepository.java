package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Session;

import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class SessionRepository implements PanacheRepository<Session> {

    public Optional<Session> findActiveByToken(String token) {
        return find("token = ?1 and isActive = true", token).firstResultOptional();
    }

    public boolean existsByToken(String token) {
        return count("token", token) > 0;
    }

    public List<Session> listActiveByUserId(Long userId) {
        return find("user.id = ?1 and isActive = true order by lastActiveAt desc", userId).list();
    }

    public List<Session> listActiveByUserIdExcludingToken(Long userId, String excludeToken) {
        return find("user.id = ?1 and isActive = true and token != ?2", userId, excludeToken).list();
    }
}
