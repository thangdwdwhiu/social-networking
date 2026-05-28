"use client";

import { useState, Suspense } from "react";
import { toast } from "react-toastify";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import authService from "@/services/auth.service";
import styles from "../auth.module.css";

function ResetPasswordForm() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword.length < 6) {
      toast.error("Mật khẩu phải có ít nhất 6 ký tự");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Mật khẩu xác nhận không khớp");
      return;
    }

    if (!token) {
      toast.error("Link không hợp lệ");
      return;
    }

    setLoading(true);
    try {
      await authService.resetPassword(token, newPassword);
      setDone(true);
      toast.success("Mật khẩu đã được đặt lại thành công");
    } catch (error) {
      if (error instanceof Error) toast.error(error.message);
      else toast.error("Có lỗi xảy ra");
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div>
        <div style={{ fontSize: 48, color: "#e53935", marginBottom: 16 }}>
          <i className="bi bi-exclamation-triangle"></i>
        </div>
        <p style={{ color: "#555", marginBottom: 24 }}>Link đặt lại mật khẩu không hợp lệ hoặc đã bị thiếu thông tin.</p>
        <button className={`btn ${styles.btnPrimary}`} onClick={() => router.push("/auth")}>
          <i className="bi bi-arrow-left me-2"></i>Quay lại đăng nhập
        </button>
      </div>
    );
  }

  if (done) {
    return (
      <div>
        <div style={{ fontSize: 48, color: "#43a047", marginBottom: 16 }}>
          <i className="bi bi-check-circle"></i>
        </div>
        <p style={{ color: "#555", marginBottom: 8, fontWeight: 600 }}>Mật khẩu đã được đặt lại!</p>
        <p style={{ color: "#888", fontSize: 14, marginBottom: 24 }}>Bạn có thể đăng nhập bằng mật khẩu mới.</p>
        <button className={`btn ${styles.btnPrimary}`} onClick={() => router.push("/auth")}>
          <i className="bi bi-box-arrow-in-right me-2"></i>Đăng nhập
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <p style={{ color: "#666", marginBottom: 20, textAlign: "left" }}>
        Nhập mật khẩu mới cho tài khoản của bạn.
      </p>

      <div className={styles.formGroup}>
        <label htmlFor="newPassword" className={styles.formLabel}>
          <i className="bi bi-lock me-2"></i>Mật khẩu mới
        </label>
        <div className="position-relative">
          <input
            type={showPassword ? "text" : "password"}
            id="newPassword"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={6}
            className={`form-control ${styles.formControl}`}
            placeholder="Ít nhất 6 ký tự"
            style={{ paddingRight: "40px" }}
          />
          <i
            className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"}`}
            onClick={() => setShowPassword(!showPassword)}
            style={{
              position: "absolute",
              right: "12px",
              top: "50%",
              transform: "translateY(-50%)",
              cursor: "pointer",
              color: "#6c757d",
            }}
          />
        </div>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="confirmPassword" className={styles.formLabel}>
          <i className="bi bi-lock-fill me-2"></i>Xác nhận mật khẩu
        </label>
        <input
          type={showPassword ? "text" : "password"}
          id="confirmPassword"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
          minLength={6}
          className={`form-control ${styles.formControl}`}
          placeholder="Nhập lại mật khẩu mới"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className={`btn ${styles.btnPrimary}`}
      >
        {loading ? (
          <>
            <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
            Đang đặt lại...
          </>
        ) : (
          <>
            <i className="bi bi-check-lg me-2"></i>Đặt lại mật khẩu
          </>
        )}
      </button>

      <div className={styles.switchText}>
        <Link href="/auth" className={styles.switchLink}>
          <i className="bi bi-arrow-left me-1"></i>Quay lại đăng nhập
        </Link>
      </div>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard} style={{ textAlign: "center" }}>
        <h1 className={styles.authTitle}>
          <i className="bi bi-key me-2"></i>Đặt lại mật khẩu
        </h1>
        <Suspense fallback={<div className="spinner-border text-secondary" role="status" />}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
