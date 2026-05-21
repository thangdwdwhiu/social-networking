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
public class GroupMessageResponse {

    private Long id;
    private Long groupId;
    private String content;
    private String imageUrl;
    private OffsetDateTime createdAt;
    private FeedAuthorResponse sender;

}
