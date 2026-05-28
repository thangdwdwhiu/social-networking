'use client';

import { useState } from 'react';
import { toast } from 'react-toastify';
import styles from '../auth.module.css';
import authService from '@/services/auth.service';
import { useAuth } from '@/context/AuthContext';
import { getClientAuthCookieHeader } from '@/lib/authCookies';
import Link from 'next/link';
import { GoogleLogin } from '@react-oauth/google';

interface LoginFormProps {
  onSwitchToRegister: () => void;
}

export default function LoginForm({ onSwitchToRegister }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { setCurrentUser } = useAuth();

  const handleGoogleSuccess = async (credentialResponse: any) => {
    try {
      setLoading(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api/v1'}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: credentialResponse.credential
        }),
        credentials: "include"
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
    setLoading(true);

    try {
      const data = await authService.login({ email, password });
      localStorage.setItem("user", JSON.stringify(data.user));
      document.cookie = getClientAuthCookieHeader();
      setCurrentUser(data.user);
      window.location.href = "/";

    } catch (error) {
      console.error('Login error:', error);

      if (error instanceof Error) {
        toast.error(error.message);
      } else {
        toast.error("Login failed");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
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
            className={`form-control ${styles.formControl}`}
            placeholder="Enter your password"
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
        <div className="text-end mb-3">
          <Link
            href="/auth/forgot-password"
            style={{
              color: "#6c757d",
              fontSize: "0.875rem",
              textDecoration: "none",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
            onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
          >
            <i className="bi bi-question-circle me-1"></i>Quên mật khẩu?
          </Link>
        </div>
      </div>
      
      <button
        type="submit"
        disabled={loading}
        className={`btn ${styles.btnPrimary} w-100`}
      >
        {loading ? (
          <>
            <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
            Logging in...
          </>
        ) : (
          <>
            <i className="bi bi-box-arrow-in-right me-2"></i>Login
          </>
        )}
      </button>
      
      <div className="text-center my-3 text-muted">
        <span>OR</span>
      </div>

      <GoogleLogin
        onSuccess={handleGoogleSuccess}
        onError={() => toast.error("Google Login failed or was cancelled")}
        theme="outline"
        size="large"
        shape="rectangular"
        text="signin_with"
        width="100%"
      />

    </form>
  );
}