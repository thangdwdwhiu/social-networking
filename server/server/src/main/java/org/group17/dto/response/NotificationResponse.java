package org.group17.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NotificationResponse {

    private Long id;
    private String type;
    private Long targetId;
    private Boolean isRead;
    private OffsetDateTime createdAt;
    private FeedAuthorResponse actor;
    private String content;

}
