import { useState } from 'react';
import { Menu, Moon, Sun, Ticket, LogIn, LogOut, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AuthSession } from '../types';

interface NavbarProps {
  session: AuthSession | null;
  theme: 'light' | 'dark';
  ticketCount: number;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onLogout: () => void;
  onOpenMyTickets: () => void;
  onOpenAdminBookings?: () => void;
}

export function Navbar({
  session,
  theme,
  ticketCount,
  onToggleTheme,
  onOpenAuth,
  onLogout,
  onOpenMyTickets,
  onOpenAdminBookings,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { href: '#trang-chu', label: 'Trang chủ' },
    { href: '#su-kien', label: 'Sự kiện' },
    { href: '#cach-dat-ve', label: 'Cách đặt vé' },
    { href: '#dia-diem', label: 'Địa điểm' },
  ];

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--surface) 86%, transparent)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <a
          href="#trang-chu"
          className="flex shrink-0 items-center gap-2.5 text-lg font-extrabold tracking-tight no-underline"
          style={{ color: 'var(--ink)' }}
        >
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
          >
            <Ticket className="h-5 w-5" strokeWidth={2.2} />
          </span>
          <span>EventBooking</span>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-0.5 lg:flex" aria-label="Điều hướng chính">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium no-underline transition-colors hover:bg-[var(--surface-elevated)]"
              style={{ color: 'var(--ink-muted)' }}
            >
              {link.label}
            </a>
          ))}
          {session && (
            <button
              type="button"
              onClick={onOpenMyTickets}
              className="flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors hover:bg-[var(--surface-elevated)]"
              style={{ color: 'var(--ink)' }}
            >
              <Ticket className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>Vé của tôi</span>
              {ticketCount > 0 && (
                <span
                  className="font-mono-num inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {ticketCount}
                </span>
              )}
            </button>
          )}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border transition-colors hover:bg-[var(--surface-elevated)] active:scale-95"
            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>

          {session ? (
            <div className="hidden items-center gap-2 sm:flex">
              {session.user.role === 'ADMIN' && onOpenAdminBookings && (
                <button
                  type="button"
                  onClick={onOpenAdminBookings}
                  className="inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[var(--surface-elevated)]"
                  style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                >
                  <span>Quản lý đơn</span>
                </button>
              )}
              <div
                className="flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <span className="max-w-[140px] truncate font-medium">{session.user.fullName}</span>
                {session.user.role === 'ADMIN' && (
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider uppercase"
                    style={{ backgroundColor: 'var(--amber-soft)', color: 'var(--amber)' }}
                  >
                    ADMIN
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Đăng xuất"
                className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-[var(--danger-bg)] hover:text-[var(--danger)] active:scale-95"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden lg:inline">Đăng xuất</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition-transform active:scale-[0.97] sm:inline-flex"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              <LogIn className="h-4 w-4" />
              <span>Đăng nhập</span>
            </button>
          )}

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Mở menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border lg:hidden"
            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden border-t lg:hidden"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <div className="flex flex-col gap-1 px-4 py-3">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium no-underline"
                  style={{ color: 'var(--ink)' }}
                >
                  {link.label}
                </a>
              ))}
              {session && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenMyTickets();
                  }}
                  className="flex items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>Vé của tôi</span>
                  {ticketCount > 0 && <span className="font-mono-num">{ticketCount}</span>}
                </button>
              )}
              <div className="mt-2 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                {session ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onLogout();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-semibold"
                    style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Đăng xuất ({session.user.fullName})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold"
                    style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Đăng nhập / Đăng ký</span>
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
