import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, X, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import type { Booking, EventItem, PaymentAnomaly } from '../types';
import {
  approveBookingApi,
  fetchAdminBookingsApi,
  fetchPaymentAnomaliesApi,
  rejectBookingApi,
  resolvePaymentAnomalyApi,
} from '../lib/api';
import { formatDateTime, formatVnd } from '../lib/format';

interface AdminBookingsDrawerProps {
  open: boolean;
  events: EventItem[];
  onClose: () => void;
  onChanged: () => void;
}

export function AdminBookingsDrawer({
  open,
  events,
  onClose,
  onChanged,
}: AdminBookingsDrawerProps) {
  const [tab, setTab] = useState<'bookings' | 'anomalies'>('bookings');
  const [statusFilter, setStatusFilter] = useState<string>('PENDING');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [anomalies, setAnomalies] = useState<PaymentAnomaly[]>([]);
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [bList, aList] = await Promise.all([
        fetchAdminBookingsApi(statusFilter),
        fetchPaymentAnomaliesApi(),
      ]);
      setBookings(bList);
      setAnomalies(aList);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không tải được dữ liệu quản trị');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (open) loadAll();
  }, [open, loadAll]);

  const handleApprove = async (bookingId: number) => {
    try {
      await approveBookingApi(bookingId);
      toast.success(`Đã duyệt đơn #${bookingId}`);
      await loadAll();
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể duyệt đơn');
    }
  };

  const handleReject = async (bookingId: number) => {
    try {
      await rejectBookingApi(bookingId);
      toast.error(`Đã từ chối đơn #${bookingId}`);
      await loadAll();
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể từ chối đơn');
    }
  };

  const handleResolveAnomaly = async (anomalyId: number) => {
    try {
      await resolvePaymentAnomalyApi(anomalyId, 'Đã đối soát và xử lý');
      toast.success(`Đã đánh dấu xử lý bất thường #${anomalyId}`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật bất thường');
    }
  };

  const getEventTitle = (eventId: number) =>
    events.find((e) => e.id === eventId)?.title ?? `Sự kiện #${eventId}`;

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
            aria-label="Quản lý đơn đặt vé"
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l shadow-2xl"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div
              className="flex items-center justify-between border-b px-6 py-4"
              style={{ borderColor: 'var(--border)' }}
            >
              <div className="flex items-center gap-2.5">
                <ClipboardCheck className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                <h3 className="text-lg font-bold">Quản lý đơn & đối soát</h3>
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

            <div className="flex gap-2 border-b px-6 py-3" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => setTab('bookings')}
                className="rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: tab === 'bookings' ? 'var(--accent)' : 'var(--surface-elevated)',
                  color: tab === 'bookings' ? 'var(--on-accent)' : 'var(--ink)',
                }}
              >
                Đơn đặt vé
              </button>
              <button
                type="button"
                onClick={() => setTab('anomalies')}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: tab === 'anomalies' ? 'var(--accent)' : 'var(--surface-elevated)',
                  color: tab === 'anomalies' ? 'var(--on-accent)' : 'var(--ink)',
                }}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Bất thường ({anomalies.filter((a) => !a.resolved).length})</span>
              </button>
            </div>

            {tab === 'bookings' && (
              <div className="flex flex-wrap gap-1.5 border-b px-6 py-2.5" style={{ borderColor: 'var(--border)' }}>
                {['ALL', 'PENDING', 'CONFIRMED', 'CANCELLED', 'EXPIRED'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className="rounded-lg px-2.5 py-1 text-xs font-semibold"
                    style={{
                      backgroundColor: statusFilter === st ? 'var(--accent-soft)' : 'transparent',
                      color: statusFilter === st ? 'var(--accent)' : 'var(--ink-muted)',
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 space-y-3 overflow-y-auto p-6">
              {loading ? (
                <div className="py-12 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
                  Đang tải…
                </div>
              ) : tab === 'bookings' ? (
                bookings.length === 0 ? (
                  <div className="py-12 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
                    Không có đơn nào
                  </div>
                ) : (
                  bookings.map((b) => {
                    const paid = b.payment?.status === 'SUCCESS';
                    const isPending = b.status === 'PENDING';
                    return (
                      <div
                        key={b.id}
                        className="rounded-2xl border p-4"
                        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-mono-num text-xs" style={{ color: 'var(--ink-muted)' }}>
                              Đơn #{b.id} · User #{b.userId}
                            </div>
                            <div className="mt-0.5 font-bold">{getEventTitle(b.eventId)}</div>
                          </div>
                          <span className="font-mono-num text-xs font-bold" style={{ color: 'var(--accent)' }}>
                            {formatVnd(b.totalAmount)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
                          <span>Trạng thái đơn: <strong>{b.status}</strong></span>
                          <span>·</span>
                          <span>Thanh toán: <strong>{b.payment?.status ?? 'NONE'}</strong></span>
                          {b.payment?.user_reported_transfer_at && (
                            <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: 'var(--warning-bg)', color: 'var(--warning)' }}>
                              Khách báo đã CK
                            </span>
                          )}
                        </div>
                        {isPending && (
                          <div className="mt-3 flex gap-2">
                            <button
                              type="button"
                              disabled={!paid}
                              onClick={() => handleApprove(b.id)}
                              className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl text-xs font-semibold text-white disabled:opacity-40"
                              style={{ backgroundColor: 'var(--success)' }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Duyệt đơn</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReject(b.id)}
                              className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl border text-xs font-semibold"
                              style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Từ chối</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )
              ) : anomalies.length === 0 ? (
                <div className="py-12 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
                  Không có bất thường thanh toán
                </div>
              ) : (
                anomalies.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-num font-bold">Anomaly #{a.id} · Pay #{a.payment_id}</span>
                      <span style={{ color: a.resolved ? 'var(--success)' : 'var(--danger)' }}>
                        {a.resolved ? 'Đã xử lý' : 'Chưa xử lý'}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold">{a.reason}</div>
                    <div className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {formatVnd(a.amount)} · {formatDateTime(a.created_at)}
                    </div>
                    {!a.resolved && (
                      <button
                        type="button"
                        onClick={() => handleResolveAnomaly(a.id)}
                        className="mt-3 h-8 w-full rounded-xl text-xs font-semibold text-white"
                        style={{ backgroundColor: 'var(--accent)' }}
                      >
                        Đánh dấu đã xử lý
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
