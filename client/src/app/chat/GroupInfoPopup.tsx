"use client";

import {useSocket} from "@/context/SocketContext";
import api from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import {toast} from "react-toastify";
import { useState, useEffect, useRef } from "react";
import styles from "./chat.module.css";
import { ChatGroup, GroupMember } from "@/services/chat.service";
import { FriendItem } from "@/services/friendships.service";
import getImageUrl from "@/util/getImageUrl";
import { useRouter } from "next/navigation";
import { useVideoCall } from "@/app/components/VideoCallProvider";
import userService from "@/services/user.service";

interface GroupInfoPopupProps {
  group: ChatGroup;
  members: GroupMember[];
  friends: FriendItem[];
  onClose: () => void;
  onLeaveGroup: (groupId: number) => void;
  onFetchFriends: () => void;
  onAddMembers: (groupId: number, memberIds: number[]) => Promise<void>;
  onTogglePin: (groupId: number) => void;
  onRenameGroup?: (newName: string) => Promise<void>;
  chatTheme?: { type: string; value: string } | null;
  onSetColorTheme?: (groupId: number, value: string) => Promise<any>;
  onSetImageTheme?: (groupId: number, formData: FormData) => Promise<any>;
  onDeleteTheme?: (groupId: number) => Promise<void>;
}

const MAX_VISIBLE_MEMBERS = 5;

const PRESET_COLORS = [
  "#f8f9fa", "#e3f2fd", "#fff3e0", "#fce4ec",
  "#e8f5e9", "#f3e5f5", "#e0f7fa", "#fff9c4",
  "#ffcdd2", "#c8e6c9", "#bbdefb", "#d7ccc8",
];

