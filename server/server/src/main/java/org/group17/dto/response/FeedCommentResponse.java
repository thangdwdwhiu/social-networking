package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.time.OffsetDateTime;

@Getter
@Builder
public class FeedCommentResponse {

    private Long id;

    private String content;

    private String imageUrl;

    private OffsetDateTime createdAt;

    private FeedAuthorResponse author;
}
