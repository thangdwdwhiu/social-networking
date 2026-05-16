package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Notification;

import java.util.List;

@ApplicationScoped
public class NotificationRepository implements PanacheRepository<Notification> {

    public List<Notification> findByReceiverIdOrderByCreatedAtDesc(Long receiverId) {
        return find("receiver.id = ?1 ORDER BY createdAt DESC", receiverId).list();
    }

}
