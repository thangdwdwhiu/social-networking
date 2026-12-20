"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import styles from "./chat.module.css";
import chatService, { ChatGroup, ChatMessage, ChatThemeResponse, GroupMember } from "@/services/chat.service";
import { dataSync } from "@/services/dataSync";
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
  const { resetChatCount, chatRefreshTrigger, themeChangedTrigger, notifications } = useSocket();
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
  const processedStartChat = useRef<number | null>(null);
  const sendingRef = useRef(false);
  const [greeting, setGreeting] = useState("");
  const [themeMap, setThemeMap] = useState<Record<number, ChatThemeResponse>>({});
  const [navbarHeight, setNavbarHeight] = useState(70);
  const [aiThinkingGroupId, setAiThinkingGroupId] = useState<number | null>(null);

  // Giữ khung chat vừa đúng phần còn lại của màn hình (kể cả khi navbar xuống dòng
  // hoặc bàn phím ảo làm giảm chiều cao viewport trên mobile).
  useEffect(() => {
    const updateNavbarHeight = () => {
      const nav = document.querySelector("nav");
      if (!nav) return;
      const height = Math.round(nav.getBoundingClientRect().height);
      if (height > 0) setNavbarHeight(height);
    };
    updateNavbarHeight();
    const nav = document.querySelector("nav");
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateNavbarHeight) : null;
    if (observer && nav) observer.observe(nav);
    window.addEventListener("resize", updateNavbarHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateNavbarHeight);
    };
  }, []);

  // === INIT: reset chat count on mount ===
  useEffect(() => {
    resetChatCount();
  }, [resetChatCount]);

  // === SUBSCRIBE TO DATASYNC ===

  useEffect(() => {
    const unsub = dataSync.subscribeChatGroups(setChatGroups);
    return unsub;
  }, []);

  const messagesSubscribedRef = useRef(false);

  useEffect(() => {
    if (!activeGroup) {
      setMessages([]);
      messagesSubscribedRef.current = false;
      return;
    }
    messagesSubscribedRef.current = true;
    const unsub = dataSync.subscribeMessages(activeGroup.id, (updatedMessages) => {
      if (messagesSubscribedRef.current) {
        setMessages(updatedMessages);
      }
    });
    return () => {
      messagesSubscribedRef.current = false;
      unsub();
    };
  }, [activeGroup?.id]);

  // === INITIAL LOAD: groups + friends ===

  const fetchGroups = useCallback(async () => {
    try {
      const groups = await chatService.getChatGroups();
      dataSync.setChatGroups(groups);
      return groups;
    } catch (err: any) {
      toast.error(err.message || "Lỗi tải danh sách nhóm chat");
      return null;
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  const fetchFriendsList = useCallback(async () => {
    try {
      const friendsList = await friendshipsService.getFriends();
      setFriends(friendsList || []);
    } catch {
      toast.error("Lỗi lấy danh sách bạn bè");
    }
  }, []);

  useEffect(() => {
    fetchGroups();
    fetchFriendsList();
  }, [fetchGroups, fetchFriendsList]);

  // Mobile: mo danh sach tro chuyen mac dinh khi chua chon hoi thoai.
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768 && !activeGroup) {
      setIsMobileSidebarOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Khi vua ket ban / chap nhan loi moi, cap nhat danh sach ban be ngay lap tuc.
  const latestNotification = notifications[0];
  useEffect(() => {
    const type = latestNotification?.type;
    if (type === "friendAccepted" || type === "friendRequest") {
      void fetchFriendsList();
    }
  }, [latestNotification?.id, latestNotification?.type, fetchFriendsList]);

  useEffect(() => {
    const handleFocus = () => {
      void fetchFriendsList();
    };
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [fetchFriendsList]);

  // === EverLink AI: trạng thái "đang suy nghĩ" ===
  useEffect(() => {
    setAiThinkingGroupId(null);
  }, [activeGroup?.id]);

  useEffect(() => {
    if (aiThinkingGroupId === null || !activeGroup || activeGroup.id !== aiThinkingGroupId) return;
    const last = messages[messages.length - 1];
    if (last && last.sender.id !== currentUser?.id) {
      setAiThinkingGroupId(null);
    }
  }, [messages, aiThinkingGroupId, activeGroup, currentUser?.id]);

  useEffect(() => {
    if (aiThinkingGroupId === null) return;
    const timer = setTimeout(() => setAiThinkingGroupId(null), 90000);
    return () => clearTimeout(timer);
  }, [aiThinkingGroupId]);

  // === LOAD MESSAGES (paginated) ===

  const loadMessages = async (groupId: number, page: number) => {
    const result = await chatService.getMessages(groupId, page, MESSAGE_PAGE_SIZE);
    const incoming = result.messages;
    if (page === 1) {
      dataSync.setMessages(groupId, [...incoming].reverse());
    } else {
      const existing = dataSync.getMessages(groupId);
      const olderMsg = [...incoming].reverse();
      const existingIds = new Set(existing.map(m => m.id));
      const merged = [...olderMsg.filter(m => !existingIds.has(m.id)), ...existing];
      dataSync.setMessages(groupId, merged);
    }
    setMessagePage(page);
    setMessageHasMore(result.hasMore);
  };

  // === ON GROUP CHANGE: load messages ===

  useEffect(() => {
    if (activeGroup) {
      dataSync.setMessages(activeGroup.id, []);
      setLoadingMessages(true);
      setMessagePage(1);
      setMessageHasMore(true);
      loadMessages(activeGroup.id, 1)
        .catch((err) => toast.error(err.message || "Lỗi tải tin nhắn"))
        .finally(() => setLoadingMessages(false));
    }
  }, [activeGroup?.id]);

  // === LOAD MORE MESSAGES (pagination) ===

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

  // === SCROLL HANDLER FOR PAGINATION ===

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

  // === THEME ===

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
  }, [activeGroup?.id, themeChangedTrigger]);

  // === REFRESH GROUPS ON WS TRIGGER ===

  useEffect(() => {
    if (chatRefreshTrigger === 0) return;
    chatService.getChatGroups()
      .then(groups => dataSync.setChatGroups(groups))
      .catch(console.error);
  }, [chatRefreshTrigger]);

  // Open a mentioned/new group even when the route stays mounted.
  useEffect(()=>{
    const open=()=>{const id=Number(getSearchParams().get("group"));const group=chatGroups.find(g=>g.id===id);
      if(group)setActiveGroup(group);};
    open();window.addEventListener("popstate",open);return()=>window.removeEventListener("popstate",open);
  },[chatGroups]);

  // === START CHAT FROM URL PARAM ===

  useEffect(() => {
    if (!currentUser || loadingGroups) return;

    const params = getSearchParams();
    const startChatStr = params.get("startChat");
    if (!startChatStr) return;

    const userId = Number(startChatStr);
    if (isNaN(userId)) return;
    if (processedStartChat.current === userId) return;

    const groups = dataSync.getChatGroups();
    const existing = groups.find(g => g.isPrivate && g.otherUserId === userId);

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
        dataSync.setChatGroups([newGroup, ...dataSync.getChatGroups()]);
        setActiveGroup(newGroup);
        processedStartChat.current = userId;
        handleGreet(newGroup);
      })
      .catch(err => toast.error(err.message || "Lỗi tạo đoạn chat"));
  }, [currentUser, loadingGroups]);

  // === SEND MESSAGE (optimistic via DataSync) ===

  const handleSendMessage = async (text: string | null, imageFile?: File | null) => {
    if (!activeGroup || sendingRef.current || !currentUser) return;
    sendingRef.current = true;
    const groupIdForSend = activeGroup.id;
    const isAiSend = Boolean(activeGroup.isAi);
    if (isAiSend) setAiThinkingGroupId(groupIdForSend);

    const tempId = dataSync.generateTempId();
    const tempMsg: ChatMessage = {
      id: tempId,
      groupId: activeGroup.id,
      content: text || null,
      imageUrl: null,
      createdAt: new Date().toISOString(),
      sender: {
        id: currentUser.id,
        fullName: currentUser.fullName || currentUser.email || "",
        avatarUrl: currentUser.avatarUrl || null,
      },
    };

    dataSync.appendMessage(activeGroup.id, tempMsg);

    try {
      const realMsg = await chatService.sendMessage(activeGroup.id, text, imageFile);
      dataSync.replaceTempMessage(activeGroup.id, tempId, realMsg);
      dataSync.updateGroupLatestMessage(activeGroup.id, realMsg);
    } catch (error) {
      dataSync.removeMessage(activeGroup.id, tempId);
      if (isAiSend) setAiThinkingGroupId((prev) => (prev === groupIdForSend ? null : prev));
      const message = error instanceof Error ? error.message : "Không thể gửi tin nhắn";
      toast.error(message);
      throw error;
    } finally {
      sendingRef.current = false;
    }
  };

  const handleRenameGroup = async (nextName: string) => {
    if (!activeGroup) return;
    try {
      const updatedGroup = await chatService.updateChatGroupName(activeGroup.id, nextName);

      dataSync.setChatGroups(
        dataSync.getChatGroups().map(g =>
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
      dataSync.setChatGroups(
        dataSync.getChatGroups().some(g => g.id === newGroup.id)
          ? dataSync.getChatGroups()
          : [newGroup, ...dataSync.getChatGroups()]
      );
      setActiveGroup(newGroup);
    } catch (error: any) {
      toast.error(error.message || "Lỗi tạo nhóm");
    }
  };

  const handleMarkAsRead = (groupId: number) => {
    dataSync.resetUnread(groupId);
    chatService.markAsRead(groupId).catch(console.error);
  };

  const handleTogglePin = async (groupId: number) => {
    try {
      const result = await chatService.togglePin(groupId);
      dataSync.setChatGroups(
        dataSync.getChatGroups().map(g =>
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
      dataSync.setChatGroups(
        dataSync.getChatGroups().some(g => g.id === newGroup.id)
          ? dataSync.getChatGroups()
          : [newGroup, ...dataSync.getChatGroups()]
      );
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
      dataSync.setChatGroups(dataSync.getChatGroups().filter(g => g.id !== groupId));
      if (activeGroup?.id === groupId) {
        setActiveGroup(null);
      }
      toast.success("Đã xóa cuộc hội thoại");
    } catch (error: any) {
      toast.error(error.message || "Lỗi xóa cuộc hội thoại");
    }
  };

  return (
    <div
      className={styles.chatContainer}
      style={{ height: `calc(100dvh - ${navbarHeight}px)` }}
    >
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
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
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
          friends={friends.map(f => ({ id: f.friendId }))}
          greeting={greeting}
          onClearGreeting={clearGreeting}
          themeValue={activeGroup ? themeMap[activeGroup.id] : undefined}
          aiTyping={Boolean(activeGroup.isAi) && aiThinkingGroupId === activeGroup.id}
        />
      ) : (
        <div className={styles.emptyState}>
          <i className="bi bi-chat-dots fs-1 mb-3 text-primary"></i>
          <h4>Chọn một đoạn chat để bắt đầu trò chuyện</h4>
          <p className="text-muted small mb-3">Hoặc chọn một người bạn ở danh sách để nhắn tin</p>
          <button className="btn btn-primary d-md-none" onClick={() => setIsMobileSidebarOpen(true)}>
            <i className="bi bi-chat-dots me-1"></i>
            Mở danh sách trò chuyện
          </button>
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
