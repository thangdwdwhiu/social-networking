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
        <div className={styles.doraemonContainer}>
          <svg className={styles.doraemonSvg} viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg">
            {/* Thân */}
            <rect x="58" y="120" width="84" height="75" rx="22" fill="#0288d1"/>

            {/* Chân */}
            <ellipse cx="80" cy="195" rx="18" ry="8" fill="white" stroke="#ddd" strokeWidth="0.5"/>
            <ellipse cx="120" cy="195" rx="18" ry="8" fill="white" stroke="#ddd" strokeWidth="0.5"/>

            {/* Tay trái (vẫy) */}
            <g className={styles.doraemonWaveArm}>
              <path d="M62,140 Q38,128 32,100" fill="none" stroke="#0288d1" strokeWidth="13" strokeLinecap="round"/>
              <circle cx="32" cy="100" r="8" fill="white"/>
            </g>

            {/* Tay phải (để yên) */}
            <path d="M138,140 Q162,150 158,172" fill="none" stroke="#0288d1" strokeWidth="13" strokeLinecap="round"/>
            <circle cx="158" cy="172" r="8" fill="white"/>

            {/* Đầu */}
            <circle cx="100" cy="78" r="56" fill="#0288d1"/>

            {/* Mặt */}
            <ellipse cx="100" cy="88" rx="38" ry="42" fill="white"/>

            {/* Mắt */}
            <g className={styles.doraemonEyes}>
              <ellipse cx="78" cy="74" rx="8" ry="10" fill="white" stroke="#ccc" strokeWidth="0.5"/>
              <ellipse cx="122" cy="74" rx="8" ry="10" fill="white" stroke="#ccc" strokeWidth="0.5"/>
              <circle cx="80" cy="72" r="3" fill="#333"/>
              <circle cx="120" cy="72" r="3" fill="#333"/>
            </g>

            {/* Mũi */}
            <ellipse cx="100" cy="66" rx="5.5" ry="4" fill="#e53935"/>
            <ellipse cx="98" cy="65" rx="2" ry="1.2" fill="white" opacity="0.6"/>

            {/* Miệng */}
            <path d="M88,90 Q100,108 112,90" fill="none" stroke="#333" strokeWidth="2" strokeLinecap="round"/>

            {/* Râu trái */}
            <line x1="74" y1="78" x2="48" y2="73" stroke="#555" strokeWidth="1.2" strokeLinecap="round"/>
            <line x1="72" y1="85" x2="44" y2="86" stroke="#555" strokeWidth="1.2" strokeLinecap="round"/>
            <line x1="74" y1="92" x2="48" y2="98" stroke="#555" strokeWidth="1.2" strokeLinecap="round"/>

            {/* Râu phải */}
            <line x1="126" y1="78" x2="152" y2="73" stroke="#555" strokeWidth="1.2" strokeLinecap="round"/>
            <line x1="128" y1="85" x2="156" y2="86" stroke="#555" strokeWidth="1.2" strokeLinecap="round"/>
            <line x1="126" y1="92" x2="152" y2="98" stroke="#555" strokeWidth="1.2" strokeLinecap="round"/>

            {/* Vòng cổ */}
            <path d="M58,126 Q100,139 142,126" fill="none" stroke="#e53935" strokeWidth="5"/>
            <rect x="95" y="127" width="10" height="7" rx="2" fill="#e53935"/>

            {/* Chuông */}
            <circle cx="100" cy="141" r="7.5" fill="#fdd835" stroke="#f9a825" strokeWidth="1"/>
            <line x1="100" y1="143" x2="100" y2="147" stroke="#f9a825" strokeWidth="1"/>
            <circle cx="100" cy="146.5" r="1.2" fill="#f9a825"/>
          </svg>
        </div>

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