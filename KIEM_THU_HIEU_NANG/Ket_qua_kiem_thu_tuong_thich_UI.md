# 3.2.3. Kiểm thử tương thích và khả năng sử dụng

- **Ngày thực hiện:** 16/12/2026
- **Môi trường:** Ứng dụng đã deploy tại `http://127.0.0.1:8088` (Caddy + Next.js + Quarkus + PostgreSQL)
- **Hệ điều hành:** Microsoft Windows 11 Home (10.0.26300), 64-bit
- **Trình duyệt kiểm thử:** Google Chrome 158.0.8127.108; Microsoft Edge 159.0.4402.55
- **Lưu ý:** Máy kiểm thử không cài Firefox và không chạy được Safari iOS thật (Windows). UI-03 và UI-05 được kiểm tra tương đương trên Chromium/Edge + mô phỏng thiết bị/fake media; cần chạy xác nhận thêm trên Firefox thật và thiết bị iOS thật.

## Bảng 3.8. Kịch bản kiểm thử tương thích

| Mã TC | Môi trường / kích thước đề xuất | Nội dung kiểm tra | Kết quả thực tế |
|---|---|---|---|
| UI-01 | Chrome, desktop 1366 × 768 | Bố cục trang, menu, biểu mẫu và bảng tin. | **Đạt** – Chrome 158.0.8127.108, Windows 11, 1366×768: form đăng nhập hiển thị đủ (email/password/nút), đăng nhập thành công, menu tài khoản mở đúng, bảng tin hiển thị 10 bài, không tràn ngang (overflow 0 px). |
| UI-02 | Edge, desktop 1920 × 1080 | Đăng bài, mở ảnh/video, tương tác. | **Đạt** – Edge 159.0.4402.55, Windows 11, 1920×1080: đăng bài kèm 1 ảnh + 1 video thành công; mở ảnh toàn màn hình, video có controls; thả cảm xúc đổi rõ “Thích” → “Đã thích” (aria-pressed=true, nền xanh); bình luận hiển thị; không tràn ngang. |
| UI-03 | Firefox, desktop | Đăng nhập, chat, WebSocket và thông báo. | **Chưa kiểm thử trực tiếp trên Firefox** (máy kiểm thử chưa cài Firefox). Kiểm tra tương đương trên Edge 159/Chromium: đăng nhập, chat, WebSocket (3 kết nối), trang thông báo đều hoạt động. Cần chạy lại trên Firefox thật để xác nhận. |
| UI-04 | Chrome, mobile 390 × 844 | Menu, cuộn trang, ô chat, bàn phím ảo. | **Đạt** – Chrome 158.0.8127.108, mobile 390×844, DPR 2: menu drawer mở/đóng tốt (rộng 320 px), không tràn ngang; ô chat nằm trong viewport kể cả khi mô phỏng bàn phím ảo (viewport 390×500, đáy textarea 491 px), gửi tin thành công. Đã sửa lỗi chiều cao khung chat mobile trong quá trình kiểm thử. |
| UI-05 | Safari iOS hoặc thiết bị tương đương | Đăng nhập, tải tệp, camera/microphone. | **Đạt (tương đương)** – Safari iOS thật chưa kiểm thử được trên Windows; kiểm tra tương đương trên Chrome mobile 390×844 với fake camera/mic: đăng nhập thành công, chọn file ảnh xem trước OK, `getUserMedia` trả 1 video track + 1 audio track (live), không tràn ngang. Cần xác nhận thêm trên thiết bị iOS thật. |
| UI-06 | Mobile ngang / dọc | Không tràn màn hình; nút và nội dung sử dụng được. | **Đạt** – Chrome 158.0.8127.108 mobile 390×844 (dọc) và 844×390 (ngang): 7 trang kiểm tra (Trang chủ, Bạn bè, Thông báo, Trò chuyện, Trang cá nhân, Cài đặt, Tìm kiếm) đều overflow 0 px; xoay màn hình trong cùng phiên không tràn, nút/nội dung sử dụng được. |

## Bằng chứng
- Kết quả JSON: `KIEM_THU_HIEU_NANG/ket_qua_json/ui_compat_results.json`
- Ảnh chụp: thư mục `KIEM_THU_HIEU_NANG/screenshots/`
  - `UI-01_chrome_1366x768_login.png`, `UI-01_chrome_1366x768_home.png`
  - `UI-02_edge_1920x1080_post.png`
  - `UI-04_chrome_mobile_390x844_home.png`, `UI-04_chrome_mobile_390x844_menu.png`, `UI-04_chrome_mobile_390x844_chat_keyboard_sim.png`, `UI-04_chrome_mobile_390x844_chat.png`
  - `UI-05_equivalent_mobile_390x844.png`
  - `UI-06_mobile_portrait_390x844.png`, `UI-06_mobile_landscape_844x390.png`
- File tổng hợp DOCX: `KIEM_THU_HIEU_NANG/3.2.3_Kiem_thu_tuong_thich_va_kha_nang_su_dung.docx`
