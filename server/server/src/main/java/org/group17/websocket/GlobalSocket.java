package org.group17.websocket;

import com.fasterxml.jackson.databind.ObjectMapper; // <-- Thêm thư viện này
import io.quarkus.websockets.next.OnClose;
import io.quarkus.websockets.next.OnOpen;
import io.quarkus.websockets.next.OnTextMessage;
import io.quarkus.websockets.next.PathParam;
import io.quarkus.websockets.next.WebSocket;
import io.quarkus.websockets.next.WebSocketConnection;
import jakarta.inject.Inject; // <-- Thêm thư viện này
import jakarta.transaction.Transactional;
import org.group17.dto.SocketEvent;
import org.group17.entity.ChatGroup;
import org.group17.entity.Message;
import org.group17.entity.User;
// Nếu chưa có entity Notification, bạn có thể comment nó lại
// import org.group17.entity.Notification;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.stream.Collectors;

@WebSocket(path = "/ws/{userId}")
public class GlobalSocket {


    @Inject
    ObjectMapper objectMapper;


    @OnOpen
    public void onOpen(WebSocketConnection connection, @PathParam("userId") String userId) {
        System.out.println("🟢 User " + userId + " đã online toàn hệ thống.");
    }

    @OnClose
    public void onClose(WebSocketConnection connection, @PathParam("userId") String userId) {
        System.out.println("🔴 User " + userId + " đã offline.");
    }

    @OnTextMessage
    @Transactional
    public void onMessage(SocketEvent incomingEvent, WebSocketConnection connection, @PathParam("userId") String userId) {

        try {
            Long senderId = Long.parseLong(userId);
            User sender = User.findById(senderId);
            if (sender == null) return;

            DateTimeFormatter formatter = DateTimeFormatter.ofPattern("HH:mm");

            switch (incomingEvent.getType()) {

                case "CHAT_MSG":
                    ChatGroup group = ChatGroup.findById(incomingEvent.getTargetId());
                    if (group != null) {
                        // 1. Lưu DB
                        Message msg = new Message();
                        msg.setContent(incomingEvent.getContent());
                        msg.setSender(sender);
                        msg.setGroup(group);
                        msg.persist();

                        // 2. Tạo Object chứa thông tin trả về
                        SocketEvent outgoingChat = SocketEvent.builder()
                                .type("CHAT_MSG")
                                .targetId(group.getId())
                                .senderName(sender.getFullName())
                                .content(incomingEvent.getContent())
                                .timestamp(LocalDateTime.now().format(formatter))
                                .build();

                        // CHUYỂN OBJECT THÀNH CHUỖI JSON ĐỂ GỬI
                        String jsonResponse = objectMapper.writeValueAsString(outgoingChat);


                        // 3. Phát sóng cho đúng người trong nhóm
                        List<String> memberIds = group.getMembers().stream()
                                .map(m -> m.getUser().getId().toString()).collect(Collectors.toList());

                        for (WebSocketConnection openConn : connection.getOpenConnections()) {
                            if (memberIds.contains(openConn.pathParam("userId"))) {
                                // SỬA Ở ĐÂY: Dùng sendTextAndAwait truyền vào chuỗi JSON
                                openConn.sendTextAndAwait(jsonResponse);
                            }
                        }
                    }
                    break;

                case "FRIEND_REQ":
                    Long receiverId = incomingEvent.getTargetId();
                    User receiver = User.findById(receiverId);

                    if (receiver != null) {
                        SocketEvent outgoingNotif = SocketEvent.builder()
                                .type("NEW_NOTIF")
                                .content(sender.getFullName() + " đã gửi cho bạn lời mời kết bạn.")
                                .build();

                        // CHUYỂN THÀNH CHUỖI JSON
                        String jsonNotif = objectMapper.writeValueAsString(outgoingNotif);

                        for (WebSocketConnection openConn : connection.getOpenConnections()) {
                            if (receiverId.toString().equals(openConn.pathParam("userId"))) {
                                // SỬA Ở ĐÂY
                                openConn.sendTextAndAwait(jsonNotif);
                            }
                        }
                    }
                    break;

                default:
                    System.out.println("Không nhận diện được loại sự kiện: " + incomingEvent.getType());
            }

        } catch (Exception e) {
            System.err.println("Lỗi xử lý Socket: " + e.getMessage());
            e.printStackTrace();
        }
    }
}