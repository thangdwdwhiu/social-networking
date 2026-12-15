package org.group17.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.OffsetDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SessionResponse {
    private Long id;
    private String deviceInfo;
    private String ipAddress;
    private OffsetDateTime lastActiveAt;
    @JsonProperty("isCurrentDevice")
    private boolean isCurrentDevice;
}
