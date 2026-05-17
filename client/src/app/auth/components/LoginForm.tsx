'use client';

import { useState } from 'react';
import { toast } from 'react-toastify';
import styles from '../auth.module.css';
import authService from '@/services/auth.service';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

interface LoginFormProps {
  onSwitchToRegister: () => void;
}
const baseUrl = process.env.NEXT_PUBLIC_API_URL;
export default function LoginForm({ onSwitchToRegister }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useRouter();
  const { setCurrentUser } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const data: any = await authService.login({email, password})
      localStorage.setItem("user", JSON.stringify(data.user));
      // Set a dummy cookie for Next.js middleware to allow access
      document.cookie = "token=true; path=/; max-age=604800"; // 7 days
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
        <input
          type="password"
          id="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className={`form-control ${styles.formControl}`}
          placeholder="Enter your password"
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
            Logging in...
          </>
        ) : (
          <>
            <i className="bi bi-box-arrow-in-right me-2"></i>Login
          </>
        )}
      </button>

    </form>
  );
}