package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class PostUpdateResponse {

    private boolean success;

    private Long id;

    private String content;
}
