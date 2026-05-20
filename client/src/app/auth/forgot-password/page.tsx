// Đường dẫn file: client/src/app/auth/forgot-password/page.tsx
import ForgotPasswordForm from '../components/ForgotPasswordForm';
import styles from '../auth.module.css';

export default function ForgotPasswordPage() {
  return (
    <div className={styles.authContainer}>
      <div className={styles.authCard}>
        <div className="text-center mb-4">
          <h2 className={styles.authTitle}>Mạng xã hội Mini</h2>
          <p className={styles.authSubtitle}>Bảo mật tài khoản của bạn</p>
        </div>

        {/* Render Form quên mật khẩu */}
        <ForgotPasswordForm />

      </div>
    </div>
  );
}