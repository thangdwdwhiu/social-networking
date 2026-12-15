package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;
import org.group17.entity.PostMediaType;

@Getter
@Builder
public class PostMediaResponse {

    private Long id;

    private PostMediaType type;

    private String url;

    private String thumbnailUrl;

    private Double duration;

    private Integer position;
}
