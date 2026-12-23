import { QrCode, SearchCheck, TicketCheck } from 'lucide-react';
import { motion } from 'motion/react';

const STEPS = [
  {
    num: '01',
    icon: SearchCheck,
    title: 'Chọn đêm diễn yêu thích',
    desc: 'Tìm kiếm theo tên sự kiện, nghệ sĩ hoặc địa điểm. Xem ngay số vé còn lại và giá vé niêm yết.',
  },
  {
    num: '02',
    icon: TicketCheck,
    title: 'Giữ chỗ & áp mã ưu đãi',
    desc: 'Chọn số lượng vé và mã giảm giá. Hệ thống giữ vé riêng cho bạn trong suốt quá trình thanh toán.',
  },
  {
    num: '03',
    icon: QrCode,
    title: 'Quét VietQR nhận vé tức thì',
    desc: 'Thanh toán qua app ngân hàng bất kỳ. Trạng thái vé tự động cập nhật ngay khi nhận tiền.',
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="cach-dat-ve"
      className="border-y py-14 sm:py-20"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <div className="text-xs font-bold tracking-wider uppercase" style={{ color: 'var(--accent)' }}>
            Quy trình tinh gọn
          </div>
          <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Ba bước để có vé trên tay
          </h2>
          <p className="mt-2 text-sm sm:text-base" style={{ color: 'var(--ink-muted)' }}>
            Không cần xếp hàng, không bước trung gian rườm rà. Mọi thao tác hoàn tất trong chưa đầy một phút.
          </p>
        </div>

        <div className="relative mt-10 grid gap-6 md:grid-cols-3">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={step.num}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.35, delay: idx * 0.08, ease: [0.23, 1, 0.32, 1] }}
                className="group flex flex-col justify-between rounded-2xl border p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="flex h-11 w-11 items-center justify-center rounded-xl"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span
                      className="font-mono-num text-2xl font-extrabold opacity-30"
                      style={{ color: 'var(--ink)' }}
                    >
                      {step.num}
                    </span>
                  </div>
                  <h3 className="mt-5 text-lg font-bold">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
                    {step.desc}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
