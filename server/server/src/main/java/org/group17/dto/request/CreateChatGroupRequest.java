package org.group17.dto.request;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CreateChatGroupRequest {

    private String name;
    private Boolean isPrivate;
    private List<Long> memberIds;

}
