"use client";

import { useState } from "react";
import { toast } from "react-toastify";
import { useRouter } from "next/navigation";
import Link from "next/link";
import authService from "@/services/auth.service";
import styles from "../auth.module.css";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await authService.forgotPassword(email);
      setSent(true);
      toast.success("Vui lòng kiểm tra email của bạn");
    } catch (error) {
      if (error instanceof Error) toast.error(error.message);
      else toast.error("Có lỗi xảy ra");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard} style={{ textAlign: "center" }}>
        <h1 className={styles.authTitle}>
          <i className="bi bi-key me-2"></i>Quên mật khẩu
        </h1>

        {sent ? (
          <div>
            <div style={{ fontSize: 48, color: "#0288d1", marginBottom: 16 }}>
              <i className="bi bi-envelope-check"></i>
            </div>
            <p style={{ color: "#555", lineHeight: 1.6, marginBottom: 8 }}>
              Email đã được gửi!
            </p>
            <p style={{ color: "#888", fontSize: 14, lineHeight: 1.5, marginBottom: 24 }}>
              Email đặt lại mật khẩu đã được gửi đến <strong>{email}</strong>.
              <br />
              Vui lòng kiểm tra hộp thư đến (và thư mục Spam).
            </p>
            <button
              className={`btn ${styles.btnPrimary}`}
              onClick={() => router.push("/auth")}
            >
              <i className="bi bi-arrow-left me-2"></i>Quay lại đăng nhập
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <p style={{ color: "#666", marginBottom: 20, textAlign: "left" }}>
              Nhập email đã đăng ký tài khoản. Chúng tôi sẽ gửi link đặt lại mật khẩu cho bạn.
            </p>

            <div className={styles.formGroup}>
              <label htmlFor="email" className={styles.formLabel}>
                <i className="bi bi-envelope me-2"></i>Email
              </label>
              <input
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={`form-control ${styles.formControl}`}
                placeholder="Nhập email của bạn"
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
                  Đang gửi...
                </>
              ) : (
                <>
                  <i className="bi bi-send me-2"></i>Gửi yêu cầu
                </>
              )}
            </button>

            <div className={styles.switchText}>
              <Link href="/auth" className={styles.switchLink}>
                <i className="bi bi-arrow-left me-1"></i>Quay lại đăng nhập
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
