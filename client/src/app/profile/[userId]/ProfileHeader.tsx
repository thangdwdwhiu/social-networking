"use client";

import React from "react";
import styles from "./profile.module.css";
import getImageUrl from "@/util/getImageUrl";
import { toast } from "react-toastify";
import { UserProfileResponse } from "@/services/user.service";
import { User } from "@/types/database";
import { getStatusText } from "@/util/formatLastSeen";
import { useSocket } from "@/context/SocketContext";

interface ProfileHeaderProps {
  profile: UserProfileResponse;
  currentUser: User | null;
  onFriendAction: () => void;
  onAcceptRequest?: () => void;
}

import { useRouter } from "next/navigation";

export default function ProfileHeader({ profile, currentUser, onFriendAction, onAcceptRequest }: ProfileHeaderProps) {
  const { userStatuses } = useSocket();
  const isOnline = userStatuses[profile.id] ?? profile.isOnline ?? false;
  const statusText = getStatusText(isOnline, profile.lastSeen);
  const router = useRouter();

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

  const renderFriendButton = () => {
    if (!currentUser || profile.id === currentUser.id) return null;

    if (profile.friendshipStatus === "none") {
      return (
        <>
          <button className="btn btn-primary" onClick={onFriendAction}>
            <i className="bi bi-person-plus-fill me-2"></i> Thêm bạn bè
          </button>
          <button className="btn btn-outline-primary" onClick={handleMessage}>
            <i className="bi bi-chat-dots me-2"></i> Nhắn tin
          </button>
        </>
      );
    } else if (profile.friendshipStatus === "pending") {
      return (
        <>
          <button className="btn btn-secondary" onClick={onFriendAction}>
            <i className="bi bi-person-dash-fill me-2"></i> Hủy yêu cầu
          </button>
          <button className="btn btn-outline-primary" onClick={handleMessage}>
            <i className="bi bi-chat-dots me-2"></i> Nhắn tin
          </button>
        </>
      );
    } else if (profile.friendshipStatus === "received") {
      return (
        <>
          <button className="btn btn-success" onClick={onAcceptRequest}>
            <i className="bi bi-person-check-fill me-2"></i> Chấp nhận
          </button>
          <button className="btn btn-outline-danger" onClick={onFriendAction}>
            <i className="bi bi-person-x-fill me-2"></i> Từ chối
          </button>
          <button className="btn btn-outline-primary" onClick={handleMessage}>
            <i className="bi bi-chat-dots me-2"></i> Nhắn tin
          </button>
        </>
      );
    } else if (profile.friendshipStatus === "accepted" || profile.friendshipStatus === "friends") {
      return (
        <>
          <button className="btn btn-danger" onClick={onFriendAction}>
            <i className="bi bi-person-x-fill me-2"></i> Hủy kết bạn
          </button>
          <button className="btn btn-primary" onClick={handleMessage}>
            <i className="bi bi-chat-dots me-2"></i> Nhắn tin
          </button>
        </>
      );
    }
    return null;
  };

  return (
    <div className={styles.profileHeader}>
      <div className={styles.avatarWrapper} style={{ position: "relative" }}>
        <img
          src={
            profile.avatarUrl
              ? getImageUrl(profile.avatarUrl)
              : `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.fullName)}&background=random`
          }
          alt={profile.fullName}
          className={styles.avatar}
        />
        <span style={{
          position: "absolute", bottom: 8, right: 8,
          width: 20, height: 20,
          borderRadius: "50%",
          backgroundColor: isOnline ? "#31a24c" : "#adb5bd",
          border: "3px solid #fff",
          boxShadow: "0 0 4px rgba(0,0,0,0.3)",
        }} />
      </div>
      <h2 className={styles.fullName}>{profile.fullName}</h2>
      <p className="text-secondary mb-1" style={{ fontSize: "0.9rem" }}>{statusText}</p>
      {profile.bio ? <p className={styles.bio}>{profile.bio}</p> : <small>Chưa có tiểu sử</small>}

      <div className={styles.actionButtons}>
        <button className="btn btn-outline-secondary" onClick={handleCopyLink}>
          <i className="bi bi-link-45deg me-2"></i> Sao chép liên kết
        </button>
        {renderFriendButton()}
      </div>
    </div>
  );
}
