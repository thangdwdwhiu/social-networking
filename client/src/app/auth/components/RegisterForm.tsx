'use client';

import { useState } from 'react';
import { toast } from 'react-toastify';
import styles from '../auth.module.css';
import { useAuth } from '@/context/AuthContext';
import { getClientAuthCookieHeader } from '@/lib/authCookies';
import { GoogleLogin } from '@react-oauth/google';

interface RegisterFormProps {
  onSwitchToLogin: () => void;
}

const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1';

export default function RegisterForm({ onSwitchToLogin }: RegisterFormProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { setCurrentUser } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleGoogleSuccess = async (credentialResponse: any) => {
    try {
      setLoading(true);
      const res = await fetch(`${baseUrl}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: credentialResponse.credential })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Google Login failed");

      localStorage.setItem("user", JSON.stringify(data.user));
      document.cookie = getClientAuthCookieHeader();
      setCurrentUser(data.user);
      window.location.href = "/";
    } catch (error) {
      console.error('Google login error:', error);
      if (error instanceof Error) toast.error(error.message);
      else toast.error("Google Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < 6) {
      toast.error('Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${baseUrl}/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: "include",
        body: JSON.stringify({ fullName, email, password }),
      });

      if (response.ok) {
        toast.success('Đăng ký thành công!');
        onSwitchToLogin(); // Chuyển thẳng về form đăng nhập
      } else {
        const error = await response.json();
        toast.error(`Đăng ký thất bại: ${error.message || error.error}`);
      }
    } catch (error) {
      console.error('Registration error:', error);
      toast.error('Có lỗi xảy ra khi đăng ký.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className={styles.formGroup}>
        <label htmlFor="fullName" className={styles.formLabel}><i className="bi bi-person me-2"></i>Họ và tên</label>
        <input type="text" id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} required className={`form-control ${styles.formControl}`} placeholder="Nhập họ và tên..." />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="email" className={styles.formLabel}><i className="bi bi-envelope me-2"></i>Email</label>
        <input type="email" id="email" value={email} onChange={(e) => setEmail(e.target.value)} required className={`form-control ${styles.formControl}`} placeholder="Nhập email..." />
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="password" className={styles.formLabel}><i className="bi bi-lock me-2"></i>Mật khẩu</label>
        <div className="position-relative">
          <input type={showPassword ? "text" : "password"} id="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} className={`form-control ${styles.formControl}`} placeholder="Tối thiểu 6 ký tự..." style={{ paddingRight: '40px' }} />
          <i className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`} onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: '#6c757d' }}></i>
        </div>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor="confirmPassword" className={styles.formLabel}><i className="bi bi-lock-fill me-2"></i>Xác nhận mật khẩu</label>
        <div className="position-relative">
          <input type={showConfirmPassword ? "text" : "password"} id="confirmPassword" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={6} className={`form-control ${styles.formControl}`} placeholder="Nhập lại mật khẩu..." style={{ paddingRight: '40px' }} />
          <i className={`bi ${showConfirmPassword ? 'bi-eye-slash' : 'bi-eye'}`} onClick={() => setShowConfirmPassword(!showConfirmPassword)} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: '#6c757d' }}></i>
        </div>
      </div>

      <button type="submit" disabled={loading} className={`btn ${styles.btnPrimary} w-100 mt-3`}>
        {loading ? <><span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Đang xử lý...</> : <><i className="bi bi-person-plus me-2"></i>Đăng ký</>}
      </button>

      <div className="text-center my-3 text-muted"><span>HOẶC</span></div>

      <GoogleLogin onSuccess={handleGoogleSuccess} onError={() => toast.error("Đăng nhập Google thất bại")} theme="outline" size="large" shape="rectangular" text="signup_with" width="100%" />
    </form>
  );
}