import { ArrowRight, Ticket } from 'lucide-react';

interface OrganizerCtaAndFooterProps {
  isDemoMode: boolean;
  onOpenAuth: () => void;
}

export function OrganizerCtaAndFooter({ isDemoMode, onOpenAuth }: OrganizerCtaAndFooterProps) {
  return (
    <>
      {/* Organizer CTA */}
      <section className="py-10 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            className="flex flex-col items-start justify-between gap-6 rounded-3xl border p-8 sm:flex-row sm:items-center sm:p-10"
            style={{
              backgroundColor: 'var(--ink)',
              borderColor: 'var(--border)',
              color: 'var(--bg)',
            }}
          >
            <div className="max-w-xl">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Bạn là đơn vị tổ chức sự kiện?
              </h2>
              <p className="mt-2 text-sm opacity-80 sm:text-base">
                Đăng nhập với tài khoản quản trị để tạo sự kiện mới, theo dõi số lượng vé còn lại
                và xác nhận thanh toán theo thời gian thực.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-6 text-sm font-semibold transition-transform active:scale-[0.97]"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              <span>Bắt đầu ngay</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-10" style={{ borderColor: 'var(--border)' }}>
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--on-accent)' }}
            >
              <Ticket className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-bold">EventBooking</div>
              <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                Nền tảng đặt vé sự kiện trực tuyến
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
            <a href="#trang-chu" className="no-underline hover:underline" style={{ color: 'inherit' }}>
              Trang chủ
            </a>
            <a href="#su-kien" className="no-underline hover:underline" style={{ color: 'inherit' }}>
              Sự kiện
            </a>
            <a href="#cach-dat-ve" className="no-underline hover:underline" style={{ color: 'inherit' }}>
              Cách đặt vé
            </a>
            <a href="#dia-diem" className="no-underline hover:underline" style={{ color: 'inherit' }}>
              Địa điểm
            </a>
            {isDemoMode && (
              <span
                className="rounded-full px-2.5 py-0.5 font-medium"
                style={{ backgroundColor: 'var(--amber-soft)', color: 'var(--amber)' }}
              >
                Chế độ dữ liệu mẫu cục bộ
              </span>
            )}
          </div>

          <div className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            © 2026 EventBooking. Bảo lưu mọi quyền.
          </div>
        </div>
      </footer>
    </>
  );
}
