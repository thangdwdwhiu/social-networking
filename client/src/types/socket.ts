import { Dispatch, SetStateAction } from 'react';

export interface Actor {
  id: number;
  fullName: string;
  avatarUrl?: string;
  isOnline?: boolean;
}

export interface Notification {
  id: number;
  type: "like" | "comment" | "friendRequest" | "friendAccepted" | "newPost";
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

export interface SocketContextType {
  isConnected: boolean;
  messages: SocketEvent[];
  notifications: Notification[];
  unreadNotifCount: number;
  unreadChatCount: number;
  pendingChatMessages: GroupMessageData[];
  chatRefreshTrigger: number;
  themeChangedTrigger: number;
  userStatuses: Record<number, boolean>;
  emitEvent: (type: string, payload: Partial<SocketEvent>) => void;
  resetNotifCount: () => Promise<void>;
  resetChatCount: () => void;
  setNotifications: React.Dispatch<React.SetStateAction<Notification[]>>;
  clearPendingChatMessages: () => void;
  hasMoreNotifs: boolean;
  loadMoreNotifs: () => Promise<void>;
  notifLoadingMore: boolean;
}
