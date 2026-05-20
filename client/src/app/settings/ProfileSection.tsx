"use client";

import React, { useState, useEffect, useRef } from "react";
import styles from "./settings.module.css";
import userService from "@/services/user.service";
import getImageUrl from "@/util/getImageUrl";
import { User } from "@/types/database";

interface ProfileSectionProps {
  currentUser: User;
  onUpdateUser: (updatedUser: User) => void;
}

export default function ProfileSection({ currentUser, onUpdateUser }: ProfileSectionProps) {
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [nameLoading, setNameLoading] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [messages, setMessages] = useState<{ [key: string]: { type: "success" | "error"; text: string } }>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFullName(currentUser.fullName || "");
    setBio(currentUser.bio || "");
  }, [currentUser]);

  const showMessage = (key: string, type: "success" | "error", text: string) => {
    setMessages((prev) => ({ ...prev, [key]: { type, text } }));
    setTimeout(() => {
      setMessages((prev) => {
        const newMessages = { ...prev };
        delete newMessages[key];
        return newMessages;
      });
    }, 3000);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("image", file);

    setAvatarLoading(true);
    try {
      const res = await userService.updateAvatar(formData);
      if (res.success) {
        onUpdateUser({ ...currentUser, avatarUrl: res.avatarUrl });
        showMessage("avatar", "success", "Cập nhật ảnh đại diện thành công!");
      }
    } catch (error: any) {
      showMessage("avatar", "error", error.message || "Lỗi cập nhật ảnh đại diện");
    } finally {
      setAvatarLoading(false);
    }
  };

  const handleUpdateName = async () => {
    if (!fullName.trim()) return;
    setNameLoading(true);
    try {
      const res = await userService.updateName(fullName);
      if (res.success) {
        onUpdateUser({ ...currentUser, fullName: res.fullName });
        showMessage("name", "success", "Cập nhật tên thành công!");
      }
    } catch (error: any) {
      showMessage("name", "error", error.message || "Lỗi cập nhật tên");
    } finally {
      setNameLoading(false);
    }
  };

  const handleUpdateBio = async () => {
    setBioLoading(true);
    try {
      const res = await userService.updateBio(bio.trim() || null);
      if (res.success) {
        onUpdateUser({ ...currentUser, bio: res.bio });
        showMessage("bio", "success", "Cập nhật tiểu sử thành công!");
      }
    } catch (error: any) {
      showMessage("bio", "error", error.message || "Lỗi cập nhật tiểu sử");
    } finally {
      setBioLoading(false);
    }
  };

  return (
    <>
      <div className={styles.section}>
        <div className={styles.avatarContainer}>
          <div className={styles.avatarWrapper} onClick={() => fileInputRef.current?.click()}>
            <img src={currentUser.avatarUrl ? getImageUrl(currentUser.avatarUrl) : "/file.svg"} alt="Avatar" className={styles.avatar} />
            <div className={styles.avatarOverlay}>{avatarLoading ? "Đang tải..." : "Đổi ảnh"}</div>
          </div>
          <input type="file" accept="image/*" ref={fileInputRef} className={styles.hiddenInput} onChange={handleAvatarChange} />
          {messages.avatar && <div className={`${styles.message} ${styles[messages.avatar.type]}`}>{messages.avatar.text}</div>}
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Họ và Tên</h2>
        <div className={styles.formGroup}>
          <label>Họ và tên</label>
          <input type="text" className={styles.input} value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nhập họ và tên" />
        </div>
        <button className={styles.button} onClick={handleUpdateName} disabled={nameLoading || !fullName.trim()}>
          {nameLoading ? "Đang lưu..." : "Lưu Thay Đổi"}
        </button>
        {messages.name && <div className={`${styles.message} ${styles[messages.name.type]}`}>{messages.name.text}</div>}
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Tiểu sử</h2>
        <div className={styles.formGroup}>
          <label>Tiểu sử</label>
          <textarea className={styles.textarea} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Chưa có tiểu sử" />
        </div>
        <button className={styles.button} onClick={handleUpdateBio} disabled={bioLoading}>
          {bioLoading ? "Đang lưu..." : "Lưu Thay Đổi"}
        </button>
        {messages.bio && <div className={`${styles.message} ${styles[messages.bio.type]}`}>{messages.bio.text}</div>}
      </div>
    </>
  );
}