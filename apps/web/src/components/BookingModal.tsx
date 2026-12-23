import { useEffect, useState } from 'react';
import { Minus, Plus, Tag, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import type { AuthSession, Booking, Coupon, EventItem, Venue } from '../types';
import { createBookingApi, validateCouponApi } from '../lib/api';
import { formatDateTime, formatVnd, generateIdempotencyKey } from '../lib/format';

interface BookingModalProps {
  event: EventItem | null;
  venues: Venue[];
  session: AuthSession | null;
  onClose: () => void;
  onBooked: (booking: Booking) => void;
}

export function BookingModal({
  event,
  venues,
  session,
  onClose,
  onBooked,
}: BookingModalProps) {
  const [quantity, setQuantity] = useState(1);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [adminUserId, setAdminUserId] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!event) return;
    setQuantity(1);
    setCouponCode('');
    setAppliedCoupon(null);
    setCouponError(null);
    setAdminUserId(session?.user.id ? String(session.user.id) : '');
    setIdempotencyKey(generateIdempotencyKey('ui'));
  }, [event, session]);

  if (!event) return null;

  const isAdmin = session?.user.role === 'ADMIN';
  const venue = venues.find((v) => v.id === event.venueId);
  const maxQty = Math.max(0, event.availableTickets);
  const soldOut = maxQty < 1;

  const selectedCoupon = appliedCoupon;
  const subtotal = quantity * event.ticketPrice;
  const discountAmount = selectedCoupon
    ? Math.round((subtotal * selectedCoupon.discountPercent) / 100)
    : 0;
  const total = subtotal - discountAmount;

  const qtyInvalid = soldOut || quantity < 1 || quantity > maxQty;
  const userInvalid = isAdmin && (!adminUserId || Number(adminUserId) < 1);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    setCheckingCoupon(true);
    setCouponError(null);
    try {
      const coupon = await validateCouponApi(couponCode);
      setAppliedCoupon(coupon);
      toast.success(`Đã áp dụng mã ${coupon.code} (−${coupon.discountPercent}%)`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Mã giảm giá không hợp lệ');
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleSubmit = async () => {
    if (!session) return;
    if (qtyInvalid) {
      toast.warning(`Số lượng vé phải từ 1 đến ${maxQty}`);
      return;
    }
    const targetUserId = isAdmin ? Number(adminUserId) : session.user.id;
    if (!targetUserId || targetUserId < 1) {
      toast.warning('Vui lòng nhập User ID hợp lệ');
      return;
    }

    setSubmitting(true);
    try {
      const booking = await createBookingApi({
        userId: targetUserId,
        eventId: event.id,
        quantity,
        couponId: appliedCoupon ? appliedCoupon.id : null,
        idempotencyKey,
      });
      if (booking.status === 'CONFIRMED') {
        toast.success(`Đặt vé thành công — Đơn #${booking.id}`);
      } else {
        toast.success(`Đã giữ ${booking.quantity} vé — Đơn #${booking.id}. Mời thanh toán.`);
      }
      onBooked(booking);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể đặt vé');
    } finally {
      setSubmitting(false);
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
          className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between border-b px-6 py-4"
            style={{ borderColor: 'var(--border)' }}
          >
            <h3 className="text-lg font-bold">Đặt vé sự kiện</h3>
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

          {/* Body */}
          <div className="space-y-5 p-6">
            <div
              className="rounded-xl border p-4"
              style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
            >
              <div className="font-bold leading-snug">{event.title}</div>
              <div className="mt-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                {formatDateTime(event.startAt)} · {venue ? venue.name : 'Địa điểm đang cập nhật'}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span style={{ color: 'var(--ink-muted)' }}>Đơn giá</span>
                <span className="font-mono-num font-bold" style={{ color: 'var(--accent)' }}>
                  {formatVnd(event.ticketPrice)} / vé
                </span>
              </div>
            </div>

            {isAdmin && (
              <div>
                <label className="mb-1.5 block text-sm font-medium">Đặt hộ cho User ID</label>
                <input
                  type="number"
                  min={1}
                  value={adminUserId}
                  onChange={(e) => setAdminUserId(e.target.value)}
                  placeholder="1"
                  className="h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: userInvalid ? 'var(--danger)' : 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
                {userInvalid && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                    Nhập User ID lớn hơn 0
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Quantity Stepper */}
              <div>
                <label className="mb-1.5 block text-sm font-medium">Số lượng vé</label>
                <div
                  className="flex h-10 items-center justify-between rounded-xl border px-1.5"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: qtyInvalid ? 'var(--danger)' : 'var(--border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label="Giảm số lượng"
                    className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-elevated)] disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={maxQty}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="font-mono-num w-12 bg-transparent text-center text-sm font-bold outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    disabled={quantity >= maxQty}
                    aria-label="Tăng số lượng"
                    className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-[var(--surface-elevated)] disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                {soldOut ? (
                  <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                    Sự kiện đã hết vé
                  </p>
                ) : qtyInvalid ? (
                  <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                    Tối đa {maxQty} vé
                  </p>
                ) : null}
              </div>

              {/* Coupon Input */}
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
                  <Tag className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Mã giảm giá</span>
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => {
                      setCouponCode(e.target.value.toUpperCase());
                      if (couponError) setCouponError(null);
                    }}
                    placeholder="EARLYBIRD"
                    disabled={!!appliedCoupon}
                    className="h-10 flex-1 rounded-xl border px-3 text-sm uppercase outline-none disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--bg)',
                      borderColor: couponError ? 'var(--danger)' : 'var(--border)',
                      color: 'var(--ink)',
                    }}
                  />
                  {appliedCoupon ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponCode('');
                        setCouponError(null);
                      }}
                      className="h-10 rounded-xl border px-3 text-xs font-semibold"
                      style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                    >
                      Bỏ mã
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={checkingCoupon || !couponCode.trim()}
                      onClick={handleApplyCoupon}
                      className="h-10 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50"
                      style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                    >
                      {checkingCoupon ? '…' : 'Áp dụng'}
                    </button>
                  )}
                </div>
                {couponError && (
                  <p className="mt-1 text-xs" style={{ color: 'var(--danger)' }}>
                    {couponError}
                  </p>
                )}
              </div>
            </div>

            {/* Price Breakdown */}
            <div
              className="space-y-2 rounded-xl border p-4 text-sm"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex justify-between" style={{ color: 'var(--ink-muted)' }}>
                <span>Tạm tính ({quantity} vé)</span>
                <span className="font-mono-num">{formatVnd(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between" style={{ color: 'var(--success)' }}>
                  <span>Giảm giá ({selectedCoupon?.code})</span>
                  <span className="font-mono-num">−{formatVnd(discountAmount)}</span>
                </div>
              )}
              <div
                className="flex items-center justify-between border-t pt-2.5 text-base font-extrabold"
                style={{ borderColor: 'var(--border)' }}
              >
                <span>Tổng thanh toán</span>
                <span className="font-mono-num text-lg" style={{ color: 'var(--accent)' }}>
                  {formatVnd(total)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div
            className="grid grid-cols-2 gap-3 border-t px-6 py-4"
            style={{ borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={onClose}
              className="h-10 w-full rounded-xl border text-sm font-semibold transition-colors hover:bg-[var(--surface-elevated)]"
              style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={submitting || qtyInvalid || userInvalid}
              onClick={handleSubmit}
              className="h-10 w-full rounded-xl text-sm font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-50"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {submitting ? 'Đang giữ vé…' : 'Đặt vé & thanh toán'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
