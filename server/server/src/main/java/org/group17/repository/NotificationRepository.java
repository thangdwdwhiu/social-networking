package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.group17.entity.Notification;

import java.util.List;

@ApplicationScoped
public class NotificationRepository implements PanacheRepository<Notification> {

    public List<Notification> findByReceiverIdOrderByCreatedAtDesc(Long receiverId) {
        return find("receiver.id = ?1 ORDER BY createdAt DESC", receiverId).list();
    }

    public List<Notification> findByReceiverIdOrderByCreatedAtDesc(Long receiverId, int page, int size) {
        EntityManager em = getEntityManager();
        TypedQuery<Notification> query = em.createQuery(
                "select n from Notification n left join fetch n.actor where n.receiver.id = :receiverId order by n.createdAt desc, n.id desc",
                Notification.class
        );
        query.setParameter("receiverId", receiverId);
        query.setFirstResult((page - 1) * size);
        query.setMaxResults(size + 1);
        return query.getResultList();
    }

}
