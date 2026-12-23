import { useState } from 'react';
import {
  Edit3,
  Heart,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Ticket,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { EventItem, Venue } from '../types';
import { formatDateTime, formatVnd, stripVietnameseTones } from '../lib/format';
import { EventCard } from './EventCard';

export type SortMode = 'soonest' | 'cheapest' | 'priciest';
export type StatusFilter = 'all' | 'open' | 'low' | 'saved';
export type PriceFilter = 'all' | 'under500' | '500to1m' | 'over1m';

const FAVORITES_KEY = 'eb_favorites_v1';

interface EventsSectionProps {
  events: EventItem[];
  venues: Venue[];
  loading: boolean;
  error: string | null;
  isAdmin: boolean;
  searchQuery: string;
  sortMode: SortMode;
  statusFilter: StatusFilter;
  selectedCategory: string;
  selectedVenueId: number | null;
  onSearchChange: (q: string) => void;
  onSortChange: (s: SortMode) => void;
  onStatusFilterChange: (f: StatusFilter) => void;
  onCategoryChange: (cat: string) => void;
  onClearVenueFilter: () => void;
  onRefresh: () => void;
  onOpenEventDetail: (event: EventItem) => void;
  onBookEvent: (event: EventItem) => void;
  onCreateEvent: () => void;
  onEditEvent: (event: EventItem) => void;
  onDeleteEvent: (event: EventItem) => void;
}

export function EventsSection({
  events,
  venues,
  loading,
  error,
  isAdmin,
  searchQuery,
  sortMode,
  statusFilter,
  selectedCategory,
  selectedVenueId,
  onSearchChange,
  onSortChange,
  onStatusFilterChange,
  onCategoryChange,
  onClearVenueFilter,
  onRefresh,
  onOpenEventDetail,
  onBookEvent,
  onCreateEvent,
  onEditEvent,
  onDeleteEvent,
}: EventsSectionProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [adminTableMode, setAdminTableMode] = useState(false);
  const [priceFilter, setPriceFilter] = useState<PriceFilter>('all');
  const [favorites, setFavorites] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });

  const toggleFavorite = (eventId: number) => {
    setFavorites((prev) => {
      const next = prev.includes(eventId)
        ? prev.filter((id) => id !== eventId)
        : [...prev, eventId];
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const getVenue = (id: number | null) => venues.find((x) => x.id === id) ?? null;

  const getVenueName = (id: number | null) => {
    const v = getVenue(id);
    return v ? `${v.name}${v.city ? ` – ${v.city}` : ''}` : id ? `Địa điểm #${id}` : 'Đang cập nhật';
  };

  const normalizedQuery = stripVietnameseTones(searchQuery.trim());

  const filtered = events
    .filter((ev) => {
      if (selectedVenueId !== null && ev.venueId !== selectedVenueId) return false;
      if (selectedCategory !== 'all' && (ev.category || '') !== selectedCategory) return false;
      if (statusFilter === 'open' && !(ev.status === 'OPEN' && ev.availableTickets > 0)) return false;
      if (
        statusFilter === 'low' &&
        !(ev.status === 'OPEN' && ev.availableTickets > 0 && ev.availableTickets <= 50)
      ) {
        return false;
      }
      if (statusFilter === 'saved' && !favorites.includes(ev.id)) return false;

      if (priceFilter === 'under500' && ev.ticketPrice >= 500000) return false;
      if (priceFilter === '500to1m' && (ev.ticketPrice < 500000 || ev.ticketPrice > 1000000)) {
        return false;
      }
      if (priceFilter === 'over1m' && ev.ticketPrice <= 1000000) return false;

      if (!normalizedQuery) return true;
      const haystack = stripVietnameseTones(
        `${ev.title} ${ev.location} ${getVenueName(ev.venueId)} ${ev.category ?? ''}`
      );
      return haystack.includes(normalizedQuery);
    })
    .sort((a, b) => {
      if (sortMode === 'cheapest') return a.ticketPrice - b.ticketPrice;
      if (sortMode === 'priciest') return b.ticketPrice - a.ticketPrice;
      return String(a.startAt || '9999').localeCompare(String(b.startAt || '9999'));
    });

  const categories = ['all', 'Live Concert', 'Giao hưởng', 'Hài độc thoại', 'Hội nghị', 'Acoustic', 'EDM'];

  const sortOptions: { id: SortMode; label: string }[] = [
    { id: 'soonest', label: 'Sắp diễn ra' },
    { id: 'cheapest', label: 'Giá thấp nhất' },
    { id: 'priciest', label: 'Giá cao nhất' },
  ];

  const filterChips: { id: StatusFilter; label: string }[] = [
    { id: 'all', label: 'Tất cả' },
    { id: 'open', label: 'Đang mở bán' },
    { id: 'low', label: 'Sắp hết vé' },
    ...(favorites.length > 0 ? [{ id: 'saved' as const, label: `Đã lưu (${favorites.length})` }] : []),
  ];

  const priceOptions: { id: PriceFilter; label: string }[] = [
    { id: 'all', label: 'Mọi mức giá' },
    { id: 'under500', label: 'Dưới 500k' },
    { id: '500to1m', label: '500k – 1tr' },
    { id: 'over1m', label: 'Trên 1tr' },
  ];

  return (
    <section id="su-kien" className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div
          className="flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Sự kiện đang mở bán
              </h2>
              <span
                className="font-mono-num rounded-full px-2.5 py-0.5 text-xs font-bold"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {filtered.length}
              </span>
            </div>
            <p className="mt-1 text-sm" style={{ color: 'var(--ink-muted)' }}>
              Chọn đêm diễn phù hợp và giữ chỗ ngay trước khi hết vé.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <div
                className="inline-flex rounded-lg border p-0.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setAdminTableMode(false)}
                  className="rounded-md px-2.5 py-1.5 transition-colors"
                  style={{
                    backgroundColor: !adminTableMode ? 'var(--surface)' : 'transparent',
                    color: !adminTableMode ? 'var(--ink)' : 'var(--ink-muted)',
                  }}
                >
                  Dạng thẻ
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTableMode(true)}
                  className="rounded-md px-2.5 py-1.5 transition-colors"
                  style={{
                    backgroundColor: adminTableMode ? 'var(--surface)' : 'transparent',
                    color: adminTableMode ? 'var(--ink)' : 'var(--ink-muted)',
                  }}
                >
                  Bảng quản trị
                </button>
              </div>
            )}

            {(!isAdmin || !adminTableMode) && (
              <div
                className="inline-flex rounded-lg border p-0.5"
                style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Xem dạng lưới"
                  className="flex h-8 w-8 items-center justify-center rounded-md transition-colors"
                  style={{
                    backgroundColor: viewMode === 'grid' ? 'var(--surface)' : 'transparent',
                    color: viewMode === 'grid' ? 'var(--ink)' : 'var(--ink-muted)',
                  }}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="Xem dạng danh sách"
                  className="flex h-8 w-8 items-center justify-center rounded-md transition-colors"
                  style={{
                    backgroundColor: viewMode === 'list' ? 'var(--surface)' : 'transparent',
                    color: viewMode === 'list' ? 'var(--ink)' : 'var(--ink-muted)',
                  }}
                >
                  <List className="h-4 w-4" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-[var(--surface-elevated)] active:scale-95"
              style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={onCreateEvent}
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold transition-transform active:scale-[0.97]"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                <Plus className="h-4 w-4" />
                <span>Tạo sự kiện</span>
              </button>
            )}
          </div>
        </div>

        {/* Category Pills with Live Counts */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            const count =
              cat === 'all'
                ? events.length
                : events.filter((e) => (e.category || '') === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => onCategoryChange(cat)}
                className="relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors"
                style={{
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  color: active ? 'var(--on-accent)' : 'var(--ink-muted)',
                }}
              >
                {active && (
                  <motion.span
                    layoutId="category-pill"
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="absolute inset-0 rounded-full"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                )}
                <span className="relative z-10">{cat === 'all' ? 'Tất cả thể loại' : cat}</span>
                <span className="font-mono-num relative z-10 opacity-75">· {count}</span>
              </button>
            );
          })}
        </div>

        {/* Status, Price, Search & Sort Controls */}
        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {filterChips.map((chip) => {
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => onStatusFilterChange(chip.id)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--ink)' : 'var(--surface)',
                    borderColor: active ? 'var(--ink)' : 'var(--border)',
                    color: active ? 'var(--bg)' : 'var(--ink-muted)',
                  }}
                >
                  {chip.id === 'saved' && <Heart className="h-3 w-3 fill-rose-500 text-rose-500" />}
                  <span>{chip.label}</span>
                </button>
              );
            })}

            <select
              value={priceFilter}
              onChange={(e) => setPriceFilter(e.target.value as PriceFilter)}
              aria-label="Lọc theo mức giá"
              className="h-8 rounded-full border px-3 text-xs font-semibold outline-none"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--ink)',
              }}
            >
              {priceOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            {selectedVenueId !== null && (
              <button
                type="button"
                onClick={onClearVenueFilter}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                <span>Địa điểm: {getVenueName(selectedVenueId)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--ink-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Tìm tên sự kiện…"
                className="h-9 w-full rounded-lg border pl-9 pr-3 text-sm outline-none sm:w-56"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                  color: 'var(--ink)',
                }}
              />
            </div>

            <div
              className="inline-flex rounded-lg border p-1"
              style={{ backgroundColor: 'var(--surface-elevated)', borderColor: 'var(--border)' }}
            >
              {sortOptions.map((opt) => {
                const active = sortMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSortChange(opt.id)}
                    className="relative whitespace-nowrap rounded-md px-3 py-1 text-xs font-semibold transition-colors"
                    style={{ color: active ? 'var(--ink)' : 'var(--ink-muted)' }}
                  >
                    {active && (
                      <motion.span
                        layoutId="events-sort-pill"
                        transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                        className="absolute inset-0 rounded-md shadow-xs"
                        style={{ backgroundColor: 'var(--surface)' }}
                      />
                    )}
                    <span className="relative z-10">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div
            className="mt-6 flex items-center justify-between gap-4 rounded-xl border p-4 text-sm"
            style={{
              backgroundColor: 'var(--danger-bg)',
              borderColor: 'var(--danger)',
              color: 'var(--danger)',
            }}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={onRefresh}
              className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold underline"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Loading / Empty / Data */}
        {loading && events.length === 0 ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-96 animate-pulse rounded-2xl border"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div
            className="mt-8 flex flex-col items-center justify-center rounded-2xl border py-14 text-center"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <Ticket className="h-10 w-10" style={{ color: 'var(--ink-muted)' }} />
            <h3 className="mt-3 text-base font-bold">Không tìm thấy sự kiện phù hợp</h3>
            <p className="mt-1 text-sm" style={{ color: 'var(--ink-muted)' }}>
              Thử đổi từ khóa hoặc xóa bộ lọc đang áp dụng.
            </p>
            {(searchQuery ||
              statusFilter !== 'all' ||
              selectedCategory !== 'all' ||
              priceFilter !== 'all' ||
              selectedVenueId !== null) && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onStatusFilterChange('all');
                  onCategoryChange('all');
                  setPriceFilter('all');
                  onClearVenueFilter();
                }}
                className="mt-4 rounded-lg px-4 py-2 text-sm font-semibold"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        ) : isAdmin && adminTableMode ? (
          <div
            className="mt-8 overflow-hidden rounded-2xl border"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead
                  className="border-b text-xs uppercase"
                  style={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  <tr>
                    <th className="px-4 py-3 font-semibold">ID</th>
                    <th className="px-4 py-3 font-semibold">Tên sự kiện</th>
                    <th className="px-4 py-3 font-semibold">Thời gian</th>
                    <th className="px-4 py-3 font-semibold">Địa điểm</th>
                    <th className="px-4 py-3 font-semibold">Giá vé</th>
                    <th className="px-4 py-3 font-semibold">Vé còn</th>
                    <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                  {filtered.map((ev) => (
                    <tr key={ev.id} className="hover:bg-[var(--surface-elevated)]">
                      <td className="font-mono-num px-4 py-3 text-xs" style={{ color: 'var(--ink-muted)' }}>
                        #{ev.id}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        <button
                          type="button"
                          onClick={() => onOpenEventDetail(ev)}
                          className="text-left transition-colors hover:text-[var(--accent)]"
                        >
                          {ev.title}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {formatDateTime(ev.startAt)}
                      </td>
                      <td className="px-4 py-3 text-xs">{getVenueName(ev.venueId)}</td>
                      <td className="font-mono-num px-4 py-3 font-semibold">
                        {formatVnd(ev.ticketPrice)}
                      </td>
                      <td className="font-mono-num px-4 py-3 text-xs">
                        {ev.availableTickets} / {ev.totalTickets}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onBookEvent(ev)}
                            className="rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-[var(--accent-soft)]"
                            style={{ borderColor: 'var(--border)', color: 'var(--accent)' }}
                          >
                            Đặt hộ
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditEvent(ev)}
                            aria-label={`Sửa ${ev.title}`}
                            className="rounded-lg border p-1.5 hover:bg-[var(--surface-elevated)]"
                            style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEvent(ev)}
                            aria-label={`Xóa ${ev.title}`}
                            className="rounded-lg border p-1.5 hover:bg-[var(--danger-bg)]"
                            style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div
            className={
              viewMode === 'list'
                ? 'mt-8 flex flex-col gap-5'
                : 'mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3'
            }
          >
            {filtered.map((ev, idx) => (
              <EventCard
                key={ev.id}
                event={ev}
                venueName={getVenueName(ev.venueId)}
                city={getVenue(ev.venueId)?.city}
                index={idx}
                viewMode={viewMode}
                isFavorite={favorites.includes(ev.id)}
                onToggleFavorite={toggleFavorite}
                onInspect={onOpenEventDetail}
                onBook={onBookEvent}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
