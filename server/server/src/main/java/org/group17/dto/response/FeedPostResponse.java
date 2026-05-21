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

    private String videoUrl;

    private String videoThumbnail;

    private Double videoDuration;

    private OffsetDateTime createdAt;

    private FeedAuthorResponse author;

    private List<FeedLikeResponse> likes;

    private List<FeedCommentResponse> comments;

    private Double trendingScore;
}
