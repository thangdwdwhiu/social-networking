"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import authService from "@/services/auth.service";
import styles from "./settings.module.css";
import { CLIENT_AUTH_COOKIE, LEGACY_AUTH_COOKIE, getExpiredCookieHeader } from "@/lib/authCookies";
import { User } from "@/types/database";

// Import các component con
import ProfileSection from "./ProfileSection";
import PrivacySection from "./PrivacySection";
import SecuritySection from "./SecuritySection";
import DeviceSection from "./DeviceSection";

type SettingsTab = "profile" | "privacy" | "security" | "device";

const TABS: { key: SettingsTab; label: string; icon: string }[] = [
  { key: "profile", label: "Hồ sơ", icon: "bi-person-fill" },
  { key: "privacy", label: "Quyền riêng tư", icon: "bi-shield-lock-fill" },
  { key: "security", label: "Bảo mật", icon: "bi-lock-fill" },
  { key: "device", label: "Thiết bị", icon: "bi-display" },
];

export default function SettingsPage() {
  const router = useRouter();
  const { currentUser, setCurrentUser } = useAuth();
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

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
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Cài đặt</h1>
          <p className={styles.subtitle}>Quản lý hồ sơ, quyền riêng tư và bảo mật tài khoản của bạn</p>
        </div>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Mục cài đặt">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.key}
            className={`${styles.tab} ${activeTab === tab.key ? styles.tabActive : ""}`}
            onClick={() => setActiveTab(tab.key)}
          >
            <i className={`bi ${tab.icon}`}></i>
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "profile" && (
        <>
          <ProfileSection currentUser={currentUser} onUpdateUser={handleUpdateUser} />
        </>
      )}

      {activeTab === "privacy" && <PrivacySection />}

      {activeTab === "security" && <SecuritySection currentUser={currentUser} />}

      {activeTab === "device" && (
        <div className={styles.section}>
          <h2 className={styles.sectionTitle}>Thiết bị & đăng nhập</h2>
          <DeviceSection onLogoutAll={handleLogout} />
          <button className={styles.logoutButton} onClick={handleLogout}>
            Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
}
