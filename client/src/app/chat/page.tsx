"use client";

import React, { useEffect, useState, useRef } from "react";
import styles from "./chat.module.css";
import chatService, { ChatGroup, ChatMessage } from "@/services/chat.service";
import friendshipsService, { FriendItem } from "@/services/friendships.service";
import { toast } from "react-toastify";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";

import ChatSidebar from "./ChatSidebar";
import ChatWindow from "./ChatWindow";

const MESSAGE_PAGE_SIZE = 30;

export default function ChatPage() {
  const { resetChatCount, pendingChatMessages, clearPendingChatMessages, chatRefreshTrigger } = useSocket();
  const { currentUser } = useAuth();
  const [chatGroups, setChatGroups] = useState<ChatGroup[]>([]);
  const [activeGroup, setActiveGroup] = useState<ChatGroup | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingMoreMessages, setLoadingMoreMessages] = useState(false);
  const [messagePage, setMessagePage] = useState(1);
  const [messageHasMore, setMessageHasMore] = useState(true);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prevScrollHeightRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const processedMsgIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    resetChatCount();
  }, [resetChatCount]);

  useEffect(() => {
    chatService.getChatGroups()
      .then(setChatGroups)
      .catch((err) => toast.error(err.message || "Lỗi tải danh sách nhóm chat"))
      .finally(() => setLoadingGroups(false));
  }, []);

  const loadMessages = async (groupId: number, page: number) => {
    const result = await chatService.getMessages(groupId, page, MESSAGE_PAGE_SIZE);
    const incoming = result.messages;
    if (page === 1) {
      setMessages([...incoming].reverse());
    } else {
      setMessages((prev) => [...[...incoming].reverse(), ...prev]);
    }
    setMessagePage(page);
    setMessageHasMore(result.hasMore);
  };

  useEffect(() => {
    if (activeGroup) {
      setLoadingMessages(true);
      setMessages([]);
      setMessagePage(1);
      setMessageHasMore(true);
      processedMsgIdsRef.current = new Set();
      loadMessages(activeGroup.id, 1)
        .catch((err) => toast.error(err.message || "Lỗi tải tin nhắn"))
        .finally(() => setLoadingMessages(false));
    } else {
      setMessages([]);
    }
  }, [activeGroup]);

  const handleLoadMoreMessages = async () => {
    if (!activeGroup || loadingMoreRef.current || !messageHasMore) return;
    loadingMoreRef.current = true;
    setLoadingMoreMessages(true);
    prevScrollHeightRef.current = scrollContainerRef.current?.scrollHeight ?? 0;
    try {
      await loadMessages(activeGroup.id, messagePage + 1);
    } catch (err: any) {
      toast.error(err.message || "Lỗi tải tin nhắn cũ");
    } finally {
      loadingMoreRef.current = false;
      setLoadingMoreMessages(false);
    }
  };

  useEffect(() => {
    if (loadingMoreMessages) return;
    if (prevScrollHeightRef.current > 0) {
      const container = scrollContainerRef.current;
      if (container) {
        const newScrollHeight = container.scrollHeight;
        container.scrollTop = newScrollHeight - prevScrollHeightRef.current;
      }
      prevScrollHeightRef.current = 0;
    }
  }, [messages, loadingMoreMessages]);

  useEffect(() => {
    if (pendingChatMessages.length === 0) return;

    pendingChatMessages.forEach(msg => {
      setChatGroups((prev) => prev.map(g =>
        g.id === msg.groupId
          ? { ...g, latestMessage: msg.content, unreadCount: msg.unreadCount ?? g.unreadCount }
          : g
      ));
    });

    if (activeGroup) {
      const relevant = pendingChatMessages.filter(m => m.groupId === activeGroup.id && !processedMsgIdsRef.current.has(m.id));
      if (relevant.length > 0) {
        relevant.forEach(m => processedMsgIdsRef.current.add(m.id));
        setMessages((prev) => [...prev, ...relevant]);
        handleMarkAsRead(activeGroup.id);
      }
    }

    clearPendingChatMessages();
  }, [pendingChatMessages, activeGroup]);

  useEffect(() => {
    chatService.getChatGroups().then(setChatGroups).catch(console.error);
  }, [chatRefreshTrigger]);

  const fetchFriendsList = async () => {
    try {
      const friendsList = await friendshipsService.getFriends();
      setFriends(friendsList);
    } catch {
      toast.error("Lỗi lấy danh sách bạn bè");
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!activeGroup) return;
    const newMsg = await chatService.sendMessage(activeGroup.id, text);
    setMessages((prev) => prev.some(m => m.id === newMsg.id) ? prev : [...prev, newMsg]);
    setChatGroups((prev) => prev.map(g => g.id === activeGroup.id ? { ...g, latestMessage: newMsg.content } : g));
  };

