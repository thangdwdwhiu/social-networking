package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Session;

import java.util.Optional;

@ApplicationScoped
public class SessionRepository implements PanacheRepository<Session> {

    public Optional<Session> findActiveByToken(String token) {
        return find("token = ?1 and isActive = true", token).firstResultOptional();
    }

    public boolean existsByToken(String token) {
        return count("token", token) > 0;
    }
}
