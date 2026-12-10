package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;
import org.group17.entity.PostReaction;

@Getter
@Builder
public class LikerResponse {
    private Long userId;
    private String fullName;
    private String avatarUrl;
    private PostReaction reaction;
}
