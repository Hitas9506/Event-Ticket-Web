import { ArrowUpRight, MapPin, Users } from 'lucide-react';
import { motion } from 'motion/react';
import type { EventItem, Venue } from '../types';

interface VenuesSectionProps {
  venues: Venue[];
  events: EventItem[];
  onSelectVenue: (venueId: number) => void;
}

export function VenuesSection({ venues, events, onSelectVenue }: VenuesSectionProps) {
  return (
    <section id="dia-diem" className="py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="text-xs font-bold tracking-wider uppercase" style={{ color: 'var(--accent)' }}>
              Đối tác địa điểm
            </div>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Những sân khấu hàng đầu
            </h2>
          </div>
          <p className="max-w-md text-sm" style={{ color: 'var(--ink-muted)' }}>
            Chọn một địa điểm bên dưới để lọc nhanh các đêm diễn sắp tới tại đó.
          </p>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {venues.map((venue, idx) => {
            const count = events.filter((e) => e.venueId === venue.id).length;
            return (
              <motion.button
                key={venue.id}
                type="button"
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.35, delay: idx * 0.06, ease: [0.23, 1, 0.32, 1] }}
                onClick={() => {
                  onSelectVenue(venue.id);
                  document.getElementById('su-kien')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="group flex flex-col overflow-hidden rounded-2xl border text-left shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-xl active:scale-[0.99]"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div className="relative h-48 w-full overflow-hidden">
                  <img
                    src={
                      venue.imageUrl ||
                      'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=900&q=80'
                    }
                    alt={venue.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                  <span className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-neutral-900 opacity-0 transition-opacity group-hover:opacity-100">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                  <div className="absolute bottom-3 left-3 right-3 text-white">
                    <div className="text-sm font-bold leading-snug">{venue.name}</div>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span className="truncate">{venue.city || venue.address || 'Việt Nam'}</span>
                  </div>
                  <div className="flex items-center justify-between border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      <span>{venue.capacity ? `${venue.capacity.toLocaleString('vi-VN')} chỗ` : 'Đa dạng'}</span>
                    </span>
                    <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                      {count} sự kiện
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
