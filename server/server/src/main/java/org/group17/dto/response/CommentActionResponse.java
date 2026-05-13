package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class CommentActionResponse {

    private boolean success;

    private String action;
}
