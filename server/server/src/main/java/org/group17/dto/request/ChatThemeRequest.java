package org.group17.dto.request;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ChatThemeRequest {
    private Long groupId;
    private String type;
    private String value;
}
