import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  Ticket,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { EventItem, Venue } from '../types';
import { formatTicketDate, formatVnd } from '../lib/format';

interface SpotlightSectionProps {
  events: EventItem[];
  venues: Venue[];
  onBookEvent: (event: EventItem) => void;
  onOpenDetail: (event: EventItem) => void;
}

const AUTO_ADVANCE_MS = 4500;

function useCountdown(targetIso: string | null | undefined) {
  const [parts, setParts] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    if (!targetIso) return;
    const normalized =
      targetIso.includes(' ') && !targetIso.includes('T')
        ? targetIso.replace(' ', 'T')
        : targetIso;
    const targetMs = new Date(normalized).getTime();
    if (Number.isNaN(targetMs)) return;

    const update = () => {
      const diff = Math.max(0, targetMs - Date.now());
      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
      const minutes = Math.floor((diff / (1000 * 60)) % 60);
      const seconds = Math.floor((diff / 1000) % 60);
      setParts({ days, hours, minutes, seconds });
    };

    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  return parts;
}

export function SpotlightSection({
  events,
  venues,
  onBookEvent,
  onOpenDetail,
}: SpotlightSectionProps) {
  const spotlightEvents = events
    .filter((e) => e.status === 'OPEN' && e.availableTickets > 0)
    .slice(0, 3);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const safeIndex = spotlightEvents.length > 0 ? activeIndex % spotlightEvents.length : 0;
  const current = spotlightEvents[safeIndex] ?? null;
  const countdown = useCountdown(current?.startAt);

  useEffect(() => {
    if (spotlightEvents.length <= 1 || isPaused) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % spotlightEvents.length);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(timer);
  }, [spotlightEvents.length, isPaused]);

  if (!current) return null;

  const venue = venues.find((v) => v.id === current.venueId);
  const dateInfo = formatTicketDate(current.startAt);
  const soldPercent = Math.max(
    8,
    Math.min(
      100,
      Math.round(
        ((current.totalTickets - current.availableTickets) /
          Math.max(1, current.totalTickets)) *
          100
      )
    )
  );

  const handlePrev = () =>
    setActiveIndex((prev) => (prev - 1 + spotlightEvents.length) % spotlightEvents.length);
  const handleNext = () =>
    setActiveIndex((prev) => (prev + 1) % spotlightEvents.length);

  return (
    <section className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase"
              style={{ color: 'var(--accent)' }}
            >
              <Flame className="h-4 w-4" />
              <span>Sự kiện tiêu điểm</span>
            </div>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Đêm diễn được săn đón nhất
            </h2>
          </div>

          {spotlightEvents.length > 1 && (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5" aria-label="Tiến trình sự kiện tiêu điểm">
                {spotlightEvents.map((ev, idx) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Chọn sự kiện tiêu điểm ${idx + 1}`}
                    className="h-2 rounded-full transition-all duration-300"
                    style={{
                      width: idx === safeIndex ? '24px' : '8px',
                      backgroundColor: idx === safeIndex ? 'var(--accent)' : 'var(--border-strong)',
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Sự kiện tiêu điểm trước"
                className="flex h-9 w-9 items-center justify-center rounded-full border transition-colors hover:bg-[var(--surface-elevated)] active:scale-95"
                style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Sự kiện tiêu điểm tiếp theo"
                className="flex h-9 w-9 items-center justify-center rounded-full border transition-colors hover:bg-[var(--surface-elevated)] active:scale-95"
                style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Oversized Widescreen Spotlight Card */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="relative overflow-hidden rounded-3xl border shadow-lg"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          {/* Prominent Auto-Advance Timer Bar along top of banner */}
          {spotlightEvents.length > 1 && (
            <div
              className="relative h-1.5 w-full overflow-hidden"
              style={{ backgroundColor: 'var(--surface-elevated)' }}
            >
              {!isPaused ? (
                <motion.div
                  key={`banner-timer-${safeIndex}`}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                  style={{ transformOrigin: '0% 50%', backgroundColor: 'var(--accent)' }}
                  className="h-full w-full"
                />
              ) : (
                <div
                  className="h-full w-full opacity-40"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
              className="grid lg:grid-cols-12"
            >
              {/* Left 7 Cols: Giant Poster + Live Countdown */}
              <div
                onClick={() => onOpenDetail(current)}
                className="group relative min-h-[300px] cursor-pointer overflow-hidden sm:min-h-[380px] lg:col-span-7 lg:min-h-[460px]"
              >
                <img
                  src={
                    current.imageUrl ||
                    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=85'
                  }
                  alt={current.title}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/15" />

                {/* Top Badges */}
                <div className="absolute left-5 top-5 flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold text-white shadow-sm"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    <span>{current.category || 'Tiêu điểm'}</span>
                  </span>
                  {current.availableTickets <= 50 && (
                    <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-neutral-950">
                      Sắp hết vé
                    </span>
                  )}
                </div>

                {/* Live Countdown Overlay */}
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
                  <div className="glass-panel inline-flex items-center gap-3 rounded-2xl px-4 py-2.5 text-white">
                    <Clock className="h-4 w-4 text-amber-400" />
                    <div className="flex items-center gap-2.5">
                      {[
                        { val: countdown.days, label: 'Ngày' },
                        { val: countdown.hours, label: 'Giờ' },
                        { val: countdown.minutes, label: 'Phút' },
                        { val: countdown.seconds, label: 'Giây' },
                      ].map((unit, i) => (
                        <div key={unit.label} className="flex items-center gap-2.5">
                          <div className="text-center">
                            <div className="font-mono-num text-lg font-extrabold leading-none sm:text-xl">
                              {String(unit.val).padStart(2, '0')}
                            </div>
                            <div className="mt-0.5 text-[10px] uppercase text-white/70">
                              {unit.label}
                            </div>
                          </div>
                          {i < 3 && <span className="text-white/40">:</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Editorial Ticket Details */}
              <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5 lg:p-10">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div
                      className="inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold"
                      style={{ backgroundColor: 'var(--amber-soft)', color: 'var(--amber)' }}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>
                        {dateInfo.day} {dateInfo.month} · {dateInfo.weekday}, {dateInfo.time}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenDetail(current)}
                    className="mt-4 text-left text-2xl font-extrabold leading-tight tracking-tight transition-colors hover:text-[var(--accent)] sm:text-3xl"
                  >
                    {current.title}
                  </button>

                  <p
                    className="mt-3 text-sm leading-relaxed sm:text-base"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {current.description}
                  </p>

                  <div className="mt-5 flex items-center gap-2 text-sm font-medium">
                    <MapPin className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span>
                      {venue ? `${venue.name} – ${venue.city ?? ''}` : 'Địa điểm đang cập nhật'}
                      {current.location ? ` · ${current.location}` : ''}
                    </span>
                  </div>

                  {/* Ticket Progress */}
                  <div className="mt-6">
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                      <span style={{ color: 'var(--ink-muted)' }}>Tình trạng vé</span>
                      <span className="font-mono-num" style={{ color: 'var(--ink)' }}>
                        Còn {current.availableTickets} / {current.totalTickets} vé
                      </span>
                    </div>
                    <div
                      className="h-2.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--surface-elevated)' }}
                    >
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${soldPercent}%` }}
                        transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
                        className="h-full rounded-full"
                        style={{ backgroundColor: 'var(--accent)' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Price + Actions */}
                <div
                  className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t pt-6"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div>
                    <div className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                      Giá vé niêm yết
                    </div>
                    <div
                      className="font-mono-num text-2xl font-extrabold sm:text-3xl"
                      style={{ color: 'var(--ink)' }}
                    >
                      {formatVnd(current.ticketPrice)}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(current)}
                      className="h-12 rounded-xl border px-4 text-sm font-semibold transition-colors hover:bg-[var(--surface-elevated)]"
                      style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                    >
                      Xem chi tiết
                    </button>
                    <button
                      type="button"
                      onClick={() => onBookEvent(current)}
                      className="btn-shimmer inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-6 text-sm font-semibold text-white transition-transform active:scale-[0.97]"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <span>Đặt vé ngay</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Interactive 3-Event Selector Strip with Auto-Progress */}
        {spotlightEvents.length > 1 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {spotlightEvents.map((ev, idx) => {
              const active = idx === safeIndex;
              const d = formatTicketDate(ev.startAt);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onMouseEnter={() => {
                    setActiveIndex(idx);
                    setIsPaused(true);
                  }}
                  onMouseLeave={() => setIsPaused(false)}
                  onClick={() => setActiveIndex(idx)}
                  className="relative flex items-center gap-3.5 overflow-hidden rounded-2xl border p-3 text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--surface)' : 'var(--surface-elevated)',
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="spotlight-active-ring"
                      transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
                      className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-[var(--accent)]"
                    />
                  )}
                  <img
                    src={
                      ev.imageUrl ||
                      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=400&q=70'
                    }
                    alt={ev.title}
                    className="h-14 w-16 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--accent)' }}>
                      {d.day} {d.month} · {ev.category || 'Sự kiện'}
                    </div>
                    <div className="mt-0.5 truncate text-sm font-bold">{ev.title}</div>
                    <div className="font-mono-num mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {formatVnd(ev.ticketPrice)}
                    </div>
                  </div>

                  {/* Auto-advance progress bar */}
                  {active && !isPaused && (
                    <motion.div
                      key={`progress-${safeIndex}`}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: AUTO_ADVANCE_MS / 1000, ease: 'linear' }}
                      style={{
                        transformOrigin: '0% 50%',
                        backgroundColor: 'var(--accent)',
                      }}
                      className="absolute bottom-0 left-0 right-0 h-[3px]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
