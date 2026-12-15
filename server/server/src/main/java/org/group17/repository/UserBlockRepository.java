package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.UserBlock;

import java.util.List;

@ApplicationScoped
public class UserBlockRepository implements PanacheRepository<UserBlock> {

    public boolean existsByBlockerIdAndBlockedId(Long blockerId, Long blockedId) {
        return count("blocker.id = ?1 and blocked.id = ?2", blockerId, blockedId) > 0;
    }

    public boolean existsEitherDirection(Long userId1, Long userId2) {
        if (userId1 == null || userId2 == null || userId1.equals(userId2)) return false;
        return count("(blocker.id = ?1 and blocked.id = ?2) or (blocker.id = ?2 and blocked.id = ?1)",
                userId1, userId2) > 0;
    }

    public List<UserBlock> findByBlockerIdWithUser(Long blockerId) {
        return getEntityManager()
                .createQuery("""
                        select b from UserBlock b
                        join fetch b.blocked
                        where b.blocker.id = :blockerId
                        order by b.createdAt desc, b.id desc
                        """, UserBlock.class)
                .setParameter("blockerId", blockerId)
                .getResultList();
    }

    public long deleteByBlockerIdAndBlockedId(Long blockerId, Long blockedId) {
        return delete("blocker.id = ?1 and blocked.id = ?2", blockerId, blockedId);
    }
}
