package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;
import org.group17.entity.PostReaction;

@Getter
@Builder
public class FeedLikeResponse {

    private Long userId;
    private PostReaction reaction;
}
