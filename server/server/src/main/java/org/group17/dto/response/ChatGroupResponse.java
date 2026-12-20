package org.group17.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ChatGroupResponse {

    private Long id;
    private String name;
    private Boolean isPrivate;
    private String avatarUrl;
    private String latestMessage;
    private String latestMessageAt;
    private Long latestMessageSenderId;
    private String latestMessageSender;
    private Long otherUserId;
    private String lastSeen;
    private long unreadCount;
    private boolean pinned;
    private boolean online;
    private Boolean isAi;

}
