package org.group17.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SearchUserResponse {

    private Long id;
    private String fullName;
    private String avatarUrl;
    private String friendshipStatus;

}
