package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class LikerResponse {
    private Long userId;
    private String fullName;
    private String avatarUrl;
}
