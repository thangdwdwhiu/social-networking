"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { SocketEvent, SocketContextType } from '@/types/socket';

const SocketContext = createContext<SocketContextType>({
  isConnected: false,
  messages: [],
  notifications: [],
  unreadNotifCount: 0,
  emitEvent: () => {},
  resetNotifCount: () => {},
});

export const SocketProvider = ({ children, userId }: { children: React.ReactNode, userId: string }) => {
  const [messages, setMessages] = useState<SocketEvent[]>([]);
  const [notifications, setNotifications] = useState<SocketEvent[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!userId) return;

   
    const socketUrl = `ws://localhost:8080/ws/${userId}`;
    ws.current = new WebSocket(socketUrl);

    ws.current.onopen = () => {
      console.log("🟢 [Socket] Đã kết nối thành công!");
      setIsConnected(true);
    };

    ws.current.onmessage = (event) => {
      try {
        const incomingData: SocketEvent = JSON.parse(event.data);
        console.log(event.data);

        if (incomingData.type === 'CHAT_MSG') {
          setMessages((prev) => [...prev, incomingData]);
        } else if (incomingData.type === 'NEW_NOTIF') {
          setNotifications((prev) => [incomingData, ...prev]);
          setUnreadNotifCount((prev) => prev + 1);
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
  }, [userId]);

  // Hàm gửi tin nhắn bọc sẵn Type
  const emitEvent = (type: string, payload: Partial<SocketEvent>) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify({ type, ...payload }));
    } else {
      console.warn("Socket chưa sẵn sàng để gửi!");
    }
  };

  const resetNotifCount = () => setUnreadNotifCount(0);

  return (
    <SocketContext.Provider value={{ 
        isConnected, 
        messages, 
        notifications, 
        unreadNotifCount, 
        emitEvent, 
        resetNotifCount 
    }}>
      
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);