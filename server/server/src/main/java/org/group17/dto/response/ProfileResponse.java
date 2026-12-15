package org.group17.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProfileResponse {

    private Long id;
    private String fullName;
    private String avatarUrl;
    private String bio;
    private OffsetDateTime createdAt;
    private String friendshipStatus;
    private Boolean isOnline;
    private String lastSeen;
    private Boolean blockedByMe;
    private Boolean hasBlockedMe;
    private Boolean canSendFriendRequest;
    private Boolean canMessage;

}
