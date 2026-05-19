'use client';

import { useState } from 'react';
import LoginForm from './components/LoginForm';
import RegisterForm from './components/RegisterForm';
import styles from './auth.module.css';

export default function AuthPage() {
  const [isLogin, setIsLogin] = useState(true);

  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <h1 className={styles.authTitle}>
          <i className="bi bi-person-circle me-2"></i>
          Xin Chào
        </h1>
        <div className={styles.tabContainer}>
          <ul className={`nav nav-tabs ${styles.navTabs}`}>
            <li className="nav-item">
              <button
                className={`nav-link ${isLogin ? 'active' : ''} ${styles.navLink}`}
                onClick={() => setIsLogin(true)}
              >
                <i className="bi bi-box-arrow-in-right me-1"></i>Login
              </button>
            </li>
            <li className="nav-item">
              <button
                className={`nav-link ${!isLogin ? 'active' : ''} ${styles.navLink}`}
                onClick={() => setIsLogin(false)}
              >
                <i className="bi bi-person-plus me-1"></i>Register
              </button>
            </li>
          </ul>
        </div>
        {isLogin ? (
          <LoginForm onSwitchToRegister={() => setIsLogin(false)} />
        ) : (
          <RegisterForm onSwitchToLogin={() => setIsLogin(true)} />
        )}
      </div>
    </div>
  );
}