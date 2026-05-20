import api from "@/lib/api";

export interface ChatGroup {
  id: number;
  name: string;
  isPrivate: boolean;
  avatarUrl: string | null;
  latestMessage?: string;
  otherUserId?: number;
  lastSeen?: string | null;
  unreadCount?: number;
}

export interface ChatMessage {
  id: number;
  groupId: number;
  content: string;
  createdAt: string;
  sender: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
}

export interface MessagePageResponse {
  messages: ChatMessage[];
  hasMore: boolean;
}

export interface UpdateChatGroupNameResponse {
  success: boolean;
  id: number;
  name: string;
  isPrivate: boolean;
}

class ChatService {
  async getChatGroups(): Promise<ChatGroup[]> {
    return api<ChatGroup[]>("/chat-groups", {
      credentials: "include",
    });
  }

  async getMessages(groupId: number, page: number = 1, size: number = 30): Promise<MessagePageResponse> {
    return api<MessagePageResponse>(`/chat-groups/${groupId}/messages?page=${page}&size=${size}`, {
      credentials: "include",
    });
  }

  async createChatGroup(name: string, isPrivate: boolean, memberIds: number[]): Promise<ChatGroup> {
    return api<ChatGroup>("/chat-groups", {
      method: "POST",
      credentials: "include",
      body: JSON.stringify({ name, isPrivate, memberIds }),
    });
  }

  async updateChatGroupName(groupId: number, name: string): Promise<UpdateChatGroupNameResponse> {
    return api<UpdateChatGroupNameResponse>(`/chat-groups/${groupId}/name`, {
      method: "PATCH",
      credentials: "include",
      body: JSON.stringify({ name }),
    });
  }

  async markAsRead(groupId: number): Promise<void> {
    await api(`/chat-groups/${groupId}/read`, {
      method: "POST",
      credentials: "include",
    });
  }

  // Dự đoán API gửi tin nhắn (dựa trên convention REST)
  async sendMessage(groupId: number, content: string): Promise<ChatMessage> {
    return api<ChatMessage>(`/chat-groups/${groupId}/messages`, {
      method: "POST",
      credentials: "include",
      body: JSON.stringify({ content }),
    });
  }
}

const chatService = new ChatService();
export default chatService;
