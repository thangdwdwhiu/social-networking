package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Friendship;

import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class FriendshipRepository implements PanacheRepository<Friendship> {

    public List<Friendship> findPendingRequests(Long userId) {
        return find("addressee.id = ?1 AND status = 'pending' ORDER BY createdAt DESC", userId).list();
    }

    public List<Friendship> findAcceptedFriends(Long userId) {
        return find("(requester.id = ?1 OR addressee.id = ?1) AND status = 'accepted' ORDER BY createdAt DESC", userId).list();
    }

    public Optional<Friendship> findByRequesterAndAddressee(Long requesterId, Long addresseeId) {
        return find("requester.id = ?1 AND addressee.id = ?2", requesterId, addresseeId).firstResultOptional();
    }

    public Optional<Friendship> findAnyBetween(Long userId1, Long userId2) {
        return find("(requester.id = ?1 AND addressee.id = ?2) OR (requester.id = ?2 AND addressee.id = ?1)", userId1, userId2).firstResultOptional();
    }

    public List<Friendship> findAllByUserId(Long userId) {
        return find("requester.id = ?1 OR addressee.id = ?1", userId).list();
    }

}
