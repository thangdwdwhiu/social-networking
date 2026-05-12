package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Post;

import java.util.List;

@ApplicationScoped
public class PostRepository implements PanacheRepository<Post> {

    public List<Post> listFeedPosts() {
        return getEntityManager()
                .createQuery("""
                        select p
                        from Post p
                        left join fetch p.user
                        order by p.createdAt desc, p.id desc
                        """, Post.class)
                .getResultList();
    }
}
