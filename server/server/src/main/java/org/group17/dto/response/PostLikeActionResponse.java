package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class PostLikeActionResponse {

    private boolean success;

    private String action;
}
