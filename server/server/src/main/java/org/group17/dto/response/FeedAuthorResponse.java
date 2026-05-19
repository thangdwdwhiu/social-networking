package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class FeedAuthorResponse {

    private Long id;

    private String fullName;

    private String avatarUrl;

    private Boolean isOnline;
}
