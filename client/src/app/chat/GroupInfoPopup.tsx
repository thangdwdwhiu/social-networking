"use client";

import { useState, useEffect } from "react";
import styles from "./chat.module.css";
import { ChatGroup, GroupMember } from "@/services/chat.service";
import { FriendItem } from "@/services/friendships.service";
import getImageUrl from "@/util/getImageUrl";
import { useRouter } from "next/navigation";

interface GroupInfoPopupProps {
  group: ChatGroup;
  members: GroupMember[];
  friends: FriendItem[];
  onClose: () => void;
  onLeaveGroup: (groupId: number) => void;
  onFetchFriends: () => void;
  onAddMembers: (groupId: number, memberIds: number[]) => Promise<void>;
  onTogglePin: (groupId: number) => void;
}

const MAX_VISIBLE_MEMBERS = 5;

export default function GroupInfoPopup({
  group, members, friends, onClose, onLeaveGroup, onFetchFriends, onAddMembers, onTogglePin
}: GroupInfoPopupProps) {
  const router = useRouter();
  const [searchText, setSearchText] = useState("");
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [addSearchText, setAddSearchText] = useState("");
  const [selectedAddIds, setSelectedAddIds] = useState<number[]>([]);
  const [isAdding, setIsAdding] = useState(false);

  const memberIds = new Set(members.map(m => m.id));

  useEffect(() => {
    if (addingMember && friends.length === 0) {
      onFetchFriends();
    }
  }, [addingMember, friends.length, onFetchFriends]);

  const filtered = members.filter(m =>
    m.fullName.toLowerCase().includes(searchText.toLowerCase())
  );
  const displayed = showAllMembers || searchText ? filtered : filtered.slice(0, MAX_VISIBLE_MEMBERS);
  const hasMore = filtered.length > MAX_VISIBLE_MEMBERS && !showAllMembers && !searchText;

  const availableFriends = friends.filter(f => !memberIds.has(f.user.id));
  const filteredAddFriends = availableFriends.filter(f =>
    f.user.fullName.toLowerCase().includes(addSearchText.toLowerCase())
  );

  const handleLeave = async () => {
    setIsLeaving(true);
    try {
      await onLeaveGroup(group.id);
      onClose();
    } finally {
      setIsLeaving(false);
    }
  };

  const handleAddMembers = async () => {
    if (selectedAddIds.length === 0) return;
    setIsAdding(true);
    try {
      await onAddMembers(group.id, selectedAddIds);
      setAddingMember(false);
      setSelectedAddIds([]);
      setAddSearchText("");
    } finally {
      setIsAdding(false);
    }
  };

  const toggleAddFriend = (friendId: number) => {
    setSelectedAddIds(prev =>
      prev.includes(friendId) ? prev.filter(id => id !== friendId) : [...prev, friendId]
    );
  };

  const avatarSrc = group.avatarUrl
    ? getImageUrl(group.avatarUrl)
    : `https://ui-avatars.com/api/?name=${encodeURIComponent(group.name)}&background=random`;

  return (
    <div className={styles.popupOverlay} onClick={onClose}>
      <div className={styles.popupContent} onClick={(e) => e.stopPropagation()}>
        <div className={styles.popupHeader}>
          <h5 className="mb-0">{addingMember ? "Thêm thành viên" : "Thông tin nhóm"}</h5>
          <button className="btn btn-sm btn-light rounded-circle" onClick={onClose}>
            <i className="bi bi-x-lg"></i>
          </button>
        </div>

        <div className={styles.popupBody}>
          {addingMember ? (
            <>
              <input
                type="text"
                className="form-control form-control-sm mb-3"
                placeholder="Tìm bạn bè..."
                value={addSearchText}
                onChange={(e) => setAddSearchText(e.target.value)}
                autoFocus
              />
              <div className={styles.memberList}>
                {filteredAddFriends.length === 0 ? (
                  <div className="text-center text-muted py-3" style={{ fontSize: "0.9rem" }}>
                    {availableFriends.length === 0 ? "Tất cả bạn bè đã ở trong nhóm" : "Không tìm thấy"}
                  </div>
                ) : (
                  filteredAddFriends.map(f => (
                    <div
                      key={f.user.id}
                      className={styles.memberItem}
                      onClick={() => toggleAddFriend(f.user.id)}
                    >
                      <input
                        type="checkbox"
                        className="me-2"
                        checked={selectedAddIds.includes(f.user.id)}
                        readOnly
                      />
                      <img
                        src={f.user.avatarUrl ? getImageUrl(f.user.avatarUrl) : `https://ui-avatars.com/api/?name=${encodeURIComponent(f.user.fullName)}&background=random`}
                        alt=""
                        className={styles.memberAvatar}
                      />
                      <div className={styles.memberInfo}>
                        <span className={styles.memberName}>{f.user.fullName}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          ) : (
            <>
              <div className="text-center mb-3">
                <img
                  src={avatarSrc}
                  alt={group.name}
                  style={{ width: 80, height: 80, borderRadius: "50%", objectFit: "cover" }}
                />
                <h5 className="mt-2 mb-0">{group.name}</h5>
              </div>

              <div className="mb-3">
                <label className="fw-bold mb-1" style={{ fontSize: "0.9rem" }}>
                  Thành viên ({members.length})
                </label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  placeholder="Tìm thành viên..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
              </div>

              <div className={styles.memberList}>
                {displayed.map((m) => (
                  <div
                    key={m.id}
                    className={styles.memberItem}
                    onClick={() => { router.push(`/profile/${m.id}`); onClose(); }}
                  >
                    <img
                      src={m.avatarUrl ? getImageUrl(m.avatarUrl) : `https://ui-avatars.com/api/?name=${encodeURIComponent(m.fullName)}&background=random`}
                      alt=""
                      className={styles.memberAvatar}
                    />
                    <div className={styles.memberInfo}>
                      <span className={styles.memberName}>{m.fullName}</span>
                      <span className={styles.memberRole}>
                        {m.role === "admin" ? "Quản trị viên" : "Thành viên"}
                      </span>
                    </div>
                    <span
                      style={{
                        width: 10, height: 10, borderRadius: "50%",
                        backgroundColor: m.isOnline ? "#31a24c" : "#ced4da",
                        flexShrink: 0,
                      }}
                    />
                  </div>
                ))}
                {hasMore && (
                  <div
                    className={styles.memberItem}
                    style={{ justifyContent: "center", cursor: "pointer", color: "#0d6efd" }}
                    onClick={() => setShowAllMembers(true)}
                  >
                    <i className="bi bi-chevron-down me-1"></i>Xem thêm ({filtered.length - MAX_VISIBLE_MEMBERS} thành viên)
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className={styles.popupFooter}>
          {addingMember ? (
            <div className="d-flex gap-2 w-100">
              <button className="btn btn-outline-secondary flex-fill" onClick={() => { setAddingMember(false); setSelectedAddIds([]); setAddSearchText(""); }}>
                Hủy
              </button>
              <button className="btn btn-primary flex-fill" onClick={handleAddMembers} disabled={selectedAddIds.length === 0 || isAdding}>
                {isAdding ? "Đang thêm..." : `Thêm (${selectedAddIds.length})`}
              </button>
            </div>
          ) : (
            <div className="d-flex flex-column gap-2">
              <button
                className={`btn w-100 ${group.pinned ? "btn-warning" : "btn-outline-warning"}`}
                onClick={() => onTogglePin(group.id)}
              >
                <i className={`bi ${group.pinned ? "bi-pin-fill" : "bi-pin"} me-1`}></i>
                {group.pinned ? "Bỏ ghim hội thoại" : "Ghim hội thoại"}
              </button>
              {!group.isPrivate && (
                <>
                  <button className="btn btn-outline-primary w-100" onClick={() => setAddingMember(true)}>
                    <i className="bi bi-person-plus me-1"></i>Thêm thành viên
                  </button>
                  {showLeaveConfirm ? (
                    <div className="d-flex gap-2 w-100">
                      <button className="btn btn-outline-secondary flex-fill" onClick={() => setShowLeaveConfirm(false)}>Hủy</button>
                      <button className="btn btn-danger flex-fill" onClick={handleLeave} disabled={isLeaving}>
                        {isLeaving ? "Đang rời..." : "Xác nhận rời nhóm"}
                      </button>
                    </div>
                  ) : (
                    <button className="btn btn-outline-danger w-100" onClick={() => setShowLeaveConfirm(true)}>
                      <i className="bi bi-box-arrow-left me-1"></i>Rời nhóm
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
