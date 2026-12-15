# Báo cáo đo hiệu năng hệ thống (Bảng 3.11)

- **Ngày thực hiện:** 15/12/2026
- **Môi trường:** Ứng dụng đã deploy local qua Caddy reverse proxy `http://127.0.0.1:8088` (Next.js frontend + Quarkus backend + PostgreSQL), backend chạy bằng `quarkus-run.jar`.
- **Công cụ đo:**
  - API/HTTP & WebSocket: Node.js v22.20.0 (`fetch`, `WebSocket` built-in), script tự viết, ghi từng mẫu latency.
  - Tải trang: Microsoft Edge 159 headless qua Chrome DevTools Protocol (CDP), cold cache, mô phỏng thiết bị và điều kiện mạng bằng `Network.emulateNetworkConditions`.
  - Tài nguyên backend: PowerShell `Get-Process` (CPU time, WorkingSet64) trên tiến trình Java đang listen cổng 8080.
  - Upload media: upload thật lên Cloudinary qua API `POST /api/v1/posts`, sau mỗi lần upload gọi `DELETE /api/v1/posts/{id}` để dọn dữ liệu.
- **Dữ liệu test:** Tạo tài khoản test tạm, bài viết/comment/nhóm chat tạm; sau khi đo đã xóa toàn bộ dữ liệu test và asset Cloudinary tương ứng.
- **Dữ liệu thô:** thư mục `KIEM_THU_HIEU_NANG/ket_qua_json/`.

## Bảng kết quả theo mã PER

| Mã | Thao tác / chỉ số | Tiêu chí đánh giá | Kết quả đo | Kết luận |
|---|---|---|---|---|
| **PER-01** | Đăng nhập, thời gian HTTP | Mục tiêu API < 300 ms, ghi median/P95 | 30 lần `POST /api/v1/users/login`: **median 88.9 ms, P95 148.9 ms**, min 73.1 ms, max 151.6 ms; 30/30 HTTP 200; tỷ lệ lỗi **0%** | **Đạt** (< 300 ms) |
| **PER-02** | Xem bảng tin, thời gian HTTP | Mục tiêu API < 300 ms, ghi kích thước dữ liệu | 30 lần `GET /api/v1/posts?page=1&size=10`: **median 26.9 ms, P95 57.6 ms**, max 732.1 ms (01 mẫu outlier); kích thước response trung bình **8,210 bytes (~8.0 KB)**; 0% lỗi | **Đạt** theo median/P95 (< 300 ms); có 1 outlier max cần lưu ý |
| **PER-03** | Tìm kiếm / bình luận, thời gian HTTP | Mục tiêu API < 300 ms, ghi tỷ lệ lỗi | Tìm kiếm (15 lần bài viết + 15 lần người dùng): **median 15.4 ms, P95 44.0 ms** (bài viết median 19.0/P95 96.7; người dùng median 9.8/P95 44.0). Bình luận (15 lần `POST /posts/{id}/comments`): **median 11.4 ms, P95 23.5 ms**. Tổng 45 thao tác, **0 lỗi (0%)** | **Đạt** (< 300 ms, 0% lỗi) |
| **PER-04** | Gửi tin văn bản, HTTP và độ trễ nhận WebSocket | Đo riêng phần hồi API và WebSocket | 15 tin `POST /api/v1/chat-groups/{id}/messages`: **HTTP median 20.3 ms, P95 119.9 ms**. Độ trễ nhận sự kiện `chatMessage` qua WebSocket tính từ lúc bắt đầu gửi: **median 16.5 ms, P95 122.8 ms**. Thực tế WebSocket nhận trước khi HTTP response trả về ở phần lớn mẫu (chênh lệch median -2.5 ms so với lúc response kết thúc). 0% lỗi | **Đạt** (< 300 ms) |
| **PER-05** | Tải trang chủ desktop/mobile | Ghi load/LCP và điều kiện mạng | **Desktop 1366×900, không giới hạn băng thông (LAN/Wi-Fi):** median load **1,573.4 ms**, LCP **1,140 ms**, FCP 132 ms, TTFB 21.5 ms (3 lần, cold cache). **Mobile 390×844, Slow 4G (70 ms RTT, 4 Mbps down / 3 Mbps up):** median load **4,953.5 ms**, LCP **3,072 ms**, FCP 604 ms, TTFB 78.6 ms (3 lần, cold cache). Trang gọi 5 request API khi tải. | Đã ghi nhận đầy đủ; desktop tải nhanh, mobile chậm hơn do mô phỏng Slow 4G |
| **PER-06** | Đăng ảnh / video theo kích thước | Ghi thời gian upload, so sánh theo dung lượng | **Ảnh PNG** (3 lần/ảnh): 255.3 KB → median **2,930.1 ms** (các lần 799 / 2,930 / 3,494 ms, lần đầu cold connection); 1,171.5 KB → median **1,968.3 ms**; 4,106 KB → median **2,129.7 ms**. **Video WebM** (2 lần/video): 92 KB → median **997.2 ms**; 299.9 KB → median **1,341.5 ms**; 463.4 KB → median **1,510.2 ms**. Tất cả 13/13 upload HTTP 200, **0 lỗi**, đều xóa sạch sau test. | Đã ghi nhận; thời gian chủ yếu gồm upload + xử lý Cloudinary, ảnh lớn ~4 MB vẫn ~2.1 s; video 92–463 KB ~1.0–1.5 s |
| **PER-07** | 5, 10, 20 phiên đồng thời (đề xuất) | Ghi P95, tỷ lệ lỗi, tài nguyên, không suy rộng | **5 phiên:** 75 request, P95 **49.2 ms** (median 23.6), lỗi **0/75 (0%)**, WS 5/5, RAM 302.7→311.4 MB, CPU time 2.453 s. **10 phiên:** 150 request, P95 **136.7 ms** (median 38.8), lỗi **0/150 (0%)**, WS 10/10, RAM 311.4→319.3 MB, CPU time 5.594 s. **20 phiên:** 300 request, P95 **174.0 ms** (median 69.1, max 238.4), lỗi **0/300 (0%)**, WS 20/20, RAM 319.3→322.9 MB, CPU time 8.516 s. | **Đạt:** P95 vẫn < 300 ms ở 20 phiên, 0% lỗi, RAM tăng nhẹ (~20 MB), không sập/suy rộng nghiêm trọng |

