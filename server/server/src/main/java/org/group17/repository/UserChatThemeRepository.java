package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.UserChatTheme;

import java.util.Optional;

@ApplicationScoped
public class UserChatThemeRepository implements PanacheRepository<UserChatTheme> {

    public Optional<UserChatTheme> findByGroupIdAndUserId(Long groupId, Long userId) {
        return find("group.id = ?1 AND user.id = ?2", groupId, userId).firstResultOptional();
    }
}