export default function GroupInfoPopup({
  group, members, friends, onClose, onLeaveGroup, onFetchFriends, onAddMembers, onTogglePin, onRenameGroup,
  chatTheme, onSetColorTheme, onSetImageTheme, onDeleteTheme
}: GroupInfoPopupProps) {
  const router = useRouter();
  const { startCall, callState } = useVideoCall();
  const [searchText, setSearchText] = useState("");
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [addSearchText, setAddSearchText] = useState("");
  const [selectedAddIds, setSelectedAddIds] = useState<number[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState(group.name);
  const [isSavingName, setIsSavingName] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [settingTheme, setSettingTheme] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {currentUser}=useAuth();
  const {userStatuses}=useSocket();
  const isGroupAdmin=members.some(m=>m.id===currentUser?.id&&m.role==="admin");
  async function transfer(id:number){if(!confirm("Chuyển quyền quản trị nhóm cho thành viên này?"))return;
    try{await api(`/chat-groups/${group.id}/admin/${id}`,{method:"POST"});toast.success("Đã chuyển quyền quản trị");onClose();}
    catch(e){toast.error(e instanceof Error?e.message:"Không thể chuyển quyền")}}
  const memberIds = new Set(members.map(m => m.id));

  useEffect(() => {
    if (addingMember && friends.length === 0) {
      onFetchFriends();
    }
  }, [addingMember, friends.length, onFetchFriends]);

  useEffect(() => {
    let active = true;
    setBlockedByMe(false);
    if (!group.isPrivate || !group.otherUserId) return;
    userService.getUserProfile(group.otherUserId)
      .then(profile => {
        if (active) setBlockedByMe(Boolean(profile.blockedByMe));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [group.id, group.isPrivate, group.otherUserId]);

  const handleToggleBlock = async () => {
    if (!group.isPrivate || !group.otherUserId) return;
    if (!blockedByMe && !window.confirm(`Chặn ${group.name}? Người này sẽ không thể nhắn tin, kết bạn hoặc xem bài viết của bạn.`)) {
      return;
    }
    setBlockBusy(true);
    try {
      if (blockedByMe) {
        await userService.unblockUser(group.otherUserId);
        setBlockedByMe(false);
        toast.success(`Đã bỏ chặn ${group.name}`);
      } else {
        await userService.blockUser(group.otherUserId);
        setBlockedByMe(true);
        toast.success(`Đã chặn ${group.name}`);
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể thực hiện thao tác chặn");
    } finally {
      setBlockBusy(false);
    }
  };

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

  const handleRename = async () => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === group.name || !onRenameGroup) return;
    setIsSavingName(true);
    try {
      await onRenameGroup(trimmed);
      setEditingName(false);
    } finally {
      setIsSavingName(false);
    }
  };

  const handleRenameKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleRename();
    else if (e.key === "Escape") { setEditingName(false); setNewName(group.name); }
  };

  const handleColorClick = async (color: string) => {
    if (settingTheme || !onSetColorTheme) return;
    setSettingTheme(true);
    try {
      await onSetColorTheme(group.id, color);
      setShowThemePicker(false);
    } finally {
      setSettingTheme(false);
    }
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onSetImageTheme) return;
    setSettingTheme(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      await onSetImageTheme(group.id, formData);
      setShowThemePicker(false);
    } finally {
      setSettingTheme(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveTheme = async () => {
    if (settingTheme || !onDeleteTheme) return;
    setSettingTheme(true);
    try {
      await onDeleteTheme(group.id);
      setShowThemePicker(false);
    } finally {
      setSettingTheme(false);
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

  const popupTitle = addingMember ? "Thêm thành viên" : showThemePicker ? "Chủ đề hội thoại" : "Thông tin nhóm";

  return (
    <div className={styles.popupOverlay} onClick={onClose}>
      <div className={styles.popupContent} onClick={(e) => e.stopPropagation()}>
        <div className={styles.popupHeader}>
          <h5 className="mb-0">{popupTitle}</h5>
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
          ) : showThemePicker ? (
            <>
              <p className="text-muted mb-3" style={{ fontSize: "0.85rem" }}>Chọn màu nền hoặc tải ảnh lên</p>

              <div className="mb-3">
                <label className="fw-bold mb-2" style={{ fontSize: "0.85rem" }}>Màu mặc định</label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "8px" }}>
                  {PRESET_COLORS.map(color => (
                    <button
                      key={color}
                      onClick={() => handleColorClick(color)}
                      disabled={settingTheme}
                      style={{
                        width: "100%", aspectRatio: "1", borderRadius: "8px",
                        border: chatTheme?.value === color ? "3px solid #0d6efd" : "2px solid #dee2e6",
                        backgroundColor: color, cursor: settingTheme ? "not-allowed" : "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        transition: "transform 0.15s",
                      }}
                      title={color}
                    >
                      {chatTheme?.value === color && (
                        <i className="bi bi-check-lg" style={{ color: isLightColor(color) ? "#333" : "#fff", fontSize: "1.1rem" }}></i>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-2">
                <label className="fw-bold mb-2" style={{ fontSize: "0.85rem" }}>Ảnh nền tuỳ chỉnh</label>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={handleImageChange}
                  />
                  <button
                    className="btn btn-outline-primary btn-sm w-100"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={settingTheme}
                  >
                    <i className="bi bi-image me-1"></i>Chọn ảnh từ máy
                  </button>
                </div>
              </div>

              {chatTheme && (
                <div className="mt-2">
                  <div
                    style={{
                      width: "100%", height: 60, borderRadius: 8, overflow: "hidden",
                      background: chatTheme.type === "IMAGE"
                        ? `url(${chatTheme.value}) center/cover no-repeat`
                        : chatTheme.value,
                      border: "1px solid #dee2e6",
                    }}
                  />
                </div>
              )}
            </>
          ) : (
            <>
              <div className="text-center mb-3">
                <img
                  src={avatarSrc}
                  alt={group.name}
                  style={{ width: 80, height: 80, borderRadius: "50%", objectFit: "cover" }}
                />
                {editingName ? (
                  <div className="d-flex align-items-center justify-content-center gap-1 mt-2">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      style={{ maxWidth: 200 }}
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={handleRenameKeyDown}
                      autoFocus
                      disabled={isSavingName}
                    />
                    <button className="btn btn-sm btn-primary" onClick={handleRename} disabled={isSavingName}>
                      {isSavingName ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-check-lg"></i>}
                    </button>
                    <button className="btn btn-sm btn-outline-secondary" onClick={() => { setEditingName(false); setNewName(group.name); }} disabled={isSavingName}>
                      <i className="bi bi-x-lg"></i>
                    </button>
                  </div>
                ) : (
                  <h5 className="mt-2 mb-0">
                    {group.name}
                    {!group.isPrivate && (
                      <button className="btn btn-sm btn-light ms-2 p-1" onClick={() => setEditingName(true)} title="Đổi tên nhóm">
                        <i className="bi bi-pencil"></i>
                      </button>
                    )}
                  </h5>
                )}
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
                      {isGroupAdmin&&m.id!==currentUser?.id&&!group.isPrivate&&<button type="button" className="btn btn-sm btn-outline-primary" onClick={e=>{e.stopPropagation();void transfer(m.id)}}>Nhường quản trị</button>}
                      <span className={styles.memberRole}>
                        {m.role === "admin" ? "Quản trị viên" : "Thành viên"}
                      </span>
                    </div>
                    <span
                      style={{
                        width: 10, height: 10, borderRadius: "50%",
                        backgroundColor: (userStatuses[m.id] ?? m.isOnline) ? "#31a24c" : "#ced4da",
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
          ) : showThemePicker ? (
            <div className="d-flex gap-2 w-100">
              <button className="btn btn-outline-secondary flex-fill" onClick={() => setShowThemePicker(false)}>
                Hủy
              </button>
              {chatTheme && (
                <button className="btn btn-outline-danger flex-fill" onClick={handleRemoveTheme} disabled={settingTheme}>
                  {settingTheme ? "Đang xoá..." : "Đặt lại mặc định"}
                </button>
              )}
            </div>
          ) : (
            <div className="d-flex flex-column gap-2">
              {group.isPrivate && (
                <button
                  className="btn btn-outline-primary w-100"
                  onClick={() => startCall(group.otherUserId!, group.name, group.avatarUrl || "")}
                  disabled={callState !== "idle" || blockedByMe}
                >
                  <i className="bi bi-camera-video me-1"></i>Gọi video
                </button>
              )}
              {group.isPrivate && group.otherUserId && (
                <button
                  className={`btn w-100 ${blockedByMe ? "btn-outline-secondary" : "btn-outline-danger"}`}
                  onClick={() => void handleToggleBlock()}
                  disabled={blockBusy}
                >
                  <i className={`bi ${blockedByMe ? "bi-person-check" : "bi-slash-circle"} me-1`}></i>
                  {blockBusy ? "Đang xử lý..." : blockedByMe ? "Bỏ chặn" : "Chặn người dùng"}
                </button>
              )}
              <button
                className={`btn w-100 ${group.pinned ? "btn-warning" : "btn-outline-warning"}`}
                onClick={() => onTogglePin(group.id)}
              >
                <i className={`bi ${group.pinned ? "bi-pin-fill" : "bi-pin"} me-1`}></i>
                {group.pinned ? "Bỏ ghim hội thoại" : "Ghim hội thoại"}
              </button>
              <button
                className={`btn w-100 ${chatTheme ? "btn-primary" : "btn-outline-primary"}`}
                onClick={() => setShowThemePicker(true)}
              >
                <i className="bi bi-palette me-1"></i>
                {chatTheme ? "Đổi chủ đề" : "Chủ đề"}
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

function isLightColor(hex: string) {
  const c = hex.replace("#", "");
  const r = parseInt(c.substring(0, 2), 16);
  const g = parseInt(c.substring(2, 4), 16);
  const b = parseInt(c.substring(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 180;
}
