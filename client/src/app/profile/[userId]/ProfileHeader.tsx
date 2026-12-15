"use client";

import React, { useEffect, useRef, useState } from "react";
import styles from "./profile.module.css";
import getImageUrl from "@/util/getImageUrl";
import { toast } from "react-toastify";
import { UserProfileResponse } from "@/services/user.service";
import { User } from "@/types/database";
import { getStatusText } from "@/util/formatLastSeen";
import { useSocket } from "@/context/SocketContext";
import { useRouter } from "next/navigation";

interface ProfileHeaderProps {
  profile: UserProfileResponse;
  currentUser: User | null;
  onFriendAction: () => void;
  onAcceptRequest?: () => void;
  isOwnProfile?: boolean;
  onUploadAvatar?: (file: File) => Promise<boolean>;
  onSaveProfile?: (fullName: string, bio: string | null) => Promise<boolean>;
  onToggleBlock?: () => Promise<void>;
  blockBusy?: boolean;
}

const MAX_AVATAR_SIZE_MB = 5;

export default function ProfileHeader({
  profile,
  currentUser,
  onFriendAction,
  onAcceptRequest,
  isOwnProfile = false,
  onUploadAvatar,
  onSaveProfile,
  onToggleBlock,
  blockBusy = false,
}: ProfileHeaderProps) {
  const { userStatuses } = useSocket();
  const isOnline = userStatuses[profile.id] ?? profile.isOnline ?? false;
  const statusText = getStatusText(isOnline, profile.lastSeen);
  const router = useRouter();

  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editFullName, setEditFullName] = useState(profile.fullName);
  const [editBio, setEditBio] = useState(profile.bio || "");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    setMenuOpen(false);
  }, [profile.id]);

  const avatarSrc = profile.avatarUrl
    ? getImageUrl(profile.avatarUrl)
    : `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.fullName)}&background=random`;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success("Đã sao chép liên kết trang cá nhân!");
  };

  const handleMessage = async () => {
    const isFriend = profile.friendshipStatus === "accepted" || profile.friendshipStatus === "friends";
    const params = new URLSearchParams({ startChat: String(profile.id) });
    if (!isFriend) {
      params.set("greet", "1");
    }
    router.push(`/chat?${params.toString()}`);
  };

  const handleReport = () => {
    setMenuOpen(false);
    toast.info("Tính năng báo cáo sẽ được cập nhật sau.");
  };

  const handleCopyLinkFromMenu = () => {
    setMenuOpen(false);
    handleCopyLink();
  };

  const handleBlockFromMenu = () => {
    setMenuOpen(false);
    onToggleBlock?.();
  };

  const openEditModal = () => {
    setEditFullName(profile.fullName);
    setEditBio(profile.bio || "");
    setShowAvatarModal(false);
    setShowEditModal(true);
  };

  const handleAvatarFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (event.target) event.target.value = "";
    if (!file || !onUploadAvatar) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Vui lòng chọn một file ảnh");
      return;
    }
    if (file.size > MAX_AVATAR_SIZE_MB * 1024 * 1024) {
      toast.error(`Ảnh đại diện tối đa ${MAX_AVATAR_SIZE_MB}MB`);
      return;
    }
    setUploadingAvatar(true);
    try {
      const success = await onUploadAvatar(file);
      if (success) setShowAvatarModal(false);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onSaveProfile) return;
    const trimmedName = editFullName.trim();
    if (!trimmedName) {
      toast.error("Họ và tên không được để trống");
      return;
    }
    setSavingProfile(true);
    try {
      const success = await onSaveProfile(trimmedName, editBio.trim() || null);
      if (success) setShowEditModal(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const renderFriendButton = () => {
    if (!currentUser || profile.id === currentUser.id) return null;

    if (profile.blockedByMe) {
      return (
        <button className="btn btn-outline-danger" onClick={onToggleBlock} disabled={blockBusy}>
          <i className="bi bi-person-check-fill me-2"></i>
          {blockBusy ? "Đang xử lý..." : "Bỏ chặn"}
        </button>
      );
    }
    if (profile.hasBlockedMe) {
      return (
        <span className="text-muted small d-inline-flex align-items-center">
          <i className="bi bi-slash-circle me-2"></i>
          Người dùng này đã chặn bạn
        </span>
      );
    }

    const canSendFriendRequest = profile.canSendFriendRequest !== false;
    const canMessage = profile.canMessage !== false;

    if (profile.friendshipStatus === "none") {
      if (!canSendFriendRequest && !canMessage) return null;
      return (
        <>
          {canSendFriendRequest && (
            <button className="btn btn-primary" onClick={onFriendAction}>
              <i className="bi bi-person-plus-fill me-2"></i> Kết bạn
            </button>
          )}
          {canMessage && (
            <button className="btn btn-outline-primary" onClick={handleMessage}>
              <i className="bi bi-chat-dots me-2"></i> Nhắn tin
            </button>
          )}
        </>
      );
    } else if (profile.friendshipStatus === "pending") {
      return (
        <>
          <button className="btn btn-secondary" onClick={onFriendAction}>
            <i className="bi bi-person-dash-fill me-2"></i> Hủy yêu cầu
          </button>
          {canMessage && (
            <button className="btn btn-outline-primary" onClick={handleMessage}>
              <i className="bi bi-chat-dots me-2"></i> Nhắn tin
            </button>
          )}
        </>
      );
    } else if (profile.friendshipStatus === "received") {
      return (
        <>
          <button className="btn btn-success" onClick={onAcceptRequest}>
            <i className="bi bi-person-check-fill me-2"></i> Chấp nhận
          </button>
          {canMessage && (
            <button className="btn btn-outline-primary" onClick={handleMessage}>
              <i className="bi bi-chat-dots me-2"></i> Nhắn tin
            </button>
          )}
        </>
      );
    } else if (profile.friendshipStatus === "accepted" || profile.friendshipStatus === "friends") {
      return (
        <>
          <button className="btn btn-outline-danger" onClick={onFriendAction}>
            <i className="bi bi-person-x-fill me-2"></i> Hủy kết bạn
          </button>
          {canMessage && (
            <button className="btn btn-primary" onClick={handleMessage}>
              <i className="bi bi-chat-dots me-2"></i> Nhắn tin
            </button>
          )}
        </>
      );
    }
    return null;
  };

  const renderMoreMenu = () => {
    if (!currentUser) return null;
    const isBlockedByMe = Boolean(profile.blockedByMe);
    const hasBlockedMe = Boolean(profile.hasBlockedMe);
    return (
      <div className={styles.moreMenuWrap} ref={menuRef}>
        <button
          type="button"
          className={`btn btn-outline-secondary ${styles.moreMenuButton}`}
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Tùy chọn khác"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="Tùy chọn khác"
        >
          <i className="bi bi-three-dots"></i>
        </button>
        {menuOpen && (
          <div className={styles.moreMenu} role="menu">
            <button type="button" className={styles.moreMenuItem} role="menuitem" onClick={handleCopyLinkFromMenu}>
              <i className="bi bi-link-45deg"></i>
              Sao chép liên kết
            </button>
            {!isOwnProfile && profile.friendshipStatus === "received" && !isBlockedByMe && !hasBlockedMe && (
              <button
                type="button"
                className={styles.moreMenuItem}
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onFriendAction();
                }}
              >
                <i className="bi bi-person-x"></i>
                Từ chối lời mời
              </button>
            )}
            {!isOwnProfile && !hasBlockedMe && !isBlockedByMe && onToggleBlock && (
              <button
                type="button"
                className={`${styles.moreMenuItem} ${styles.moreMenuDanger}`}
                role="menuitem"
                onClick={handleBlockFromMenu}
                disabled={blockBusy}
              >
                <i className="bi bi-ban"></i>
                {blockBusy ? "Đang xử lý..." : "Chặn người dùng"}
              </button>
            )}
            {!isOwnProfile && (
              <>
                <div className={styles.moreMenuDivider} />
                <button type="button" className={styles.moreMenuItem} role="menuitem" onClick={handleReport}>
                  <i className="bi bi-flag"></i>
                  Báo cáo
                </button>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <div className={styles.profileHeader}>
        <div className={styles.profileCover}></div>
        <div className={styles.profileHeaderBody}>
          <button
            type="button"
            className={`${styles.avatarWrapper} ${styles.avatarClickable}`}
            onClick={() => setShowAvatarModal(true)}
            aria-label={`Xem ảnh đại diện của ${profile.fullName}`}
            title={isOwnProfile ? "Bấm để xem và đổi ảnh đại diện" : "Bấm để xem ảnh đại diện"}
          >
            <img
              src={avatarSrc}
              alt={profile.fullName}
              className={styles.avatar}
            />
            <span className={`${styles.onlineDot} ${isOnline ? styles.online : ""}`} />
            {isOwnProfile && (
              <span className={styles.avatarEditHint}>
                <i className="bi bi-camera-fill"></i>
              </span>
            )}
          </button>

          <h2 className={styles.fullName}>
            {profile.fullName}
            {isOwnProfile && <span className={styles.ownBadge}>Trang của bạn</span>}
          </h2>
          <p className="text-secondary mb-1" style={{ fontSize: "0.9rem" }}>
            <span className={`${styles.inlineStatusDot} ${isOnline ? styles.online : ""}`}></span>
            {statusText}
          </p>
          {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : <small className="text-muted">Chưa có tiểu sử</small>}

          <div className={styles.actionButtons}>
            {isOwnProfile ? (
              <>
                <button className="btn btn-outline-primary" onClick={() => setShowAvatarModal(true)}>
                  <i className="bi bi-camera me-2"></i> Đổi ảnh đại diện
                </button>
                <button className="btn btn-primary" onClick={openEditModal}>
                  <i className="bi bi-pencil-square me-2"></i> Chỉnh sửa thông tin
                </button>
                {renderMoreMenu()}
              </>
            ) : (
              <>
                {renderFriendButton()}
                {renderMoreMenu()}
              </>
            )}
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        style={{ display: "none" }}
        onChange={handleAvatarFileChange}
      />

      {showAvatarModal && (
        <div className={styles.modalOverlay} onClick={() => !uploadingAvatar && setShowAvatarModal(false)}>
          <div
            className={styles.avatarLightbox}
            role="dialog"
            aria-modal="true"
            aria-label="Ảnh đại diện"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className={styles.lightboxClose}
              onClick={() => !uploadingAvatar && setShowAvatarModal(false)}
              aria-label="Đóng"
              disabled={uploadingAvatar}
            >
              <i className="bi bi-x-lg"></i>
            </button>
            <img
              src={avatarSrc}
              alt={profile.fullName}
              className={styles.lightboxImage}
            />
            <div className={styles.lightboxFooter}>
              <div className={styles.lightboxName}>{profile.fullName}</div>
              {isOwnProfile && (
                <div className={styles.lightboxActions}>
                  <button
                    type="button"
                    className="btn btn-light btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                  >
                    <i className="bi bi-camera-fill me-1"></i>
                    {uploadingAvatar ? "Đang tải ảnh..." : "Đổi ảnh đại diện"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={openEditModal}
                    disabled={uploadingAvatar}
                  >
                    <i className="bi bi-pencil-square me-1"></i>
                    Chỉnh sửa thông tin
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showEditModal && (
        <div className={styles.modalOverlay} onClick={() => !savingProfile && setShowEditModal(false)}>
          <form
            className={styles.editModal}
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleSaveProfile}
          >
            <div className={styles.editModalHeader}>
              <h5 className="mb-0 fw-bold">Chỉnh sửa thông tin</h5>
              <button
                type="button"
                className="btn btn-light rounded-circle"
                style={{ width: 34, height: 34, padding: 0 }}
                onClick={() => !savingProfile && setShowEditModal(false)}
                disabled={savingProfile}
                aria-label="Đóng"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>
            <div className={styles.editModalBody}>
              <div className={styles.editAvatarPreview}>
                <img src={avatarSrc} alt={profile.fullName} />
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingAvatar || savingProfile}
                >
                  <i className="bi bi-camera me-1"></i>
                  {uploadingAvatar ? "Đang tải..." : "Đổi ảnh"}
                </button>
              </div>
              <div className="mb-3">
                <label htmlFor="profileFullName" className="form-label fw-semibold small">Họ và tên</label>
                <input
                  id="profileFullName"
                  type="text"
                  className="form-control"
                  value={editFullName}
                  onChange={(event) => setEditFullName(event.target.value)}
                  disabled={savingProfile}
                  required
                />
              </div>
              <div className="mb-1">
                <label htmlFor="profileBio" className="form-label fw-semibold small">Tiểu sử</label>
                <textarea
                  id="profileBio"
                  className="form-control"
                  rows={4}
                  placeholder="Giới thiệu đôi nét về bạn..."
                  value={editBio}
                  onChange={(event) => setEditBio(event.target.value)}
                  disabled={savingProfile}
                />
              </div>
            </div>
            <div className={styles.editModalFooter}>
              <button
                type="button"
                className="btn btn-light"
                onClick={() => setShowEditModal(false)}
                disabled={savingProfile}
              >
                Hủy
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingProfile || uploadingAvatar}>
                {savingProfile ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