## Chi tiết bổ sung

### PER-01..04
- Tất cả request đo qua `http://127.0.0.1:8088` (không tính độ trễ Internet của tunnel).
- PER-04 dùng WebSocket `/ws?token=...`, mỗi tin nhắn gửi bằng HTTP multipart và đo thời điểm client WebSocket nhận được bản tin `chatMessage` tương ứng. Do backend broadcast WebSocket bất đồng bộ trước khi HTTP response hoàn tất, độ trễ nhận WS tính từ lúc bắt đầu gửi nhỏ hơn tổng thời gian HTTP + chờ; báo cáo dùng mốc **từ lúc bắt đầu gửi** để phản ánh trải nghiệm người nhận.

### PER-05 chi tiết từng lần
- Desktop: load 2,155.9 / 1,573.4 / 1,392.8 ms; LCP 1,608 / 1,140 / 1,020 ms.
- Mobile Slow 4G: load 4,953.5 / 4,923.4 / 5,175.3 ms; LCP 3,868 / 3,072 / 2,904 ms.
- Điều kiện: cache bị tắt để đo cold load; trang test là trang chủ `/` sau khi đăng nhập.

### PER-06 chi tiết
- Dung lượng ảnh/video là dung lượng file thực tế gửi lên. Media test gồm PNG hợp lệ tạo bằng zlib và WebM hợp lệ ghi bằng MediaRecorder trong Edge headless.
- Upload thực tế lên Cloudinary qua backend; thời gian chịu ảnh hưởng mạng ngoài và thời gian xử lý phía Cloudinary. Ảnh 255 KB có lần đầu chậm do cold connection; các lần sau nhanh hơn rõ rệt.

### PER-07 chi tiết tài nguyên
- CPU time là tổng CPU time của tiến trình Java backend đo trước/sau mỗi mức tải (Java đa luồng nên có thể > 100% một nhân); quy đổi trung bình: ~574.6% / 536.9% / 626.7% một nhân trong thời gian chạy mức 5/10/20 phiên.
- Mỗi phiên đồng thời thực hiện: mở 1 WebSocket + 3 vòng, mỗi vòng 5 request (feed, tìm user, tìm bài, danh sách chat, gửi tin nhắn chat). Tổng số WebSocket mở thành công 5/5, 10/10, 20/20.

## Tệp bằng chứng
- `ket_qua_json/perf_core.json` — PER-01, PER-02, PER-03, PER-04
- `ket_qua_json/perf_page_load.json` — PER-05
- `ket_qua_json/perf_upload.json` — PER-06
- `ket_qua_json/perf_concurrency_5_full.json`, `perf_concurrency_10_full.json`, `perf_concurrency_20_full.json` — PER-07 (gồm cả P50/P95/max, lỗi, WS, tài nguyên)
