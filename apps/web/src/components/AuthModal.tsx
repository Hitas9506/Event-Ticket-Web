import { useState, type FormEvent } from 'react';
import { Check, Eye, EyeOff, Lock, Mail, Phone, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import type { AuthSession } from '../types';
import { loginApi, registerApi } from '../lib/api';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  const [isRegister, setIsRegister] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  // Login fields
  const [lEmail, setLEmail] = useState('');
  const [lPass, setLPass] = useState('');

  // Register fields
  const [rName, setRName] = useState('');
  const [rEmail, setREmail] = useState('');
  const [rPhone, setRPhone] = useState('');
  const [rPass, setRPass] = useState('');
  const [rPass2, setRPass2] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  if (!open) return null;

  const markTouched = (field: string) =>
    setTouched((prev) => ({ ...prev, [field]: true }));

  const nameValid = rName.trim().length >= 2;
  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(rEmail.trim());
  const phoneValid = !rPhone.trim() || /^\+?\d{9,15}$/.test(rPhone.trim());
  const passValid = rPass.length >= 6 && /[a-zA-Z]/.test(rPass) && /\d/.test(rPass);
  const pass2Valid = rPass2.length > 0 && rPass2 === rPass;

  const passScore = (() => {
    let s = 0;
    if (rPass.length >= 6) s++;
    if (rPass.length >= 10) s++;
    if (/[a-zA-Z]/.test(rPass) && /\d/.test(rPass)) s++;
    if (/[A-Z]/.test(rPass) && /[^a-zA-Z0-9]/.test(rPass)) s++;
    return s;
  })();

  const strengthMeta = [
    { width: '0%', color: 'var(--border)', label: 'Ít nhất 6 ký tự, gồm cả chữ và số' },
    { width: '25%', color: 'var(--danger)', label: 'Yếu' },
    { width: '50%', color: 'var(--warning)', label: 'Tạm được' },
    { width: '75%', color: 'var(--success)', label: 'Tốt' },
    { width: '100%', color: 'var(--success)', label: 'Rất mạnh' },
  ][passScore];

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!lEmail.trim() || !lPass) {
      toast.warning('Vui lòng nhập email và mật khẩu');
      return;
    }
    setLoading(true);
    try {
      const session = await loginApi(lEmail.trim(), lPass);
      toast.success(`Chào mừng ${session.user.fullName}`);
      onSuccess(session);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, email: true, phone: true, pass: true, pass2: true });
    if (!nameValid || !emailValid || !phoneValid || !passValid || !pass2Valid) return;

    setLoading(true);
    try {
      const session = await registerApi({
        fullName: rName.trim(),
        email: rEmail.trim(),
        phone: rPhone.trim() || null,
        password: rPass,
      });
      toast.success('Tạo tài khoản thành công');
      onSuccess(session);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Đăng ký thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          role="dialog"
          aria-modal="true"
          className="relative z-10 max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border p-6 shadow-2xl"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-xl font-extrabold">
                {isRegister ? 'Tạo tài khoản mới' : 'Chào mừng trở lại'}
              </h3>
              <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                {isRegister
                  ? 'Chỉ mất 30 giây để bắt đầu đặt vé'
                  : 'Đăng nhập để đặt vé và theo dõi vé của bạn'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="rounded-lg p-1.5 transition-colors hover:bg-[var(--surface-elevated)]"
              style={{ color: 'var(--ink-muted)' }}
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Animated Segmented Tabs */}
          <div
            className="mt-5 grid grid-cols-2 rounded-xl p-1"
            style={{ backgroundColor: 'var(--surface-elevated)' }}
          >
            {[
              { id: false, label: 'Đăng nhập' },
              { id: true, label: 'Đăng ký' },
            ].map((tab) => {
              const active = isRegister === tab.id;
              return (
                <button
                  key={String(tab.id)}
                  type="button"
                  onClick={() => setIsRegister(tab.id)}
                  className="relative rounded-lg py-2 text-sm font-semibold transition-colors"
                  style={{ color: active ? 'var(--ink)' : 'var(--ink-muted)' }}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-tab-pill"
                      transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                      className="absolute inset-0 rounded-lg shadow-xs"
                      style={{ backgroundColor: 'var(--surface)' }}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {!isRegister ? (
            <form onSubmit={handleLogin} className="mt-5 space-y-4" noValidate>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Email</label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-muted)' }}
                  />
                  <input
                    type="email"
                    value={lEmail}
                    onChange={(e) => setLEmail(e.target.value)}
                    placeholder="ban@gmail.com"
                    className="h-11 w-full rounded-xl border pl-10 pr-3 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Mật khẩu</label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-muted)' }}
                  />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={lPass}
                    onChange={(e) => setLPass(e.target.value)}
                    placeholder="••••••••"
                    className="h-11 w-full rounded-xl border pl-10 pr-10 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Hiện hoặc ẩn mật khẩu"
                    className="absolute right-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-xl text-sm font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {loading ? 'Đang đăng nhập…' : 'Đăng nhập'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="mt-5 space-y-4" noValidate>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Họ tên</label>
                <div className="relative">
                  <User
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-muted)' }}
                  />
                  <input
                    type="text"
                    value={rName}
                    onChange={(e) => {
                      setRName(e.target.value);
                      markTouched('name');
                    }}
                    placeholder="Nguyễn Văn A"
                    className="h-11 w-full rounded-xl border pl-10 pr-9 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: touched.name && !nameValid ? 'var(--danger)' : 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  {nameValid && (
                    <Check
                      className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2"
                      style={{ color: 'var(--success)' }}
                    />
                  )}
                </div>
                {touched.name && !nameValid && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                    Họ tên cần ít nhất 2 ký tự
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Email</label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-muted)' }}
                  />
                  <input
                    type="email"
                    value={rEmail}
                    onChange={(e) => {
                      setREmail(e.target.value);
                      markTouched('email');
                    }}
                    placeholder="ban@gmail.com"
                    className="h-11 w-full rounded-xl border pl-10 pr-9 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: touched.email && !emailValid ? 'var(--danger)' : 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  {emailValid && (
                    <Check
                      className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2"
                      style={{ color: 'var(--success)' }}
                    />
                  )}
                </div>
                {touched.email && !emailValid && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                    Email chưa đúng định dạng
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  Số điện thoại{' '}
                  <span className="text-xs font-normal" style={{ color: 'var(--ink-muted)' }}>
                    (không bắt buộc)
                  </span>
                </label>
                <div className="relative">
                  <Phone
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-muted)' }}
                  />
                  <input
                    type="tel"
                    value={rPhone}
                    onChange={(e) => {
                      setRPhone(e.target.value);
                      markTouched('phone');
                    }}
                    placeholder="0901234567"
                    className="h-11 w-full rounded-xl border pl-10 pr-3 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: touched.phone && !phoneValid ? 'var(--danger)' : 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
                {touched.phone && !phoneValid && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                    Số điện thoại gồm 9–15 chữ số
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Mật khẩu</label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                    style={{ color: 'var(--ink-muted)' }}
                  />
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={rPass}
                    onChange={(e) => {
                      setRPass(e.target.value);
                      markTouched('pass');
                    }}
                    placeholder="Ít nhất 6 ký tự, có chữ và số"
                    className="h-11 w-full rounded-xl border pl-10 pr-10 text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: touched.pass && !passValid ? 'var(--danger)' : 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Hiện hoặc ẩn mật khẩu"
                    className="absolute right-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div
                  className="mt-2 h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--surface-elevated)' }}
                >
                  <div
                    className="h-full transition-all duration-200"
                    style={{ width: strengthMeta.width, backgroundColor: strengthMeta.color }}
                  />
                </div>
                <p className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  {strengthMeta.label}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">Nhập lại mật khẩu</label>
                <input
                  type="password"
                  value={rPass2}
                  onChange={(e) => {
                    setRPass2(e.target.value);
                    markTouched('pass2');
                  }}
                  placeholder="Nhập lại mật khẩu"
                  className="h-11 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: touched.pass2 && !pass2Valid ? 'var(--danger)' : 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
                {touched.pass2 && !pass2Valid && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                    Mật khẩu nhập lại không khớp
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="h-11 w-full rounded-xl text-sm font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {loading ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
              </button>
            </form>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
