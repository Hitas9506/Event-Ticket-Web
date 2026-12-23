import type {
  AuthSession,
  Booking,
  Coupon,
  CreateBookingPayload,
  EventFormPayload,
  EventItem,
  Payment,
  PaymentAnomaly,
  PaymentStatus,
  User,
  Venue,
} from '../types';
import { MOCK_COUPONS, MOCK_EVENTS, MOCK_VENUES } from './mockData';

const SESSION_KEY = 'eb_session_v1';
const DEMO_STORE_KEY = 'eb_demo_store_v1';

interface DemoStore {
  events: EventItem[];
  venues: Venue[];
  coupons: Coupon[];
  bookings: Booking[];
  payments: Payment[];
  nextBookingId: number;
  nextPaymentId: number;
  nextEventId: number;
}

function loadDemoStore(): DemoStore {
  try {
    const raw = localStorage.getItem(DEMO_STORE_KEY);
    if (raw) return JSON.parse(raw) as DemoStore;
  } catch {
    // ignore storage errors
  }
  const initial: DemoStore = {
    events: MOCK_EVENTS,
    venues: MOCK_VENUES,
    coupons: MOCK_COUPONS,
    bookings: [],
    payments: [],
    nextBookingId: 1001,
    nextPaymentId: 5001,
    nextEventId: 200,
  };
  saveDemoStore(initial);
  return initial;
}

function saveDemoStore(store: DemoStore): void {
  try {
    localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export function getSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

let demoModeFlag = false;
export function isDemoMode(): boolean {
  return demoModeFlag;
}

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function apiFetch<T>(method: string, path: string, body?: unknown): Promise<T> {
  const session = getSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler && path !== '/api/auth/login' && path !== '/api/auth/register') {
      unauthorizedHandler();
    }
    let message = `Yêu cầu thất bại (${res.status})`;
    try {
      const data = await res.json();
      if (typeof data?.detail === 'string') message = data.detail;
      else if (typeof data?.message === 'string') message = data.message;
    } catch {
      // keep friendly status message
    }
    throw new Error(message);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function fetchEventsAndVenues(): Promise<{
  events: EventItem[];
  venues: Venue[];
  demo: boolean;
}> {
  try {
    const [events, venues] = await Promise.all([
      apiFetch<EventItem[]>('GET', '/api/events'),
      apiFetch<Venue[]>('GET', '/api/venues'),
    ]);
    demoModeFlag = false;
    return { events, venues, demo: false };
  } catch {
    demoModeFlag = true;
    const store = loadDemoStore();
    return { events: store.events, venues: store.venues, demo: true };
  }
}

export async function validateCouponApi(code: string): Promise<Coupon> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) throw new Error('Vui lòng nhập mã giảm giá');
  if (!demoModeFlag) {
    try {
      return await apiFetch<Coupon>('GET', `/api/coupons/validate?code=${encodeURIComponent(normalized)}`);
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }
  }
  const found = loadDemoStore().coupons.find((c) => c.active && c.code.toUpperCase() === normalized);
  if (!found) throw new Error('Mã giảm giá không hợp lệ hoặc đã ngừng áp dụng');
  return found;
}

