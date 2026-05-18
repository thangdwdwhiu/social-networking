package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ActionMessageResponse {

    private boolean success;

    private String message;
}
