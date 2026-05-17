import api from "@/lib/api";

export interface ChatGroup {
  id: number;
  name: string;
  isPrivate: boolean;
  avatarUrl: string | null;
  latestMessage?: string;
}

export interface ChatMessage {
  id: number;
  content: string;
  createdAt: string;
  sender: {
    id: number;
    fullName: string;
    avatarUrl: string | null;
  };
}

class ChatService {
  async getChatGroups(): Promise<ChatGroup[]> {
    return api<ChatGroup[]>("/chat-groups", {
      credentials: "include",
    });
  }

  async getMessages(groupId: number): Promise<ChatMessage[]> {
    return api<ChatMessage[]>(`/chat-groups/${groupId}/messages`, {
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
