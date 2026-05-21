"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import styles from "./chat.module.css";
import chatService, { ChatGroup, ChatMessage, ChatThemeResponse, GroupMember } from "@/services/chat.service";
import friendshipsService, { FriendItem } from "@/services/friendships.service";
import { toast } from "react-toastify";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";

import ChatSidebar from "./ChatSidebar";
import ChatWindow from "./ChatWindow";
import GroupInfoPopup from "./GroupInfoPopup";

const MESSAGE_PAGE_SIZE = 30;

function getSearchParams() {
  if (typeof window === "undefined") return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

export default function ChatPage() {
  const { resetChatCount, pendingChatMessages, clearPendingChatMessages, chatRefreshTrigger, themeChangedTrigger } = useSocket();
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
  const [showGroupInfo, setShowGroupInfo] = useState<ChatGroup | null>(null);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [loadingGroupMembers, setLoadingGroupMembers] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const prevScrollHeightRef = useRef(0);
  const loadingMoreRef = useRef(false);
  const processedMsgIdsRef = useRef<Set<number>>(new Set());
  const processedStartChat = useRef<number | null>(null);
  const sendingRef = useRef(false);
  const [greeting, setGreeting] = useState("");
  const [themeMap, setThemeMap] = useState<Record<number, ChatThemeResponse>>({});

  useEffect(() => {
    resetChatCount();
  }, [resetChatCount]);

  useEffect(() => {
    chatService.getChatGroups()
      .then(setChatGroups)
      .catch((err) => toast.error(err.message || "Lỗi tải danh sách nhóm chat"))
      .finally(() => setLoadingGroups(false));
    fetchFriendsList();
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
    if (!activeGroup) return;
    chatService.getChatTheme(activeGroup.id)
      .then(theme => {
        if (theme) {
          setThemeMap(prev => ({ ...prev, [activeGroup.id]: theme }));
        } else {
          setThemeMap(prev => {
            const next = { ...prev };
            delete next[activeGroup.id];
            return next;
          });
        }
      })
      .catch(console.error);
  }, [activeGroup, themeChangedTrigger]);

  useEffect(() => {
    if (pendingChatMessages.length === 0) return;

    const pending = [...pendingChatMessages];
    clearPendingChatMessages();

    chatService.getChatGroups()
      .then(sorted => {
        setChatGroups(sorted);
        const relevant = pending.filter(m => m.groupId === activeGroup?.id && !processedMsgIdsRef.current.has(m.id));
        if (relevant.length > 0) {
          relevant.forEach(m => processedMsgIdsRef.current.add(m.id));
          setMessages((prev) => {
            const existingIds = new Set(prev.map(m => m.id));
            const newOnes = relevant.filter(m => !existingIds.has(m.id));
            return newOnes.length ? [...prev, ...newOnes] : prev;
          });
          handleMarkAsRead(activeGroup!.id);
        }
      })
      .catch(console.error);
  }, [pendingChatMessages, activeGroup]);

  useEffect(() => {
    chatService.getChatGroups().then(setChatGroups).catch(console.error);
  }, [chatRefreshTrigger]);

  useEffect(() => {
    if (!currentUser || loadingGroups) return;

    const params = getSearchParams();
    const startChatStr = params.get("startChat");
    if (!startChatStr) return;

    const userId = Number(startChatStr);
    if (isNaN(userId)) return;
    if (processedStartChat.current === userId) return;

    const existing = chatGroups.find(g => g.isPrivate && g.otherUserId === userId);

    const handleGreet = (group: ChatGroup) => {
      if (params.get("greet") === "1" && !group.latestMessage) {
        const myName = currentUser.fullName || currentUser.email || "";
        setGreeting(`chào mình là ${myName} 👋`);
      }
    };

    if (existing) {
      setActiveGroup(existing);
      processedStartChat.current = userId;
      handleGreet(existing);
      return;
    }

    chatService.createChatGroup("", true, [userId])
      .then((newGroup) => {
        setChatGroups(prev => !prev.find(g => g.id === newGroup.id) ? [newGroup, ...prev] : prev);
        setActiveGroup(newGroup);
        processedStartChat.current = userId;
        handleGreet(newGroup);
      })
      .catch(err => toast.error(err.message || "Lỗi tạo đoạn chat"));
  }, [chatGroups, loadingGroups, currentUser]);

  const fetchFriendsList = async () => {
    try {
      const friendsList = await friendshipsService.getFriends();
      setFriends(friendsList);
    } catch {
      toast.error("Lỗi lấy danh sách bạn bè");
    }
  };

  const handleSendMessage = async (text: string | null, imageFile?: File | null) => {
    if (!activeGroup || sendingRef.current) return;
    sendingRef.current = true;
    try {
      const newMsg = await chatService.sendMessage(activeGroup.id, text, imageFile);
      setMessages((prev) => prev.some(m => m.id === newMsg.id) ? prev : [...prev, newMsg]);
      chatService.getChatGroups()
        .then(sorted => setChatGroups(sorted))
        .catch(console.error);
    } finally {
      sendingRef.current = false;
    }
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
    chatService.getChatGroups()
      .then(sorted => setChatGroups(sorted))
      .catch(console.error);
  };

  const handleTogglePin = async (groupId: number) => {
    try {
      const result = await chatService.togglePin(groupId);
      setChatGroups((prev) =>
        prev.map((g) =>
          g.id === groupId ? { ...g, pinned: result.pinned } : g
        )
      );
      setShowGroupInfo((prev) =>
        prev?.id === groupId ? { ...prev, pinned: result.pinned } : prev
      );
    } catch (err: any) {
      toast.error(err.message || "Lỗi ghim hội thoại");
    }
  };

  const handleShowGroupInfo = async (group: ChatGroup) => {
    setShowGroupInfo(group);
    setLoadingGroupMembers(true);
    try {
      const members = await chatService.getGroupMembers(group.id);
      setGroupMembers(members);
    } catch (err: any) {
      toast.error(err.message || "Lỗi tải thông tin nhóm");
    } finally {
      setLoadingGroupMembers(false);
    }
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

  const clearGreeting = useCallback(() => setGreeting(""), []);

  const handleAddMembers = async (groupId: number, memberIds: number[]) => {
    try {
      await chatService.addGroupMembers(groupId, memberIds);
      const members = await chatService.getGroupMembers(groupId);
      setGroupMembers(members);
      toast.success("Đã thêm thành viên vào nhóm");
    } catch (err: any) {
      toast.error(err.message || "Lỗi thêm thành viên");
    }
  };

  const handleSetChatColorTheme = async (groupId: number, value: string) => {
    try {
      const theme = await chatService.setChatColorTheme(groupId, value);
      setThemeMap(prev => ({ ...prev, [groupId]: theme }));
      return theme;
    } catch (err: any) {
      toast.error(err.message || "Lỗi đổi chủ đề");
      throw err;
    }
  };

  const handleSetChatImageTheme = async (groupId: number, formData: FormData) => {
    try {
      const theme = await chatService.setChatImageTheme(groupId, formData);
      setThemeMap(prev => ({ ...prev, [groupId]: theme }));
      return theme;
    } catch (err: any) {
      toast.error(err.message || "Lỗi đổi chủ đề");
      throw err;
    }
  };

  const handleDeleteChatTheme = async (groupId: number) => {
    try {
      await chatService.deleteChatTheme(groupId);
      setThemeMap(prev => {
        const next = { ...prev };
        delete next[groupId];
        return next;
      });
    } catch (err: any) {
      toast.error(err.message || "Lỗi xoá chủ đề");
    }
  };

  const handleDeleteGroup = async (groupId: number) => {
    try {
      await chatService.deleteGroup(groupId);
      setChatGroups((prev) => prev.filter(g => g.id !== groupId));
      if (activeGroup?.id === groupId) {
        setActiveGroup(null);
      }
      toast.success("Đã xóa cuộc hội thoại");
    } catch (error: any) {
      toast.error(error.message || "Lỗi xóa cuộc hội thoại");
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
        onDeleteGroup={handleDeleteGroup}
        onShowGroupInfo={handleShowGroupInfo}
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
          onOpenMobileSidebar={() => setIsMobileSidebarOpen(true)}
          onLoadMoreMessages={handleLoadMoreMessages}
          onShowGroupInfo={() => handleShowGroupInfo(activeGroup)}
          scrollContainerRef={scrollContainerRef}
          friends={friends.map(f => ({ id: f.user.id }))}
          greeting={greeting}
          onClearGreeting={clearGreeting}
          themeValue={activeGroup ? themeMap[activeGroup.id] : undefined}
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
      {showGroupInfo && (
        <GroupInfoPopup
          group={showGroupInfo}
          members={groupMembers}
          friends={friends}
          onClose={() => setShowGroupInfo(null)}
          onFetchFriends={fetchFriendsList}
          onAddMembers={handleAddMembers}
          onTogglePin={handleTogglePin}
          onLeaveGroup={async (groupId) => {
            await handleDeleteGroup(groupId);
            setShowGroupInfo(null);
          }}
          onRenameGroup={handleRenameGroup}
          chatTheme={showGroupInfo ? themeMap[showGroupInfo.id] : undefined}
          onSetColorTheme={handleSetChatColorTheme}
          onSetImageTheme={handleSetChatImageTheme}
          onDeleteTheme={handleDeleteChatTheme}
        />
      )}
    </div>
  );
}