"use client";

import React, { useState } from "react";
import styles from "./settings.module.css";
import userService from "@/services/user.service";
import { User } from "@/types/database";

interface SecuritySectionProps {
  currentUser: User;
}

export default function SecuritySection({ currentUser }: SecuritySectionProps) {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showMessage = (type: "success" | "error", text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const passwordsMatch = newPassword === confirmPassword;
  const canSubmit = oldPassword && newPassword && confirmPassword && passwordsMatch;

  const handleUpdatePassword = async () => {
    if (!canSubmit) return;
    setPasswordLoading(true);
    try {
      const res = await userService.updatePassword(oldPassword, newPassword);
      if (res.success) {
        setOldPassword("");
        setNewPassword("");
        setConfirmPassword("");
        showMessage("success", "Đổi mật khẩu thành công!");
      }
    } catch (error: any) {
      showMessage("error", error.message || "Lỗi đổi mật khẩu");
    } finally {
      setPasswordLoading(false);
    }
  };

  if (!currentUser.hasPassword) {
    return (
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>Bảo mật</h2>
        <div className={styles.googleAccountNotice}>
          <div className={styles.googleIconWrapper}>
            <svg viewBox="0 0 48 48" width="24" height="24">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.54 28.59A14.5 14.5 0 0 1 9.5 24c0-1.59.28-3.14.76-4.59l-7.98-6.19A23.99 23.99 0 0 0 0 24c0 3.77.87 7.35 2.56 10.56l7.98-5.97z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 5.97C6.51 42.62 14.62 48 24 48z"/>
            </svg>
          </div>
          <p className={styles.googleNoticeText}>
            Xác thực bởi google
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.section}>
      <h2 className={styles.sectionTitle}>Đổi Mật Khẩu</h2>
      <div className={styles.formGroup}>
        <label>Mật khẩu cũ</label>
        <input type={showPasswords ? "text" : "password"} className={styles.input} value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} placeholder="Nhập mật khẩu cũ" />
      </div>
      <div className={styles.formGroup}>
        <label>Mật khẩu mới</label>
        <input type={showPasswords ? "text" : "password"} className={styles.input} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Nhập mật khẩu mới" />
      </div>
      <div className={styles.formGroup}>
        <label>Xác nhận mật khẩu mới</label>
        <input type={showPasswords ? "text" : "password"} className={`${styles.input} ${confirmPassword && !passwordsMatch ? styles.inputError : ""}`} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Nhập lại mật khẩu mới" />
        {confirmPassword && !passwordsMatch && <span className={styles.fieldError}>Mật khẩu xác nhận không khớp</span>}
      </div>
      <div className={styles.passwordOptions}>
        <label className={styles.checkboxLabel}>
          <input type="checkbox" checked={showPasswords} onChange={(e) => setShowPasswords(e.target.checked)} />
          Hiện mật khẩu
        </label>
      </div>
      <button className={styles.button} onClick={handleUpdatePassword} disabled={passwordLoading || !canSubmit}>
        {passwordLoading ? "Đang lưu..." : "Đổi Mật Khẩu"}
      </button>
      {message && <div className={`${styles.message} ${styles[message.type]}`}>{message.text}</div>}
    </div>
  );
}