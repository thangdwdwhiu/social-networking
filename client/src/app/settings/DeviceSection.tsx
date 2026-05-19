"use client";

import React, { useState } from "react";
import styles from "./settings.module.css";
import authService, { Session } from "@/services/auth.service";
import { formatDateToVietnam } from "@/util/formatDate";

interface DeviceSectionProps {
  onLogoutAll: () => void;
}

export default function DeviceSection({ onLogoutAll }: DeviceSectionProps) {
  const [isDeviceModalOpen, setIsDeviceModalOpen] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [confirmLogoutSessionId, setConfirmLogoutSessionId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const fetchSessions = async () => {
    setSessionLoading(true);
    try {
      const data = await authService.getSessions();
      setSessions(data);
    } catch (error: any) {
      showMessage("error", error.message || "Lỗi lấy danh sách thiết bị");
    } finally {
      setSessionLoading(false);
    }
  };

  const openDeviceModal = () => {
    setIsDeviceModalOpen(true);
    fetchSessions();
  };

  const handleRevokeSession = async () => {
    if (confirmLogoutSessionId === null) return;
    try {
      const res = await authService.revokeSession(confirmLogoutSessionId);
      if (res.success) {
        setSessions(prev => prev.filter(s => s.id !== confirmLogoutSessionId));
        showMessage("success", "Đã đăng xuất thiết bị thành công!");
      }
    } catch (error: any) {
      showMessage("error", error.message || "Lỗi đăng xuất thiết bị");
    } finally {
      setConfirmLogoutSessionId(null);
    }
  };

  const handleLogoutAllSessions = async () => {
    try {
      const res = await authService.logoutAllSessions();
      if (res.success) onLogoutAll();
    } catch (error: any) {
      showMessage("error", error.message || "Lỗi đăng xuất tất cả thiết bị");
    }
  };

  return (
    <>
      <button className={styles.manageDevicesBtn} onClick={openDeviceModal}>
        Quản lý thiết bị
      </button>

      {isDeviceModalOpen && (
        <div className={styles.modalOverlay}>
          <div className={styles.modalContent}>
            <h2 className={styles.modalTitle}>Quản lý thiết bị</h2>
            {message && <div className={`${styles.message} ${styles[message.type]} mb-3`}>{message.text}</div>}
            
            {sessionLoading ? (
              <p>Đang tải danh sách thiết bị...</p>
            ) : (
              <div className={styles.deviceList}>
                {sessions.map(session => (
                  <div key={session.id} className={styles.deviceItem}>
                    <div className={styles.deviceInfo}>
                      <span className={styles.deviceName}>
                        {session.deviceInfo || "Không xác định"}
                        {session.isCurrentDevice && <span className={styles.currentDeviceBadge}>(Thiết bị hiện tại)</span>}
                      </span>
                      <span className={styles.deviceMeta}>IP: {session.ipAddress || "N/A"}</span>
                      <span className={styles.deviceMeta}>Hoạt động: {formatDateToVietnam(session.lastActiveAt)}</span>
                    </div>
                    {!session.isCurrentDevice && (
                      <button className={styles.logoutDeviceBtn} onClick={() => setConfirmLogoutSessionId(session.id)}>Đăng xuất</button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className={styles.modalActions}>
              <button className={styles.closeModalBtn} onClick={() => setIsDeviceModalOpen(false)}>Đóng</button>
              <button className={styles.logoutAllBtn} onClick={handleLogoutAllSessions}>Đăng xuất tất cả</button>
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
              <button className={styles.button} onClick={handleRevokeSession}>Xác nhận</button>
              <button className={styles.closeModalBtn} onClick={() => setConfirmLogoutSessionId(null)}>Hủy</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}