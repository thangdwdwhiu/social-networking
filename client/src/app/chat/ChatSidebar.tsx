"use client";

import React, { useState, useRef, useMemo } from "react";
import styles from "./chat.module.css";
import { ChatGroup } from "@/services/chat.service";
import { FriendItem } from "@/services/friendships.service";
import getImageUrl from "@/util/getImageUrl";
import { useSocket } from "@/context/SocketContext";
import { useAuth } from "@/context/AuthContext";
import { getStatusText } from "@/util/formatLastSeen";
import searchService, { SearchUserResponse } from "@/services/search.service";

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
  onDeleteGroup: (groupId: number) => void;
  onShowGroupInfo: (group: ChatGroup) => void;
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
  onFetchFriends,
}: ChatSidebarProps) {
  const { userStatuses } = useSocket();
  const { currentUser } = useAuth();
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [searchFriendText, setSearchFriendText] = useState("");
  const [newGroupName, setNewGroupName] = useState("");
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const [searchText, setSearchText] = useState("");
  const [userSearchResults, setUserSearchResults] = useState<SearchUserResponse[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const searchDropdownRef = useRef<HTMLDivElement | null>(null);

  const renderAvatar = (url: string | null, name: string) => {
    return url ? getImageUrl(url) : `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
  };

  const handleOpenCreateGroup = () => {
    setShowCreateGroup(!showCreateGroup);
    if (!showCreateGroup && friends.length === 0) onFetchFriends();
  };

  const matchingGroups = useMemo(
    () => searchText.trim()
      ? chatGroups.filter(g => g.name.toLowerCase().includes(searchText.toLowerCase()))
      : [],
    [searchText, chatGroups]
  );

  const handleSearch = (value: string) => {
    setSearchText(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (!value.trim()) {
      setUserSearchResults([]);
      setSearchingUsers(false);
      return;
    }
    setSearchingUsers(true);
    searchTimer.current = setTimeout(async () => {
      try {
        const results = await searchService.searchUsers(value.trim());
        setUserSearchResults(results);
      } catch {
        setUserSearchResults([]);
      } finally {
        setSearchingUsers(false);
      }
    }, 300);
  };

  const handleSelectUser = (userId: number) => {
    onStartNewChat(userId);
    setSearchText("");
    setUserSearchResults([]);
  };

  const handleSelectGroup = (group: ChatGroup) => {
    onSelectGroup(group);
    setSearchText("");
    setUserSearchResults([]);
  };

  const showSearchDropdown = searchText.trim() && (
    userSearchResults.length > 0 || matchingGroups.length > 0 || searchingUsers
  );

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
          <button className="btn btn-light rounded-circle" onClick={handleOpenCreateGroup} title="Tạo nhóm mới">
            <i className="bi bi-people"></i>
          </button>
        </div>

        {/* Thanh tìm kiếm hợp nhất */}
        <div className="mt-2" ref={searchDropdownRef} style={{ position: "relative" }}>
          <div className="input-group input-group-sm">
            <span className="input-group-text bg-white border-end-0">
              <i className="bi bi-search text-muted" style={{ fontSize: "0.8rem" }}></i>
            </span>
            <input
              type="text"
              className="form-control border-start-0"
              placeholder="Tìm người dùng, nhóm..."
              value={searchText}
              onChange={(e) => handleSearch(e.target.value)}
              style={{ fontSize: "0.85rem" }}
            />
            {searchText && (
              <button className="btn btn-outline-secondary border-start-0" onClick={() => { setSearchText(""); setUserSearchResults([]); }}>
                <i className="bi bi-x" style={{ fontSize: "0.8rem" }}></i>
              </button>
            )}
          </div>

          {/* Dropdown kết quả tìm kiếm */}
          {showSearchDropdown && (
            <div className={styles.searchDropdown}>
              {searchingUsers && userSearchResults.length === 0 && (
                <div className="text-center py-3">
                  <div className="spinner-border spinner-border-sm text-primary" role="status" />
                </div>
              )}

              {userSearchResults.length > 0 && (
                <>
                  <div className={styles.searchDropdownLabel}>Người dùng</div>
                  {userSearchResults.slice(0, 8).map(user => (
                    <div key={user.id} className={styles.searchDropdownItem} onClick={() => handleSelectUser(user.id)}>
                      <img
                        src={user.avatarUrl ? getImageUrl(user.avatarUrl) : `https://ui-avatars.com/api/?name=${encodeURIComponent(user.fullName)}&background=random`}
                        alt="" className={styles.friendAvatar}
                      />
                      <div className={styles.memberInfo}>
                        <span className={styles.memberName}>{user.fullName}</span>
                        <span className={styles.memberRole}>
                          {user.friendshipStatus === "friends" ? "Bạn bè" : user.friendshipStatus === "pending" ? "Đã gửi lời mời" : "Người lạ"}
                        </span>
                      </div>
                      <i className="bi bi-chat-dots text-primary"></i>
                    </div>
                  ))}
                </>
              )}

              {matchingGroups.length > 0 && (
                <>
                  <div className={styles.searchDropdownLabel}>Nhóm</div>
                  {matchingGroups.slice(0, 5).map(group => (
                    <div key={group.id} className={styles.searchDropdownItem} onClick={() => handleSelectGroup(group)}>
                      <img
                        src={renderAvatar(group.avatarUrl, group.name)}
                        alt="" className={styles.friendAvatar}
                      />
                      <div className={styles.memberInfo}>
                        <span className={styles.memberName}>{group.name}</span>
                        <span className={styles.memberRole}>Nhóm</span>
                      </div>
                      <i className="bi bi-people text-primary"></i>
                    </div>
                  ))}
                </>
              )}

              {!searchingUsers && userSearchResults.length === 0 && matchingGroups.length === 0 && (
                <div className="text-center py-3 text-muted" style={{ fontSize: "0.85rem" }}>
                  Không tìm thấy kết quả
                </div>
              )}
            </div>
          )}
        </div>

        {/* Form Tạo nhóm */}
        {showCreateGroup && (
          <div className="mt-2 p-2 border rounded bg-light">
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
          [...chatGroups]
            .sort((a, b) => {
              if (a.pinned && !b.pinned) return -1;
              if (!a.pinned && b.pinned) return 1;
              return 0;
            })
            .map((group) => {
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
                  {group.pinned && (
                    <span style={{
                      position: "absolute", top: -4, right: -4,
                      fontSize: "0.65rem", color: "#ffc107",
                    }}>
                      📌
                    </span>
                  )}
                </div>
                <div className={styles.chatInfo}>
                  <div className={styles.chatInfoTop}>
                    <h6 className={styles.chatName}>{group.name}</h6>
                    {group.unreadCount && group.unreadCount > 0 ? (
                      <span className={styles.unreadBadge}>{group.unreadCount > 99 ? "99+" : group.unreadCount}</span>
                    ) : null}
                  </div>
                  <p className={styles.latestMessage}>
                    {group.latestMessage
                      ? group.latestMessageSenderId === currentUser?.id
                        ? "bạn: " + group.latestMessage
                        : group.latestMessageSender
                          ? group.latestMessageSender + ": " + group.latestMessage
                          : group.latestMessage
                      : "Chưa có tin nhắn"}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
