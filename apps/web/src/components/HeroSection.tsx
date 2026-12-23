import { useState, type FormEvent } from 'react';
import { ArrowRight, Search, ShieldCheck, Sparkles, Ticket, Zap } from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';

interface HeroSectionProps {
  onQuickSearch: (keyword: string) => void;
  onSelectCategory: (category: string) => void;
}

const QUICK_CATEGORIES = [
  'Live Concert',
  'Giao hưởng',
  'Hài độc thoại',
  'Hội nghị',
  'Acoustic',
  'EDM',
];

const MARQUEE_ITEMS = [
  'Symphony of Hanoi · Nhà hát Lớn',
  'Sóng Âm Indie Festival 2026 · Mỹ Đình',
  'Vietnam Tech & AI Summit 2027',
  'Đêm Hài Độc Thoại · Nhà hát Hòa Bình',
  'Electronic Night — Neon Horizon',
  'Thanh toán VietQR · Xác nhận tức thì',
];

export function HeroSection({ onQuickSearch, onSelectCategory }: HeroSectionProps) {
  const [query, setQuery] = useState('');
  const { scrollY } = useScroll();
  const bgY = useTransform(scrollY, [0, 700], [0, 120]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    onQuickSearch(query.trim());
    document.getElementById('su-kien')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCategoryClick = (cat: string) => {
    onSelectCategory(cat);
    document.getElementById('su-kien')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section
      id="trang-chu"
      className="hero-mesh-bg relative overflow-hidden text-white"
    >
      {/* Full-bleed parallax concert backdrop */}
      <motion.div
        style={{ y: bgY }}
        className="pointer-events-none absolute inset-0 opacity-40"
      >
        <img
          src="https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1920&q=85"
          alt=""
          className="h-full w-full object-cover object-center"
        />
      </motion.div>

      {/* Editorial gradient scrim */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(14,13,20,0.55) 0%, rgba(14,13,20,0.78) 65%, rgba(14,13,20,0.98) 100%)',
        }}
      />

      {/* Main Hero Content */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 pb-14 pt-16 sm:px-6 sm:pb-20 sm:pt-24 lg:px-8 lg:pb-24 lg:pt-28">
        <div className="mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
            className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-white/90 backdrop-blur-md"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Mùa sự kiện 2026 · Giữ chỗ tức thì trong 60 giây</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.06, ease: [0.23, 1, 0.32, 1] }}
            className="text-4xl font-extrabold tracking-tight text-white sm:text-6xl lg:text-[4.25rem] lg:leading-[1.08]"
          >
            Sống trọn từng đêm diễn.{' '}
            <span
              className="inline-block"
              style={{ color: '#FF5A8A' }}
            >
              Đặt vé không chờ đợi.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.12, ease: [0.23, 1, 0.32, 1] }}
            className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-white/75 sm:text-lg"
          >
            Từ những đêm nhạc giao hưởng thính phòng đến đại nhạc hội ngoài trời.
            Thanh toán VietQR minh bạch, nhận vé điện tử ngay lập tức.
          </motion.p>

          {/* Frosted Glass Search Bar */}
          <motion.form
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.18, ease: [0.23, 1, 0.32, 1] }}
            onSubmit={handleSearchSubmit}
            className="glass-panel mx-auto mt-9 flex max-w-2xl flex-col gap-2.5 rounded-2xl p-2 shadow-2xl sm:flex-row sm:items-center"
          >
            <div className="relative flex flex-1 items-center">
              <Search className="pointer-events-none absolute left-4 h-4 w-4 text-white/60" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm đêm nhạc, nghệ sĩ hoặc địa điểm…"
                className="h-12 w-full rounded-xl bg-transparent pl-11 pr-3 text-sm text-white placeholder:text-white/50 outline-none"
              />
            </div>
            <button
              type="submit"
              className="btn-shimmer inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-6 text-sm font-semibold text-white transition-transform active:scale-[0.97]"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              <span>Tìm sự kiện</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </motion.form>

          {/* Quick Category Pills */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.24, ease: [0.23, 1, 0.32, 1] }}
            className="mt-5 flex flex-wrap items-center justify-center gap-2"
          >
            {QUICK_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                className="rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-white/85 backdrop-blur-sm transition-all hover:border-white/35 hover:bg-white/16 hover:text-white active:scale-95"
              >
                {cat}
              </button>
            ))}
          </motion.div>

          {/* Trust Stats */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-xs font-medium text-white/70 sm:text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <Ticket className="h-4 w-4 text-amber-400" />
              <span>25.000+ vé đã phát hành</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <Zap className="h-4 w-4 text-emerald-400" />
              <span>60s giữ chỗ chống trùng</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-sky-400" />
              <span>Hoàn tiền nếu sự kiện hủy</span>
            </span>
          </motion.div>
        </div>
      </div>

      {/* Live Marquee Strip */}
      <div className="relative z-10 overflow-hidden border-t border-white/10 bg-black/35 py-3 backdrop-blur-sm">
        <div className="marquee-track flex items-center gap-8 text-xs font-semibold tracking-wide text-white/75">
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span key={idx} className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span>{item}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
