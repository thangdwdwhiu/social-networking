package org.group17.entity;

import io.quarkus.hibernate.orm.panache.PanacheEntityBase;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "user_privacy_settings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UserPrivacySetting extends PanacheEntityBase {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "who_can_message", nullable = false, length = 24)
    @Builder.Default
    private String whoCanMessage = "EVERYONE";

    @Column(name = "who_can_friend_request", nullable = false, length = 24)
    @Builder.Default
    private String whoCanFriendRequest = "EVERYONE";

    @Column(name = "show_online_status", nullable = false)
    @Builder.Default
    private Boolean showOnlineStatus = true;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
}
