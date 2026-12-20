import api from "@/lib/api";

export interface ChatGroup {
  id: number;
  name: string;
  isPrivate: boolean;
  avatarUrl: string | null;
  latestMessage?: string;
  latestMessageAt?: string;
  latestMessageSenderId?: number;
  latestMessageSender?: string;
  otherUserId?: number;
  lastSeen?: string | null;
  unreadCount?: number;
  pinned?: boolean;
  online?: boolean;
  isAi?: boolean;
}

export interface ChatMessage {
  id: number;
  groupId: number;
  content: string | null;
  imageUrl?: string | null;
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

export interface GroupMember {
  id: number;
  fullName: string;
  avatarUrl: string | null;
  isOnline: boolean;
  role: string;
}

export interface ChatThemeResponse {
  id: number;
  groupId: number;
  type: string;
  value: string;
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

  async addGroupMembers(groupId: number, memberIds: number[]): Promise<void> {
    await api(`/chat-groups/${groupId}/members`, {
      method: "POST",
      credentials: "include",
      body: JSON.stringify({ memberIds }),
    });
  }

  async getGroupMembers(groupId: number): Promise<GroupMember[]> {
    return api<GroupMember[]>(`/chat-groups/${groupId}/members`, {
      credentials: "include",
    });
  }

  async deleteGroup(groupId: number): Promise<void> {
    await api(`/chat-groups/${groupId}`, {
      method: "DELETE",
      credentials: "include",
    });
  }

  async sendMessage(groupId: number, content: string | null, imageFile?: File | null): Promise<ChatMessage> {
    const formData = new FormData();
    if (content) formData.append("content", content);
    if (imageFile) formData.append("image", imageFile);
    return api<ChatMessage>(`/chat-groups/${groupId}/messages`, {
      method: "POST",
      credentials: "include",
      body: formData,
    });
  }

  async togglePin(groupId: number): Promise<{ success: boolean; pinned: boolean }> {
    return api<{ success: boolean; pinned: boolean }>(`/chat-groups/${groupId}/pin`, {
      method: "POST",
      credentials: "include",
    });
  }

  async getChatTheme(groupId: number): Promise<ChatThemeResponse | null> {
    return api<ChatThemeResponse | null>(`/chat-theme/${groupId}`, {
      credentials: "include",
    });
  }

  async setChatColorTheme(groupId: number, value: string): Promise<ChatThemeResponse> {
    return api<ChatThemeResponse>(`/chat-theme/${groupId}`, {
      method: "PUT",
      credentials: "include",
      body: JSON.stringify({ type: "COLOR", value }),
    });
  }

  async setChatImageTheme(groupId: number, formData: FormData): Promise<ChatThemeResponse> {
    return api<ChatThemeResponse>(`/chat-theme/${groupId}/image`, {
      method: "PUT",
      credentials: "include",
      body: formData,
    });
  }

  async deleteChatTheme(groupId: number): Promise<void> {
    await api(`/chat-theme/${groupId}`, {
      method: "DELETE",
      credentials: "include",
    });
  }
}

const chatService = new ChatService();
export default chatService;
