package org.group17.repository;

import io.quarkus.hibernate.orm.panache.PanacheRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.TypedQuery;
import org.group17.entity.Post;
import org.group17.entity.PostVisibility;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@ApplicationScoped
public class PostRepository implements PanacheRepository<Post> {

    /**
     * Dieu kien JPQL de xac dinh bai viet nguoi dung :viewerId duoc phep xem.
     * - Tac gia luon thay bai cua minh.
     * - PUBLIC: moi nguoi dung da dang nhap.
     * - FRIENDS: chi ban be (friendships.status = 'accepted').
     * - PRIVATE: chi tac gia (da bao gom o dieu kien dau tien).
     * - CUSTOM: chi nhung nguoi co trong post_audiences.
     */
    private static final String VISIBLE_TO_VIEWER = """
            (
                p.user.id = :viewerId
                or (
                    not exists (
                        select 1 from UserBlock ub
                        where (ub.blocker.id = :viewerId and ub.blocked.id = p.user.id)
                           or (ub.blocker.id = p.user.id and ub.blocked.id = :viewerId)
                    )
                    and (
                        p.visibility = :publicVisibility
                        or (p.visibility = :friendsVisibility and exists (
                            select 1 from Friendship f
                            where f.status = 'accepted'
                              and ((f.requester.id = p.user.id and f.addressee.id = :viewerId)
                                or (f.addressee.id = p.user.id and f.requester.id = :viewerId))
                        ))
                        or (p.visibility = :customVisibility and exists (
                            select 1 from PostAudience pa
                            where pa.post = p and pa.user.id = :viewerId
                        ))
                    )
                )
            )
            """;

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

    public List<Post> findByUserIdOrderByCreatedAtDesc(Long userId, Long viewerId) {
        TypedQuery<Post> query = getEntityManager().createQuery("""
                select p
                from Post p
                left join fetch p.user
                where p.user.id = :userId
                  and __VISIBLE_CONDITION__
                order by p.createdAt desc, p.id desc
                """.replace("__VISIBLE_CONDITION__", VISIBLE_TO_VIEWER), Post.class)
                .setParameter("userId", userId);
        return withVisibilityParams(query, viewerId).getResultList();
    }

    public List<Post> listFeedPosts(int page, int size) {
        return getEntityManager()
                .createQuery("""
                        select p
                        from Post p
                        left join fetch p.user
                        order by p.createdAt desc, p.id desc
                        """, Post.class)
                .setFirstResult(Math.max(0, page - 1) * size)
                .setMaxResults(size + 1)
                .getResultList();
    }

    public List<Post> listFeedPosts(Long viewerId, int page, int size) {
        TypedQuery<Post> query = getEntityManager().createQuery("""
                select p
                from Post p
                left join fetch p.user
                where __VISIBLE_CONDITION__
                order by p.createdAt desc, p.id desc
                """.replace("__VISIBLE_CONDITION__", VISIBLE_TO_VIEWER), Post.class)
                .setFirstResult(Math.max(0, page - 1) * size)
                .setMaxResults(size + 1);
        return withVisibilityParams(query, viewerId).getResultList();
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

    public List<Post> findPostsSince(LocalDateTime since, int limit, Long viewerId) {
        TypedQuery<Post> query = getEntityManager().createQuery("""
                select p
                from Post p
                left join fetch p.user
                where p.createdAt >= :since
                  and __VISIBLE_CONDITION__
                order by p.createdAt desc, p.id desc
                """.replace("__VISIBLE_CONDITION__", VISIBLE_TO_VIEWER), Post.class)
                .setParameter("since", since)
                .setMaxResults(limit);
        return withVisibilityParams(query, viewerId).getResultList();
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

    public List<Post> searchByContent(String keyword, Long viewerId) {
        TypedQuery<Post> query = getEntityManager().createQuery("""
                select p
                from Post p
                left join fetch p.user
                where LOWER(p.content) LIKE LOWER(CONCAT('%', :keyword, '%'))
                  and __VISIBLE_CONDITION__
                order by p.createdAt desc, p.id desc
                """.replace("__VISIBLE_CONDITION__", VISIBLE_TO_VIEWER), Post.class)
                .setParameter("keyword", keyword);
        return withVisibilityParams(query, viewerId).getResultList();
    }

    public List<Post> findAdminPosts(String keyword, PostVisibility visibility, int page, int size) {
        StringBuilder where = new StringBuilder(" where 1 = 1");
        Map<String, Object> params = new HashMap<>();
        if (keyword != null && !keyword.isBlank()) {
            where.append(" and (lower(p.content) like :keyword or lower(p.user.fullName) like :keyword)");
            params.put("keyword", "%" + keyword.trim().toLowerCase(Locale.ROOT) + "%");
        }
        if (visibility != null) {
            where.append(" and p.visibility = :visibility");
            params.put("visibility", visibility);
        }
        TypedQuery<Post> query = getEntityManager().createQuery(
                "select p from Post p left join fetch p.user" + where
                        + " order by p.createdAt desc, p.id desc",
                Post.class);
        for (Map.Entry<String, Object> entry : params.entrySet()) {
            query.setParameter(entry.getKey(), entry.getValue());
        }
        query.setFirstResult(Math.max(0, page - 1) * size);
        query.setMaxResults(size + 1);
        return query.getResultList();
    }

    public long countAdminPosts(String keyword, PostVisibility visibility) {
        StringBuilder where = new StringBuilder(" where 1 = 1");
        Map<String, Object> params = new HashMap<>();
        if (keyword != null && !keyword.isBlank()) {
            where.append(" and (lower(p.content) like :keyword or lower(p.user.fullName) like :keyword)");
            params.put("keyword", "%" + keyword.trim().toLowerCase(Locale.ROOT) + "%");
        }
        if (visibility != null) {
            where.append(" and p.visibility = :visibility");
            params.put("visibility", visibility);
        }
        TypedQuery<Long> query = getEntityManager().createQuery(
                "select count(p) from Post p" + where,
                Long.class);
        for (Map.Entry<String, Object> entry : params.entrySet()) {
            query.setParameter(entry.getKey(), entry.getValue());
        }
        return query.getSingleResult();
    }

    private TypedQuery<Post> withVisibilityParams(TypedQuery<Post> query, Long viewerId) {
        return query
                .setParameter("viewerId", viewerId)
                .setParameter("publicVisibility", PostVisibility.PUBLIC)
                .setParameter("friendsVisibility", PostVisibility.FRIENDS)
                .setParameter("customVisibility", PostVisibility.CUSTOM);
    }
}
