package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Post;

import java.time.LocalDateTime;
import java.util.List;

@ApplicationScoped
public class PostRepository implements PanacheRepository<Post> {

    public List<Post> findByUserIdOrderByCreatedAtDesc(Long userId) {
        return getEntityManager()
                .createQuery("""
                        select p
                        from Post p
                        left join fetch p.user
                        where p.user.id = :userId
                        order by p.createdAt desc, p.id desc
                        """, Post.class)
                .setParameter("userId", userId)
                .getResultList();
    }

    public List<Post> listFeedPosts(int page, int size) {
        return getEntityManager()
                .createQuery("""
                        select p
                        from Post p
                        left join fetch p.user
                        order by p.createdAt desc, p.id desc
                        """, Post.class)
                .setFirstResult((page - 1) * size)
                .setMaxResults(size + 1)
                .getResultList();
    }

    public List<Post> findPostsSince(LocalDateTime since, int limit) {
        return getEntityManager()
                .createQuery("""
                        select p
                        from Post p
                        left join fetch p.user
                        where p.createdAt >= :since
                        order by p.createdAt desc, p.id desc
                        """, Post.class)
                .setParameter("since", since)
                .setMaxResults(limit)
                .getResultList();
    }

    public List<Post> searchByContent(String keyword) {
        return getEntityManager()
                .createQuery("""
                        select p
                        from Post p
                        left join fetch p.user
                        where LOWER(p.content) LIKE LOWER(CONCAT('%', :keyword, '%'))
                        order by p.createdAt desc, p.id desc
                        """, Post.class)
                .setParameter("keyword", keyword)
                .getResultList();
    }
}
