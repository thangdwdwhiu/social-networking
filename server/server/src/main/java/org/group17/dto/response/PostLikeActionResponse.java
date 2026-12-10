package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;
import org.group17.entity.PostReaction;

@Getter
@Builder
public class PostLikeActionResponse {

    private boolean success;

    private String action;
    private PostReaction reaction;
}
