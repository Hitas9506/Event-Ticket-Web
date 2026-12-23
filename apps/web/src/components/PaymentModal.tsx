import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, QrCode, X, XCircle } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import type { Payment, PaymentStatus } from '../types';
import { fetchPaymentApi, fetchPaymentQrApi, isDemoMode, reportTransferApi, simulatePaymentApi } from '../lib/api';
import { formatVnd } from '../lib/format';

interface PaymentModalProps {
  payment: Payment | null;
  isAdmin: boolean;
  onClose: () => void;
  onStatusChanged: (payment: Payment) => void;
}

export function PaymentModal({
  payment: initialPayment,
  isAdmin,
  onClose,
  onStatusChanged,
}: PaymentModalProps) {
  const [payment, setPayment] = useState<Payment | null>(initialPayment);
  const [reportedTransfer, setReportedTransfer] = useState(false);
  const [qrUrl, setQrUrl] = useState<string | null>(null);

  useEffect(() => {
    setPayment(initialPayment);
    setReportedTransfer(Boolean(initialPayment?.user_reported_transfer_at));
  }, [initialPayment]);

  useEffect(() => {
    if (!payment || payment.status !== 'PENDING' || isDemoMode()) {
      setQrUrl(null);
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    fetchPaymentQrApi(payment.id)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [payment?.id, payment?.status]);

  useEffect(() => {
    if (!payment || payment.status !== 'PENDING') return;
    const timer = setInterval(async () => {
      try {
        const latest = await fetchPaymentApi(payment.id);
        if (latest.status !== payment.status) {
          setPayment(latest);
          onStatusChanged(latest);
          if (latest.status === 'SUCCESS') {
            toast.success(`Đã nhận tiền cho hóa đơn #${latest.id}`);
          } else if (latest.status === 'FAILED') {
            toast.error(`Hóa đơn #${latest.id} thanh toán thất bại`);
          }
        }
      } catch {
        // ignore transient polling error
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [payment, onStatusChanged]);

  if (!payment) return null;

  const isPending = payment.status === 'PENDING';
  const showDemoSimulator = isAdmin || isDemoMode();

  const handleUserTransferred = async () => {
    try {
      const updated = await reportTransferApi(payment.id);
      setPayment(updated);
      setReportedTransfer(true);
      toast.warning('Đã ghi nhận. Đang chờ bên thanh toán xác nhận đã nhận tiền.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể ghi nhận thông báo chuyển khoản');
    }
  };

  const handleSimulateBank = async (status: PaymentStatus) => {
    try {
      const updated = await simulatePaymentApi(payment.id, status);
      setPayment(updated);
      onStatusChanged(updated);
      if (status === 'SUCCESS') {
        toast.success(`Đã xác nhận nhận tiền cho hóa đơn #${updated.id}`);
      } else {
        toast.error(`Hóa đơn #${updated.id} đã đánh dấu thất bại`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể cập nhật trạng thái');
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
            <h3 className="text-lg font-bold">
              Thanh toán hóa đơn <span className="font-mono-num">#{payment.id}</span>
            </h3>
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

          <div className="space-y-4 p-6">
            {/* Summary */}
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span style={{ color: 'var(--ink-muted)' }}>Mã đơn đặt vé</span>
                <span className="font-mono-num font-semibold">#{payment.booking_id}</span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: 'var(--ink-muted)' }}>Số tiền cần thanh toán</span>
                <span className="font-mono-num text-base font-extrabold" style={{ color: 'var(--accent)' }}>
                  {formatVnd(payment.amount)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--ink-muted)' }}>Trạng thái</span>
                {payment.status === 'SUCCESS' ? (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--success-bg)', color: 'var(--success)' }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Đã thanh toán</span>
                  </span>
                ) : payment.status === 'FAILED' ? (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    <span>Thất bại</span>
                  </span>
                ) : (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--warning-bg)', color: 'var(--warning)' }}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    <span>Chờ thanh toán</span>
                  </span>
                )}
              </div>
            </div>

            {/* QR Box */}
            {isPending && (
              <div
                className="flex flex-col items-center justify-center rounded-2xl border border-dashed p-5"
                style={{ backgroundColor: '#FFFFFF', borderColor: 'var(--border-strong)' }}
              >
                {isDemoMode() ? (
                  <div className="flex flex-col items-center text-neutral-900">
                    <QrCode className="h-40 w-40 stroke-[1.25]" />
                    <span className="font-mono-num mt-2 text-xs font-semibold text-neutral-600">
                      EVENTBOOKING | PAY{payment.id} | {Math.round(payment.amount)}VND
                    </span>
                  </div>
                ) : qrUrl ? (
                  <img
                    src={qrUrl}
                    alt="Mã QR thanh toán"
                    className="h-48 w-48"
                  />
                ) : (
                  <div className="flex h-48 w-48 items-center justify-center text-xs text-neutral-500">
                    Đang tải mã QR…
                  </div>
                )}
              </div>
            )}

            <p className="text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              Quét mã bằng ứng dụng ngân hàng. Trạng thái sẽ tự động cập nhật khi nhận được tiền.
            </p>

            {/* User Action */}
            {isPending && !isAdmin && !reportedTransfer && (
              <button
                type="button"
                onClick={handleUserTransferred}
                className="h-11 w-full rounded-xl text-sm font-semibold text-white transition-transform active:scale-[0.97]"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                Tôi đã chuyển khoản
              </button>
            )}

            {isPending && !isAdmin && reportedTransfer && (
              <div
                className="rounded-xl border p-3.5 text-center text-xs"
                style={{
                  backgroundColor: 'var(--warning-bg)',
                  borderColor: 'var(--warning)',
                  color: 'var(--warning)',
                }}
              >
                <div className="font-bold">Đang chờ xác nhận đã nhận tiền</div>
                <div className="mt-1 opacity-90">
                  Bạn có thể đóng cửa sổ này, vé sẽ tự cập nhật trong mục “Vé của tôi”.
                </div>
              </div>
            )}

            {/* Demo / Admin Bank Simulator */}
            {isPending && showDemoSimulator && (
              <div
                className="rounded-xl border p-3.5 text-xs"
                style={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="font-semibold">Giả lập ngân hàng (Demo):</div>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleSimulateBank('SUCCESS')}
                    className="h-9 rounded-lg text-xs font-semibold text-white transition-transform active:scale-[0.97]"
                    style={{ backgroundColor: 'var(--success)' }}
                  >
                    Đã nhận tiền
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSimulateBank('FAILED')}
                    className="h-9 rounded-lg border text-xs font-semibold transition-colors hover:bg-[var(--danger-bg)]"
                    style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}
                  >
                    Giao dịch thất bại
                  </button>
                </div>
              </div>
            )}

            {payment.status === 'SUCCESS' && (
              <div
                className="rounded-xl border p-3.5 text-center text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--success-bg)',
                  borderColor: 'var(--success)',
                  color: 'var(--success)',
                }}
              >
                Thanh toán thành công! Xem vé của bạn ở mục “Vé của tôi”.
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
