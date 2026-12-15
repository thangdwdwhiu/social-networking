package org.group17.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PrivacySettingsResponse {

    private String whoCanMessage;

    private String whoCanFriendRequest;

    private Boolean showOnlineStatus;
}
