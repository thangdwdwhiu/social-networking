// src/types/socket.ts
import { Dispatch, SetStateAction } from 'react';

export interface Actor {
  id: number;
  fullName: string;
  avatarUrl?: string;
}

export interface Notification {
  id: number;
  type: "like" | "comment" | "friendRequest" | "NEW_POST";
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
  unreadChatCount: number;
  lastChatMessage: any | null;
  emitEvent: (type: string, payload: Partial<SocketEvent>) => void;
  resetNotifCount: () => void;
  resetChatCount: () => void;
  setNotifications: Dispatch<SetStateAction<Notification[]>>;
}
export interface ChatMessageResponse {
  data: {
    id: number;
    content: string;
    createdAt: string;

    sender: {
      id: number;
      fullName: string;
      avatarUrl: string;
    };
  };

  type: "chatMessage";
}