const handleRenameGroup = async (nextName: string) => {
    if (!activeGroup) return;
    try {
      const updatedGroup = await chatService.updateChatGroupName(activeGroup.id, nextName);

      setChatGroups((prevGroups) =>
        prevGroups.map((g) =>
          g.id === updatedGroup.id
            ? { ...g, name: updatedGroup.name, isPrivate: updatedGroup.isPrivate }
            : g
        )
      );

      setActiveGroup((prev) =>
        prev ? { ...prev, name: updatedGroup.name, isPrivate: updatedGroup.isPrivate } : null
      );

      toast.success("Đã cập nhật tên nhóm");
    } catch (error: any) {
      toast.error(error.message || "Lỗi cập nhật tên nhóm");
      throw error;
    }
  };

  const handleCreateGroup = async (name: string, friendIds: number[]) => {
    if (friendIds.length < 2) { toast.error("Cần chọn ít nhất 2 bạn bè"); return; }
    try {
      const newGroup = await chatService.createChatGroup(name, false, friendIds);
      setChatGroups((prev) => !prev.find(g => g.id === newGroup.id) ? [newGroup, ...prev] : prev);
      setActiveGroup(newGroup);
    } catch (error: any) {
      toast.error(error.message || "Lỗi tạo nhóm");
    }
  };

  const handleMarkAsRead = (groupId: number) => {
    setChatGroups((prev) => prev.map(g => g.id === groupId ? { ...g, unreadCount: 0 } : g));
    chatService.markAsRead(groupId).catch(console.error);
  };

  const handleStartNewChat = async (friendId: number) => {
    try {
      const newGroup = await chatService.createChatGroup("", true, [friendId]);
      setChatGroups((prev) => !prev.find(g => g.id === newGroup.id) ? [newGroup, ...prev] : prev);
      setActiveGroup(newGroup);
    } catch (error: any) {
      toast.error(error.message || "Lỗi tạo đoạn chat");
    }
  };

  return (
    <div className={styles.chatContainer}>
      {!isMobileSidebarOpen && (
        <button className={`btn btn-primary d-md-none ${styles.mobileToggleBtn}`} onClick={() => setIsMobileSidebarOpen(true)}>
          <i className="bi bi-chevron-right"></i>
        </button>
      )}

      {isMobileSidebarOpen && (
        <div className={styles.mobileOverlay} onClick={() => setIsMobileSidebarOpen(false)}></div>
      )}

      <ChatSidebar
        chatGroups={chatGroups}
        activeGroup={activeGroup}
        loadingGroups={loadingGroups}
        friends={friends}
        isMobileSidebarOpen={isMobileSidebarOpen}
        onSelectGroup={(g) => { setActiveGroup(g); setIsMobileSidebarOpen(false); handleMarkAsRead(g.id); }}
        onCreateGroup={handleCreateGroup}
        onStartNewChat={handleStartNewChat}
        onFetchFriends={fetchFriendsList}
      />

      {activeGroup ? (
        <ChatWindow
          activeGroup={activeGroup}
          messages={messages}
          loadingMessages={loadingMessages}
          loadingMoreMessages={loadingMoreMessages}
          messageHasMore={messageHasMore}
          currentUser={currentUser}
          onSendMessage={handleSendMessage}
          onRenameGroup={handleRenameGroup}
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          onLoadMoreMessages={handleLoadMoreMessages}
          scrollContainerRef={scrollContainerRef}
        />
      ) : (
        <div className={styles.emptyState}>
          <button className={`btn btn-primary rounded-circle mb-3 d-md-none shadow`} style={{ width: '60px', height: '60px' }} onClick={() => setIsMobileSidebarOpen(true)}>
            <i className="bi bi-chat-left-text fs-4"></i>
          </button>
          <i className="bi bi-chat-dots fs-1 mb-3 text-primary d-none d-md-block"></i>
          <h4>Chọn một đoạn chat để bắt đầu trò chuyện</h4>
        </div>
      )}
    </div>
  );
}