import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import type { EventFormPayload, EventItem, EventStatus, Venue } from '../types';
import { saveEventApi } from '../lib/api';

interface AdminEventModalProps {
  open: boolean;
  editingEvent: EventItem | null;
  venues: Venue[];
  onClose: () => void;
  onSaved: () => void;
}

function toInputDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoUtcDateTime(val: string): string | null {
  if (!val) return null;
  const date = new Date(val);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function AdminEventModal({
  open,
  editingEvent,
  venues,
  onClose,
  onSaved,
}: AdminEventModalProps) {
  const [title, setTitle] = useState('');
  const [ticketPrice, setTicketPrice] = useState('500000');
  const [venueId, setVenueId] = useState('');
  const [location, setLocation] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [totalTickets, setTotalTickets] = useState('100');
  const [status, setStatus] = useState<EventStatus>('OPEN');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingEvent) {
      setTitle(editingEvent.title);
      setTicketPrice(String(editingEvent.ticketPrice));
      setVenueId(editingEvent.venueId ? String(editingEvent.venueId) : '');
      setLocation(editingEvent.location || '');
      setStartAt(toInputDateTime(editingEvent.startAt));
      setEndAt(toInputDateTime(editingEvent.endAt));
      setTotalTickets(String(editingEvent.totalTickets));
      setStatus(editingEvent.status);
      setDescription(editingEvent.description || '');
    } else {
      setTitle('');
      setTicketPrice('500000');
      setVenueId(venues[0] ? String(venues[0].id) : '');
      setLocation('');
      setStartAt('');
      setEndAt('');
      setTotalTickets('100');
      setStatus('OPEN');
      setDescription('');
    }
  }, [open, editingEvent, venues]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.warning('Vui lòng nhập tên sự kiện');
      return;
    }
    const payload: EventFormPayload = {
      title: title.trim(),
      ticketPrice: Number(ticketPrice) || 0,
      venueId: venueId ? Number(venueId) : null,
      location: location.trim(),
      startAt: toIsoUtcDateTime(startAt),
      endAt: toIsoUtcDateTime(endAt),
      totalTickets: Number(totalTickets) || 100,
      status,
      description: description.trim(),
    };

    setSaving(true);
    try {
      await saveEventApi(editingEvent ? editingEvent.id : null, payload);
      toast.success(editingEvent ? 'Đã cập nhật sự kiện' : 'Đã tạo sự kiện mới');
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể lưu sự kiện');
    } finally {
      setSaving(false);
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
          className="relative z-10 max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border shadow-2xl"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div
            className="flex items-center justify-between border-b px-6 py-4"
            style={{ borderColor: 'var(--border)' }}
          >
            <h3 className="text-lg font-bold">
              {editingEvent ? `Sửa sự kiện #${editingEvent.id}` : 'Tạo sự kiện mới'}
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

          <form onSubmit={handleSubmit} className="space-y-4 p-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-sm font-medium">Tên sự kiện</label>
                <input
                  type="text"
                  maxLength={255}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Đêm nhạc Acoustic"
                  className="h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Giá vé (₫)</label>
                <input
                  type="number"
                  min={0}
                  value={ticketPrice}
                  onChange={(e) => setTicketPrice(e.target.value)}
                  className="font-mono-num h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Địa điểm</label>
                <select
                  value={venueId}
                  onChange={(e) => setVenueId(e.target.value)}
                  className="h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  <option value="">— Chọn địa điểm —</option>
                  {venues.map((v) => (
                    <option key={v.id} value={String(v.id)}>
                      {v.name}
                      {v.city ? ` – ${v.city}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Ghi chú vị trí</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Sảnh A, Tầng 2"
                  className="h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Bắt đầu</label>
                <input
                  type="datetime-local"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  className="h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Kết thúc</label>
                <input
                  type="datetime-local"
                  value={endAt}
                  onChange={(e) => setEndAt(e.target.value)}
                  className="h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium">Tổng số vé</label>
                <input
                  type="number"
                  min={0}
                  value={totalTickets}
                  onChange={(e) => setTotalTickets(e.target.value)}
                  className="font-mono-num h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium">Trạng thái</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EventStatus)}
                  className="h-10 w-full rounded-xl border px-3 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink)',
                  }}
                >
                  <option value="OPEN">OPEN – Đang bán</option>
                  <option value="CLOSED">CLOSED – Ngừng bán</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium">Mô tả</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Thông tin nổi bật về đêm diễn…"
                className="w-full rounded-xl border p-3 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 w-full rounded-xl border text-sm font-semibold transition-colors hover:bg-[var(--surface-elevated)]"
                style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 w-full rounded-xl text-sm font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {saving ? 'Đang lưu…' : 'Lưu sự kiện'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
