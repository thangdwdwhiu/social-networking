package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.LockModeType;
import org.group17.entity.Like;
import org.group17.entity.Post;

import java.util.List;
import java.util.Optional;

@ApplicationScoped
public class LikeRepository implements PanacheRepository<Like> {

    public void lockPost(Post post) {
        getEntityManager().lock(post, LockModeType.PESSIMISTIC_WRITE);
    }

    public Optional<Like> findByPostIdAndUserId(Long postId, Long userId) {
        return listByPostIdAndUserId(postId, userId).stream().findFirst();
    }

    public List<Like> listByPostIdAndUserId(Long postId, Long userId) {
        return getEntityManager()
                .createQuery("""
                        select l
                        from Like l
                        where l.post.id = :postId
                        and l.user.id = :userId
                        order by l.id asc
                        """, Like.class)
                .setParameter("postId", postId)
                .setParameter("userId", userId)
                .getResultList();
    }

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
                        and l.id = (select min(other.id) from Like other
                                    where other.post = l.post and other.user = l.user)
                        order by l.createdAt asc, l.id asc
                        """, Like.class)
                .setParameter("posts", posts)
                .getResultList();
    }

    public List<Like> listLikersByPostId(Long postId, int page, int size) {
        return getEntityManager()
                .createQuery("""
                        select l
                        from Like l
                        join fetch l.user
                        where l.post.id = :postId
                        and l.id = (select min(other.id) from Like other
                                    where other.post = l.post and other.user = l.user)
                        order by l.createdAt desc, l.id desc
                        """, Like.class)
                .setParameter("postId", postId)
                .setFirstResult((page - 1) * size)
                .setMaxResults(size + 1)
                .getResultList();
    }

    public int deleteByPostId(Long postId) {
        return getEntityManager()
                .createQuery("delete from Like l where l.post.id = :postId")
                .setParameter("postId", postId)
                .executeUpdate();
    }
}
