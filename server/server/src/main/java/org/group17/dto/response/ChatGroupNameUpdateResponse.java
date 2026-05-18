package org.group17.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatGroupNameUpdateResponse {
    private boolean success;
    private Long id;
    private String name;
    private Boolean isPrivate;
}
