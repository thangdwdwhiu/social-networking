'use client';

import { useState } from 'react';
import { toast } from 'react-toastify';
import styles from '../auth.module.css';
import authService from '@/services/auth.service';

interface ForgotPasswordFormProps {
  onBackToLogin: () => void;
}

export default function ForgotPasswordForm({ onBackToLogin }: ForgotPasswordFormProps) {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [step, setStep] = useState<1 | 2>(1); // Step 1: Nhập Email, Step 2: Nhập OTP & Pass mới
  const [loading, setLoading] = useState(false);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await authService.forgotPassword(email);
      toast.success('Mã xác nhận đã được gửi đến email của bạn!');
      setStep(2); // Chuyển sang bước 2
    } catch (error: any) {
      toast.error(`Lỗi: ${error.error || error.message || 'Không thể gửi email'}`);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('Mật khẩu mới phải có ít nhất 6 ký tự');
      return;
    }
    setLoading(true);
    try {
      await authService.resetPassword(email, otp, newPassword);
      toast.success('Đổi mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới.');
      onBackToLogin(); // Tự động quay về form Login
    } catch (error: any) {
      toast.error(`Lỗi: ${error.error || error.message || 'Xác thực thất bại'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h3 className="text-center mb-4">Khôi phục mật khẩu</h3>

      {step === 1 ? (
        <form onSubmit={handleRequestOtp}>
          <p className="text-muted text-center mb-4">
            Vui lòng nhập địa chỉ email của bạn. Chúng tôi sẽ gửi một mã OTP gồm 6 chữ số để giúp bạn đặt lại mật khẩu.
          </p>
          <div className={styles.formGroup}>
            <label htmlFor="email" className={styles.formLabel}>
              <i className="bi bi-envelope me-2"></i>Email của bạn
            </label>
            <input
              type="email" id="email"
              value={email} onChange={(e) => setEmail(e.target.value)}
              required
              className={`form-control ${styles.formControl}`}
              placeholder="Nhập email đã đăng ký..."
            />
          </div>
          <button type="submit" disabled={loading} className={`btn ${styles.btnPrimary} w-100 mt-3`}>
            {loading ? 'Đang gửi...' : 'Gửi mã xác nhận'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleResetPassword}>
          <div className="alert alert-success py-2 mb-3">
            <small>Mã OTP đã được gửi tới <strong>{email}</strong></small>
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="otp" className={styles.formLabel}>Nhập mã OTP 6 số</label>
            <input
              type="text" id="otp" maxLength={6}
              value={otp} onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
              required
              className={`form-control ${styles.formControl} text-center tracking-widest fs-5`}
              placeholder="------"
              style={{ letterSpacing: '0.3em' }}
            />
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="newPassword" className={styles.formLabel}>Mật khẩu mới</label>
            <div className="position-relative">
              <input
                type={showPassword ? "text" : "password"}
                id="newPassword" minLength={6}
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                required
                className={`form-control ${styles.formControl}`}
                placeholder="Nhập mật khẩu mới..."
              />
              <i
                className={`bi ${showPassword ? 'bi-eye-slash' : 'bi-eye'}`}
                onClick={() => setShowPassword(!showPassword)}
                style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: '#6c757d' }}
              ></i>
            </div>
          </div>

          <button type="submit" disabled={loading} className={`btn btn-success w-100 mt-3`}>
            {loading ? 'Đang xử lý...' : 'Xác nhận Đổi mật khẩu'}
          </button>
        </form>
      )}

      <div className="text-center mt-4">
        <button type="button" onClick={onBackToLogin} className="btn btn-link text-decoration-none text-muted" disabled={loading}>
          <i className="bi bi-arrow-left me-1"></i> Quay lại Đăng nhập
        </button>
      </div>
    </div>
  );
}