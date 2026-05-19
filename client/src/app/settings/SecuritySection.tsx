"use client";

import React, { useState } from "react";
import styles from "./settings.module.css";
import userService from "@/services/user.service";

export default function SecuritySection() {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleUpdatePassword = async () => {
    if (!oldPassword || !newPassword) return;
    setPasswordLoading(true);
    try {
      const res = await userService.updatePassword(oldPassword, newPassword);
      if (res.success) {
        setOldPassword("");
        setNewPassword("");
        showMessage("success", "Đổi mật khẩu thành công!");
      }
    } catch (error: any) {
      showMessage("error", error.message || "Lỗi đổi mật khẩu");
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className={styles.section}>
      <h2 className={styles.sectionTitle}>Đổi Mật Khẩu</h2>
      <div className={styles.formGroup}>
        <input type="password" className={styles.input} value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} placeholder="Mật khẩu cũ" />
      </div>
      <div className={styles.formGroup}>
        <input type="password" className={styles.input} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Mật khẩu mới" />
      </div>
      <button className={styles.button} onClick={handleUpdatePassword} disabled={passwordLoading || !oldPassword || !newPassword}>
        {passwordLoading ? "Đang lưu..." : "Đổi Mật Khẩu"}
      </button>
      {message && <div className={`${styles.message} ${styles[message.type]}`}>{message.text}</div>}
    </div>
  );
}