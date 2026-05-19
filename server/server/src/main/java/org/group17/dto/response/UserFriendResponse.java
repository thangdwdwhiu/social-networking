package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.time.OffsetDateTime;

@Getter
@Builder
public class UserFriendResponse {

    private Long id;
    private String fullName;
    private String avatarUrl;
    private String bio;
    private OffsetDateTime friendSince;
}
