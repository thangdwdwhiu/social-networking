"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { SocketEvent, SocketContextType, Notification, Actor } from '@/types/socket';
import notificationService from '@/services/notification.service';
import { toast } from 'react-toastify';
import getTypeInfo from '@/util/getTypeInfo';
import getImageUrl from '@/util/getImageUrl';
import { useRouter } from 'next/navigation';


// Hàm lấy token từ cookies dùng document.cookie
const getTokenFromCookie = (): string | null => {
  if (typeof window === 'undefined') return null;

  if (!document.cookie) {
    console.warn("⚠️ document.cookie trống, có thể cookie có HttpOnly");
    return null;
  }

  const cookies = document.cookie.split('; ');

  for (const cookie of cookies) {
    const [name, value] = cookie.split('=');
    if (name?.toLowerCase().includes('token') || name?.toLowerCase().includes('auth')) {
      return value || null;
    }
  }

  return null;
};

const SocketContext = createContext<SocketContextType>({
  isConnected: false,
  messages: [],
  notifications: [],
  unreadNotifCount: 0,
  emitEvent: () => { },
  resetNotifCount: () => { },
  setNotifications: () => { }
});

export const SocketProvider = ({ children }: { children: React.ReactNode, userId: string }) => {
  const [messages, setMessages] = useState<SocketEvent[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const navigate = useRouter();
  // Tính unreadNotifCount từ notifications
  const unreadNotifCount = notifications.filter(n => !n.isRead).length;

  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    // Load notifications từ API khi component mount
    const loadNotifications = async () => {
      try {
        const data = await notificationService.getNotifications();
        setNotifications(data);
      } catch (error) {
        console.error("❌ Error loading notifications:", error);
      }
    };

    loadNotifications();

    const token = getTokenFromCookie();
    const finalUrl = `${process.env.NEXT_PUBLIC_WS_URL}`;

    ws.current = new WebSocket(finalUrl);

    ws.current.onopen = () => {
      console.log("🟢 [Socket] Đã kết nối thành công!");
      setIsConnected(true);
    };

    ws.current.onmessage = (event) => {
      try {
        const incomingData = JSON.parse(event.data) as Record<string, unknown> & Partial<Notification & SocketEvent>;
        console.log("📨 Socket received:", incomingData);

        // FIX: Bỏ điều kiện incomingData.id vì server trả về id là null
        if ('actor' in incomingData && incomingData.actor && 'type' in incomingData && incomingData.type !== 'CHAT_MSG') {

          const notification: Notification = {
            // FIX: Cấp 1 id tạm thời bằng Date.now() nếu server trả về null để tránh lỗi React key
            id: (incomingData.id as number) || Date.now(),
            type: incomingData.type as "like" | "comment" | "friendRequest" | "NEW_POST", // Đảm bảo type khớp với dữ liệu
            targetId: incomingData.targetId as number,
            isRead: (incomingData.isRead as boolean) || false,
            createdAt: incomingData.createdAt as string,
            actor: incomingData.actor as Actor,
          };

          // Thêm notification mới lên trên cùng
          setNotifications((prev) => [notification, ...prev]);

          const t = getTypeInfo(notification.type);
          toast(
            <div className="d-flex align-items-center gap-2" onClick={() => navigate.push(`/notifications`)}>
              <img
                src={getImageUrl(notification.actor.avatarUrl)}
                alt=""
                width={40}
                height={40}
                style={{
                  borderRadius: "50%",
                  objectFit: "cover",
                }}
              />

              <div>
                <strong>{notification.actor.fullName}</strong>
                <div>{t.label}</div>
              </div>
            </div>
          );
          console.log("✅ Notification added to list");

        } else if ('type' in incomingData && incomingData.type === 'CHAT_MSG') {
          const socketMsg: SocketEvent = {
            type: incomingData.type as string,
            targetId: incomingData.targetId as number,
            content: incomingData.content as string,
            senderName: incomingData.senderName as string,
            avatarUrl: incomingData.avatarUrl as string,
            timestamp: incomingData.timestamp as string,
          };
          setMessages((prev) => [...prev, socketMsg]);
        }
      } catch (e) {
        console.error("Lỗi parse dữ liệu Socket:", e);
      }
    };

    ws.current.onclose = () => {
      console.log("🔴 [Socket] Đã ngắt kết nối.");
      setIsConnected(false);
    };

    return () => {
      if (ws.current) {
        ws.current.close();
      }
    };
  }, []);

  const emitEvent = (type: string, payload: Partial<SocketEvent>) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type, ...payload }));
    } else {
      console.warn("Socket chưa sẵn sàng để gửi!");
    }
  };

  const resetNotifCount = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) =>
        prev.map((notif) => ({ ...notif, isRead: true }))
      );
    } catch (error) {
      console.error("❌ Error marking all as read:", error);
    }
  };

  return (
    <SocketContext.Provider value={{
      isConnected,
      messages,
      notifications,
      setNotifications,
      unreadNotifCount,
      emitEvent,
      resetNotifCount
    }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);