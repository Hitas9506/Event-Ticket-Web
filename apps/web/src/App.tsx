import { useCallback, useEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import type { AuthSession, Booking, EventItem, Payment, Venue } from './types';
import {
  cancelBookingApi,
  clearSession,
  deleteEventApi,
  fetchEventsAndVenues,
  fetchMeApi,
  fetchMyBookingsApi,
  getSession,
  restoreDemoEvent,
  setUnauthorizedHandler,
} from './lib/api';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { SpotlightSection } from './components/SpotlightSection';
import { EventsSection, type SortMode, type StatusFilter } from './components/EventsSection';
import { EventDetailPage } from './components/EventDetailPage';
import { HowItWorksSection } from './components/HowItWorksSection';
import { VenuesSection } from './components/VenuesSection';
import { OrganizerCtaAndFooter } from './components/OrganizerCtaAndFooter';
import { ScrollProgressBar, ScrollToTopButton } from './components/ScrollEnhancements';
import { BookingModal } from './components/BookingModal';
import { PaymentModal } from './components/PaymentModal';
import { AuthModal } from './components/AuthModal';
import { MyTicketsDrawer } from './components/MyTicketsDrawer';
import { AdminEventModal } from './components/AdminEventModal';
import { AdminBookingsDrawer } from './components/AdminBookingsDrawer';
import { ConfirmDialog } from './components/ConfirmDialog';

const THEME_KEY = 'eb_theme_v1';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [session, setSession] = useState<AuthSession | null>(() => getSession());
  const [events, setEvents] = useState<EventItem[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('soonest');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedVenueId, setSelectedVenueId] = useState<number | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<number | null>(() => {
    const match = window.location.hash.match(/^#\/su-kien\/(\d+)$/);
    return match ? Number(match[1]) : null;
  });

  // Modals & Drawers
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingBookEvent, setPendingBookEvent] = useState<EventItem | null>(null);
  const [bookingEvent, setBookingEvent] = useState<EventItem | null>(null);
  const [activePayment, setActivePayment] = useState<Payment | null>(null);
  const [ticketsOpen, setTicketsOpen] = useState(false);
  const [myBookings, setMyBookings] = useState<Booking[]>([]);

  // Admin modals
  const [adminEventModalOpen, setAdminEventModalOpen] = useState(false);
  const [adminBookingsOpen, setAdminBookingsOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [confirmDeleteEvent, setConfirmDeleteEvent] = useState<EventItem | null>(null);
  const [confirmCancelBooking, setConfirmCancelBooking] = useState<Booking | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchEventsAndVenues();
      setEvents(res.events);
      setVenues(res.venues);
      setIsDemoMode(res.demo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được dữ liệu sự kiện');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMyBookings = useCallback(async () => {
    if (!session) {
      setMyBookings([]);
      return;
    }
    try {
      const list = await fetchMyBookingsApi(session.user.id);
      setMyBookings(list);
    } catch {
      // ignore
    }
  }, [session]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
      setSession(null);
      setMyBookings([]);
      setTicketsOpen(false);
      setAdminBookingsOpen(false);
      toast.warning('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!session || isDemoMode) return;
    fetchMeApi().catch(() => {
      clearSession();
      setSession(null);
      setMyBookings([]);
    });
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    loadMyBookings();
  }, [loadMyBookings]);

  useEffect(() => {
    const onHashChange = () => {
      const match = window.location.hash.match(/^#\/su-kien\/(\d+)$/);
      setSelectedEventId(match ? Number(match[1]) : null);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const openEventDetail = (ev: EventItem) => {
    setSelectedEventId(ev.id);
    window.location.hash = `#/su-kien/${ev.id}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeEventDetail = () => {
    setSelectedEventId(null);
    if (window.location.hash.startsWith('#/su-kien/')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const handleBookClick = (ev: EventItem) => {
    if (!session) {
      setPendingBookEvent(ev);
      setAuthOpen(true);
      toast.warning('Vui lòng đăng nhập để đặt vé');
      return;
    }
    setBookingEvent(ev);
  };

  const handleAuthSuccess = (newSession: AuthSession) => {
    setSession(newSession);
    setAuthOpen(false);
    if (pendingBookEvent) {
      setBookingEvent(pendingBookEvent);
      setPendingBookEvent(null);
    }
  };

  const handleLogout = () => {
    clearSession();
    setSession(null);
    setMyBookings([]);
    setTicketsOpen(false);
    toast.success('Đã đăng xuất');
  };

  const handleDeleteEventConfirm = async () => {
    if (!confirmDeleteEvent) return;
    const target = confirmDeleteEvent;
    setConfirmDeleteEvent(null);
    try {
      const removed = await deleteEventApi(target.id);
      await loadData();
      if (removed) {
        toast.error(`Đã xóa sự kiện "${target.title}"`, {
          duration: 5000,
          action: {
            label: 'Hoàn tác',
            onClick: () => {
              restoreDemoEvent(removed);
              loadData();
              toast.success('Đã khôi phục sự kiện');
            },
          },
        });
      } else {
        toast.error(`Đã xóa sự kiện #${target.id}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể xóa sự kiện');
    }
  };

  const handleCancelBookingConfirm = async () => {
    if (!confirmCancelBooking) return;
    const target = confirmCancelBooking;
    setConfirmCancelBooking(null);
    try {
      await cancelBookingApi(target.id);
      toast.success(`Đã hủy đơn #${target.id}`);
      await Promise.all([loadData(), loadMyBookings()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể hủy đơn');
    }
  };

  const activeTicketCount = myBookings.filter(
    (b) => b.status === 'PENDING' || b.status === 'CONFIRMED'
  ).length;
  const selectedEvent =
    selectedEventId !== null ? events.find((e) => e.id === selectedEventId) ?? null : null;

  return (
    <div className="min-h-screen">
      <ScrollProgressBar />
      <Toaster
        position="bottom-right"
        theme={theme}
        richColors
        closeButton
        toastOptions={{
          style: { fontFamily: 'var(--font-sans)' },
        }}
      />

      <Navbar
        session={session}
        theme={theme}
        ticketCount={activeTicketCount}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        onOpenMyTickets={() => {
          loadMyBookings();
          setTicketsOpen(true);
        }}
        onOpenAdminBookings={() => setAdminBookingsOpen(true)}
      />

      <main>
        {selectedEvent ? (
          <EventDetailPage
            event={selectedEvent}
            venue={venues.find((v) => v.id === selectedEvent.venueId) ?? null}
            relatedEvents={events
              .filter((e) => e.id !== selectedEvent.id && e.status === 'OPEN')
              .slice(0, 3)}
            venues={venues}
            onBack={closeEventDetail}
            onBook={handleBookClick}
            onSelectEvent={openEventDetail}
          />
        ) : (
          <>
            <HeroSection
              onQuickSearch={(kw) => setSearchQuery(kw)}
              onSelectCategory={(cat) => setSelectedCategory(cat)}
            />

            <SpotlightSection
              events={events}
              venues={venues}
              onBookEvent={handleBookClick}
              onOpenDetail={openEventDetail}
            />

            <EventsSection
              events={events}
              venues={venues}
              loading={loading}
              error={error}
              isAdmin={session?.user.role === 'ADMIN'}
              searchQuery={searchQuery}
              sortMode={sortMode}
              statusFilter={statusFilter}
              selectedCategory={selectedCategory}
              selectedVenueId={selectedVenueId}
              onSearchChange={setSearchQuery}
              onSortChange={setSortMode}
              onStatusFilterChange={setStatusFilter}
              onCategoryChange={setSelectedCategory}
              onClearVenueFilter={() => setSelectedVenueId(null)}
              onRefresh={loadData}
              onOpenEventDetail={openEventDetail}
              onBookEvent={handleBookClick}
              onCreateEvent={() => {
                setEditingEvent(null);
                setAdminEventModalOpen(true);
              }}
              onEditEvent={(ev) => {
                setEditingEvent(ev);
                setAdminEventModalOpen(true);
              }}
              onDeleteEvent={(ev) => setConfirmDeleteEvent(ev)}
            />

            <HowItWorksSection />

            <VenuesSection
              venues={venues}
              events={events}
              onSelectVenue={(id) => setSelectedVenueId(id)}
            />
          </>
        )}
      </main>

      <OrganizerCtaAndFooter
        isDemoMode={isDemoMode}
        onOpenAuth={() => setAuthOpen(true)}
      />

      <ScrollToTopButton />

      {/* Modals & Drawers */}
      <AuthModal
        open={authOpen}
        onClose={() => {
          setAuthOpen(false);
          setPendingBookEvent(null);
        }}
        onSuccess={handleAuthSuccess}
      />

      <BookingModal
        event={bookingEvent}
        venues={venues}
        session={session}
        onClose={() => setBookingEvent(null)}
        onBooked={(booking) => {
          setBookingEvent(null);
          loadData();
          loadMyBookings();
          if (booking.status === 'PENDING' && booking.payment) {
            setActivePayment(booking.payment);
          }
        }}
      />

      <PaymentModal
        payment={activePayment}
        isAdmin={session?.user.role === 'ADMIN'}
        onClose={() => setActivePayment(null)}
        onStatusChanged={() => {
          loadData();
          loadMyBookings();
        }}
      />

      <MyTicketsDrawer
        open={ticketsOpen}
        bookings={myBookings}
        events={events}
        onClose={() => setTicketsOpen(false)}
        onPayNow={(payment) => {
          setTicketsOpen(false);
          setActivePayment(payment);
        }}
        onCancelBooking={(booking) => setConfirmCancelBooking(booking)}
      />

      <AdminEventModal
        open={adminEventModalOpen}
        editingEvent={editingEvent}
        venues={venues}
        onClose={() => setAdminEventModalOpen(false)}
        onSaved={loadData}
      />

      <AdminBookingsDrawer
        open={adminBookingsOpen}
        events={events}
        onClose={() => setAdminBookingsOpen(false)}
        onChanged={() => {
          loadData();
          loadMyBookings();
        }}
      />

      <ConfirmDialog
        open={!!confirmDeleteEvent}
        title="Xóa sự kiện"
        description={`Bạn có chắc muốn xóa sự kiện "${confirmDeleteEvent?.title ?? ''}"?`}
        confirmLabel="Xóa sự kiện"
        onCancel={() => setConfirmDeleteEvent(null)}
        onConfirm={handleDeleteEventConfirm}
      />

      <ConfirmDialog
        open={!!confirmCancelBooking}
        title="Hủy đơn đặt vé"
        description={`Bạn có chắc muốn hủy đơn #${confirmCancelBooking?.id ?? ''}? Vé sẽ được trả lại hệ thống.`}
        confirmLabel="Hủy vé"
        onCancel={() => setConfirmCancelBooking(null)}
        onConfirm={handleCancelBookingConfirm}
      />
    </div>
  );
}