export async function fetchPaymentQrApi(paymentId: number): Promise<string> {
  const session = getSession();
  const headers: Record<string, string> = {};
  if (session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }
  const res = await fetch(`/api/payments/${paymentId}/qr?t=${Date.now()}`, { headers });
  if (!res.ok) {
    throw new Error(`Không tải được mã QR (${res.status})`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function fetchMeApi(): Promise<User> {
  return await apiFetch<User>('GET', '/api/auth/me');
}

export async function loginApi(email: string, password: string): Promise<AuthSession> {
  const data = await apiFetch<AuthSession>('POST', '/api/auth/login', { email, password });
  demoModeFlag = false;
  saveSession(data);
  return data;
}

export async function registerApi(payload: {
  fullName: string;
  email: string;
  phone: string | null;
  password: string;
}): Promise<AuthSession> {
  const data = await apiFetch<AuthSession>('POST', '/api/auth/register', payload);
  demoModeFlag = false;
  saveSession(data);
  return data;
}

export async function createBookingApi(payload: CreateBookingPayload): Promise<Booking> {
  if (!demoModeFlag) {
    return await apiFetch<Booking>('POST', '/api/bookings', payload);
  }

  const store = loadDemoStore();
  const ev = store.events.find((e) => e.id === payload.eventId);
  if (!ev) throw new Error('Không tìm thấy sự kiện');
  if (ev.status !== 'OPEN' || ev.availableTickets < payload.quantity) {
    throw new Error('Số lượng vé còn lại không đủ');
  }

  ev.availableTickets -= payload.quantity;
  let total = payload.quantity * ev.ticketPrice;
  if (payload.couponId) {
    const coupon = store.coupons.find((c) => c.id === payload.couponId && c.active);
    if (coupon) total = Math.round((total * (100 - coupon.discountPercent)) / 100);
  }

  const bookingId = store.nextBookingId++;
  const paymentId = store.nextPaymentId++;
  const isFree = total === 0;
  const payment: Payment = {
    id: paymentId,
    booking_id: bookingId,
    user_id: payload.userId,
    amount: total,
    payment_method: isFree ? 'FREE' : 'VIETQR',
    status: isFree ? 'SUCCESS' : 'PENDING',
  };
  const booking: Booking = {
    id: bookingId,
    userId: payload.userId,
    eventId: payload.eventId,
    quantity: payload.quantity,
    totalAmount: total,
    couponId: payload.couponId,
    status: isFree ? 'CONFIRMED' : 'PENDING',
    createdAt: new Date().toISOString(),
    payment,
  };
  store.payments.unshift(payment);
  store.bookings.unshift(booking);
  saveDemoStore(store);
  return booking;
}

export async function fetchMyBookingsApi(userId: number): Promise<Booking[]> {
  if (!demoModeFlag) {
    return await apiFetch<Booking[]>('GET', `/api/bookings?userId=${userId}`);
  }
  const store = loadDemoStore();
  return store.bookings.filter((b) => b.userId === userId);
}

export async function fetchAdminBookingsApi(statusFilter?: string): Promise<Booking[]> {
  if (!demoModeFlag) {
    const qs = statusFilter && statusFilter !== 'ALL' ? `?status=${encodeURIComponent(statusFilter)}` : '';
    return await apiFetch<Booking[]>('GET', `/api/bookings${qs}`);
  }
  const store = loadDemoStore();
  if (!statusFilter || statusFilter === 'ALL') return store.bookings;
  return store.bookings.filter((b) => b.status === statusFilter);
}

export async function approveBookingApi(bookingId: number): Promise<Booking> {
  if (!demoModeFlag) {
    return await apiFetch<Booking>('POST', `/api/bookings/${bookingId}/approve`);
  }
  const store = loadDemoStore();
  const booking = store.bookings.find((b) => b.id === bookingId);
  if (!booking) throw new Error('Không tìm thấy đơn đặt vé');
  booking.status = 'CONFIRMED';
  saveDemoStore(store);
  return booking;
}

export async function rejectBookingApi(bookingId: number): Promise<Booking> {
  if (!demoModeFlag) {
    return await apiFetch<Booking>('POST', `/api/bookings/${bookingId}/reject`);
  }
  const store = loadDemoStore();
  const booking = store.bookings.find((b) => b.id === bookingId);
  if (!booking) throw new Error('Không tìm thấy đơn đặt vé');
  booking.status = 'CANCELLED';
  const ev = store.events.find((e) => e.id === booking.eventId);
  if (ev) ev.availableTickets = Math.min(ev.totalTickets, ev.availableTickets + booking.quantity);
  saveDemoStore(store);
  return booking;
}

export async function cancelBookingApi(bookingId: number): Promise<void> {
  if (!demoModeFlag) {
    await apiFetch<Booking>('PUT', `/api/bookings/${bookingId}`, { status: 'CANCELLED' });
    return;
  }
  const store = loadDemoStore();
  const booking = store.bookings.find((b) => b.id === bookingId);
  if (!booking) throw new Error('Không tìm thấy đơn đặt vé');
  if (booking.status === 'PENDING') {
    booking.status = 'CANCELLED';
    const ev = store.events.find((e) => e.id === booking.eventId);
    if (ev) ev.availableTickets = Math.min(ev.totalTickets, ev.availableTickets + booking.quantity);
    saveDemoStore(store);
  }
}

export async function fetchPaymentApi(paymentId: number): Promise<Payment> {
  if (!demoModeFlag) {
    return await apiFetch<Payment>('GET', `/api/payments/${paymentId}`);
  }
  const store = loadDemoStore();
  const payment = store.payments.find((p) => p.id === paymentId);
  if (!payment) throw new Error('Không tìm thấy hóa đơn');
  return payment;
}

export async function reportTransferApi(paymentId: number): Promise<Payment> {
  if (!demoModeFlag) {
    return await apiFetch<Payment>('POST', `/api/payments/${paymentId}/report-transfer`);
  }
  const store = loadDemoStore();
  const payment = store.payments.find((p) => p.id === paymentId);
  if (!payment) throw new Error('Không tìm thấy hóa đơn');
  payment.user_reported_transfer_at = new Date().toISOString();
  saveDemoStore(store);
  return payment;
}

export async function simulatePaymentApi(
  paymentId: number,
  status: PaymentStatus
): Promise<Payment> {
  if (!demoModeFlag) {
    return await apiFetch<Payment>('POST', `/api/payments/${paymentId}/simulate`, { status });
  }
  const store = loadDemoStore();
  const payment = store.payments.find((p) => p.id === paymentId);
  if (!payment) throw new Error('Không tìm thấy hóa đơn');
  payment.status = status;
  const booking = store.bookings.find((b) => b.id === payment.booking_id);
  if (booking) {
    booking.payment = payment;
    if (status === 'FAILED') {
      booking.status = 'CANCELLED';
      const ev = store.events.find((e) => e.id === booking.eventId);
      if (ev) ev.availableTickets = Math.min(ev.totalTickets, ev.availableTickets + booking.quantity);
    }
  }
  saveDemoStore(store);
  return payment;
}

export async function fetchPaymentAnomaliesApi(): Promise<PaymentAnomaly[]> {
  if (!demoModeFlag) {
    return await apiFetch<PaymentAnomaly[]>('GET', '/api/payments/anomalies');
  }
  return [];
}

export async function resolvePaymentAnomalyApi(anomalyId: number, note: string): Promise<PaymentAnomaly> {
  return await apiFetch<PaymentAnomaly>('POST', `/api/payments/anomalies/${anomalyId}/resolve`, { note });
}

export async function saveEventApi(id: number | null, payload: EventFormPayload): Promise<EventItem> {
  if (!demoModeFlag) {
    if (id) return await apiFetch<EventItem>('PUT', `/api/events/${id}`, payload);
    return await apiFetch<EventItem>('POST', '/api/events', payload);
  }
  const store = loadDemoStore();
  if (id) {
    const idx = store.events.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error('Không tìm thấy sự kiện');
    const updated: EventItem = {
      ...store.events[idx],
      ...payload,
    };
    store.events[idx] = updated;
    saveDemoStore(store);
    return updated;
  }
  const created: EventItem = {
    id: store.nextEventId++,
    ...payload,
    availableTickets: payload.totalTickets,
    imageUrl:
      'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80',
  };
  store.events.unshift(created);
  saveDemoStore(store);
  return created;
}

export async function deleteEventApi(id: number): Promise<EventItem | null> {
  if (!demoModeFlag) {
    try {
      await apiFetch<void>('DELETE', `/api/events/${id}`);
      return null;
    } catch (err) {
      if (!(err instanceof TypeError)) throw err;
    }
  }
  const store = loadDemoStore();
  const removed = store.events.find((e) => e.id === id) ?? null;
  store.events = store.events.filter((e) => e.id !== id);
  saveDemoStore(store);
  return removed;
}

export function restoreDemoEvent(event: EventItem): void {
  const store = loadDemoStore();
  if (!store.events.some((e) => e.id === event.id)) {
    store.events.unshift(event);
    saveDemoStore(store);
  }
}
