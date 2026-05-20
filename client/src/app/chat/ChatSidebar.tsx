"use client";

import React, { useState } from "react";
import styles from "./chat.module.css";
import { ChatGroup } from "@/services/chat.service";
import { FriendItem } from "@/services/friendships.service";
import getImageUrl from "@/util/getImageUrl";
import { useSocket } from "@/context/SocketContext";
import { getStatusText } from "@/util/formatLastSeen";

interface ChatSidebarProps {
  chatGroups: ChatGroup[];
  activeGroup: ChatGroup | null;
  loadingGroups: boolean;
  friends: FriendItem[];
  isMobileSidebarOpen: boolean;
  onSelectGroup: (group: ChatGroup) => void;
  onCreateGroup: (name: string, friendIds: number[]) => void;
  onStartNewChat: (friendId: number) => void;
  onFetchFriends: () => void;
}

export default function ChatSidebar({
  chatGroups,
  activeGroup,
  loadingGroups,
  friends,
  isMobileSidebarOpen,
  onSelectGroup,
  onCreateGroup,
  onStartNewChat,
  onFetchFriends
}: ChatSidebarProps) {
  const { userStatuses } = useSocket();
  const [showNewChat, setShowNewChat] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [searchFriendText, setSearchFriendText] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);

  const renderAvatar = (url: string | null, name: string) => {
    return url ? getImageUrl(url) : `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
  };

  const handleOpenNewChat = () => {
    setShowNewChat(!showNewChat);
    setShowCreateGroup(false);
    if (!showNewChat && friends.length === 0) onFetchFriends();
  };

  const handleOpenCreateGroup = () => {
    setShowCreateGroup(!showCreateGroup);
    setShowNewChat(false);
    if (!showCreateGroup && friends.length === 0) onFetchFriends();
  };

  const submitCreateGroup = () => {
    onCreateGroup(newGroupName, selectedFriendIds);
    setNewGroupName("");
    setSelectedFriendIds([]);
    setShowCreateGroup(false);
  };

  const filteredFriends = friends.filter(f => 
    f.user.fullName.toLowerCase().includes(searchFriendText.toLowerCase())
  );

  return (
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
        
        {/* Form Tạo nhóm */}
        {showCreateGroup && (
          <div className="mt-3 p-2 border rounded bg-light">
            <input 
              type="text" className="form-control mb-2 form-control-sm" 
              placeholder="Nhập tên nhóm..." value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)}
            />
            <input 
              type="text" className="form-control mb-2 form-control-sm" 
              placeholder="Tìm bạn bè để thêm..." value={searchFriendText} onChange={(e) => setSearchFriendText(e.target.value)}
            />
            <div className={styles.friendListContainer} style={{ maxHeight: '150px' }}>
              {filteredFriends.length === 0 ? (
                <div className="text-muted small text-center py-2">Không tìm thấy bạn bè</div>
              ) : (
                filteredFriends.map(friend => {
                    const isFriendOnline = userStatuses[friend.user.id] ?? friend.user.isOnline ?? false;
                    const statusText = getStatusText(isFriendOnline, friend.user.lastSeen);
                    return (
                      <div key={friend.friendId} className={styles.friendItem} onClick={() => {
                          setSelectedFriendIds(prev => prev.includes(friend.user.id) 
                            ? prev.filter(id => id !== friend.user.id) 
                            : [...prev, friend.user.id]);
                        }}>
                        <div className="me-2">
                          <input type="checkbox" checked={selectedFriendIds.includes(friend.user.id)} readOnly />
                        </div>
                        <div style={{ position: "relative" }}>
                          <img src={renderAvatar(friend.user.avatarUrl || null, friend.user.fullName)} alt="" className={styles.friendAvatar}/>
                          <span style={{
                            position: "absolute", bottom: 0, right: 0,
                            width: 10, height: 10, borderRadius: "50%",
                            backgroundColor: isFriendOnline ? "#31a24c" : "#adb5bd",
                            border: "2px solid #fff",
                          }} />
                        </div>
                        <div style={{ lineHeight: 1.2 }}>
                          <span className={styles.friendName}>{friend.user.fullName}</span>
                          <div style={{ fontSize: "0.7rem", color: "#888" }}>{statusText}</div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
            <button 
              className="btn btn-primary btn-sm w-100 mt-2" 
              onClick={submitCreateGroup} disabled={selectedFriendIds.length < 2 || !newGroupName.trim()}>
              Tạo nhóm ({selectedFriendIds.length + 1})
            </button>
          </div>
        )}

        {/* Form Chat 1-1 */}
        {showNewChat && (
          <div className="mt-3">
            <input 
              type="text" className="form-control mb-2 form-control-sm" 
              placeholder="Tìm bạn bè..." value={searchFriendText} onChange={(e) => setSearchFriendText(e.target.value)}
            />
            <div className={styles.friendListContainer}>
              {filteredFriends.length === 0 ? (
                <div className="text-muted small text-center py-2">Không tìm thấy bạn bè</div>
              ) : (
                filteredFriends.map(friend => {
                    const isFriendOnline = userStatuses[friend.user.id] ?? friend.user.isOnline ?? false;
                    const statusText = getStatusText(isFriendOnline, friend.user.lastSeen);
                    return (
                      <div key={friend.friendId} className={styles.friendItem} onClick={() => {
                          onStartNewChat(friend.user.id);
                          setShowNewChat(false);
                        }}>
                        <div style={{ position: "relative" }}>
                          <img src={renderAvatar(friend.user.avatarUrl || null, friend.user.fullName)} alt="" className={styles.friendAvatar}/>
                          <span style={{
                            position: "absolute", bottom: 0, right: 0,
                            width: 10, height: 10, borderRadius: "50%",
                            backgroundColor: isFriendOnline ? "#31a24c" : "#adb5bd",
                            border: "2px solid #fff",
                          }} />
                        </div>
                        <div style={{ lineHeight: 1.2 }}>
                          <span className={styles.friendName}>{friend.user.fullName}</span>
                          <div style={{ fontSize: "0.7rem", color: "#888" }}>{statusText}</div>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Danh sách Chat */}
      <div className={styles.chatList}>
        {loadingGroups ? (
          <div className="text-center p-3">
            <div className="spinner-border text-primary" role="status"><span className="visually-hidden">Đang tải...</span></div>
          </div>
        ) : chatGroups.length === 0 ? (
          <div className="text-center p-4 text-muted">Chưa có cuộc trò chuyện nào</div>
        ) : (
          chatGroups.map((group) => {
            const otherUserId = group.isPrivate ? group.otherUserId : null;
            const isGroupOnline = otherUserId ? (userStatuses[otherUserId] ?? false) : false;
            return (
              <div
                key={group.id}
                className={`${styles.chatItem} ${activeGroup?.id === group.id ? styles.active : ""}`}
                onClick={() => onSelectGroup(group)}
              >
                <div className={styles.avatar} style={{ position: "relative" }}>
                  <img src={renderAvatar(group.avatarUrl, group.name)} alt={group.name} style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />
                  {otherUserId && (
                    <span style={{
                      position: "absolute", bottom: 0, right: 0,
                      width: 11, height: 11, borderRadius: "50%",
                      backgroundColor: isGroupOnline ? "#31a24c" : "#adb5bd",
                      border: "2px solid #fff",
                    }} />
                  )}
                </div>
                <div className={styles.chatInfo}>
                  <div className={styles.chatInfoTop}>
                    <h6 className={styles.chatName}>{group.name}</h6>
                    {group.unreadCount && group.unreadCount > 0 ? (
                      <span className={styles.unreadBadge}>{group.unreadCount > 99 ? "99+" : group.unreadCount}</span>
                    ) : null}
                  </div>
                  <p className={styles.latestMessage}>{group.latestMessage || "Chưa có tin nhắn"}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}