"use client";

import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { SocketEvent, SocketContextType, Notification, Actor, GroupMessageData } from '@/types/socket';
import notificationService from '@/services/notification.service';
import { dataSync } from '@/services/dataSync';
import { toast } from 'react-toastify';
import getTypeInfo from '@/util/getTypeInfo';
import getImageUrl from '@/util/getImageUrl';
import { showBrowserNotification } from '@/util/browserNotification';
import { playEventSound, primeAudio } from '@/util/sounds';
import { useRouter } from 'next/navigation';
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE, getExpiredCookieHeader } from '@/lib/authCookies';

import { useAuth } from '@/context/AuthContext';
import { VideoCallback } from '@/types/socket';

const getNotifPath = (type: string, targetId: number): string => {
  switch (type) {
    case "mention": return `/chat?group=${targetId}`;
    case "like":
    case "comment":
    case "newPost":
      return `/post/${targetId}`;
    case "friendRequest":
    case "friendAccepted":
      return `/profile/${targetId}`;
    default:
      return "/notifications";
  }
};

/**
 * Tính URL WebSocket lúc chạy. Nếu cấu hình là đường dẫn tương đối (vd: /ws)
 * thì tự ghép với host hiện tại, nên đổi tên miền tunnel không cần build lại.
 */
const resolveWebSocketUrl = (): string => {
  const configured = (process.env.NEXT_PUBLIC_WS_URL || "").trim();
  if (/^wss?:\/\//i.test(configured)) return configured;

  const path = configured.startsWith("/") ? configured : "/ws";
  if (typeof window === "undefined") return path;

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${path}`;
};

const NOTIF_PAGE_SIZE = 15;

const SocketContext = createContext<SocketContextType>({
  isConnected: false,
  messages: [],
  notifications: [],
  unreadNotifCount: 0,
  unreadChatCount: 0,
  chatRefreshTrigger: 0,
  themeChangedTrigger: 0,
  userStatuses: {},
  emitEvent: () => { },
  resetNotifCount: () => Promise.resolve(),
  resetChatCount: () => { },
  setNotifications: () => { },
  hasMoreNotifs: false,
  loadMoreNotifs: () => Promise.resolve(),
  notifLoadingMore: false,
  onVideoMessage: () => {},
  removeVideoListener: () => {}
});

export const SocketProvider = ({ children }: { children: React.ReactNode }) => {
  const [messages, setMessages] = useState<SocketEvent[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatRefreshTrigger, setChatRefreshTrigger] = useState(0);
  const [themeChangedTrigger, setThemeChangedTrigger] = useState(0);
  const [userStatuses, setUserStatuses] = useState<Record<number, boolean>>({});
  const [isConnected, setIsConnected] = useState(false);
  const [hasMoreNotifs, setHasMoreNotifs] = useState(false);
  const [notifPage, setNotifPage] = useState(1);
  const [notifLoadingMore, setNotifLoadingMore] = useState(false);
  const navigate = useRouter();
  const { currentUser } = useAuth();
  const ws = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pingRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const attemptRef = useRef(0);
  const videoCallbackRef = useRef<VideoCallback | null>(null);
  const currentUserRef = useRef(currentUser);
  const connectRef = useRef<() => void>(() => {});

  useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);

  const unreadNotifCount = notifications.filter(n => !n.isRead).length;

  const connect = useCallback(() => {
    if (!currentUser) return;
    if (!document.cookie.includes(CLIENT_AUTH_COOKIE) && !document.cookie.includes(LEGACY_AUTH_COOKIE)) return;
    if (ws.current?.readyState === WebSocket.OPEN || ws.current?.readyState === WebSocket.CONNECTING) return;

    const finalUrl = resolveWebSocketUrl();
    ws.current = new WebSocket(finalUrl);

    ws.current.onopen = () => {
      console.log("🟢 [Socket] Đã kết nối thành công!");
      setIsConnected(true);
      if (attemptRef.current > 0) {
        console.log("🟢 Đã kết nối lại!");
      }
      attemptRef.current = 0;

      if (pingRef.current) clearInterval(pingRef.current);
      pingRef.current = setInterval(() => {
        if (ws.current?.readyState === WebSocket.OPEN) {
          ws.current.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    ws.current.onmessage = (event) => {
      try {
        const incomingData = JSON.parse(event.data) as Record<string, unknown>;

        if (incomingData.type === 'presenceSnapshot') {
          setUserStatuses(incomingData.statuses as Record<number,boolean>); return;
        }
        if ('type' in incomingData && incomingData.type === 'logout') {
          localStorage.removeItem("user");
          localStorage.removeItem("token");
          document.cookie = getExpiredCookieHeader(CLIENT_AUTH_COOKIE);
          document.cookie = getExpiredCookieHeader(LEGACY_AUTH_COOKIE);
          window.location.href = "/auth?clear=1";
          return;
        }

        if ('actor' in incomingData && incomingData.actor && 'type' in incomingData && incomingData.type !== 'CHAT_MSG' && incomingData.type !== 'chatMessage') {

          const notification: Notification = {
            id: (incomingData.id as number) || Date.now(),
            type: incomingData.type as "like" | "comment" | "friendRequest" | "friendAccepted" | "newPost" | "mention",
            targetId: incomingData.targetId as number,
            isRead: (incomingData.isRead as boolean) || false,
            createdAt: incomingData.createdAt as string,
            actor: incomingData.actor as Actor,
          };

          setNotifications((prev) => [notification, ...prev]);
          playEventSound(notification.type);

          const t = getTypeInfo(notification.type);
          toast(
            <div className="d-flex align-items-center gap-2" onClick={() => {
              const path=getNotifPath(notification.type,notification.targetId);
              if(notification.type==='mention')window.location.assign(path);else navigate.push(path);
            }}>
              <img
                src={notification?.actor?.avatarUrl ? getImageUrl(notification.actor.avatarUrl) : "/avatar.jpg"}
                alt="" width={40} height={40}
                style={{ borderRadius: "50%", objectFit: "cover" }}
              />
              <div>
                <strong>{notification.actor.fullName}</strong>
                <div>{t.label}</div>
              </div>
            </div>
          );

          showBrowserNotification(notification.actor.fullName, {
            body: t.label,
            icon: notification.actor.avatarUrl ? getImageUrl(notification.actor.avatarUrl) : '/favicon.ico',
            onClick: () => {
              const path=getNotifPath(notification.type,notification.targetId);
              if(notification.type==='mention')window.location.assign(path);else navigate.push(path);
            },
          });

        } else if ('type' in incomingData && (incomingData.type === 'CHAT_MSG' || incomingData.type === 'chatMessage')) {
          if (incomingData.type === 'chatMessage' && incomingData.data) {
            const msg = incomingData.data as GroupMessageData;
            msg.unreadCount = incomingData.unreadCount as number;

            dataSync.appendMessage(msg.groupId, msg as any);
            dataSync.updateGroupLatestMessage(msg.groupId, msg as any);

            if (!window.location.pathname.includes('/chat')) {
              dataSync.incrementUnreadCount();
            }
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

          if (!window.location.pathname.includes('/chat')) {
            setUnreadChatCount(prev => prev + 1);
            playEventSound('chatMessage');
            const data = incomingData.data as GroupMessageData | undefined;
            if (data?.sender) {
              toast(
                <div className="d-flex align-items-center gap-2" onClick={() => navigate.push('/chat')}>
                  <img src={data.sender.avatarUrl ? getImageUrl(data.sender.avatarUrl) : "/avatar.jpg"} alt="" width={40} height={40}
                    style={{ borderRadius: "50%", objectFit: "cover" }} />
                  <div>
                    <strong>{data.sender.fullName}</strong>
                    <div>{data.content}</div>
                  </div>
                </div>
              );

              showBrowserNotification(data.sender.fullName, {
                body: data.content ?? undefined,
                icon: data.sender.avatarUrl ? getImageUrl(data.sender.avatarUrl) : '/favicon.ico',
                onClick: () => navigate.push('/chat'),
              });
            }
          }

        } else if ('type' in incomingData && incomingData.type === 'themeChanged') {
          setThemeChangedTrigger(prev => prev + 1);
        } else if ('type' in incomingData && (incomingData.type === 'newGroup' || incomingData.type === 'changeNameGroup')) {
          if(incomingData.type==='newGroup') {
            const group=incomingData.data as {id:number;name:string};
            toast.info(<span onClick={()=>window.location.assign(`/chat?group=${group.id}`)}>Bạn đã được thêm vào nhóm {group.name}</span>);
          }
          setChatRefreshTrigger(prev => prev + 1);

        } else if ('type' in incomingData && incomingData.type === 'userOnline') {
          const uid = incomingData.userId as number;
          if (uid) setUserStatuses(prev => ({ ...prev, [uid]: true }));

        } else if ('type' in incomingData && incomingData.type === 'userOffline') {
          const uid = incomingData.userId as number;
          if (uid) setUserStatuses(prev => ({ ...prev, [uid]: false }));

        } else if (typeof incomingData.type === 'string' && incomingData.type.startsWith('video:')) {
          videoCallbackRef.current?.(incomingData);
        }
      } catch (e) {
        console.error("Lỗi parse dữ liệu Socket:", e);
      }
    };

    ws.current.onclose = () => {
      console.log("🔴 [Socket] Đã ngắt kết nối.");
      setIsConnected(false);
      setUserStatuses(previous=>Object.fromEntries(Object.keys(previous).map(id=>[id,false])));
      if (attemptRef.current === 0) {
        console.log("🔴 Mất kết nối tới máy chủ, đang thử kết nối lại...");
      }
      const delay = Math.min(1000 * Math.pow(2, attemptRef.current), 30000);
      attemptRef.current++;
      reconnectRef.current = setTimeout(() => {
        if (currentUserRef.current) {
          connectRef.current();
        }
      }, delay);
    };

    ws.current.onerror = () => {
      if (attemptRef.current === 0) {
        console.log("🔴 Lỗi kết nối mạng, vui lòng kiểm tra đường truyền");
      }
    };
  }, [currentUser, navigate]);

  useEffect(() => { connectRef.current = connect; }, [connect]);

  useEffect(() => {
    if (!currentUser) {
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      if (pingRef.current) clearInterval(pingRef.current);
      if (ws.current) {
        ws.current.onclose = null;
        ws.current.close();
        ws.current = null;
      }
      setIsConnected(false);
      setNotifications([]);
      setMessages([]);
      setHasMoreNotifs(false);
      setNotifPage(1);
      setNotifLoadingMore(false);
      attemptRef.current = 0;
      return;
    }

    const loadNotifications = async () => {
      try {
        const { notifications, hasMore } = await notificationService.getNotifications(1, NOTIF_PAGE_SIZE);
        setNotifications(notifications);
        setHasMoreNotifs(hasMore);
        setNotifPage(1);
      } catch (error) {
        console.error("❌ Error loading notifications:", error);
      }
    };
    loadNotifications();
    connect();

    return () => {
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      if (pingRef.current) clearInterval(pingRef.current);
      if (ws.current) {
        ws.current.onclose = null;
        ws.current.close();
        ws.current = null;
      }
    };
  }, [currentUser, connect]);

  const totalUnread = unreadNotifCount + unreadChatCount;

  useEffect(() => {
    const baseTitle = 'Social Network';
    if (totalUnread > 0) {
      document.title = `(${totalUnread}) ${baseTitle}`;
    } else {
      document.title = baseTitle;
    }
  }, [totalUnread]);

  useEffect(() => {
    if (!currentUser) return;
    let requested = false;
    const unlockAudio = () => primeAudio();
    const handleClick = () => {
      primeAudio();
      if (requested) return;
      requested = true;
      if (!('Notification' in window)) return;
      if (window.Notification.permission === 'granted') return;
      if (window.Notification.permission === 'denied') return;
      window.Notification.requestPermission();
      document.removeEventListener('click', handleClick);
    };
    document.addEventListener('click', handleClick);
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    return () => {
      document.removeEventListener('click', handleClick);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, [currentUser]);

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
      setNotifications((prev) => prev.map((notif) => ({ ...notif, isRead: true })));
    } catch (error) {
      console.error("❌ Error marking all as read:", error);
    }
  };

  const resetChatCount = () => {
    setUnreadChatCount(0);
    dataSync.resetUnreadCount();
  };

  const onVideoMessage = useCallback((cb: VideoCallback) => {
    videoCallbackRef.current = cb;
  }, []);

  const removeVideoListener = useCallback(() => {
    videoCallbackRef.current = null;
  }, []);

  const loadMoreNotifs = useCallback(async () => {
    if (notifLoadingMore || !hasMoreNotifs) return;
    setNotifLoadingMore(true);
    try {
      const nextPage = notifPage + 1;
      const { notifications: newNotifs, hasMore } = await notificationService.getNotifications(nextPage, NOTIF_PAGE_SIZE);
      setNotifications(prev => [...prev, ...newNotifs]);
      setNotifPage(nextPage);
      setHasMoreNotifs(hasMore);
    } catch (error) {
      console.error("❌ Error loading more notifications:", error);
    } finally {
      setNotifLoadingMore(false);
    }
  }, [notifLoadingMore, hasMoreNotifs, notifPage]);

  return (
    <SocketContext.Provider value={{
      isConnected,
      messages,
      notifications,
      setNotifications,
      unreadNotifCount,
      unreadChatCount,
      chatRefreshTrigger,
      themeChangedTrigger,
      userStatuses,
      emitEvent,
      resetNotifCount,
      resetChatCount,
      hasMoreNotifs,
      loadMoreNotifs,
      notifLoadingMore,
      onVideoMessage,
      removeVideoListener
    }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
