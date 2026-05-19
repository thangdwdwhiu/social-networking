"use client";

import React from "react";
import styles from "./profile.module.css";
import getImageUrl from "@/util/getImageUrl";
import { toast } from "react-toastify";
import { UserProfileResponse } from "@/services/user.service";
import { User } from "@/types/database";

interface ProfileHeaderProps {
  profile: UserProfileResponse;
  currentUser: User | null;
  onFriendAction: () => void;
}

export default function ProfileHeader({ profile, currentUser, onFriendAction }: ProfileHeaderProps) {
  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success("Đã sao chép liên kết trang cá nhân!");
  };

  const renderFriendButton = () => {
    if (!currentUser || profile.id === currentUser.id) return null;

    if (profile.friendshipStatus === "none") {
      return (
        <button className="btn btn-primary" onClick={onFriendAction}>
          <i className="bi bi-person-plus-fill me-2"></i> Thêm bạn bè
        </button>
      );
    } else if (profile.friendshipStatus === "pending") {
      return (
        <button className="btn btn-secondary" onClick={onFriendAction}>
          <i className="bi bi-person-dash-fill me-2"></i> Hủy yêu cầu
        </button>
      );
    } else if (profile.friendshipStatus === "accepted" || profile.friendshipStatus === "friends") {
      return (
        <button className="btn btn-danger" onClick={onFriendAction}>
          <i className="bi bi-person-x-fill me-2"></i> Hủy kết bạn
        </button>
      );
    }
    return null;
  };

  return (
    <div className={styles.profileHeader}>
      <div className={styles.avatarWrapper}>
        <img
          src={
            profile.avatarUrl
              ? getImageUrl(profile.avatarUrl)
              : `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.fullName)}&background=random`
          }
          alt={profile.fullName}
          className={styles.avatar}
        />
      </div>
      <h2 className={styles.fullName}>{profile.fullName}</h2>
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