package org.group17.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SocketEvent {
    // Nhãn dán phân loại: "CHAT_MSG", "FRIEND_REQ", "NEW_LIKE"...
    private String type;

    // Các trường dữ liệu (Có thể dùng Map hoặc các trường rời rạc cho đơn giản)
    private Long targetId;   // Có thể là GroupID (nếu chat) hoặc UserID (nếu gửi lời mời)
    private String content;  // Nội dung chat hoặc thông báo
    private String senderName;
    private String avatarUrl;
    private String timestamp;
}