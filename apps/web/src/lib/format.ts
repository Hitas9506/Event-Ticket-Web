export function formatVnd(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '0 ₫';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(num))} ₫`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Đang cập nhật';
  const normalized = iso.includes(' ') && !iso.includes('T') ? iso.replace(' ', 'T') : iso;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return String(iso);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatTicketDate(iso: string | null | undefined): {
  day: string;
  month: string;
  weekday: string;
  time: string;
} {
  if (!iso) {
    return { day: '--', month: 'TH --', weekday: 'Sắp tới', time: '--:--' };
  }
  const normalized = iso.includes(' ') && !iso.includes('T') ? iso.replace(' ', 'T') : iso;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) {
    return { day: '--', month: 'TH --', weekday: 'Sắp tới', time: '--:--' };
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = `TH ${date.getMonth() + 1}`;
  const weekday = new Intl.DateTimeFormat('vi-VN', { weekday: 'short' }).format(date);
  const time = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return { day, month, weekday, time };
}

export function stripVietnameseTones(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function generateIdempotencyKey(prefix = 'ui'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}
