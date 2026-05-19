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
  // States cho Form đăng ký
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { setCurrentUser } = useAuth();

  // State quản lý việc ẩn/hiện mật khẩu
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // States cho Form OTP
  const [showOtpForm, setShowOtpForm] = useState(false);
  const [otp, setOtp] = useState('');

  const handleGoogleSuccess = async (credentialResponse: any) => {
    try {
      setLoading(true);
      const res = await fetch(`${baseUrl}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: credentialResponse.credential
        })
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
      toast.error('Password must be at least 6 characters');
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${baseUrl}/users/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: "include",
        body: JSON.stringify({ fullName, email, password }),
      });

      if (response.ok) {
        toast.success('Đăng ký thành công! Vui lòng kiểm tra email để lấy mã OTP.');
        setShowOtpForm(true); // Chuyển sang màn hình nhập OTP
      } else {
        const error = await response.json();
        toast.error(`Registration failed: ${error.message || error.error}`);
      }
    } catch (error) {
      console.error('Registration error:', error);
      toast.error('An error occurred during registration.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (otp.length !== 6) {
      toast.error('Mã OTP phải bao gồm 6 chữ số');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${baseUrl}/auth/verify-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, otp }),
      });

      if (response.ok) {
        toast.success('Xác thực thành công! Bạn có thể đăng nhập ngay bây giờ.');
        onSwitchToLogin(); // Quay lại form đăng nhập
      } else {
        const error = await response.json();
        toast.error(`Xác thực thất bại: ${error.error || error.message}`);
      }
    } catch (error) {
      console.error('OTP Verification error:', error);
      toast.error('Có lỗi xảy ra trong quá trình xác thực.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {!showOtpForm ? (
        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label htmlFor="fullName" className={styles.formLabel}>
              <i className="bi bi-person me-2"></i>Full Name
            </label>
            <input
              type="text"
              id="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              className={`form-control ${styles.formControl}`}
              placeholder="Enter your full name"
            />
          </div>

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
              placeholder="Enter your email"
            />
          </div>

          {/* Trường Mật khẩu */}
          <div className={styles.formGroup}>
            <label htmlFor="password" className={styles.formLabel}>
              <i className="bi bi-lock me-2"></i>Password
            </label>
            <div className="position-relative">
              <input
                type={showPassword ? "text" : "password"}
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className={`form-control ${styles.formControl}`}
                placeholder="Enter your password (min 6 characters)"
                style={{ paddingRight: '40px' }}
              />
              <i
                className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`}
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  cursor: 'pointer',
                  color: '#6c757d'
                }}
              ></i>
            </div>
          </div>

          {/* Trường Xác nhận mật khẩu */}
          <div className={styles.formGroup}>
            <label htmlFor="confirmPassword" className={styles.formLabel}>
              <i className="bi bi-lock-fill me-2"></i>Confirm Password
            </label>
            <div className="position-relative">
              <input
                type={showConfirmPassword ? "text" : "password"}
                id="confirmPassword"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
                className={`form-control ${styles.formControl}`}
                placeholder="Confirm your password"
                style={{ paddingRight: '40px' }}
              />
              <i
                className={`bi ${showConfirmPassword ? 'bi-eye-slash' : 'bi-eye'}`}
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  cursor: 'pointer',
                  color: '#6c757d'
                }}
              ></i>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`btn ${styles.btnPrimary} w-100 mt-3`}
          >
            {loading ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Registering...
              </>
            ) : (
              <>
                <i className="bi bi-person-plus me-2"></i>Register
              </>
            )}
          </button>

          <div className="text-center my-3 text-muted">
            <span>OR</span>
          </div>

          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => toast.error("Google Sign up failed or was cancelled")}
            theme="outline"
            size="large"
            shape="rectangular"
            text="signup_with"
            width="100%"
          />
        </form>
      ) : (
        /* Form Xác thực OTP */
        <form onSubmit={handleVerifyOtp} className="text-center">
          <h4 className="mb-3 font-weight-bold">Xác thực Email</h4>
          <p className="text-muted mb-4">
            Mã OTP 6 số đã được gửi tới email <strong>{email}</strong>
          </p>

          <div className={styles.formGroup}>
            <input
              type="text"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
              required
              maxLength={6}
              className={`form-control ${styles.formControl} text-center fs-4 tracking-widest`}
              placeholder="------"
              style={{ letterSpacing: '0.5em', fontSize: '1.5rem' }}
            />
          </div>

          <button
            type="submit"
            disabled={loading || otp.length !== 6}
            className={`btn btn-success w-100 mt-3 py-2`}
          >
            {loading ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Đang xác thực...
              </>
            ) : (
              <>
                <i className="bi bi-check-circle me-2"></i>Xác thực mã OTP
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowOtpForm(false)}
            className="btn btn-link w-100 mt-2 text-decoration-none text-muted"
            disabled={loading}
          >
            Quay lại đăng ký
          </button>
        </form>
      )}
    </div>
  );
}