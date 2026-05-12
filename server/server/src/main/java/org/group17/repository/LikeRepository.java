package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Like;
import org.group17.entity.Post;

import java.util.List;

@ApplicationScoped
public class LikeRepository implements PanacheRepository<Like> {

    public List<Like> listByPostsWithUser(List<Post> posts) {
        if (posts == null || posts.isEmpty()) {
            return List.of();
        }

        return getEntityManager()
                .createQuery("""
                        select l
                        from Like l
                        join fetch l.user
                        where l.post in :posts
                        order by l.createdAt asc, l.id asc
                        """, Like.class)
                .setParameter("posts", posts)
                .getResultList();
    }
}
