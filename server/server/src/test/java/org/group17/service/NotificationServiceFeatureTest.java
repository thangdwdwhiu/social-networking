package org.group17.service;

import org.group17.repository.NotificationRepository;
import org.group17.websocket.ConnectionRegistry;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceFeatureTest {

    @Mock NotificationRepository notificationRepository;
    @Mock ConnectionRegistry connectionRegistry;
    @InjectMocks NotificationService service;

    @Test
    void deleteAllOnlyDeletesNotificationsOfCurrentUser() {
        when(notificationRepository.delete("receiver.id = ?1", 7L)).thenReturn(4L);

        assertEquals(4, service.deleteAll(7L));

        verify(notificationRepository).delete("receiver.id = ?1", 7L);
    }
}
