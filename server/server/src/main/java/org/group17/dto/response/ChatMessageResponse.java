package org.group17.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatMessageResponse {
    private Long senderId;     // Trả về ID để React biết tin nhắn này có phải của chính mình không
    private String senderName; // Tên người gửi
    private String avatarUrl;  // Ảnh đại diện
    private String content;    // Nội dung
    private String timestamp;  // Giờ gửi (VD: "23:45")
}