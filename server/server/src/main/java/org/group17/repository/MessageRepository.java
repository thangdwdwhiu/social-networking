package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Message;

import java.util.List;

@ApplicationScoped
public class MessageRepository implements PanacheRepository<Message> {

    public List<Message> findByGroupIdOrderByCreatedAtAsc(Long groupId) {
        return getEntityManager()
                .createQuery("""
                        select m
                        from Message m
                        left join fetch m.sender
                        where m.group.id = :groupId
                        order by m.createdAt asc
                        """, Message.class)
                .setParameter("groupId", groupId)
                .getResultList();
    }

    public List<Message> findByGroupIdOrderByCreatedAtDesc(Long groupId, int page, int size) {
        return getEntityManager()
                .createQuery("""
                        select m
                        from Message m
                        left join fetch m.sender
                        where m.group.id = :groupId
                        order by m.createdAt desc, m.id desc
                        """, Message.class)
                .setParameter("groupId", groupId)
                .setFirstResult((page - 1) * size)
                .setMaxResults(size + 1)
                .getResultList();
    }

    public List<Message> findRecentByGroupId(Long groupId, int limit) {
        List<Message> desc = getEntityManager()
                .createQuery("""
                        select m
                        from Message m
                        left join fetch m.sender
                        where m.group.id = :groupId
                        order by m.createdAt desc, m.id desc
                        """, Message.class)
                .setParameter("groupId", groupId)
                .setMaxResults(limit)
                .getResultList();
        java.util.List<Message> asc = new java.util.ArrayList<>(desc);
        java.util.Collections.reverse(asc);
        return asc;
    }

    public List<Message> findLatestByGroupIds(List<Long> groupIds) {
        if (groupIds == null || groupIds.isEmpty()) return List.of();
        return getEntityManager()
                .createQuery("""
                        select m
                        from Message m
                        left join fetch m.sender
                        where m.id in (
                            select max(m2.id) from Message m2
                            where m2.group.id in :groupIds
                            group by m2.group.id
                        )
                        """, Message.class)
                .setParameter("groupIds", groupIds)
                .getResultList();
    }

}
