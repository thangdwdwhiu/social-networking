"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import userService from "@/services/user.service";
import authService, { Session } from "@/services/auth.service";
import getImageUrl from "@/util/getImageUrl";
import styles from "./settings.module.css";
import { formatDateToVietnam } from "@/util/formatDate";
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE, getExpiredCookieHeader } from "@/lib/authCookies";

export default function SettingsPage() {
  const router = useRouter();
  const { currentUser, setCurrentUser } = useAuth();

  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [avatarLoading, setAvatarLoading] = useState(false);
  const [nameLoading, setNameLoading] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [messages, setMessages] = useState<{ [key: string]: { type: "success" | "error"; text: string } }>({});

  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [confirmLogoutSessionId, setConfirmLogoutSessionId] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (currentUser) {
      setFullName(currentUser.fullName || "");
      setBio(currentUser.bio || "");
    }
  }, [currentUser]);

  if (!currentUser) {
    return <div className={styles.container}>Vui lòng đăng nhập...</div>;
  }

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

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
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
        const updatedUser = { ...currentUser, avatarUrl: res.avatarUrl };
        setCurrentUser(updatedUser);
        localStorage.setItem("user", JSON.stringify(updatedUser));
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
        const updatedUser = { ...currentUser, fullName: res.fullName };
        setCurrentUser(updatedUser);
        localStorage.setItem("user", JSON.stringify(updatedUser));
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
        const updatedUser = { ...currentUser, bio: res.bio };
        setCurrentUser(updatedUser);
        localStorage.setItem("user", JSON.stringify(updatedUser));
        showMessage("bio", "success", "Cập nhật tiểu sử thành công!");
      }
    } catch (error: any) {
      showMessage("bio", "error", error.message || "Lỗi cập nhật tiểu sử");
    } finally {
      setBioLoading(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (!oldPassword || !newPassword) return;
    setPasswordLoading(true);
    try {
      const res = await userService.updatePassword(oldPassword, newPassword);
      if (res.success) {
        setOldPassword("");
        setNewPassword("");
        showMessage("password", "success", "Đổi mật khẩu thành công!");
      }
    } catch (error: any) {
      showMessage("password", "error", error.message || "Lỗi đổi mật khẩu");
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch (error) {
      console.error(error);
    } finally {
      document.cookie = getExpiredCookieHeader(CLIENT_AUTH_COOKIE);
      document.cookie = getExpiredCookieHeader(LEGACY_AUTH_COOKIE);
      localStorage.removeItem("user");
      localStorage.removeItem("token");
      setCurrentUser(null);
      router.push("/auth");
    }
  };

  const fetchSessions = async () => {
    setSessionLoading(true);
    try {
      const data = await authService.getSessions();
      setSessions(data);
    } catch (error: any) {
      showMessage("devices", "error", error.message || "Lỗi lấy danh sách thiết bị");
    } finally {
      setSessionLoading(false);
    }
  };

  const openDeviceModal = () => {
    setIsDeviceModalOpen(true);
    fetchSessions();
  };

  const closeDeviceModal = () => {
    setIsDeviceModalOpen(false);
    setSessions([]);
  };

  const handleRevokeSession = async () => {
    if (confirmLogoutSessionId === null) return;
    try {
      const res = await authService.revokeSession(confirmLogoutSessionId);
      if (res.success) {
        setSessions(prev => prev.filter(s => s.id !== confirmLogoutSessionId));
        showMessage("devices", "success", "Đã đăng xuất thiết bị thành công!");
      }
    } catch (error: any) {
      showMessage("devices", "error", error.message || "Lỗi đăng xuất thiết bị");
    } finally {
      setConfirmLogoutSessionId(null);
    }
  };

  const handleLogoutAllSessions = async () => {
    try {
      const res = await authService.logoutAllSessions();
      if (res.success) {
        closeDeviceModal();
        handleLogout();
      }
    } catch (error: any) {
      showMessage("devices", "error", error.message || "Lỗi đăng xuất tất cả thiết bị");
    }
  };

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Cài đặt</h1>

      {/* Avatar Section */}
      <div className={styles.section}>
        <div className={styles.avatarContainer}>
          <div className={styles.avatarWrapper} onClick={handleAvatarClick}>
            <img
              src={currentUser.avatarUrl ? getImageUrl(currentUser.avatarUrl) : "/file.svg"}
              alt="Avatar"
              className={styles.avatar}
            />
            <div className={styles.avatarOverlay}>
              {avatarLoading ? "Đang tải..." : "Đổi ảnh"}
            </div>
          </div>
          <input
            type="file"
            accept="image/*"
            ref={fileInputRef}
            className={styles.hiddenInput}
            onChange={handleAvatarChange}
          />
          {messages.avatar && (
            <div className={`${styles.message} ${styles[messages.avatar.type]}`}>
              {messages.avatar.text}
            </div>
          )}
        </div>
      </div>

      {/* Name Section */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Họ và Tên</h2>
        <div className={styles.formGroup}>
          <input
            type="text"
            className={styles.input}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nhập họ và tên"
          />
        </div>
        <button
          className={styles.button}
          onClick={handleUpdateName}
          disabled={nameLoading || !fullName.trim()}
        >
          {nameLoading ? "Đang lưu..." : "Lưu Thay Đổi"}
        </button>
        {messages.name && (
          <div className={`${styles.message} ${styles[messages.name.type]}`}>
            {messages.name.text}
          </div>
        )}
      </div>

      {/* Bio Section */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Tiểu sử</h2>
        <div className={styles.formGroup}>
          <textarea
            className={styles.textarea}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Chưa có tiểu sử"
          />
        </div>
        <button
          className={styles.button}
          onClick={handleUpdateBio}
          disabled={bioLoading}
        >
          {bioLoading ? "Đang lưu..." : "Lưu Thay Đổi"}
        </button>
        {messages.bio && (
          <div className={`${styles.message} ${styles[messages.bio.type]}`}>
            {messages.bio.text}
          </div>
        )}
      </div>

      {/* Password Section */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Đổi Mật Khẩu</h2>
        <div className={styles.formGroup}>
          <input
            type="password"
            className={styles.input}
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            placeholder="Mật khẩu cũ"
          />
        </div>
        <div className={styles.formGroup}>
          <input
            type="password"
            className={styles.input}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Mật khẩu mới"
          />
        </div>
        <button
          className={styles.button}
          onClick={handleUpdatePassword}
          disabled={passwordLoading || !oldPassword || !newPassword}
        >
          {passwordLoading ? "Đang lưu..." : "Đổi Mật Khẩu"}
        </button>
        {messages.password && (
          <div className={`${styles.message} ${styles[messages.password.type]}`}>
            {messages.password.text}
          </div>
        )}
      </div>

      {/* Devices & Logout Section */}
      <div className={styles.section} style={{ borderBottom: "none" }}>
        <button className={styles.manageDevicesBtn} onClick={openDeviceModal}>
          Quản lý thiết bị
        </button>
        <button className={styles.logoutButton} onClick={handleLogout}>
          Đăng Xuất
        </button>
      </div>

      {/* Device Management Modal */}
      {isDeviceModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <h2 className={styles.modalTitle}>Quản lý thiết bị</h2>
            
            {messages.devices && (
              <div className={`${styles.message} ${styles[messages.devices.type]} mb-3`}>
                {messages.devices.text}
              </div>
            )}

            {sessionLoading ? (
              <p>Đang tải danh sách thiết bị...</p>
            ) : (
              <div className={styles.deviceList}>
                {sessions.map(session => (
                  <div key={session.id} className={styles.deviceItem}>
                    <div className={styles.deviceInfo}>
                      <span className={styles.deviceName}>
                        {session.deviceInfo || "Không xác định"}
                        {session.isCurrentDevice && (
                          <span className={styles.currentDeviceBadge}>(Thiết bị hiện tại)</span>
                        )}
                      </span>
                      <span className={styles.deviceMeta}>
                        IP: {session.ipAddress || "N/A"}
                      </span>
                      <span className={styles.deviceMeta}>
                        Hoạt động: {formatDateToVietnam(session.lastActiveAt)}
                      </span>
                    </div>
                    {!session.isCurrentDevice && (
                      <button 
                        className={styles.logoutDeviceBtn}
                        onClick={() => setConfirmLogoutSessionId(session.id)}
                      >
                        Đăng xuất
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className={styles.modalActions}>
              <button className={styles.closeModalBtn} onClick={closeDeviceModal}>
                Đóng
              </button>
              <button className={styles.logoutAllBtn} onClick={handleLogoutAllSessions}>
                Đăng xuất tất cả
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Logout Dialog */}
      {confirmLogoutSessionId !== null && (
        <div className={styles.confirmDialogOverlay}>
          <div className={styles.confirmDialog}>
            <p>Bạn có chắc chắn muốn đăng xuất khỏi thiết bị này không?</p>
            <div className={styles.confirmActions}>
              <button className={styles.button} onClick={handleRevokeSession}>
                Xác nhận
              </button>
              <button 
                className={styles.closeModalBtn} 
                onClick={() => setConfirmLogoutSessionId(null)}
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
