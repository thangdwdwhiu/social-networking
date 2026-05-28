package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.PasswordResetToken;

import java.time.LocalDateTime;
import java.util.Optional;

@ApplicationScoped
public class PasswordResetTokenRepository implements PanacheRepository<PasswordResetToken> {

    public Optional<PasswordResetToken> findValidByToken(String token) {
        return find("token = ?1 and isUsed = false and expiresAt > ?2", token, LocalDateTime.now())
                .firstResultOptional();
    }

    public long deleteByEmail(String email) {
        return delete("email", email);
    }

    public boolean hasRecentToken(String email) {
        return count("email = ?1 and isUsed = false and expiresAt > ?2",
                email, LocalDateTime.now().minusMinutes(5)) > 0;
    }
}
