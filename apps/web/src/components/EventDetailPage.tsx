import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Heart,
  MapPin,
  QrCode,
  Share2,
  ShieldCheck,
  Ticket,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import type { EventItem, Venue } from '../types';
import { formatDateTime, formatTicketDate, formatVnd } from '../lib/format';

interface EventDetailPageProps {
  event: EventItem;
  venue: Venue | null;
  relatedEvents: EventItem[];
  venues: Venue[];
  onBack: () => void;
  onBook: (event: EventItem) => void;
  onSelectEvent: (event: EventItem) => void;
}

const FAVORITES_KEY = 'eb_favorites_v1';

const FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=85',
  'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1400&q=85',
  'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1400&q=85',
  'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1400&q=85',
];

export function EventDetailPage({
  event,
  venue,
  relatedEvents,
  venues,
  onBack,
  onBook,
  onSelectEvent,
}: EventDetailPageProps) {
  const [isFavorite, setIsFavorite] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      const list = raw ? (JSON.parse(raw) as number[]) : [];
      setIsFavorite(list.includes(event.id));
    } catch {
      setIsFavorite(false);
    }
  }, [event.id]);

  const toggleFavorite = () => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      const list = raw ? (JSON.parse(raw) as number[]) : [];
      const next = list.includes(event.id)
        ? list.filter((id) => id !== event.id)
        : [...list, event.id];
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      setIsFavorite(next.includes(event.id));
      toast.success(next.includes(event.id) ? 'Đã lưu sự kiện' : 'Đã bỏ lưu sự kiện');
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Đã sao chép liên kết sự kiện');
    } catch {
      toast.info('Sao chép liên kết trên thanh địa chỉ trình duyệt');
    }
  };

  const isAvailable = event.status === 'OPEN' && event.availableTickets > 0;
  const total = Math.max(1, event.totalTickets);
  const soldPercent = Math.min(
    100,
    Math.max(0, Math.round(((total - event.availableTickets) / total) * 100))
  );
  const dateInfo = formatTicketDate(event.startAt);
  const coverSrc =
    event.imageUrl || FALLBACK_IMAGES[event.id % FALLBACK_IMAGES.length];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
      className="pb-16"
    >
      {/* Top Cinematic Banner */}
      <div className="relative h-72 overflow-hidden sm:h-96">
        <img src={coverSrc} alt={event.title} className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/35" />

        <div className="absolute inset-x-0 top-5 z-10 mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-black/50 px-4 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/75"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại danh sách</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShare}
              aria-label="Chia sẻ sự kiện"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/75"
            >
              <Share2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleFavorite}
              aria-label={isFavorite ? 'Bỏ lưu sự kiện' : 'Lưu sự kiện'}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition-colors hover:bg-black/75"
            >
              <Heart
                className={`h-4 w-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : 'text-white'}`}
              />
            </button>
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-6 z-10 mx-auto max-w-7xl px-4 text-white sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            {event.category && (
              <span
                className="rounded-full px-3 py-1 text-xs font-bold"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                {event.category}
              </span>
            )}
            <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-sm">
              {isAvailable ? 'Đang mở bán' : event.status !== 'OPEN' ? 'Ngừng bán' : 'Hết vé'}
            </span>
          </div>
          <h1 className="mt-3 max-w-4xl text-2xl font-extrabold leading-tight sm:text-4xl lg:text-5xl">
            {event.title}
          </h1>
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="mx-auto mt-8 grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
        {/* Left 8 Cols */}
        <div className="space-y-8 lg:col-span-8">
          {/* Description */}
          <section
            className="rounded-3xl border p-6 sm:p-8"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-xl font-extrabold">Giới thiệu sự kiện</h2>
            <p
              className="mt-3 text-sm leading-relaxed sm:text-base"
              style={{ color: 'var(--ink-muted)' }}
            >
              {event.description ||
                'Đêm diễn đặc biệt với hệ thống âm thanh ánh sáng tiêu chuẩn quốc tế. Đặt vé trực tuyến ngay để giữ chỗ ngồi tốt nhất.'}
            </p>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                { icon: QrCode, title: 'Vé điện tử QR', desc: 'Check-in nhanh tại cổng' },
                { icon: Clock, title: 'Giữ chỗ 60 giây', desc: 'Chống trùng đơn tự động' },
                { icon: ShieldCheck, title: 'VietQR minh bạch', desc: 'Xác nhận ngay khi nhận tiền' },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl border p-4"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  >
                    <Icon className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                    <div className="mt-2.5 text-sm font-bold">{item.title}</div>
                    <div className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {item.desc}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Time & Venue */}
          <section
            className="rounded-3xl border p-6 sm:p-8"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-xl font-extrabold">Thời gian & Địa điểm</h2>
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              <div
                className="flex items-start gap-3.5 rounded-2xl border p-4"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <Calendar className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent)' }} />
                <div className="text-sm">
                  <div className="font-bold">Bắt đầu</div>
                  <div className="mt-1" style={{ color: 'var(--ink-muted)' }}>
                    {formatDateTime(event.startAt)}
                  </div>
                  {event.endAt && (
                    <div className="mt-1 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      Kết thúc: {formatDateTime(event.endAt)}
                    </div>
                  )}
                </div>
              </div>

              <div
                className="flex items-start gap-3.5 rounded-2xl border p-4"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <MapPin className="mt-0.5 h-5 w-5 shrink-0" style={{ color: 'var(--accent)' }} />
                <div className="text-sm">
                  <div className="font-bold">{venue ? venue.name : 'Địa điểm đang cập nhật'}</div>
                  <div className="mt-1" style={{ color: 'var(--ink-muted)' }}>
                    {venue?.address || venue?.city || event.location || 'Việt Nam'}
                    {event.location ? ` · ${event.location}` : ''}
                  </div>
                  {venue?.capacity && (
                    <div
                      className="mt-1.5 inline-flex items-center gap-1 text-xs"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Sức chứa {venue.capacity.toLocaleString('vi-VN')} chỗ</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Attendance Notes */}
          <section
            className="rounded-3xl border p-6 sm:p-8"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <h2 className="text-xl font-extrabold">Lưu ý khi tham dự</h2>
            <ul className="mt-4 space-y-2.5 text-sm" style={{ color: 'var(--ink-muted)' }}>
              {[
                'Vui lòng có mặt trước giờ diễn 30 phút để làm thủ tục check-in.',
                'Chuẩn bị sẵn mã vé điện tử trong mục “Vé của tôi” để quét tại cổng.',
                'Vé đã thanh toán thành công không hỗ trợ hoàn hủy trừ trường hợp sự kiện bị hủy.',
                'Trẻ em dưới 12 tuổi cần có người lớn đi cùng khi tham gia sự kiện.',
              ].map((note) => (
                <li key={note} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0"
                    style={{ color: 'var(--success)' }}
                  />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Right 4 Cols: Sticky Booking Card */}
        <div className="lg:col-span-4">
          <div
            className="overflow-hidden rounded-3xl border shadow-lg lg:sticky lg:top-24"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="p-6">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase" style={{ color: 'var(--accent)' }}>
                  {dateInfo.day} {dateInfo.month} · {dateInfo.time}
                </span>
                <span className="font-mono-num text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
                  #{event.id}
                </span>
              </div>

              <div className="mt-4">
                <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  Giá vé từ
                </div>
                <div className="font-mono-num mt-0.5 text-3xl font-extrabold" style={{ color: 'var(--ink)' }}>
                  {formatVnd(event.ticketPrice)}
                </div>
              </div>

              <div className="mt-6">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
                    <Ticket className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Đã bán {soldPercent}%</span>
                  </span>
                  <span className="font-mono-num">
                    Còn {event.availableTickets} / {event.totalTickets} vé
                  </span>
                </div>
                <div
                  className="h-2.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--surface-elevated)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${soldPercent}%`, backgroundColor: 'var(--accent)' }}
                  />
                </div>
              </div>
            </div>

            <div className="ticket-notch-row p-6">
              <button
                type="button"
                disabled={!isAvailable}
                onClick={() => onBook(event)}
                className="btn-shimmer inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white transition-transform active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <span>{isAvailable ? 'Đặt vé ngay' : 'Đã hết vé'}</span>
                {isAvailable && <ArrowRight className="h-4 w-4" />}
              </button>
              <p className="mt-3 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                Áp dụng mã giảm giá ở bước tiếp theo
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Related Events */}
      {relatedEvents.length > 0 && (
        <div className="mx-auto mt-14 max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-xl font-extrabold sm:text-2xl">Sự kiện khác có thể bạn thích</h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {relatedEvents.map((ev) => {
              const v = venues.find((x) => x.id === ev.venueId);
              const img = ev.imageUrl || FALLBACK_IMAGES[ev.id % FALLBACK_IMAGES.length];
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className="group flex flex-col overflow-hidden rounded-2xl border text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  <div className="relative h-44 w-full overflow-hidden">
                    <img
                      src={img}
                      alt={ev.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                        {ev.category || 'Sự kiện'}
                      </div>
                      <h3 className="mt-1 line-clamp-2 text-base font-bold">{ev.title}</h3>
                      <div className="mt-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {v ? v.name : 'Địa điểm đang cập nhật'}
                      </div>
                    </div>
                    <div className="font-mono-num mt-3 text-base font-extrabold">
                      {formatVnd(ev.ticketPrice)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </motion.div>
  );
}
