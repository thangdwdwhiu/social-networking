"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { SocketEvent, SocketContextType, Notification, Actor, ChatMessageResponse } from '@/types/socket';
import notificationService from '@/services/notification.service';
import { toast } from 'react-toastify';
import getTypeInfo from '@/util/getTypeInfo';
import getImageUrl from '@/util/getImageUrl';
import { useRouter } from 'next/navigation';
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE, getExpiredCookieHeader } from '@/lib/authCookies';


import { useAuth } from '@/context/AuthContext';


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
  unreadChatCount: 0,
  lastChatMessage: null,
  emitEvent: () => { },
  resetNotifCount: () => { },
  resetChatCount: () => { },
  setNotifications: () => { }
});

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
  const [messages, setMessages] = useState<SocketEvent[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [lastChatMessage, setLastChatMessage] = useState<any | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const navigate = useRouter();
  const { currentUser } = useAuth();
  
  // Tính unreadNotifCount từ notifications
  const unreadNotifCount = notifications.filter(n => !n.isRead).length;

  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    // Nếu không có currentUser thì ngắt kết nối Socket và dọn dẹp state
    if (!currentUser) {
      if (ws.current) {
        ws.current.close();
        ws.current = null;
      }
      setIsConnected(false);
      setNotifications([]);
      setMessages([]);
      return;
    }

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

    const finalUrl = `${process.env.NEXT_PUBLIC_WS_URL}`;

    ws.current = new WebSocket(finalUrl);

    ws.current.onopen = () => {
      console.log("🟢 [Socket] Đã kết nối thành công!");
      setIsConnected(true);
    };

    ws.current.onmessage = (event) => {
      try {
        const incomingData = JSON.parse(event.data) as Record<string, unknown>;
        console.log(" Socket received:", incomingData);

        const playNotificationSound = () => {
          const audio = new Audio('/notification.wav');
          audio.play().catch(e => console.log("Audio play failed:", e));
        };

        if ('type' in incomingData && incomingData.type === 'logout') {
          console.log("🔴 [Socket] Received logout event from server");
          localStorage.removeItem("user");
          localStorage.removeItem("token");
          document.cookie = getExpiredCookieHeader(CLIENT_AUTH_COOKIE);
          document.cookie = getExpiredCookieHeader(LEGACY_AUTH_COOKIE);
          window.location.href = "/auth?clear=1";
          return;
        }
        
        if ('actor' in incomingData && incomingData.actor && 'type' in incomingData && incomingData.type !== 'CHAT_MSG' && incomingData.type !== 'chatMessage') {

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

          playNotificationSound();

          const t = getTypeInfo(notification.type);
          toast(
            <div className="d-flex align-items-center gap-2" onClick={() => navigate.push(`/notifications`)}>
              <img
                src={notification?.actor?.avatarUrl ? getImageUrl(notification.actor.avatarUrl) : "/avatar.jpg"}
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

        } else if ('type' in incomingData && (incomingData.type === 'CHAT_MSG' || incomingData.type === 'chatMessage')) {
          if (incomingData.type === 'chatMessage' && incomingData.data) {
            setLastChatMessage(incomingData.data);
          } else {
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

          console.log(incomingData)
          if (!window.location.pathname.includes('/chat')) {
            setUnreadChatCount(prev => prev + 1);
            playNotificationSound();
            const data = incomingData.data as any;
            toast(
              <div className="d-flex align-items-center gap-2" onClick={() => navigate.push(`/notifications`)}>
                <img
                  src={data.sender.avatarUrl ? getImageUrl(data.sender.avatarUrl) : "/avatar.jpg"}
                  alt=""
                  width={40}
                  height={40}
                  style={{
                    borderRadius: "50%",
                    objectFit: "cover",
                  }}
                />

                <div>
                  <strong>{data.sender.fullName}</strong>
                  <div>{data.content}</div>
                  {/* <div>{t.label}</div> */}
                </div>
              </div>
            );
          }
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
  }, [currentUser, navigate]);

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

  const resetChatCount = () => {
    setUnreadChatCount(0);
  };

  return (
    <SocketContext.Provider value={{
      isConnected,
      messages,
      notifications,
      setNotifications,
      unreadNotifCount,
      unreadChatCount,
      lastChatMessage,
      emitEvent,
      resetNotifCount,
      resetChatCount
    }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
