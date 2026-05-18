package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import org.group17.entity.Comment;
import org.group17.entity.Post;

import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class CommentRepository implements PanacheRepository<Comment> {

    public Optional<Comment> findByIdAndPostId(Long commentId, Long postId) {
        return getEntityManager()
                .createQuery("""
                        select c
                        from Comment c
                        join fetch c.user
                        where c.id = :commentId
                        and c.post.id = :postId
                        """, Comment.class)
                .setParameter("commentId", commentId)
                .setParameter("postId", postId)
                .getResultStream()
                .findFirst();
    }

    public List<Comment> listByPostsWithAuthor(List<Post> posts) {
        if (posts == null || posts.isEmpty()) {
            return List.of();
        }

        return getEntityManager()
                .createQuery("""
                        select c
                        from Comment c
                        join fetch c.user
                        where c.post in :posts
                        order by c.createdAt asc, c.id asc
                        """, Comment.class)
                .setParameter("posts", posts)
                .getResultList();
    }

    public int deleteByPostId(Long postId) {
        return getEntityManager()
                .createQuery("delete from Comment c where c.post.id = :postId")
                .setParameter("postId", postId)
                .executeUpdate();
    }
}
