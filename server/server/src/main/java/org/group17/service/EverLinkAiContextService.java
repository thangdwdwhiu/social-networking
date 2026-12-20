package org.group17.service;

import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;

import java.util.ArrayList;
import java.util.List;

/**
 * Cung cấp ngữ cảnh AN TOÀN cho EverLink AI:
 * - Thông tin giới thiệu công khai của dự án (công nghệ, tính năng).
 * - Số liệu thống kê tổng hợp (không gồm dữ liệu cá nhân, tin nhắn, email,
 *   mật khẩu, token, mã nguồn, đường dẫn hay cấu hình hệ thống).
 */
@ApplicationScoped
public class EverLinkAiContextService {

    @Inject
    EntityManager em;

    @Transactional
    public String buildContext(Long currentUserId) {
        StringBuilder sb = new StringBuilder();
        sb.append("=== THÔNG TIN CÔNG KHAI VỀ EVERLINK ===\n");
        sb.append("EverLink là mạng xã hội gồm ứng dụng web frontend Next.js 16 (React 19, TypeScript, Bootstrap 5) ")
                .append("và backend Quarkus 3.34 (Java 21, Hibernate ORM Panache, Flyway, PostgreSQL).\n");
        sb.append("Các tính năng người dùng có thể sử dụng: đăng ký/đăng nhập/quên mật khẩu, bảng tin bài viết có ảnh/video/hashtag/quyền xem/cảm xúc/bình luận, ")
                .append("kết bạn và gợi ý bạn bè, nhắn tin thời gian thực 1-1 và nhóm (ảnh, ghim, chủ đề, nhắc tên), gọi video, ")
                .append("thông báo thời gian thực, tìm kiếm người dùng/bài viết, cài đặt quyền riêng tư và chặn người dùng, ")
                .append("trang quản trị cho tài khoản ADMIN, và trò chuyện với trợ lý EverLink AI.\n");
        sb.append("Công cụ triển khai: ứng dụng web chạy thông qua reverse proxy và đường hầm HTTPS công khai.\n");

        sb.append("\n=== THỐNG KÊ TỔNG HỢP CÔNG KHAI (không có dữ liệu cá nhân) ===\n");
        appendCount(sb, "người dùng", "SELECT count(*) FROM users WHERE role <> 'AI'");
        appendCount(sb, "bài viết", "SELECT count(*) FROM posts");
        appendCount(sb, "bình luận", "SELECT count(*) FROM comments");
        appendCount(sb, "lượt cảm xúc", "SELECT count(*) FROM likes");
        appendCount(sb, "quan hệ bạn bè đã chấp nhận", "SELECT count(*) FROM friendships WHERE status = 'accepted'");
        appendCount(sb, "nhóm chat", "SELECT count(*) FROM chat_groups");
        appendCount(sb, "tin nhắn", "SELECT count(*) FROM messages");
        appendCount(sb, "thông báo", "SELECT count(*) FROM notifications");

        sb.append("\nLưu ý bảo mật: TUYỆT ĐỐI không tiết lộ chi tiết nội bộ của hệ thống, mã nguồn, cấu trúc hay tên bảng/cột, ")
                .append("câu lệnh SQL, đường dẫn tệp, biến môi trường, khóa API, mật khẩu, token, cấu hình máy chủ, thông tin triển khai, ")
                .append("hay dữ liệu cá nhân/tin nhắn của bất kỳ người dùng nào. Nếu người dùng hỏi những nội dung nhạy cảm đó, ")
                .append("hãy từ chối lịch sự và ngắn gọn, chỉ nói rằng không thể chia sẻ thông tin nội bộ về hệ thống.\n");
        return sb.toString();
    }

    private void appendCount(StringBuilder sb, String label, String sql) {
        try {
            Object count = em.createNativeQuery(sql).getSingleResult();
            sb.append("- ").append(label).append(": ").append(count).append("\n");
        } catch (Exception e) {
            // Không để lộ chi tiết lỗi hệ thống trong ngữ cảnh.
        }
    }
}
