"use client";

import React, { useEffect, useState, useRef } from "react";
import styles from "./chat.module.css";
import chatService, { ChatGroup, ChatMessage } from "@/services/chat.service";
import friendshipsService, { FriendItem } from "@/services/friendships.service";
import getImageUrl from "@/util/getImageUrl";
import { toast } from "react-toastify";
import { useSocket } from "@/context/SocketContext";
import { formatDateToVietnam } from "@/util/formatDate";
import { useRouter } from "next/navigation";

export default function ChatPage() {
  const { resetChatCount, lastChatMessage } = useSocket();
  const [chatGroups, setChatGroups] = useState<ChatGroup[]>([]);
  const [activeGroup, setActiveGroup] = useState<ChatGroup | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageText, setMessageText] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  // New chat states
  const [showNewChat, setShowNewChat] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [searchFriendText, setSearchFriendText] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [editingGroupName, setEditingGroupName] = useState("");
  const [isEditingGroupName, setIsEditingGroupName] = useState(false);
  const [isSavingGroupName, setIsSavingGroupName] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const navigate  = useRouter();

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const fetchFriendsList = async () => {
    try {
      const friendsList = await friendshipsService.getFriends();
      setFriends(friendsList);
    } catch (error) {
      toast.error("Lỗi lấy danh sách bạn bè");
    }
  };

  useEffect(() => {
    resetChatCount();
  }, [resetChatCount]);

  useEffect(() => {
    if (lastChatMessage) {
      // Khi có tin nhắn mới qua socket, tải lại danh sách nhóm và tin nhắn của nhóm hiện tại
      chatService.getChatGroups().then(setChatGroups).catch(console.error);
      if (activeGroup) {
        chatService.getMessages(activeGroup.id).then(setMessages).catch(console.error);
      }
    }
  }, [lastChatMessage]);

  useEffect(() => {
    const userJson = localStorage.getItem("user");
    if (userJson) {
      setCurrentUser(JSON.parse(userJson));
    }
  }, []);

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const groups = await chatService.getChatGroups();
        setChatGroups(groups);
      } catch (error: any) {
        toast.error(error.message || "Lỗi tải danh sách nhóm chat");
      } finally {
        setLoadingGroups(false);
      }
    };
    fetchGroups();
  }, []);

  useEffect(() => {
    if (activeGroup) {
      const fetchMessages = async () => {
        setLoadingMessages(true);
        try {
          const msgs = await chatService.getMessages(activeGroup.id);
          setMessages(msgs);
        } catch (error: any) {
          toast.error(error.message || "Lỗi tải tin nhắn");
        } finally {
          setLoadingMessages(false);
        }
      };
      fetchMessages();
    } else {
      setMessages([]);
    }
  }, [activeGroup]);

  useEffect(() => {
    setIsEditingGroupName(false);
    setEditingGroupName(activeGroup?.name ?? "");
  }, [activeGroup?.id, activeGroup?.name]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim() || !activeGroup || !currentUser) return;

    const tempMessageText = messageText;
    setMessageText("");

    try {
      // Backend handles creating message and returning it
      const newMsg = await chatService.sendMessage(activeGroup.id, tempMessageText);
      setMessages((prev) => [...prev, newMsg]);
      
      // Update latest message in group list
      setChatGroups((prevGroups) =>
        prevGroups.map((g) =>
          g.id === activeGroup.id ? { ...g, latestMessage: newMsg.content } : g
        )
      );
    } catch (error: any) {
      toast.error(error.message || "Lỗi gửi tin nhắn");
      setMessageText(tempMessageText);
    }
  };

  const handleCreateGroup = async () => {
    if (selectedFriendIds.length < 2) {
      toast.error("Vui lòng chọn ít nhất 2 người bạn để tạo nhóm (tổng 3 người)");
      return;
    }
    if (!newGroupName.trim()) {
      toast.error("Vui lòng nhập tên nhóm");
      return;
    }

    try {
      const newGroup = await chatService.createChatGroup(newGroupName, false, selectedFriendIds);
      setChatGroups((prev) => {
        if (!prev.find(g => g.id === newGroup.id)) {
          return [newGroup, ...prev];
        }
        return prev;
      });
      setActiveGroup(newGroup);
      setShowCreateGroup(false);
      setNewGroupName("");
      setSelectedFriendIds([]);
    } catch (error: any) {
      toast.error(error.message || "Lỗi tạo nhóm");
    }
  };

  const handleStartRenameGroup = () => {
    if (!activeGroup || activeGroup.isPrivate) return;
    setEditingGroupName(activeGroup.name);
    setIsEditingGroupName(true);
  };

  const handleCancelRenameGroup = () => {
    setEditingGroupName(activeGroup?.name ?? "");
    setIsEditingGroupName(false);
  };

  const handleSaveGroupName = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!activeGroup || activeGroup.isPrivate) return;

    const nextName = editingGroupName.trim();
    if (!nextName) {
      toast.error("Vui lòng nhập tên nhóm");
      return;
    }

    if (nextName === activeGroup.name) {
      setIsEditingGroupName(false);
      return;
    }

    setIsSavingGroupName(true);

    try {
      const updatedGroup = await chatService.updateChatGroupName(activeGroup.id, nextName);

      setChatGroups((prevGroups) =>
        prevGroups.map((group) =>
          group.id === updatedGroup.id
            ? { ...group, name: updatedGroup.name, isPrivate: updatedGroup.isPrivate }
            : group
        )
      );
      setActiveGroup((prevGroup) =>
        prevGroup?.id === updatedGroup.id
          ? { ...prevGroup, name: updatedGroup.name, isPrivate: updatedGroup.isPrivate }
          : prevGroup
      );
      setEditingGroupName(updatedGroup.name);
      setIsEditingGroupName(false);
      toast.success("Đã cập nhật tên nhóm");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "Lỗi cập nhật tên nhóm");
    } finally {
      setIsSavingGroupName(false);
    }
  };

  const handleOpenNewChat = async () => {
    setShowNewChat(!showNewChat);
    setShowCreateGroup(false);
    if (!showNewChat && friends.length === 0) {
      fetchFriendsList();
    }
  };

  const handleOpenCreateGroup = async () => {
    setShowCreateGroup(!showCreateGroup);
    setShowNewChat(false);
    if (!showCreateGroup && friends.length === 0) {
      fetchFriendsList();
    }
  };

  const handleStartChatWithFriend = async (friendId: number) => {
    try {
      const newGroup = await chatService.createChatGroup("", true, [friendId]);
      
      // Update group list if not exists
      setChatGroups((prev) => {
        if (!prev.find(g => g.id === newGroup.id)) {
          return [newGroup, ...prev];
        }
        return prev;
      });
      setActiveGroup(newGroup);
      setShowNewChat(false);
    } catch (error: any) {
      toast.error(error.message || "Lỗi tạo đoạn chat");
    }
  };

  const renderAvatar = (url: string | null, name: string) => {
    if (url) return getImageUrl(url);
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
  };

  const filteredFriends = friends.filter(f => f.user.fullName.toLowerCase().includes(searchFriendText.toLowerCase()));

  return (
    <div className={styles.chatContainer}>
      {/* Mobile Toggle Button */}
      {!isMobileSidebarOpen && (
        <button 
          className={`btn btn-primary d-md-none ${styles.mobileToggleBtn}`} 
          onClick={() => setIsMobileSidebarOpen(true)}
        >
          <i className="bi bi-chevron-right"></i>
        </button>
      )}

      {/* Mobile Overlay */}
      {isMobileSidebarOpen && (
        <div 
          className={styles.mobileOverlay} 
          onClick={() => setIsMobileSidebarOpen(false)}
        ></div>
      )}

      {/* Left Sidebar */}
      <div className={`${styles.sidebar} ${isMobileSidebarOpen ? styles.sidebarOpen : ""}`}>
        <div className={styles.sidebarHeader}>
          <div className="d-flex justify-content-between align-items-center">
            <h5 className="mb-0 fw-bold">Đoạn chat</h5>
            <div>
              <button className="btn btn-light rounded-circle me-1" onClick={handleOpenCreateGroup} title="Tạo nhóm mới">
                <i className="bi bi-people"></i>
              </button>
              <button className="btn btn-light rounded-circle" onClick={handleOpenNewChat} title="Tạo tin nhắn mới">
                <i className="bi bi-pencil-square"></i>
              </button>
            </div>
          </div>
          
          {showCreateGroup && (
            <div className="mt-3 p-2 border rounded bg-light">
              <input 
                type="text" 
                className="form-control mb-2 form-control-sm" 
                placeholder="Nhập tên nhóm..." 
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
              />
              <input 
                type="text" 
                className="form-control mb-2 form-control-sm" 
                placeholder="Tìm bạn bè để thêm..." 
                value={searchFriendText}
                onChange={(e) => setSearchFriendText(e.target.value)}
              />
              <div className={styles.friendListContainer} style={{ maxHeight: '150px' }}>
                {filteredFriends.length === 0 ? (
                  <div className="text-muted small text-center py-2">Không tìm thấy bạn bè</div>
                ) : (
                  filteredFriends.map(friend => (
                    <div 
                      key={friend.friendId} 
                      className={styles.friendItem}
                      onClick={() => {
                         if (selectedFriendIds.includes(friend.user.id)) {
                             setSelectedFriendIds(prev => prev.filter(id => id !== friend.user.id));
                         } else {
                             setSelectedFriendIds(prev => [...prev, friend.user.id]);
                         }
                      }}
                    >
                      <div className="me-2">
                        <input 
                           type="checkbox" 
                           checked={selectedFriendIds.includes(friend.user.id)} 
                           readOnly
                        />
                      </div>
                      <img 
                        src={renderAvatar(friend.user.avatarUrl || null, friend.user.fullName)} 
                        alt={friend.user.fullName} 
                        className={styles.friendAvatar}
                      />
                      <span className={styles.friendName}>{friend.user.fullName}</span>
                    </div>
                  ))
                )}
              </div>
              <button 
                className="btn btn-primary btn-sm w-100 mt-2" 
                onClick={handleCreateGroup}
                disabled={selectedFriendIds.length < 2 || !newGroupName.trim()}
              >
                Tạo nhóm ({selectedFriendIds.length + 1})
              </button>
            </div>
          )}

          {showNewChat && (
            <div className="mt-3">
              <input 
                type="text" 
                className="form-control mb-2 form-control-sm" 
                placeholder="Tìm bạn bè..." 
                value={searchFriendText}
                onChange={(e) => setSearchFriendText(e.target.value)}
              />
              <div className={styles.friendListContainer}>
                {filteredFriends.length === 0 ? (
                  <div className="text-muted small text-center py-2">Không tìm thấy bạn bè</div>
                ) : (
                  filteredFriends.map(friend => (
                    <div 
                      key={friend.friendId} 
                      className={styles.friendItem}
                      onClick={() => handleStartChatWithFriend(friend.user.id)}
                    >
                      <img 
                        src={renderAvatar(friend.user.avatarUrl || null, friend.user.fullName)} 
                        alt={friend.user.fullName} 
                        className={styles.friendAvatar}
                      />
                      <span className={styles.friendName}>{friend.user.fullName}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
        <div className={styles.chatList}>
          {loadingGroups ? (
            <div className="text-center p-3">
              <div className="spinner-border text-primary" role="status">
                <span className="visually-hidden">Đang tải...</span>
              </div>
            </div>
          ) : chatGroups.length === 0 ? (
            <div className="text-center p-4 text-muted">
              Chưa có cuộc trò chuyện nào
            </div>
          ) : (
            chatGroups.map((group) => (
              <div
                key={group.id}
                className={`${styles.chatItem} ${activeGroup?.id === group.id ? styles.active : ""}`}
                onClick={() => { setActiveGroup(group); setIsMobileSidebarOpen(false); }}
              >
                <img
                  src={renderAvatar(group.avatarUrl, group.name)}
                  alt={group.name}
                  className={styles.avatar}
                />
                <div className={styles.chatInfo}>
                  <h6 className={styles.chatName}>{group.name}</h6>
                  <p className={styles.latestMessage}>
                    {group.latestMessage || "Chưa có tin nhắn"}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Right Main Area */}
      {activeGroup ? (
        <div className={styles.chatMain}>
          {/* Header */}
          <div className={styles.chatHeader}>
            <button className={`btn btn-light me-2 d-md-none`} onClick={() => setIsMobileSidebarOpen(true)}>
              <i className="bi bi-list fs-4"></i>
            </button>
            <img
            onClick={() => navigate.push(`/profile/${activeGroup.id ? messages[1].sender.id : ""}`)}
              src={renderAvatar(activeGroup.avatarUrl, activeGroup.name)}
              alt={activeGroup.name}
              className={styles.avatar}
              style={{ width: "40px", height: "40px" }}
            />
            <div className={styles.chatHeaderInfo}>
              {isEditingGroupName ? (
                <form className={styles.renameGroupForm} onSubmit={handleSaveGroupName}>
                  <input
                    type="text"
                    className={styles.renameGroupInput}
                    value={editingGroupName}
                    onChange={(event) => setEditingGroupName(event.target.value)}
                    disabled={isSavingGroupName}
                    autoFocus
                  />
                  <button
                    type="submit"
                    className={`btn btn-primary btn-sm ${styles.renameGroupAction}`}
                    title="Xác nhận đổi tên nhóm"
                    disabled={isSavingGroupName || !editingGroupName.trim()}
                  >
                    <i className={`bi ${isSavingGroupName ? "bi-hourglass-split" : "bi-check-lg"}`}></i>
                  </button>
                  <button
                    type="button"
                    className={`btn btn-light btn-sm ${styles.renameGroupAction}`}
                    onClick={handleCancelRenameGroup}
                    title="Hủy đổi tên nhóm"
                    disabled={isSavingGroupName}
                  >
                    <i className="bi bi-x-lg"></i>
                  </button>
                </form>
              ) : (
                <div className={styles.chatTitleRow}>
                  <h5 className={`mb-0 fw-bold ${styles.chatTitle}`}>{activeGroup.name}</h5>
                  <small className="text-muted">
                    {activeGroup.isPrivate ? "(bạn bè)" : "(nhóm)"}
                  </small>
                  {!activeGroup.isPrivate && (
                    <button
                      type="button"
                      className={`btn btn-light btn-sm ${styles.renameGroupButton}`}
                      onClick={handleStartRenameGroup}
                      title="Chỉnh sửa tên nhóm"
                    >
                      <i className="bi bi-pencil-square"></i>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Messages */}
          <div className={styles.messagesArea}>
            {loadingMessages ? (
              <div className="text-center p-3">
                <div className="spinner-border text-primary" role="status">
                  <span className="visually-hidden">Đang tải...</span>
                </div>
              </div>
            ) : messages.length === 0 ? (
              <div className="text-center p-4 text-muted mt-auto mb-auto">
                Hãy là người đầu tiên nhắn tin!
              </div>
            ) : (
              messages.map((msg) => {
                const isOwn = msg.sender.id === currentUser?.id;
                return (
                  <div key={msg.id} className={`${styles.messageWrapper} ${isOwn ? styles.ownMessage : ""}`}>
                    {!isOwn && (
                      <img
                        onClick={() => navigate.push(`profile/${msg.sender.id}`)}
                        src={renderAvatar(msg.sender.avatarUrl, msg.sender.fullName)}
                        alt={msg.sender.fullName}
                        className={styles.messageAvatar}
                      />
                    )}
                    <div>
                      {!isOwn && <span className={styles.messageSender}>{msg.sender.fullName}</span>}
                      <div className={styles.messageContent}>
                        {msg.content}
                      </div>
                      <span className={styles.messageTime}>
                        {formatDateToVietnam(msg.createdAt)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Footer Input */}
          <div className={styles.chatFooter}>
            <form onSubmit={handleSendMessage} className={styles.inputGroup}>
              <input
                type="text"
                className={styles.inputField}
                placeholder="Nhập tin nhắn..."
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
              />
              <button type="submit" className={`btn btn-primary ${styles.sendBtn}`} disabled={!messageText.trim()}>
                <i className="bi bi-send"></i>
              </button>
            </form>
          </div>
        </div>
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
