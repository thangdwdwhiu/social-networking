package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.ChatGroupTheme;

import java.util.Optional;

@ApplicationScoped
public class ChatGroupThemeRepository implements PanacheRepository<ChatGroupTheme> {

    public Optional<ChatGroupTheme> findByGroupId(Long groupId) {
        return find("group.id = ?1", groupId).firstResultOptional();
    }
}
