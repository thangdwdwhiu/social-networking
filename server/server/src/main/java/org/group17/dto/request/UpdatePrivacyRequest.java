package org.group17.dto.request;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class UpdatePrivacyRequest {

    private String whoCanMessage;

    private String whoCanFriendRequest;

    private Boolean showOnlineStatus;
}
