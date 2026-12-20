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
  onCloseMobile?: () => void;
}

const NEW_FRIEND_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const relationshipLabel = (status?: string) => {
  if (status === "accepted" || status === "friends") return "Bạn bè";
  if (status === "pending") return "Đã gửi lời mời";
  if (status === "received") return "Có lời mời kết bạn";
  return "Người lạ";
};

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
  onCloseMobile,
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

  const renderAvatar = (url: string | null | undefined, name: string) => {
    return url ? getImageUrl(url) : `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=random`;
  };

  const sortedFriends = useMemo(() => {
    const timestamp = (friend: FriendItem) => {
      if (friend.acceptedAt) {
        const time = new Date(friend.acceptedAt).getTime();
        if (!Number.isNaN(time)) return time;
      }
      return 0;
    };
    return [...friends].sort((a, b) => timestamp(b) - timestamp(a));
  }, [friends]);

  const isNewFriend = (friend: FriendItem) => {
    if (!friend.acceptedAt) return false;
    const time = new Date(friend.acceptedAt).getTime();
    return !Number.isNaN(time) && Date.now() - time < NEW_FRIEND_WINDOW_MS;
  };

  const handleOpenCreateGroup = () => {
    setShowCreateGroup(true);
    if (friends.length === 0) onFetchFriends();
  };

  const closeCreateGroup = () => {
    setShowCreateGroup(false);
    setNewGroupName("");
    setSelectedFriendIds([]);
    setSearchFriendText("");
  };

  const aiGroup = useMemo(() => chatGroups.find(g => g.isAi), [chatGroups]);

  const matchingGroups = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    return chatGroups.filter(g => !g.isAi && g.name.toLowerCase().includes(q));
  }, [searchText, chatGroups]);

  const aiMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!aiGroup || !q) return false;
    if (aiGroup.name.toLowerCase().includes(q)) return true;
    const aliases = ["ai", "ever", "everlink", "everlink ai", "trợ lý", "tro ly", "trợ lý ai", "tro ly ai", "assistant"];
    return aliases.some(alias => alias.includes(q) || (q.length >= 2 && q.includes(alias)));
  }, [aiGroup, searchText]);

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

  const showSearchDropdown = Boolean(searchText.trim()) && (
    aiMatches || userSearchResults.length > 0 || matchingGroups.length > 0 || searchingUsers
  );

  const submitCreateGroup = () => {
    if (!newGroupName.trim() || selectedFriendIds.length < 2) return;
    onCreateGroup(newGroupName.trim(), selectedFriendIds);
    closeCreateGroup();
  };

  const filteredFriends = friends.filter(f =>
    f.user.fullName.toLowerCase().includes(searchFriendText.toLowerCase())
  );

  return (
    <div className={`${styles.sidebar} ${isMobileSidebarOpen ? styles.sidebarOpen : ""}`}>
      <div className={styles.sidebarHeader}>
        <div className={styles.sidebarTitleRow}>
          <div>
            <h5 className={styles.sidebarTitle}>Đoạn chat</h5>
            <span className={styles.sidebarSubtitle}>Trò chuyện với bạn bè và nhóm</span>
          </div>
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className={styles.createGroupBtn}
              onClick={handleOpenCreateGroup}
              title="Tạo nhóm trò chuyện mới"
            >
              <i className="bi bi-people-fill"></i>
              <span>Tạo nhóm</span>
            </button>
            <button
              type="button"
              className={`btn btn-light rounded-circle d-md-none ${styles.mobileCloseBtn}`}
              onClick={onCloseMobile}
              aria-label="Đóng danh sách trò chuyện"
            >
              <i className="bi bi-x-lg"></i>
            </button>
          </div>
        </div>

        {/* Thanh tìm kiếm hợp nhất */}
        <div className="mt-3" style={{ position: "relative" }}>
          <div className={styles.searchBox}>
            <i className={`bi bi-search ${styles.searchBoxIcon}`}></i>
            <input
              type="text"
              className={styles.searchInput}
              placeholder="Tìm người dùng, nhóm, EverLink AI..."
              value={searchText}
              onChange={(e) => handleSearch(e.target.value)}
            />
            {searchText && (
              <button
                type="button"
                className={styles.searchClearBtn}
                onClick={() => { setSearchText(""); setUserSearchResults([]); }}
                aria-label="Xóa tìm kiếm"
              >
                <i className="bi bi-x-lg"></i>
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

              {aiMatches && aiGroup && (
                <>
                  <div className={styles.searchDropdownLabel}>Trợ lý AI</div>
                  <div className={`${styles.searchDropdownItem} ${styles.aiSearchItem}`} onClick={() => handleSelectGroup(aiGroup)}>
                    <img
                      src={aiGroup.avatarUrl || "/everlink-ai.svg"}
                      alt=""
                      className={styles.friendAvatar}
                    />
                    <div className={styles.memberInfo}>
                      <span className={styles.memberName}>
                        {aiGroup.name} <span className={styles.aiBadge}>AI</span>
                      </span>
                      <span className={styles.memberRole}>Trợ lý AI · Trò chuyện ngay</span>
                    </div>
                    <i className="bi bi-stars text-primary"></i>
                  </div>
                </>
              )}

              {userSearchResults.length > 0 && (
                <>
                  <div className={styles.searchDropdownLabel}>Người dùng</div>
                  {userSearchResults.slice(0, 8).map(user => (
                    <div key={user.id} className={styles.searchDropdownItem} onClick={() => handleSelectUser(user.id)}>
                      <img
                        src={renderAvatar(user.avatarUrl, user.fullName)}
                        alt="" className={styles.friendAvatar}
                      />
                      <div className={styles.memberInfo}>
                        <span className={styles.memberName}>{user.fullName}</span>
                        <span className={styles.memberRole}>
                          {relationshipLabel(user.friendshipStatus)}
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

              {!searchingUsers && !aiMatches && userSearchResults.length === 0 && matchingGroups.length === 0 && (
                <div className="text-center py-3 text-muted" style={{ fontSize: "0.85rem" }}>
                  Không tìm thấy kết quả
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bạn bè mới */}
      <div className={styles.newFriendsSection}>
        <div className={styles.newFriendsHeader}>
          <span className={styles.newFriendsTitle}>
            <i className="bi bi-person-hearts me-1"></i>
            Bạn bè mới
          </span>
          {sortedFriends.length > 0 && (
            <span className={styles.newFriendsCount}>{sortedFriends.length} bạn bè</span>
          )}
        </div>
        {sortedFriends.length === 0 ? (
          <div className={styles.newFriendsEmpty}>
            Chưa có bạn bè. Kết bạn để trò chuyện ngay khi vừa kết bạn!
          </div>
        ) : (
          <div className={styles.newFriendsStrip}>
            {sortedFriends.map(friend => {
              const isOnline = userStatuses[friend.friendId] ?? friend.user.isOnline ?? false;
              const fresh = isNewFriend(friend);
              return (
                <button
                  key={friend.friendId}
                  type="button"
                  className={styles.newFriendCard}
                  onClick={() => onStartNewChat(friend.friendId)}
                  title={`Nhắn tin với ${friend.user.fullName}`}
                >
                  <span className={styles.newFriendAvatarWrap}>
                    <img
                      src={renderAvatar(friend.user.avatarUrl, friend.user.fullName)}
                      alt={friend.user.fullName}
                      className={styles.newFriendAvatar}
                    />
                    <span
                      className={`${styles.newFriendOnlineDot} ${isOnline ? styles.online : ""}`}
                    />
                    {fresh && <span className={styles.newFriendBadge}>Mới</span>}
                  </span>
                  <span className={styles.newFriendName}>{friend.user.fullName}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Danh sách Chat */}
      <div className={styles.chatListHeader}>
        <span>Trò chuyện gần đây</span>
      </div>
      <div className={styles.chatList}>
        {loadingGroups ? (
          <div className="text-center p-3">
            <div className="spinner-border text-primary" role="status"><span className="visually-hidden">Đang tải...</span></div>
          </div>
        ) : chatGroups.length === 0 ? (
          <div className={styles.chatListEmpty}>
            <i className="bi bi-chat-square-text fs-2 mb-2"></i>
            <div>Chưa có cuộc trò chuyện nào</div>
            <small>Chọn một bạn bè ở trên hoặc tìm kiếm để bắt đầu nhắn tin</small>
          </div>
        ) : (
          [...chatGroups]
            .sort((a, b) => {
              if (a.isAi && !b.isAi) return -1;
              if (!a.isAi && b.isAi) return 1;
              if (a.pinned && !b.pinned) return -1;
              if (!a.pinned && b.pinned) return 1;
              return 0;
            })
            .map((group) => {
              const otherUserId = group.isPrivate ? group.otherUserId : null;
              const isGroupOnline = group.isAi ? true : (otherUserId ? (userStatuses[otherUserId] ?? group.online ?? false) : false);
              return (
                <div
                  key={group.id}
                  className={`${styles.chatItem} ${group.isAi ? styles.aiChatItem : ""} ${activeGroup?.id === group.id ? styles.active : ""}`}
                  onClick={() => onSelectGroup(group)}
                >
                  <div className={styles.avatar} style={{ position: "relative" }}>
                    <img
                      src={renderAvatar(group.avatarUrl, group.name)}
                      alt={group.name}
                      style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }}
                    />
                    {otherUserId && (
                      <span
                        className={`${styles.presenceDot} ${isGroupOnline ? styles.online : ""}`}
                      />
                    )}
                    {group.pinned && !group.isAi && (
                      <span className={styles.pinBadge} title="Đã ghim">📌</span>
                    )}
                  </div>
                  <div className={styles.chatInfo}>
                    <div className={styles.chatInfoTop}>
                      <h6 className={styles.chatName}>
                        {group.name}
                        {group.isAi && <span className={styles.aiBadge}>AI</span>}
                      </h6>
                      {group.unreadCount && group.unreadCount > 0 ? (
                        <span className={styles.unreadBadge}>{group.unreadCount > 99 ? "99+" : group.unreadCount}</span>
                      ) : null}
                    </div>
                    <p className={styles.latestMessage}>
                      {group.latestMessage
                        ? group.latestMessageSenderId === currentUser?.id
                          ? "Bạn: " + group.latestMessage
                          : group.latestMessageSender
                            ? group.latestMessageSender + ": " + group.latestMessage
                            : group.latestMessage
                        : group.isPrivate
                          ? "Bấm để bắt đầu trò chuyện"
                          : "Chưa có tin nhắn"}
                    </p>
                  </div>
                </div>
              );
            })
        )}
      </div>

      {/* Modal tạo nhóm */}
      {showCreateGroup && (
        <div className={styles.createGroupOverlay} onClick={closeCreateGroup}>
          <div
            className={styles.createGroupModal}
            role="dialog"
            aria-modal="true"
            aria-label="Tạo nhóm trò chuyện"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.createGroupHeader}>
              <div>
                <h5 className="mb-0 fw-bold">Tạo nhóm trò chuyện</h5>
                <small className="text-muted">Chọn ít nhất 2 bạn bè để lập nhóm</small>
              </div>
              <button
                type="button"
                className="btn btn-light rounded-circle"
                style={{ width: 36, height: 36, padding: 0 }}
                onClick={closeCreateGroup}
                aria-label="Đóng"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>
            <div className={styles.createGroupBody}>
              <label className="form-label fw-semibold small">Tên nhóm</label>
              <input
                type="text"
                className="form-control mb-3"
                placeholder="Nhập tên nhóm..."
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                autoFocus
              />

              <label className="form-label fw-semibold small d-flex justify-content-between">
                <span>Chọn thành viên</span>
                <span className="text-primary">Đã chọn {selectedFriendIds.length}</span>
              </label>
              <div className={styles.searchBox} style={{ marginBottom: 8 }}>
                <i className={`bi bi-search ${styles.searchBoxIcon}`}></i>
                <input
                  type="text"
                  className={styles.searchInput}
                  placeholder="Tìm bạn bè để thêm..."
                  value={searchFriendText}
                  onChange={(e) => setSearchFriendText(e.target.value)}
                />
              </div>
              <div className={styles.friendListContainer}>
                {filteredFriends.length === 0 ? (
                  <div className="text-muted small text-center py-3">Không tìm thấy bạn bè</div>
                ) : (
                  filteredFriends.map(friend => {
                    const checked = selectedFriendIds.includes(friend.friendId);
                    const isFriendOnline = userStatuses[friend.friendId] ?? friend.user.isOnline ?? false;
                    const statusText = getStatusText(isFriendOnline, friend.user.lastSeen);
                    return (
                      <label
                        key={friend.friendId}
                        className={`${styles.friendItem} ${checked ? styles.friendItemSelected : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSelectedFriendIds(prev => checked
                              ? prev.filter(id => id !== friend.friendId)
                              : [...prev, friend.friendId]);
                          }}
                        />
                        <span style={{ position: "relative", display: "inline-flex" }}>
                          <img
                            src={renderAvatar(friend.user.avatarUrl, friend.user.fullName)}
                            alt=""
                            className={styles.friendAvatar}
                          />
                          <span className={`${styles.presenceDot} ${isFriendOnline ? styles.online : ""}`} style={{ width: 10, height: 10, right: 8, bottom: 0 }} />
                        </span>
                        <span style={{ lineHeight: 1.2, minWidth: 0 }}>
                          <span className={styles.friendName}>{friend.user.fullName}</span>
                          <span className={styles.friendStatus}>{statusText}</span>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
            <div className={styles.createGroupFooter}>
              <button type="button" className="btn btn-light" onClick={closeCreateGroup}>Hủy</button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={submitCreateGroup}
                disabled={selectedFriendIds.length < 2 || !newGroupName.trim()}
              >
                <i className="bi bi-people-fill me-1"></i>
                Tạo nhóm ({selectedFriendIds.length + 1})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
