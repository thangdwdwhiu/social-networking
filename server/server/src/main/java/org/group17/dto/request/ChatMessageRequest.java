package org.group17.dto.request;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor // Bắt buộc sphải có để Jackson tự động Parse JSON
@AllArgsConstructor
public class ChatMessageRequest {
    // Chỉ cần duy nhất nội dung, vì ID user và group đã có trên URL
    private String content;
}