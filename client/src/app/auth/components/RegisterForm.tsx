'use client';

import { useState } from 'react';
import { toast } from 'react-toastify';
import styles from '../auth.module.css';

interface RegisterFormProps {
  onSwitchToLogin: () => void;
}

const baseUrl = process.env.NEXT_PUBLIC_API_URL;

export default function RegisterForm({ onSwitchToLogin }: RegisterFormProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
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
        toast.success('Registration successful!');
        // Switch to login or redirect
        onSwitchToLogin();
      } else {
        const error = await response.json();
        toast.error(`Registration failed: ${error.message}`);
      }
    } catch (error) {
      console.error('Registration error:', error);
      toast.error('An error occurred during registration.');
    } finally {
      setLoading(false);
    }
  };

  return (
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
          minLength={6}
          className={`form-control ${styles.formControl}`}
          placeholder="Enter your password (min 6 characters)"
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
            Registering...
          </>
        ) : (
          <>
            <i className="bi bi-person-plus me-2"></i>Register
          </>
        )}
      </button>

    </form>
  );
}