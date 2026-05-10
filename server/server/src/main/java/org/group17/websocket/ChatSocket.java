package org.group17.websocket;

import io.quarkus.websockets.next.OnClose;
import io.quarkus.websockets.next.OnOpen;
import io.quarkus.websockets.next.OnTextMessage;
import io.quarkus.websockets.next.PathParam;
import io.quarkus.websockets.next.WebSocket;
import io.quarkus.websockets.next.WebSocketConnection;
import jakarta.transaction.Transactional;
import org.group17.entity.ChatGroup;
import org.group17.entity.Message;
import org.group17.entity.User;

// Đường dẫn chung cho cả Chat Nhóm và Chat 1-1
@WebSocket(path = "/chat/{groupId}/{userId}")
public class ChatSocket {

    @OnOpen
    public void onOpen(WebSocketConnection connection, @PathParam("groupId") String groupId, @PathParam("userId") String userId) {
        System.out.println("✅ User " + userId + " đã kết nối vào phòng " + groupId);
    }

    @OnClose
    public void onClose(WebSocketConnection connection, @PathParam("groupId") String groupId, @PathParam("userId") String userId) {
        System.out.println("❌ User " + userId + " đã rời phòng " + groupId);
    }

    @OnTextMessage
    @Transactional
    public void onMessage(String messageContent, WebSocketConnection connection, @PathParam("groupId") String groupId, @PathParam("userId") String userId) {

        // Chuyển String thành Long để query Database
        Long parsedUserId = Long.parseLong(userId);
        Long parsedGroupId = Long.parseLong(groupId);

        // 1. Tìm thông tin người gửi và phòng chat trong Database
        User sender = User.findById(parsedUserId);
        ChatGroup group = ChatGroup.findById(parsedGroupId);

        if (sender != null && group != null) {

            // 2. Lưu tin nhắn vào Database (Dùng chung cho cả 2 loại chat)
            Message msg = new Message();
            msg.setContent(messageContent);
            msg.setSender(sender);
            msg.setGroup(group);
            msg.persist();

            // Phân biệt log ở Server để dễ quản lý và debug
            if (group.getIsPrivate() != null && group.getIsPrivate()) {
                System.out.println("[Chat 1-1] " + sender.getFullName() + " -> Phòng riêng " + groupId + ": " + messageContent);
            } else {
                System.out.println("[Chat Nhóm] " + sender.getFullName() + " -> Nhóm " + groupId + ": " + messageContent);
            }

            // 3. Chuẩn bị nội dung gửi đi cho Client
            String broadcastMsg = sender.getFullName() + ": " + messageContent;

            // 4. Phát sóng tin nhắn (Broadcast)
            // Lọc ra tất cả những kết nối đang chung mã groupId để gửi
            for (WebSocketConnection openConnection : connection.getOpenConnections()) {
                if (groupId.equals(openConnection.pathParam("groupId"))) {
                    openConnection.sendTextAndAwait(broadcastMsg);
                }
            }
        } else {
            // Trả về lỗi nếu ID truyền lên bị sai
            connection.sendTextAndAwait("Hệ thống: Lỗi không tìm thấy User hoặc Group!");
        }
    }
}