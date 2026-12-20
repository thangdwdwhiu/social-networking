package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.GroupMember;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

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

    public List<GroupMember> findByGroupId(Long groupId) {
        return getEntityManager()
                .createQuery("""
                        select gm
                        from GroupMember gm
                        left join fetch gm.user
                        where gm.group.id = :groupId
                        order by gm.id
                        """, GroupMember.class)
                .setParameter("groupId", groupId)
                .getResultList();
    }

    public boolean existsByGroupIdAndUserId(Long groupId, Long userId) {
        return find("group.id = ?1 AND user.id = ?2", groupId, userId).count() > 0;
    }

    public Optional<GroupMember> findByGroupIdAndUserId(Long groupId, Long userId) {
        return find("group.id = ?1 AND user.id = ?2", groupId, userId).firstResultOptional();
    }

    public Map<Long, Long> countUnreadByGroupId(Long groupId) {
        return getEntityManager()
                .createQuery("""
                        select gm.user.id, count(m.id)
                        from GroupMember gm
                        left join Message m on m.group.id = gm.group.id
                            and (gm.lastReadAt is null or m.createdAt > gm.lastReadAt)
                            and m.sender.id != gm.user.id
                        where gm.group.id = :groupId
                        group by gm.user.id
                        """, Object[].class)
                .setParameter("groupId", groupId)
                .getResultStream()
                .collect(Collectors.toMap(
                        row -> (Long) row[0],
                        row -> (Long) row[1]
                ));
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
