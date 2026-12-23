import { ArrowRight, Calendar, Heart, MapPin, Ticket } from 'lucide-react';
import { motion } from 'motion/react';
import type { EventItem } from '../types';
import { formatTicketDate, formatVnd } from '../lib/format';

interface EventCardProps {
  event: EventItem;
  venueName: string;
  city?: string;
  index: number;
  viewMode: 'grid' | 'list';
  isFavorite: boolean;
  onToggleFavorite: (eventId: number) => void;
  onInspect: (event: EventItem) => void;
  onBook: (event: EventItem) => void;
}

export function EventCard({
  event,
  venueName,
  city,
  index,
  viewMode,
  isFavorite,
  onToggleFavorite,
  onInspect,
  onBook,
}: EventCardProps) {
  const dateInfo = formatTicketDate(event.startAt);
  const isAvailable = event.status === 'OPEN' && event.availableTickets > 0;
  const isLowStock = isAvailable && event.availableTickets <= 50;

  const total = Math.max(1, event.totalTickets);
  const soldPercent = Math.min(
    100,
    Math.max(0, Math.round(((total - event.availableTickets) / total) * 100))
  );

  let statusLabel = 'Đang bán';
  let statusColor = 'var(--success)';
  let statusBg = 'var(--success-bg)';

  if (event.status !== 'OPEN') {
    statusLabel = 'Ngừng bán';
    statusColor = 'var(--ink-muted)';
    statusBg = 'var(--surface-elevated)';
  } else if (event.availableTickets <= 0) {
    statusLabel = 'Hết vé';
    statusColor = 'var(--danger)';
    statusBg = 'var(--danger-bg)';
  } else if (isLowStock) {
    statusLabel = 'Sắp hết vé';
    statusColor = 'var(--warning)';
    statusBg = 'var(--warning-bg)';
  }

  const FALLBACK_IMAGES = [
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1000&q=80',
    'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1000&q=80',
    'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1000&q=80',
    'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1000&q=80',
  ];

  const posterSrc =
    event.imageUrl || FALLBACK_IMAGES[event.id % FALLBACK_IMAGES.length];

  if (viewMode === 'list') {
    return (
      <motion.article
        initial={{ opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: '-30px' }}
        transition={{ duration: 0.3, delay: Math.min(index * 0.04, 0.2), ease: [0.23, 1, 0.32, 1] }}
        className="group flex flex-col overflow-hidden rounded-2xl border shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg md:flex-row"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Left Poster */}
        <div className="relative h-48 w-full shrink-0 overflow-hidden md:h-auto md:w-72">
          <img
            src={posterSrc}
            alt={event.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

          <div
            className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur-sm"
            style={{ backgroundColor: statusBg, color: statusColor }}
          >
            <span className={`h-1.5 w-1.5 rounded-full bg-current ${isLowStock ? 'animate-pulse' : ''}`} />
            <span>{statusLabel}</span>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={() => onToggleFavorite(event.id)}
            aria-label={isFavorite ? 'Bỏ lưu sự kiện' : 'Lưu sự kiện'}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/65"
          >
            <Heart
              className={`h-4 w-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-white'}`}
            />
          </motion.button>

          <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5">
            {event.category && (
              <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
                {event.category}
              </span>
            )}
            {city && (
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                {city}
              </span>
            )}
          </div>
        </div>

        {/* Center Info */}
        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <button
              type="button"
              onClick={() => onInspect(event)}
              className="text-left text-lg font-extrabold leading-snug transition-colors hover:text-[var(--accent)]"
            >
              {event.title}
            </button>

            <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs sm:text-sm" style={{ color: 'var(--ink-muted)' }}>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>
                  {dateInfo.weekday}, {dateInfo.time}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>
                  {venueName}
                  {event.location ? ` · ${event.location}` : ''}
                </span>
              </span>
            </div>

            {event.description && (
              <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--ink-muted)' }}>
                {event.description}
              </p>
            )}
          </div>

          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span style={{ color: 'var(--ink-muted)' }}>Đã bán {soldPercent}%</span>
              <span className="font-mono-num font-semibold" style={{ color: 'var(--ink)' }}>
                Còn {event.availableTickets} / {event.totalTickets} vé
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-elevated)' }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${soldPercent}%`,
                  backgroundColor: isLowStock ? 'var(--warning)' : 'var(--accent)',
                }}
              />
            </div>
          </div>
        </div>

        {/* Right Boarding-Pass Stub */}
        <div
          className="flex shrink-0 flex-row items-center justify-between gap-4 border-t-2 border-dashed p-5 md:w-56 md:flex-col md:items-stretch md:justify-between md:border-l-2 md:border-t-0"
          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface-elevated)' }}
        >
          <div className="flex items-center gap-3 md:flex-col md:items-start md:gap-1">
            <div className="text-xs font-bold uppercase" style={{ color: 'var(--accent)' }}>
              {dateInfo.day} {dateInfo.month}
            </div>
            <div className="font-mono-num text-xl font-extrabold" style={{ color: 'var(--ink)' }}>
              {formatVnd(event.ticketPrice)}
            </div>
          </div>

          <div className="flex items-center gap-2 md:flex-col md:items-stretch">
            <button
              type="button"
              onClick={() => onInspect(event)}
              className="h-9 rounded-lg border px-3 text-xs font-semibold transition-colors hover:bg-[var(--surface)]"
              style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
            >
              Chi tiết
            </button>
            <button
              type="button"
              disabled={!isAvailable}
              onClick={() => onBook(event)}
              className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${
                isAvailable ? 'btn-shimmer' : ''
              }`}
              style={{
                backgroundColor: isAvailable ? 'var(--accent)' : 'var(--border)',
                color: isAvailable ? 'var(--on-accent)' : 'var(--ink-muted)',
              }}
            >
              <span>{isAvailable ? 'Đặt vé' : 'Hết vé'}</span>
              {isAvailable && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </motion.article>
    );
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.25), ease: [0.23, 1, 0.32, 1] }}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border shadow-xs transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Top Poster */}
      <div
        onClick={() => onInspect(event)}
        className="relative h-56 cursor-pointer overflow-hidden"
      >
        <img
          src={posterSrc}
          alt={event.title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
        <span className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 px-3.5 py-1.5 text-xs font-semibold text-white opacity-0 backdrop-blur-sm transition-opacity duration-300 group-hover:opacity-100">
          Xem chi tiết
        </span>

        {/* Status Pill */}
        <div
          className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold backdrop-blur-sm"
          style={{ backgroundColor: statusBg, color: statusColor }}
        >
          <span className={`h-1.5 w-1.5 rounded-full bg-current ${isLowStock ? 'animate-pulse' : ''}`} />
          <span>{statusLabel}</span>
        </div>

        {/* Favorite Heart */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.85 }}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(event.id);
          }}
          aria-label={isFavorite ? 'Bỏ lưu sự kiện' : 'Lưu sự kiện'}
          className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition-colors hover:bg-black/65"
        >
          <Heart
            className={`h-4 w-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-white'}`}
          />
        </motion.button>

        {/* Bottom Category + City Pills */}
        <div className="absolute bottom-3 left-3.5 right-16 flex flex-wrap gap-1.5">
          {event.category && (
            <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-sm">
              {event.category}
            </span>
          )}
          {city && (
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
              {city}
            </span>
          )}
        </div>

        {/* Floating Date Stamp */}
        <div
          className="absolute bottom-3 right-3.5 rounded-xl px-2.5 py-1.5 text-center shadow-md"
          style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
        >
          <div className="font-mono-num text-base font-extrabold leading-none">{dateInfo.day}</div>
          <div className="mt-0.5 text-[10px] font-bold uppercase" style={{ color: 'var(--accent)' }}>
            {dateInfo.month}
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="flex flex-1 flex-col p-5">
        <button
          type="button"
          onClick={() => onInspect(event)}
          className="line-clamp-2 text-left text-base font-extrabold leading-snug transition-colors hover:text-[var(--accent)]"
        >
          {event.title}
        </button>

        <div className="mt-3 flex flex-col gap-1.5 text-xs sm:text-sm" style={{ color: 'var(--ink-muted)' }}>
          <div className="flex items-center gap-2">
            <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>
              {dateInfo.weekday}, {dateInfo.time}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="truncate">
              {venueName}
              {event.location ? ` · ${event.location}` : ''}
            </span>
          </div>
        </div>

        {event.description && (
          <p className="mt-3 line-clamp-2 text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            {event.description}
          </p>
        )}

        {/* Ticket Sales Progress */}
        <div className="mt-auto pt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium">
            <span className="inline-flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
              <Ticket className="h-3 w-3" style={{ color: 'var(--accent)' }} />
              <span>Đã bán {soldPercent}%</span>
            </span>
            <span className="font-mono-num font-semibold" style={{ color: 'var(--ink)' }}>
              Còn {event.availableTickets} vé
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-elevated)' }}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${soldPercent}%`,
                backgroundColor: isLowStock ? 'var(--warning)' : 'var(--accent)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Perforated Footer */}
      <div className="ticket-notch-row flex items-center justify-between gap-2 px-5 py-3.5">
        <div>
          <div className="text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
            Giá vé
          </div>
          <div className="font-mono-num text-base font-extrabold" style={{ color: 'var(--ink)' }}>
            {formatVnd(event.ticketPrice)}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onInspect(event)}
            className="h-9 rounded-lg border px-3 text-xs font-semibold transition-colors hover:bg-[var(--surface-elevated)]"
            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
          >
            Chi tiết
          </button>
          <button
            type="button"
            disabled={!isAvailable}
            onClick={() => onBook(event)}
            className={`inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 ${
              isAvailable ? 'btn-shimmer' : ''
            }`}
            style={{
              backgroundColor: isAvailable ? 'var(--accent)' : 'var(--surface-elevated)',
              color: isAvailable ? 'var(--on-accent)' : 'var(--ink-muted)',
            }}
          >
            <span>{isAvailable ? 'Đặt vé' : 'Hết vé'}</span>
            {isAvailable && (
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            )}
          </button>
        </div>
      </div>
    </motion.article>
  );
}
