// src/types/socket.ts

export interface SocketEvent {
  type: string;
  targetId?: number;    // Dùng cho Group ID hoặc User ID nhận
  content?: string;     // Nội dung tin nhắn/thông báo
  senderName?: string;  // Tên người gửi từ server trả về
  avatarUrl?: string;   // Ảnh đại diện
  timestamp?: string;   // Thời gian gửi
}

export interface SocketContextType {
  isConnected: boolean;
  messages: SocketEvent[];
  notifications: SocketEvent[];
  unreadNotifCount: number;
  emitEvent: (type: string, payload: Partial<SocketEvent>) => void;
  resetNotifCount: () => void;
}