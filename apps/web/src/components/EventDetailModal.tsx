import { ArrowRight, Calendar, MapPin, Ticket, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { EventItem, Venue } from '../types';
import { formatDateTime, formatVnd } from '../lib/format';

interface EventDetailModalProps {
  event: EventItem | null;
  venue: Venue | null;
  onClose: () => void;
  onBook: (event: EventItem) => void;
}

export function EventDetailModal({ event, venue, onClose, onBook }: EventDetailModalProps) {
  if (!event) return null;

  const isAvailable = event.status === 'OPEN' && event.availableTickets > 0;
  const total = Math.max(1, event.totalTickets);
  const soldPercent = Math.min(
    100,
    Math.max(0, Math.round(((total - event.availableTickets) / total) * 100))
  );

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          role="dialog"
          aria-modal="true"
          className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border shadow-2xl"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          {/* Cover Image */}
          <div className="relative h-56 sm:h-64">
            <img
              src={
                event.imageUrl ||
                'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80'
              }
              alt={event.title}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/20" />

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-colors hover:bg-black/75"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="absolute bottom-4 left-5 right-5 text-white">
              {event.category && (
                <span
                  className="mb-2 inline-block rounded-full px-3 py-0.5 text-xs font-bold"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  {event.category}
                </span>
              )}
              <h3 className="text-xl font-extrabold leading-snug sm:text-2xl">{event.title}</h3>
            </div>
          </div>

          {/* Content */}
          <div className="space-y-5 p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div
                className="flex items-start gap-3 rounded-2xl border p-3.5"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <Calendar className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <div className="text-xs sm:text-sm">
                  <div className="font-semibold">Thời gian diễn ra</div>
                  <div className="mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                    {formatDateTime(event.startAt)}
                  </div>
                </div>
              </div>

              <div
                className="flex items-start gap-3 rounded-2xl border p-3.5"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <div className="text-xs sm:text-sm">
                  <div className="font-semibold">
                    {venue ? venue.name : 'Địa điểm đang cập nhật'}
                  </div>
                  <div className="mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                    {venue?.address || venue?.city || event.location || 'Việt Nam'}
                    {event.location && venue?.address ? ` · ${event.location}` : ''}
                  </div>
                </div>
              </div>
            </div>

            {event.description && (
              <div>
                <h4 className="text-sm font-bold">Giới thiệu sự kiện</h4>
                <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                  {event.description}
                </p>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
                  <Ticket className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Đã bán {soldPercent}%</span>
                </span>
                <span className="font-mono-num">
                  Còn {event.availableTickets} / {event.totalTickets} vé
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-elevated)' }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: `${soldPercent}%`, backgroundColor: 'var(--accent)' }}
                />
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div
            className="flex items-center justify-between gap-4 border-t px-6 py-4"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-elevated)' }}
          >
            <div>
              <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                Giá vé
              </div>
              <div className="font-mono-num text-xl font-extrabold" style={{ color: 'var(--ink)' }}>
                {formatVnd(event.ticketPrice)}
              </div>
            </div>
            <button
              type="button"
              disabled={!isAvailable}
              onClick={() => {
                onClose();
                onBook(event);
              }}
              className="btn-shimmer inline-flex h-11 items-center gap-2 rounded-xl px-6 text-sm font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-45"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <span>{isAvailable ? 'Đặt vé ngay' : 'Hết vé'}</span>
              {isAvailable && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
