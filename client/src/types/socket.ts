// src/types/socket.ts

export interface Actor {
  id: number;
  fullName: string;
  avatarUrl?: string;
}

export interface Notification {
  id: number;
  type: "like" | "comment" | "friendRequest";
  targetId: number;
  isRead: boolean;
  createdAt: string;
  actor: Actor;
}

export interface SocketEvent {
  type: string;
  targetId?: number;
  content?: string;
  senderName?: string;
  avatarUrl?: string;
  timestamp?: string;
}

export interface SocketContextType {
  isConnected: boolean;
  messages: SocketEvent[];
  notifications: Notification[];
  unreadNotifCount: number;
  emitEvent: (type: string, payload: Partial<SocketEvent>) => void;
  resetNotifCount: () => void;
  setNotifications: unknown;
}