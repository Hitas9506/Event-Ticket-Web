import { Calendar, QrCode, Ticket, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Booking, EventItem, Payment } from '../types';
import { formatDateTime, formatVnd } from '../lib/format';

interface MyTicketsDrawerProps {
  open: boolean;
  bookings: Booking[];
  events: EventItem[];
  onClose: () => void;
  onPayNow: (payment: Payment) => void;
  onCancelBooking: (booking: Booking) => void;
}

export function MyTicketsDrawer({
  open,
  bookings,
  events,
  onClose,
  onPayNow,
  onCancelBooking,
}: MyTicketsDrawerProps) {
  const getEvent = (eventId: number) => events.find((e) => e.id === eventId);

  const statusBadge = (b: Booking) => {
    if (b.status === 'CONFIRMED') {
      return {
        label: 'Đã xác nhận',
        bg: 'var(--success-bg)',
        color: 'var(--success)',
      };
    }
    if (b.status === 'PENDING' && b.payment?.status === 'SUCCESS') {
      return {
        label: 'Đã thanh toán · Chờ duyệt',
        bg: 'var(--success-bg)',
        color: 'var(--success)',
      };
    }
    if (b.status === 'CANCELLED' || b.status === 'EXPIRED') {
      return {
        label: b.status === 'CANCELLED' ? 'Đã hủy' : 'Hết hạn',
        bg: 'var(--danger-bg)',
        color: 'var(--danger)',
      };
    }
    return {
      label: 'Chờ thanh toán',
      bg: 'var(--warning-bg)',
      color: 'var(--warning)',
    };
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
            aria-label="Vé của tôi"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l shadow-2xl"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between border-b px-6 py-4"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2.5">
                <Ticket className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                <h3 className="text-lg font-bold">Vé của tôi</h3>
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

            {/* Body */}
            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {bookings.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Ticket className="h-10 w-10" style={{ color: 'var(--ink-muted)' }} />
                  <h4 className="mt-3 text-base font-bold">Bạn chưa có vé nào</h4>
                  <p className="mt-1 text-sm" style={{ color: 'var(--ink-muted)' }}>
                    Hãy chọn một sự kiện đang mở bán để đặt vé ngay.
                  </p>
                </div>
              ) : (
                bookings.map((b) => {
                  const ev = getEvent(b.eventId);
                  const badge = statusBadge(b);
                  const canPayOrCancel = b.status === 'PENDING' && b.payment?.status !== 'SUCCESS';
                  return (
                    <div
                      key={b.id}
                      className="rounded-2xl border p-4"
                      style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                            Đơn #{b.id}
                          </div>
                          <h4 className="mt-0.5 font-bold leading-snug">
                            {ev ? ev.title : `Sự kiện #${b.eventId}`}
                          </h4>
                        </div>
                        <span
                          className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                          style={{ backgroundColor: badge.bg, color: badge.color }}
                        >
                          {badge.label}
                        </span>
                      </div>

                      {ev?.startAt && (
                        <div
                          className="mt-2 flex items-center gap-1.5 text-xs"
                          style={{ color: 'var(--ink-muted)' }}
                        >
                          <Calendar className="h-3.5 w-3.5" />
                          <span>{formatDateTime(ev.startAt)}</span>
                        </div>
                      )}

                      <div
                        className="mt-3 flex items-center justify-between border-t pt-3 text-sm"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <span style={{ color: 'var(--ink-muted)' }}>
                          Số lượng: <strong style={{ color: 'var(--ink)' }}>{b.quantity} vé</strong>
                        </span>
                        <span className="font-mono-num font-extrabold" style={{ color: 'var(--accent)' }}>
                          {formatVnd(b.totalAmount)}
                        </span>
                      </div>

                      {canPayOrCancel && (
                        <div className="mt-3 flex items-center gap-2">
                          {b.payment && (
                            <button
                              type="button"
                              onClick={() => onPayNow(b.payment!)}
                              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-white transition-transform active:scale-[0.97]"
                              style={{ backgroundColor: 'var(--accent)' }}
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              <span>Thanh toán ngay</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onCancelBooking(b)}
                            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[var(--danger-bg)]"
                            style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hủy vé</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
