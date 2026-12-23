export type UserRole = 'USER' | 'ADMIN';

export interface User {
  id: number;
  fullName: string;
  email: string;
  phone?: string | null;
  role: UserRole;
}

export interface AuthSession {
  accessToken: string;
  user: User;
}

export interface Venue {
  id: number;
  name: string;
  city?: string;
  address?: string;
  capacity?: number;
  imageUrl?: string;
}

export type EventStatus = 'OPEN' | 'CLOSED';

export interface EventItem {
  id: number;
  title: string;
  location: string;
  ticketPrice: number;
  description: string;
  venueId: number | null;
  startAt: string | null;
  endAt: string | null;
  totalTickets: number;
  availableTickets: number;
  status: EventStatus;
  imageUrl?: string;
  category?: string;
}

export interface Coupon {
  id: number;
  code: string;
  discountPercent: number;
  active: boolean;
}

export type PaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED';

export interface Payment {
  id: number;
  booking_id: number;
  user_id: number;
  amount: number;
  payment_method: 'VIETQR' | 'VNPAY' | 'MOMO' | 'ZALOPAY' | 'CASH' | 'FREE';
  status: PaymentStatus;
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';

export interface Booking {
  id: number;
  userId: number;
  eventId: number;
  quantity: number;
  totalAmount: number;
  couponId?: number | null;
  status: BookingStatus;
  expiresAt?: string | null;
  createdAt?: string;
  payment?: Payment | null;
}

export interface CreateBookingPayload {
  userId: number;
  eventId: number;
  quantity: number;
  couponId: number | null;
  idempotencyKey: string;
}

export interface EventFormPayload {
  title: string;
  ticketPrice: number;
  venueId: number | null;
  location: string;
  startAt: string | null;
  endAt: string | null;
  totalTickets: number;
  status: EventStatus;
  description: string;
}
