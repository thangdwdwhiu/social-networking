"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import authService from "@/services/auth.service";
import styles from "./settings.module.css";
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE, getExpiredCookieHeader } from "@/lib/authCookies";
import { User } from "@/types/database";

// Import các component con
import ProfileSection from "./ProfileSection";
import SecuritySection from "./SecuritySection";
import DeviceSection from "./DeviceSection";

export default function SettingsPage() {
  const router = useRouter();
  const { currentUser, setCurrentUser } = useAuth();

  if (!currentUser) {
    return <div className={styles.container}>Vui lòng đăng nhập...</div>;
  }

  // Sync state từ con ngược lên Context và LocalStorage
  const handleUpdateUser = (updatedUser: User) => {
    setCurrentUser(updatedUser);
    localStorage.setItem("user", JSON.stringify(updatedUser));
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

  return (
    <div className={styles.container}>
      <h1 className={styles.title}>Cài đặt</h1>

      <ProfileSection currentUser={currentUser} onUpdateUser={handleUpdateUser} />
      
      <SecuritySection />

      <div className={styles.section} style={{ borderBottom: "none" }}>
        <DeviceSection onLogoutAll={handleLogout} />
        <button className={styles.logoutButton} onClick={handleLogout}>
          Đăng Xuất
        </button>
      </div>
    </div>
  );
}