package org.group17.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BlockedUserResponse {

    private Long id;

    private String fullName;

    private String avatarUrl;

    private OffsetDateTime blockedAt;
}
