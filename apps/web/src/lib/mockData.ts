import type { Coupon, EventItem, Venue } from '../types';

export const MOCK_VENUES: Venue[] = [
  {
    id: 1,
    name: 'Nhà hát Lớn Hà Nội',
    city: 'Hà Nội',
    address: 'Số 1 Tràng Tiền, Hoàn Kiếm',
    capacity: 600,
    imageUrl:
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 2,
    name: 'Sân vận động Mỹ Đình',
    city: 'Hà Nội',
    address: 'Đường Lê Đức Thọ, Nam Từ Liêm',
    capacity: 40000,
    imageUrl:
      'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 3,
    name: 'Nhà hát Hòa Bình',
    city: 'TP. Hồ Chí Minh',
    address: '240 Đường 3/2, Quận 10',
    capacity: 2400,
    imageUrl:
      'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1000&q=80',
  },
  {
    id: 4,
    name: 'Trung tâm Hội nghị Quốc gia',
    city: 'Hà Nội',
    address: 'Đại lộ Thăng Long, Nam Từ Liêm',
    capacity: 3500,
    imageUrl:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1000&q=80',
  },
];

export const MOCK_EVENTS: EventItem[] = [
  {
    id: 101,
    title: 'Đêm Nhạc Giao Hưởng Ánh Sáng — Symphony of Hanoi',
    location: 'Khán phòng chính',
    ticketPrice: 850000,
    description:
      'Hòa nhạc thính phòng kết hợp trình diễn ánh sáng đương đại cùng dàn nhạc giao hưởng 60 nghệ sĩ.',
    venueId: 1,
    startAt: '2026-12-28T20:00:00',
    endAt: '2026-12-28T22:30:00',
    totalTickets: 450,
    availableTickets: 42,
    status: 'OPEN',
    category: 'Giao hưởng',
    imageUrl:
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 102,
    title: 'Sóng Âm Indie Festival 2026',
    location: 'Khu vực Fanzone & Khán đài A',
    ticketPrice: 590000,
    description:
      'Đại nhạc hội quy tụ 12 ban nhạc Indie hàng đầu Việt Nam với hệ thống âm thanh sân khấu ngoài trời.',
    venueId: 2,
    startAt: '2027-01-09T17:30:00',
    endAt: '2027-01-09T23:00:00',
    totalTickets: 2500,
    availableTickets: 640,
    status: 'OPEN',
    category: 'Live Concert',
    imageUrl:
      'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 103,
    title: 'Đêm Hài Độc Thoại: Chuyện Chưa Kể',
    location: 'Sân khấu B',
    ticketPrice: 350000,
    description:
      '90 phút cười sảng khoái với góc nhìn dí dỏm về nhịp sống công sở và giới trẻ thành thị.',
    venueId: 3,
    startAt: '2027-01-15T19:30:00',
    endAt: '2027-01-15T21:15:00',
    totalTickets: 300,
    availableTickets: 18,
    status: 'OPEN',
    category: 'Hài độc thoại',
    imageUrl:
      'https://images.unsplash.com/photo-1585699324551-f6c309eedeca?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 104,
    title: 'Vietnam Tech & AI Summit 2027',
    location: 'Hội trường Grand Ballroom',
    ticketPrice: 1200000,
    description:
      'Hội nghị công nghệ quy mô lớn với 25 diễn giả từ các tập đoàn AI, Cloud và Fintech.',
    venueId: 4,
    startAt: '2027-01-22T08:30:00',
    endAt: '2027-01-22T17:30:00',
    totalTickets: 1200,
    availableTickets: 310,
    status: 'OPEN',
    category: 'Hội nghị',
    imageUrl:
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 105,
    title: 'Acoustic Mùa Đông: Những Bản Tình Ca',
    location: 'Phòng trà Tầng 2',
    ticketPrice: 480000,
    description:
      'Không gian âm nhạc ấm cúng, gần gũi với guitar mộc, piano và giọng hát live không chỉnh sửa.',
    venueId: 3,
    startAt: '2027-01-29T20:00:00',
    endAt: '2027-01-29T22:00:00',
    totalTickets: 180,
    availableTickets: 0,
    status: 'OPEN',
    category: 'Acoustic',
    imageUrl:
      'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 106,
    title: 'Electronic Night — Neon Horizon',
    location: 'Sân khấu ngoài trời',
    ticketPrice: 750000,
    description:
      'Đêm nhạc điện tử với hiệu ứng laser 3D và set nhạc kéo dài 4 tiếng liên tục.',
    venueId: 2,
    startAt: '2027-02-06T20:00:00',
    endAt: '2027-02-07T00:30:00',
    totalTickets: 1500,
    availableTickets: 490,
    status: 'OPEN',
    category: 'EDM',
    imageUrl:
      'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80',
  },
];

export const MOCK_COUPONS: Coupon[] = [
  { id: 1, code: 'EARLYBIRD', discountPercent: 15, active: true },
  { id: 2, code: 'VIP2026', discountPercent: 20, active: true },
  { id: 3, code: 'SVPTIT', discountPercent: 10, active: true },
];
