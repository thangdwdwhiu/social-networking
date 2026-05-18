package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.time.OffsetDateTime;
import java.util.List;

@Getter
@Builder
public class FeedPostResponse {

    private Long id;

    private String content;

    private String imageUrl;

    private OffsetDateTime createdAt;

    private FeedAuthorResponse author;

    private List<FeedLikeResponse> likes;

    private List<FeedCommentResponse> comments;

    private Double trendingScore;
}
