package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.User;

import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class UserRepository implements PanacheRepository<User> {

    public Optional<User> findByEmail(String email) {
        return find("email", email).firstResultOptional();
    }

    public Optional<User> findByGoogleId(String googleId) {
        return find("googleId", googleId).firstResultOptional();
    }

    public List<User> searchByFullName(String keyword) {
        return find("LOWER(fullName) LIKE LOWER(CONCAT('%', ?1, '%'))", keyword).list();
    }
}