package org.group17.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
@Builder
public class UserResponse {

    private Long id;

    private String fullName;

    private String email;

    private String avatarUrl;

    private String bio;

    private LocalDateTime createdAt;

    private boolean hasPassword;

    private String role;
}