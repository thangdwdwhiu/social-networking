package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class GoogleAuthResponse {

    private String token;

    private UserResponse user;

    private boolean isNewUser;
}
