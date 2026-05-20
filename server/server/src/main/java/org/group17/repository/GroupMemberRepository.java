package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.GroupMember;

import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class GroupMemberRepository implements PanacheRepository<GroupMember> {

    public List<GroupMember> findByUserId(Long userId) {
        return getEntityManager()
                .createQuery("""
                        select gm
                        from GroupMember gm
                        left join fetch gm.group
                        where gm.user.id = :userId
                        order by gm.group.createdAt desc
                        """, GroupMember.class)
                .setParameter("userId", userId)
                .getResultList();
    }

    public boolean existsByGroupIdAndUserId(Long groupId, Long userId) {
        return find("group.id = ?1 AND user.id = ?2", groupId, userId).count() > 0;
    }

    public Optional<GroupMember> findByGroupIdAndUserId(Long groupId, Long userId) {
        return find("group.id = ?1 AND user.id = ?2", groupId, userId).firstResultOptional();
    }

    public Optional<Long> findExistingPrivateChatId(Long userId1, Long userId2) {
        return getEntityManager()
                .createQuery("""
                        select g.id
                        from ChatGroup g
                        join g.members m1
                        join g.members m2
                        where g.isPrivate = true
                        and m1.user.id = :userId1
                        and m2.user.id = :userId2
                        and (select count(m) from GroupMember m where m.group.id = g.id) = 2
                        """, Long.class)
                .setParameter("userId1", userId1)
                .setParameter("userId2", userId2)
                .getResultStream()
                .findFirst();
    }

}
