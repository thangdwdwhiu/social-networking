import { Dispatch, SetStateAction } from 'react';

export interface Actor {
  id: number;
  fullName: string;
  avatarUrl?: string;
  isOnline?: boolean;
}

export interface Notification {
  id: number;
  type: "like" | "comment" | "friendRequest" | "friendAccepted" | "newPost" | "mention";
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

export interface GroupMessageData {
  id: number;
  groupId: number;
  content: string | null;
  imageUrl?: string | null;
  createdAt: string;
  unreadCount?: number;
  sender: {
    id: number;
    fullName: string;
    avatarUrl: string;
    isOnline?: boolean;
  };
}

export interface VideoCallPayload {
  type: string;
  targetId?: number;
  content?: string;
  senderName?: string;
  avatarUrl?: string;
  timestamp?: string;
}

export type VideoCallback = (data: Record<string, unknown>) => void;

export interface SocketContextType {
  isConnected: boolean;
  messages: SocketEvent[];
  notifications: Notification[];
  unreadNotifCount: number;
  unreadChatCount: number;
  chatRefreshTrigger: number;
  themeChangedTrigger: number;
  userStatuses: Record<number, boolean>;
  emitEvent: (type: string, payload: Partial<SocketEvent>) => void;
  resetNotifCount: () => Promise<void>;
  resetChatCount: () => void;
  setNotifications: React.Dispatch<React.SetStateAction<Notification[]>>;
  hasMoreNotifs: boolean;
  loadMoreNotifs: () => Promise<void>;
  notifLoadingMore: boolean;
  onVideoMessage: (cb: VideoCallback) => void;
  removeVideoListener: () => void;
}
