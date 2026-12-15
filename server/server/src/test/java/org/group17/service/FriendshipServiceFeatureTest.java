package org.group17.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.group17.entity.Friendship;
import org.group17.entity.Notification;
import org.group17.entity.User;
import org.group17.repository.FriendshipRepository;
import org.group17.repository.UserRepository;
import org.group17.websocket.ConnectionRegistry;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FriendshipServiceFeatureTest {

    @Mock FriendshipRepository friendshipRepository;
    @Mock UserRepository userRepository;
    @Mock NotificationService notificationService;
    @Mock ConnectionRegistry connectionRegistry;
    @Mock ObjectMapper objectMapper;
    @InjectMocks FriendshipService service;

    @Test
    void acceptRequestStoresAcceptedAt() throws Exception {
        User requester = User.builder().id(2L).fullName("B").build();
        User accepter = User.builder().id(1L).fullName("A").build();
        Friendship friendship = Friendship.builder()
                .id(5L).requester(requester).addressee(accepter).status("pending").build();
        when(friendshipRepository.findByRequesterAndAddressee(2L, 1L)).thenReturn(Optional.of(friendship));
        when(userRepository.findByIdOptional(1L)).thenReturn(Optional.of(accepter));
        when(notificationService.createNotification(anyString(), any(), any(), any()))
                .thenReturn(Notification.builder().id(99L).build());
        when(objectMapper.writeValueAsString(any())).thenReturn("{}");

        var result = service.acceptRequest(1L, 2L);

        assertEquals("accepted", result.get("status"));
        assertEquals("accepted", friendship.getStatus());
        assertNotNull(friendship.getAcceptedAt());
        verify(notificationService).createNotification(eq("friendAccepted"), eq(requester), eq(accepter), eq(1L));
    }

    @Test
    void getFriendsReturnsNewestAcceptedFirstWithAcceptedAt() {
        User me = User.builder().id(1L).fullName("Me").build();
        User oldFriend = User.builder().id(2L).fullName("Old").build();
        User newFriend = User.builder().id(3L).fullName("New").build();
        Friendship oldFriendship = Friendship.builder()
                .requester(me).addressee(oldFriend).status("accepted")
                .createdAt(LocalDateTime.of(2025, 1, 1, 0, 0))
                .acceptedAt(LocalDateTime.of(2025, 1, 2, 0, 0))
                .build();
        Friendship newFriendship = Friendship.builder()
                .requester(newFriend).addressee(me).status("accepted")
                .createdAt(LocalDateTime.of(2026, 1, 1, 0, 0))
                .acceptedAt(LocalDateTime.of(2026, 6, 1, 0, 0))
                .build();
        when(friendshipRepository.findAcceptedFriends(1L)).thenReturn(List.of(oldFriendship, newFriendship));

        var friends = service.getFriends(1L);

        assertEquals(2, friends.size());
        assertEquals(3L, friends.get(0).getFriendId());
        assertNotNull(friends.get(0).getAcceptedAt());
        assertEquals(2026, friends.get(0).getAcceptedAt().getYear());
        assertEquals(2L, friends.get(1).getFriendId());
    }
}
