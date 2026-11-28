import React, { useState, useEffect } from 'react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  ArrowLeft,
  CheckCircle2,
  Calendar,
  Heart,
  Loader2,
  AlertCircle,
  KeyRound,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { forgotPassword, verifyOtp, resendOtp, resetPassword } from '../../services/authApi';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
  onNavigateHome: () => void;
  onNavigateItinerary?: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  onNavigateHome,
  onNavigateItinerary
}) => {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot-password'>(initialMode);

  // Form Fields for Login / Register
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot Password Multi-step State
  const [forgotStep, setForgotStep] = useState<'email' | 'otp' | 'new-password'>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [otpCountdown, setOtpCountdown] = useState<number>(300); // 5 minutes
  const [resendCooldown, setResendCooldown] = useState<number>(60); // 60 seconds
  const [isResending, setIsResending] = useState(false);

  // Loading, Errors & Success Alerts
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  // Errors state
  const [errors, setErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    otp?: string;
  }>({});

  // Countdown timer effect for OTP expiration & resend cooldown
  useEffect(() => {
    if (mode !== 'forgot-password' || forgotStep !== 'otp') return;
    const timer = setInterval(() => {
      setOtpCountdown((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, forgotStep]);

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Switch between Login, Register, and Forgot Password
  const handleSwitchMode = (newMode: 'login' | 'register' | 'forgot-password') => {
    setMode(newMode);
    setErrors({});
    setServerError(null);
    setInfoNotice(null);
    if (newMode === 'forgot-password') {
      setForgotStep('email');
      setForgotEmail(email.trim());
      setSuccessBanner(null);
    }
  };

  // Validation Logic for Login / Register
  const validateAuthForm = (): boolean => {
    const newErrors: typeof errors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // Email validation
    if (!email.trim()) {
      newErrors.email = 'Vui lòng nhập địa chỉ email.';
    } else if (!emailRegex.test(email.trim())) {
      newErrors.email = 'Địa chỉ email không hợp lệ (VD: name@example.com).';
    }

    // Password validation (min 8 chars)
    if (!password) {
      newErrors.password = 'Vui lòng nhập mật khẩu.';
    } else if (password.length < 8) {
      newErrors.password = 'Mật khẩu phải có tối thiểu 8 ký tự.';
    }

    // Register-specific validation
    if (mode === 'register') {
      if (!displayName.trim()) {
        newErrors.displayName = 'Vui lòng nhập tên hiển thị của bạn.';
      } else if (displayName.trim().length < 2) {
        newErrors.displayName = 'Tên hiển thị phải có ít nhất 2 ký tự.';
      }

      if (!confirmPassword) {
        newErrors.confirmPassword = 'Vui lòng xác nhận lại mật khẩu.';
      } else if (confirmPassword !== password) {
        newErrors.confirmPassword = 'Mật khẩu xác nhận không trùng khớp.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Submit Handler for Login & Register
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setSuccessBanner(null);

    if (!validateAuthForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const hasPendingSave = sessionStorage.getItem('couple_pending_save_itinerary') === 'true';
      if (mode === 'login') {
        await login({ email: email.trim(), password });
        if (hasPendingSave && onNavigateItinerary) {
          onNavigateItinerary();
        } else {
          onNavigateHome();
        }
      } else {
        await register({
          email: email.trim(),
          password,
          fullName: displayName.trim()
        });
        if (hasPendingSave && onNavigateItinerary) {
          onNavigateItinerary();
        } else {
          onNavigateHome();
        }
      }
    } catch (err: any) {
      const msg = err.message || 'Đã có lỗi xảy ra trong quá trình xác thực.';
      setServerError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 1: Request OTP via Email
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setInfoNotice(null);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!forgotEmail.trim()) {
      setErrors({ email: 'Vui lòng nhập địa chỉ email của bạn.' });
      return;
    }
    if (!emailRegex.test(forgotEmail.trim())) {
      setErrors({ email: 'Địa chỉ email không đúng định dạng (VD: name@example.com).' });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await forgotPassword(forgotEmail.trim());
      setForgotStep('otp');
      setOtpCountdown(300);
      setResendCooldown(60);
      setOtpCode('');
      setInfoNotice(res.message || 'Mã xác thực OTP đã được gửi đến hộp thư của bạn.');
    } catch (err: any) {
      setServerError(err.message || 'Không thể gửi yêu cầu đặt lại mật khẩu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setInfoNotice(null);

    const cleanOtp = otpCode.trim();
    if (!cleanOtp) {
      setErrors({ otp: 'Vui lòng nhập mã OTP gồm 6 chữ số.' });
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrors({ otp: 'Mã OTP phải gồm chính xác 6 chữ số.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await verifyOtp(forgotEmail, cleanOtp);
      setResetToken(res.resetToken);
      setForgotStep('new-password');
      setPassword('');
      setConfirmPassword('');
      setInfoNotice('Mã OTP xác thực thành công. Vui lòng thiết lập mật khẩu mới.');
    } catch (err: any) {
      setServerError(err.message || 'Mã OTP không chính xác hoặc đã hết hạn.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2 Action: Resend OTP
  const handleResendOtpAction = async () => {
    if (resendCooldown > 0 || isResending) return;
    setIsResending(true);
    setServerError(null);
    try {
      const res = await resendOtp(forgotEmail);
      setResendCooldown(60);
      setOtpCountdown(300);
      setOtpCode('');
      setInfoNotice(res.message || 'Mã xác nhận OTP mới đã được gửi đến email của bạn.');
    } catch (err: any) {
      setServerError(err.message || 'Không thể gửi lại mã OTP vào lúc này.');
    } finally {
      setIsResending(false);
    }
  };

  // Step 3: Complete Password Reset
  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    setInfoNotice(null);

    const newErrors: typeof errors = {};
    if (!password) {
      newErrors.password = 'Vui lòng nhập mật khẩu mới.';
    } else if (password.length < 8) {
      newErrors.password = 'Mật khẩu mới phải có tối thiểu 8 ký tự.';
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = 'Vui lòng xác nhận lại mật khẩu.';
    } else if (confirmPassword !== password) {
      newErrors.confirmPassword = 'Mật khẩu xác nhận không trùng khớp.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await resetPassword({
        email: forgotEmail,
        resetToken,
        newPassword: password,
        confirmPassword
      });
      setSuccessBanner(res.message || 'Đặt lại mật khẩu thành công! Tất cả phiên làm việc cũ đã được thu hồi. Vui lòng đăng nhập lại.');
      setEmail(forgotEmail);
      setPassword('');
      setConfirmPassword('');
      setMode('login');
      setForgotStep('email');
    } catch (err: any) {
      setServerError(err.message || 'Đặt lại mật khẩu thất bại. Vui lòng thử lại từ đầu.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#2B1E1E] flex flex-col justify-between selection:bg-[#B83E4D]/20 selection:text-[#4D1F22]">
      {/* Top Navigation Bar inside Auth */}
      <header className="w-full max-w-[1440px] mx-auto px-6 sm:px-10 py-6 flex items-center justify-between z-20">
        {/* Brand Logo & Name */}
        <button
          onClick={onNavigateHome}
          className="flex items-center gap-2.5 group cursor-pointer focus:outline-none"
          title="Quay lại Trang Chủ"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-[#B83E4D] group-hover:scale-125 transition-transform" />
          <span className="font-playfair text-lg sm:text-xl font-bold tracking-tight text-[#4D1F22] group-hover:text-[#B83E4D] transition-colors">
            Couple Assistant
          </span>
        </button>

        {/* Action: Return to Itinerary or Home */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {onNavigateItinerary && (
            <button
              onClick={onNavigateItinerary}
              className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#7A5E61] hover:text-[#B83E4D] font-medium transition-colors cursor-pointer px-3 py-1.5"
            >
              <Calendar className="w-3.5 h-3.5 text-[#B83E4D]" />
              <span>Xem Lịch Trình</span>
            </button>
          )}

          <button
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 text-xs text-[#7A5E61] hover:text-[#4D1F22] border border-[#E5DFD5] hover:border-[#B83E4D] bg-white/80 hover:bg-white px-3.5 py-1.5 rounded-full transition-all cursor-pointer shadow-2xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang Chủ</span>
          </button>
        </div>
      </header>

      {/* Main Content: Split Two-Column Layout on Desktop */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-10 py-4 sm:py-8 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center bg-[#FAF7F2] rounded-2xl overflow-hidden">
          {/* Left Column: Form Section */}
          <div className="lg:col-span-6 xl:col-span-5 max-w-[460px] w-full mx-auto py-4 sm:py-8">
            {/* Mode Switcher Segmented Control */}
            {mode !== 'forgot-password' ? (
              <div className="inline-flex p-1 bg-[#EFEAE2] rounded-full mb-8 shadow-inner">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('login')}
                  className={`px-5 py-2 text-xs font-semibold rounded-full transition-all duration-200 cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-[#2B1E1E] shadow-sm'
                      : 'text-[#7A5E61] hover:text-[#2B1E1E]'
                  }`}
                >
                  Đăng Nhập
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('register')}
                  className={`px-5 py-2 text-xs font-semibold rounded-full transition-all duration-200 cursor-pointer ${
                    mode === 'register'
                      ? 'bg-white text-[#2B1E1E] shadow-sm'
                      : 'text-[#7A5E61] hover:text-[#2B1E1E]'
                  }`}
                >
                  Đăng Ký
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between mb-8">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('login')}
                  className="inline-flex items-center gap-1.5 text-xs text-[#7A5E61] hover:text-[#B83E4D] font-medium transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Quay lại đăng nhập</span>
                </button>

                <span className="text-[11px] font-semibold tracking-wider uppercase text-[#B83E4D] bg-[#FDEEED] px-3 py-1 rounded-full border border-[#F4CBC6]">
                  {forgotStep === 'email' && 'Bước 1/3: Nhập Email'}
                  {forgotStep === 'otp' && 'Bước 2/3: Xác Thực OTP'}
                  {forgotStep === 'new-password' && 'Bước 3/3: Mật Khẩu Mới'}
                </span>
              </div>
            )}

            {/* Header Titles */}
            <div className="mb-6">
              <h1 className="font-playfair text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#2B1E1E] tracking-tight leading-[1.15] mb-3">
                {mode === 'login' && 'Chào mừng trở lại'}
                {mode === 'register' && 'Bắt đầu hành trình của bạn'}
                {mode === 'forgot-password' && (
                  forgotStep === 'email'
                    ? 'Khôi phục mật khẩu'
                    : forgotStep === 'otp'
                    ? 'Nhập mã OTP xác thực'
                    : 'Thiết lập mật khẩu mới'
                )}
              </h1>
              <p className="font-playfair italic text-sm sm:text-base text-[#7A5E61] leading-relaxed">
                {mode === 'login' && 'Mỗi cuộc hẹn đều bắt đầu từ một khoảnh khắc.'}
                {mode === 'register' && 'Cùng người thương lưu giữ những điểm hẹn đáng nhớ tại TP.HCM.'}
                {mode === 'forgot-password' && (
                  forgotStep === 'email'
                    ? 'Nhập địa chỉ email đăng ký để nhận mã OTP xác thực bảo mật.'
                    : forgotStep === 'otp'
                    ? `Mã 6 chữ số đã được gửi đến email ${forgotEmail}. Mã có hiệu lực trong 5 phút.`
                    : 'Nhập mật khẩu mới an toàn tối thiểu 8 ký tự cho tài khoản của bạn.'
                )}
              </p>
            </div>

            {/* Success Banner Alert */}
            {successBanner && (
              <div className="mb-5 p-3.5 bg-[#EDF7ED] border border-[#C8E6C9] rounded-xl text-xs text-[#2E7D32] flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successBanner}</span>
              </div>
            )}

            {/* Info Notice Alert */}
            {infoNotice && (
              <div className="mb-5 p-3.5 bg-[#F4F9FD] border border-[#D0E2F2] rounded-xl text-xs text-[#1E568A] flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 text-[#2B78C5]" />
                <span>{infoNotice}</span>
              </div>
            )}

            {/* Server Error Alert */}
            {serverError && (
              <div className="mb-5 p-3.5 bg-[#FDEEED] border border-[#F4CBC6] rounded-xl text-xs text-[#B83E4D] flex items-center gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{serverError}</span>
              </div>
            )}

            {/* ========================================================================= */}
            {/* VIEW 1 & 2: LOGIN AND REGISTER FORMS */}
            {/* ========================================================================= */}
            {mode !== 'forgot-password' ? (
              <form onSubmit={handleAuthSubmit} noValidate className="space-y-4 sm:space-y-5">
                {/* Register: Display Name */}
                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="displayName"
                      className="block text-xs font-medium uppercase tracking-wider text-[#4D1F22] mb-1.5 font-sans"
                    >
                      Họ và tên
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#9C8B8E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="displayName"
                        name="displayName"
                        type="text"
                        autoComplete="name"
                        placeholder="VD: Nguyễn Văn A"
                        value={displayName}
                        onChange={(e) => {
                          setDisplayName(e.target.value);
                          if (errors.displayName) setErrors((prev) => ({ ...prev, displayName: undefined }));
                        }}
                        className={`w-full pl-10 pr-4 py-3 bg-white/90 border rounded-lg text-sm text-[#2B1E1E] placeholder-[#B5A8A6] focus:outline-none focus:bg-white transition-all ${
                          errors.displayName
                            ? 'border-[#B83E4D] focus:ring-1 focus:ring-[#B83E4D]'
                            : 'border-[#E5DFD5] focus:border-[#4D1F22]'
                        }`}
                      />
                    </div>
                    {errors.displayName && (
                      <p className="text-[11px] text-[#B83E4D] mt-1.5 flex items-center gap-1">
                        <span className="w-1 h-1 rounded-full bg-[#B83E4D]" />
                        {errors.displayName}
                      </p>
                    )}
                  </div>
                )}

                {/* Email */}
                <div>
                  <label
                    htmlFor="email"
                    className="block text-xs font-medium uppercase tracking-wider text-[#4D1F22] mb-1.5 font-sans"
                  >
                    Địa chỉ Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#9C8B8E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                      }}
                      className={`w-full pl-10 pr-4 py-3 bg-white/90 border rounded-lg text-sm text-[#2B1E1E] placeholder-[#B5A8A6] focus:outline-none focus:bg-white transition-all ${
                        errors.email
                          ? 'border-[#B83E4D] focus:ring-1 focus:ring-[#B83E4D]'
                          : 'border-[#E5DFD5] focus:border-[#4D1F22]'
                      }`}
                    />
                  </div>
                  {errors.email && (
                    <p className="text-[11px] text-[#B83E4D] mt-1.5 flex items-center gap-1">
                      <span className="w-1 h-1 rounded-full bg-[#B83E4D]" />
                      {errors.email}
                    </p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="password"
                    className="block text-xs font-medium uppercase tracking-wider text-[#4D1F22] mb-1.5 font-sans"
                  >
                    Mật khẩu
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#9C8B8E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      placeholder="Tối thiểu 8 ký tự"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                      }}
                      className={`w-full pl-10 pr-11 py-3 bg-white/90 border rounded-lg text-sm text-[#2B1E1E] placeholder-[#B5A8A6] focus:outline-none focus:bg-white transition-all ${
                        errors.password
                          ? 'border-[#B83E4D] focus:ring-1 focus:ring-[#B83E4D]'
                          : 'border-[#E5DFD5] focus:border-[#4D1F22]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9C8B8E] hover:text-[#4D1F22] transition-colors cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-[11px] text-[#B83E4D] mt-1.5 flex items-center gap-1">
                      <span className="w-1 h-1 rounded-full bg-[#B83E4D]" />
                      {errors.password}
                    </p>
                  )}
                </div>

                {/* Register: Confirm Password */}
                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="confirmPassword"
                      className="block text-xs font-medium uppercase tracking-wider text-[#4D1F22] mb-1.5 font-sans"
                    >
                      Xác nhận mật khẩu
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#9C8B8E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="confirmPassword"
                        name="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Nhập lại mật khẩu"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                        }}
                        className={`w-full pl-10 pr-11 py-3 bg-white/90 border rounded-lg text-sm text-[#2B1E1E] placeholder-[#B5A8A6] focus:outline-none focus:bg-white transition-all ${
                          errors.confirmPassword
                            ? 'border-[#B83E4D] focus:ring-1 focus:ring-[#B83E4D]'
                            : 'border-[#E5DFD5] focus:border-[#4D1F22]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9C8B8E] hover:text-[#4D1F22] transition-colors cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {errors.confirmPassword && (
                      <p className="text-[11px] text-[#B83E4D] mt-1.5 flex items-center gap-1">
                        <span className="w-1 h-1 rounded-full bg-[#B83E4D]" />
                        {errors.confirmPassword}
                      </p>
                    )}
                  </div>
                )}

                {/* Login Extra Row: Remember Me & Forgot Password */}
                {mode === 'login' && (
                  <div className="flex items-center justify-between text-xs pt-1">
                    <label className="flex items-center gap-2 cursor-pointer select-none text-[#7A5E61] hover:text-[#2B1E1E]">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-[#E5DFD5] text-[#2B1E1E] focus:ring-0 cursor-pointer accent-[#2B1E1E]"
                      />
                      <span>Ghi nhớ tôi</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => handleSwitchMode('forgot-password')}
                      className="text-[#7A5E61] hover:text-[#B83E4D] hover:underline cursor-pointer transition-colors font-medium"
                    >
                      Quên mật khẩu?
                    </button>
                  </div>
                )}

                {/* Submit Button */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full bg-[#2B1E1E] hover:bg-[#1D1414] disabled:opacity-60 text-[#FAF7F2] font-semibold text-xs uppercase tracking-[0.14em] py-3.5 rounded-lg shadow-sm hover:shadow active:scale-[0.99] transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                        <span>Đang xử lý...</span>
                      </>
                    ) : (
                      <span>{mode === 'login' ? 'Đăng Nhập' : 'Tạo Tài Khoản'}</span>
                    )}
                  </button>
                </div>

                {/* Bottom Switch Link */}
                <div className="text-center pt-3 text-xs text-[#7A5E61]">
                  {mode === 'login' ? (
                    <p>
                      Chưa có tài khoản?{' '}
                      <button
                        type="button"
                        onClick={() => handleSwitchMode('register')}
                        className="font-bold text-[#2B1E1E] hover:text-[#B83E4D] underline cursor-pointer ml-1"
                      >
                        Đăng ký ngay
                      </button>
                    </p>
                  ) : (
                    <p>
                      Đã có tài khoản?{' '}
                      <button
                        type="button"
                        onClick={() => handleSwitchMode('login')}
                        className="font-bold text-[#2B1E1E] hover:text-[#B83E4D] underline cursor-pointer ml-1"
                      >
                        Đăng nhập ngay
                      </button>
                    </p>
                  )}
                </div>
              </form>
            ) : (
              /* ========================================================================= */
              /* VIEW 3: FORGOT PASSWORD MULTI-STEP FLOW                                   */
              /* ========================================================================= */
              <div>
                {/* Step 1: Input Email */}
                {forgotStep === 'email' && (
                  <form onSubmit={handleRequestOtp} noValidate className="space-y-4 sm:space-y-5">
                    <div>
                      <label
                        htmlFor="forgotEmail"
                        className="block text-xs font-medium uppercase tracking-wider text-[#4D1F22] mb-1.5 font-sans"
                      >
                        Email đăng ký tài khoản
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-[#9C8B8E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="forgotEmail"
                          name="forgotEmail"
                          type="email"
                          autoFocus
                          autoComplete="email"
                          placeholder="name@example.com"
                          value={forgotEmail}
                          onChange={(e) => {
                            setForgotEmail(e.target.value);
                            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                          }}
                          className={`w-full pl-10 pr-4 py-3 bg-white/90 border rounded-lg text-sm text-[#2B1E1E] placeholder-[#B5A8A6] focus:outline-none focus:bg-white transition-all ${
                            errors.email
                              ? 'border-[#B83E4D] focus:ring-1 focus:ring-[#B83E4D]'
                              : 'border-[#E5DFD5] focus:border-[#4D1F22]'
                          }`}
                        />
                      </div>
                      {errors.email && (
                        <p className="text-[11px] text-[#B83E4D] mt-1.5 flex items-center gap-1">
                          <span className="w-1 h-1 rounded-full bg-[#B83E4D]" />
                          {errors.email}
                        </p>
                      )}
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-[#2B1E1E] hover:bg-[#1D1414] disabled:opacity-60 text-[#FAF7F2] font-semibold text-xs uppercase tracking-[0.14em] py-3.5 rounded-lg shadow-sm hover:shadow active:scale-[0.99] transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                            <span>Đang gửi mã...</span>
                          </>
                        ) : (
                          <span>Gửi Mã Xác Nhận OTP</span>
                        )}
                      </button>
                    </div>

                    <div className="text-center pt-2">
                      <button
                        type="button"
                        onClick={() => handleSwitchMode('login')}
                        className="text-xs text-[#7A5E61] hover:text-[#2B1E1E] font-medium transition-colors"
                      >
                        Nhớ mật khẩu? <span className="underline font-bold">Đăng nhập</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Step 2: Input OTP */}
                {forgotStep === 'otp' && (
                  <form onSubmit={handleVerifyOtpSubmit} noValidate className="space-y-4 sm:space-y-5">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="otpCode"
                          className="block text-xs font-medium uppercase tracking-wider text-[#4D1F22] font-sans"
                        >
                          Mã xác nhận OTP (6 chữ số)
                        </label>
                        <span className="text-xs font-mono font-semibold text-[#B83E4D]">
                          ⏱ {formatTimer(otpCountdown)}
                        </span>
                      </div>

                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-[#9C8B8E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="otpCode"
                          name="otpCode"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          autoFocus
                          placeholder="123456"
                          value={otpCode}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '');
                            setOtpCode(val);
                            if (errors.otp) setErrors((prev) => ({ ...prev, otp: undefined }));
                          }}
                          className={`w-full pl-10 pr-4 py-3 bg-white/90 border rounded-lg text-center font-mono text-xl tracking-[0.4em] font-bold text-[#2B1E1E] placeholder-[#B5A8A6] focus:outline-none focus:bg-white transition-all ${
                            errors.otp
                              ? 'border-[#B83E4D] focus:ring-1 focus:ring-[#B83E4D]'
                              : 'border-[#E5DFD5] focus:border-[#4D1F22]'
                          }`}
                        />
                      </div>
                      {errors.otp && (
                        <p className="text-[11px] text-[#B83E4D] mt-1.5 flex items-center gap-1">
                          <span className="w-1 h-1 rounded-full bg-[#B83E4D]" />
                          {errors.otp}
                        </p>
                      )}

                      <div className="flex items-center justify-between mt-2.5 text-[11px] text-[#7A5E61]">
                        <span>Tối đa 5 lần thử mã sai</span>
                        <button
                          type="button"
                          onClick={() => setForgotStep('email')}
                          className="text-[#7A5E61] hover:text-[#B83E4D] underline cursor-pointer"
                        >
                          Đổi email khác
                        </button>
                      </div>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting || otpCountdown === 0 || otpCode.length !== 6}
                        className="w-full bg-[#2B1E1E] hover:bg-[#1D1414] disabled:opacity-50 text-[#FAF7F2] font-semibold text-xs uppercase tracking-[0.14em] py-3.5 rounded-lg shadow-sm hover:shadow active:scale-[0.99] transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                            <span>Đang xác thực...</span>
                          </>
                        ) : (
                          <span>Xác Nhận Mã OTP</span>
                        )}
                      </button>
                    </div>

                    {/* Resend OTP Row */}
                    <div className="text-center pt-2">
                      <button
                        type="button"
                        disabled={resendCooldown > 0 || isResending}
                        onClick={handleResendOtpAction}
                        className="inline-flex items-center gap-1.5 text-xs text-[#7A5E61] hover:text-[#B83E4D] disabled:opacity-50 disabled:hover:text-[#7A5E61] transition-colors cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isResending ? 'animate-spin' : ''}`} />
                        <span>
                          {resendCooldown > 0
                            ? `Gửi lại mã OTP sau (${resendCooldown}s)`
                            : 'Gửi lại mã xác nhận OTP'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Step 3: Input New Password */}
                {forgotStep === 'new-password' && (
                  <form onSubmit={handleResetPasswordSubmit} noValidate className="space-y-4 sm:space-y-5">
                    <div>
                      <label
                        htmlFor="newPassword"
                        className="block text-xs font-medium uppercase tracking-wider text-[#4D1F22] mb-1.5 font-sans"
                      >
                        Mật khẩu mới
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#9C8B8E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="newPassword"
                          name="newPassword"
                          type={showPassword ? 'text' : 'password'}
                          autoFocus
                          autoComplete="new-password"
                          placeholder="Tối thiểu 8 ký tự"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
                          }}
                          className={`w-full pl-10 pr-11 py-3 bg-white/90 border rounded-lg text-sm text-[#2B1E1E] placeholder-[#B5A8A6] focus:outline-none focus:bg-white transition-all ${
                            errors.password
                              ? 'border-[#B83E4D] focus:ring-1 focus:ring-[#B83E4D]'
                              : 'border-[#E5DFD5] focus:border-[#4D1F22]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9C8B8E] hover:text-[#4D1F22] transition-colors cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {errors.password && (
                        <p className="text-[11px] text-[#B83E4D] mt-1.5 flex items-center gap-1">
                          <span className="w-1 h-1 rounded-full bg-[#B83E4D]" />
                          {errors.password}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="confirmNewPassword"
                        className="block text-xs font-medium uppercase tracking-wider text-[#4D1F22] mb-1.5 font-sans"
                      >
                        Xác nhận mật khẩu mới
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-[#9C8B8E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="confirmNewPassword"
                          name="confirmNewPassword"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          placeholder="Nhập lại mật khẩu mới"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (errors.confirmPassword) setErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                          }}
                          className={`w-full pl-10 pr-11 py-3 bg-white/90 border rounded-lg text-sm text-[#2B1E1E] placeholder-[#B5A8A6] focus:outline-none focus:bg-white transition-all ${
                            errors.confirmPassword
                              ? 'border-[#B83E4D] focus:ring-1 focus:ring-[#B83E4D]'
                              : 'border-[#E5DFD5] focus:border-[#4D1F22]'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9C8B8E] hover:text-[#4D1F22] transition-colors cursor-pointer"
                        >
                          {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {errors.confirmPassword && (
                        <p className="text-[11px] text-[#B83E4D] mt-1.5 flex items-center gap-1">
                          <span className="w-1 h-1 rounded-full bg-[#B83E4D]" />
                          {errors.confirmPassword}
                        </p>
                      )}
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full bg-[#2B1E1E] hover:bg-[#1D1414] disabled:opacity-60 text-[#FAF7F2] font-semibold text-xs uppercase tracking-[0.14em] py-3.5 rounded-lg shadow-sm hover:shadow active:scale-[0.99] transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                            <span>Đang cập nhật...</span>
                          </>
                        ) : (
                          <span>Cập Nhật Mật Khẩu</span>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Visual Artwork (Desktop Only) */}
          <div className="hidden lg:block lg:col-span-6 xl:col-span-7 h-full min-h-[560px] relative rounded-2xl overflow-hidden shadow-xs border border-[#EFEAE2]">
            <div className="absolute inset-0">
              <img
                src="/picture/auth-romance-art.jpg"
                alt="Couple Assistant Romantic Visual"
                className="w-full h-full object-cover object-right"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#FAF7F2] via-[#FAF7F2]/30 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#FAF7F2]/40 via-transparent to-transparent" />
            </div>

            <div className="absolute bottom-8 left-8 right-8 z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/70 backdrop-blur-md border border-white/60 text-[11px] text-[#4D1F22] font-semibold uppercase tracking-wider mb-2">
                <Heart className="w-3 h-3 text-[#B83E4D] fill-[#B83E4D]" />
                <span>Couple Assistant • TP.HCM</span>
              </div>
              <p className="font-playfair text-sm text-[#2B1E1E]/90 italic drop-shadow-xs max-w-sm">
                "Khám phá những điểm hẹn lãng mạn, ẩm thực tinh hoa và lịch trình hoàn hảo cho hai người."
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Minimal Footer for Auth Page */}
      <footer className="w-full max-w-[1440px] mx-auto px-6 sm:px-10 py-4 text-center text-[11px] text-[#7A5E61] font-sans border-t border-[#EFEAE2]">
        © 2026 Couple Assistant. Thiết kế theo phong cách Luxury Editorial.
      </footer>
    </div>
  );
};
