import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Film,
  Ticket,
  LogOut,
  X,
  Save,
  Ban,
  BellRing,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const CANCEL_CUTOFF_MS = 10 * 60 * 1000;

export default function MyBookings({ defaultTab = 'history' }) {
  const auth = useAuth();
  const { user, logout } = auth;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab = tabParam === 'profile' ? 'profile' : defaultTab;

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [brokenImages, setBrokenImages] = useState({});
  const [nowTs, setNowTs] = useState(() => Date.now());

  // Editable Profile State
  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Cancel Booking Modal & Feedback Banner State
  const [bookingToCancel, setBookingToCancel] = useState(null);
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });
  const bannerTimerRef = useRef(null);

  const notify = useCallback((type, text) => {
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
    }
    setBanner({ type, text });
    bannerTimerRef.current = setTimeout(() => {
      setBanner({ type: '', text: '' });
    }, 5000);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setNowTs(Date.now());
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setAvatarUrl(user.avatar_url || '');
      setAvatarBroken(false);
    }
  }, [user]);

  const fetchBookings = useCallback(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    api
      .get('/bookings/me')
      .then((res) => {
        const raw = res.data?.bookings ?? res.data;
        setBookings(Array.isArray(raw) ? raw : []);
      })
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  const { upcomingBookings, pastBookings } = useMemo(() => {
    const upcoming = [];
    const past = [];

    bookings.forEach((b) => {
      const startTime = b.start_time || b.showtime?.start_time;
      const endTime = b.end_time || b.showtime?.end_time;
      const startTs = startTime ? new Date(startTime).getTime() : 0;
      const cutoffTs = endTime
        ? new Date(endTime).getTime()
        : startTs + 2 * 60 * 60 * 1000;
      const status = String(b.status || '').toUpperCase();

      if (cutoffTs >= nowTs && status === 'CONFIRMED') {
        upcoming.push(b);
      } else {
        past.push(b);
      }
    });

    const getStartTs = (item) => {
      const raw = item.start_time || item.showtime?.start_time;
      const ts = raw ? new Date(raw).getTime() : 0;
      return Number.isNaN(ts) ? 0 : ts;
    };

    upcoming.sort((a, b) => {
      const aTs = getStartTs(a);
      const bTs = getStartTs(b);
      const aNotStarted = aTs > nowTs;
      const bNotStarted = bTs > nowTs;
      if (aNotStarted !== bNotStarted) {
        return aNotStarted ? -1 : 1;
      }
      return aTs - bTs;
    });
    past.sort((a, b) => getStartTs(b) - getStartTs(a));

    return { upcomingBookings: upcoming, pastBookings: past };
  }, [bookings, nowTs]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const trimmedName = fullName.trim();
    const trimmedAvatar = avatarUrl.trim();

    if (!trimmedName) {
      notify('error', 'Full name cannot be empty.');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await api.put('/users/me', {
        full_name: trimmedName,
        avatar_url: trimmedAvatar,
      });

      const updatedUser = res.data?.user || {
        ...user,
        full_name: trimmedName,
        avatar_url: trimmedAvatar,
      };

      if (typeof auth.updateUser === 'function') {
        auth.updateUser(updatedUser);
      } else if (typeof auth.setUser === 'function') {
        auth.setUser(updatedUser);
      }
      if (localStorage.getItem('user')) {
        localStorage.setItem('user', JSON.stringify(updatedUser));
      }

      setFullName(updatedUser.full_name || trimmedName);
      setAvatarUrl(updatedUser.avatar_url || trimmedAvatar);
      setAvatarBroken(false);
      notify('success', 'Profile updated successfully.');
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const confirmCancelBooking = async () => {
    if (!bookingToCancel) return;

    const bookingId = bookingToCancel.booking_id || bookingToCancel.id;
    const movieTitle =
      bookingToCancel.movie_title ||
      bookingToCancel.showtime?.movie_title ||
      bookingToCancel.movie?.title ||
      'this show';

    setCancelling(true);
    setCancelError('');
    try {
      await api.post(`/bookings/${bookingId}/cancel`);

      setBookings((prev) =>
        prev.map((item) =>
          (item.booking_id || item.id) === bookingId
            ? { ...item, status: 'CANCELLED' }
            : item
        )
      );

      if (selectedTicket && (selectedTicket.booking_id || selectedTicket.id) === bookingId) {
        setSelectedTicket(null);
      }

      setBookingToCancel(null);
      notify('success', `Booking for "${movieTitle}" cancelled and seats released.`);
    } catch (err) {
      setCancelError(
        err.response?.data?.error || 'Unable to cancel booking. Please try again.'
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  if (!user) {
    return (
      <div className="container" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
        <h2>Please sign in to view your profile and bookings</h2>
        <Link to="/" className="btn btn-pink" style={{ marginTop: '1rem' }}>
          Go to Home
        </Link>
      </div>
    );
  }

  const formatSeats = (b) => {
    if (typeof b.seats === 'string' && b.seats.trim()) {
      return b.seats;
    }
    if (Array.isArray(b.seats) && b.seats.length > 0) {
      return b.seats
        .map((s) => `${s.row_label || ''}${s.seat_number || ''}`)
        .filter(Boolean)
        .join(', ');
    }
    if (typeof b.seat_labels === 'string' && b.seat_labels) {
      return b.seat_labels;
    }
    return 'Reserved';
  };

  const getTicketCount = (b) => {
    if (Array.isArray(b.seats) && b.seats.length > 0) {
      return b.seats.length;
    }
    const formatted = formatSeats(b);
    if (formatted && formatted !== 'Reserved') {
      return formatted.split(',').filter((s) => s.trim()).length || 1;
    }
    return 1;
  };

  const getReminderLabel = (startTime) => {
    if (!startTime) return null;
    const diffMs = new Date(startTime).getTime() - nowTs;
    if (diffMs <= 0) return 'Show in progress';

    const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

    if (totalHours < 24) {
      return totalHours > 0
        ? `Reminder: Starts in ${totalHours}h ${mins}m`
        : `Reminder: Starts in ${mins}m`;
    }
    const days = Math.floor(totalHours / 24);
    return `Starts in ${days} day${days > 1 ? 's' : ''}`;
  };

  const isCancelDisabled = (startTime) => {
    if (!startTime) return false;
    const startTs = new Date(startTime).getTime();
    if (Number.isNaN(startTs)) return false;
    return startTs - nowTs <= CANCEL_CUTOFF_MS;
  };

  const renderBookingRow = (b, isUpcoming = false) => {
    const rowId = b.booking_id || b.id;
    const movieTitle =
      b.movie_title || b.showtime?.movie_title || b.movie?.title || 'Movie Booking';
    const posterUrl = b.poster_url || b.movie?.poster_url || '';
    const theaterName = b.theater_name || b.showtime?.theater_name || 'Cinema Hall';
    const cityName = b.city_name || b.city || b.showtime?.city_name || '';
    const startTime = b.start_time || b.showtime?.start_time;
    const status = String(b.status || 'CONFIRMED').toUpperCase();
    const reminderText = isUpcoming ? getReminderLabel(startTime) : null;
    const cancelLocked = isUpcoming && isCancelDisabled(startTime);

    return (
      <div key={rowId} className="history-row-card">
        <div className="history-row-left">
          <div className="history-poster-thumb">
            {posterUrl && !brokenImages[rowId] ? (
              <img
                src={posterUrl}
                alt={movieTitle}
                onError={() => setBrokenImages((prev) => ({ ...prev, [rowId]: true }))}
              />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: '#fdf2f8',
                }}
              >
                <Film size={22} color="#e93578" />
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.72rem', color: '#9ca3af' }}>Booked for:</span>
              {reminderText && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    color: '#be185d',
                    backgroundColor: '#fdf2f8',
                    border: '1px solid #fbcfe8',
                    padding: '0.1rem 0.5rem',
                    borderRadius: '999px',
                  }}
                >
                  <BellRing size={11} /> {reminderText}
                </span>
              )}
            </div>

            <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#111827' }}>
              {movieTitle}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#6b7280' }}>
              {[theaterName, cityName].filter(Boolean).join(', ')}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#9ca3af', marginTop: '0.15rem' }}>
              {startTime
                ? new Date(startTime).toLocaleString([], {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : ''}{' '}
              -{' '}
              <strong
                style={{
                  color:
                    status === 'CONFIRMED'
                      ? '#16a34a'
                      : status === 'CANCELLED'
                      ? '#dc2626'
                      : '#6b7280',
                }}
              >
                {status}
              </strong>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
          {isUpcoming && status !== 'CANCELLED' && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={cancelLocked}
              title={
                cancelLocked
                  ? 'Cancellation closes 10 minutes before showtime'
                  : 'Cancel this booking'
              }
              style={
                cancelLocked
                  ? {
                      borderColor: '#e5e7eb',
                      color: '#9ca3af',
                      backgroundColor: '#f9fafb',
                      cursor: 'not-allowed',
                      opacity: 0.75,
                    }
                  : { borderColor: '#fca5a5', color: '#dc2626' }
              }
              onClick={() => {
                if (cancelLocked) return;
                setCancelError('');
                setBookingToCancel(b);
              }}
            >
              <Ban size={14} /> Cancel Booking
            </button>
          )}

          <button
            type="button"
            className="btn btn-pink btn-sm"
            onClick={() => setSelectedTicket(b)}
          >
            View Ticket
          </button>
        </div>
      </div>
    );
  };

  const selectedTicketId = selectedTicket
    ? selectedTicket.booking_id || selectedTicket.id
    : null;
  const selectedTicketRef = selectedTicket
    ? selectedTicket.payment_ref || selectedTicket.booking_id || selectedTicket.id
    : '';
  const selectedTicketQrUrl = selectedTicketRef
    ? `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&color=111827&bgcolor=ffffff&data=${encodeURIComponent(
        `${window.location.origin}/ticket/${encodeURIComponent(selectedTicketRef)}`
      )}`
    : '';
  const selectedTicketPoster = selectedTicket
    ? selectedTicket.poster_url || selectedTicket.movie?.poster_url || ''
    : '';
  const selectedTicketMovieTitle = selectedTicket
    ? selectedTicket.movie_title ||
      selectedTicket.showtime?.movie_title ||
      selectedTicket.movie?.title ||
      'Movie'
    : 'Movie';
  const selectedTicketCertificate = selectedTicket
    ? selectedTicket.certificate ||
      selectedTicket.showtime?.certificate ||
      selectedTicket.movie?.certificate ||
      ''
    : '';
  const selectedTicketTheater = selectedTicket
    ? selectedTicket.theater_name ||
      selectedTicket.showtime?.theater_name ||
      'Cinema Hall'
    : 'Cinema Hall';
  const selectedTicketCity = selectedTicket
    ? selectedTicket.city_name ||
      selectedTicket.city ||
      selectedTicket.showtime?.city_name ||
      ''
    : '';
  const selectedTicketScreen = selectedTicket
    ? selectedTicket.screen_name ||
      selectedTicket.showtime?.screen_name ||
      'Screen 1'
    : 'Screen 1';
  const selectedTicketStartTime = selectedTicket
    ? selectedTicket.start_time || selectedTicket.showtime?.start_time
    : null;
  const selectedTicketDate = selectedTicketStartTime
    ? new Date(selectedTicketStartTime).toLocaleDateString('en-GB', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '-';
  const selectedTicketTime = selectedTicketStartTime
    ? new Date(selectedTicketStartTime).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-';
  const selectedTicketStatus = selectedTicket
    ? String(selectedTicket.status || 'CONFIRMED').toUpperCase()
    : 'CONFIRMED';
  const selectedTicketCount = selectedTicket ? getTicketCount(selectedTicket) : 1;
  const selectedTicketSeatTokens = selectedTicket
    ? formatSeats(selectedTicket)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  return (
    <div className="container" style={{ paddingTop: '1.5rem' }}>
      <div className="breadcrumb" style={{ maxWidth: '860px', margin: '0 auto 1.25rem' }}>
        <Link to="/">Home</Link>
        <span>/</span>
        <span className="current">
          {activeTab === 'profile' ? 'My Profile' : 'My Bookings'}
        </span>
      </div>

      {banner.text && (
        <div
          className="error-banner"
          style={
            banner.type === 'success'
              ? {
                  backgroundColor: '#ecfdf5',
                  borderColor: '#6ee7b7',
                  color: '#065f46',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  maxWidth: '860px',
                  margin: '0 auto 1rem',
                }
              : {
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  maxWidth: '860px',
                  margin: '0 auto 1rem',
                }
          }
        >
          {banner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{banner.text}</span>
        </div>
      )}

      {activeTab === 'profile' ? (
        <div className="profile-banner-card">
          <div className="profile-gradient-top">
            <div className="profile-avatar-circle">
              {avatarUrl && !avatarBroken ? (
                <img
                  src={avatarUrl}
                  alt={fullName || user.full_name}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  onError={() => setAvatarBroken(true)}
                />
              ) : (
                (fullName || user.full_name || 'U').slice(0, 1).toUpperCase()
              )}
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
                Hi, {fullName || user.full_name}
              </h2>
              <p style={{ fontSize: '0.8rem', opacity: 0.9 }}>
                Signed in via {user.auth_provider || 'email'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} style={{ padding: '1.75rem 2.25rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '1.25rem' }}>
              Personal Details
            </h3>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '160px 1fr',
                gap: '1rem',
                alignItems: 'center',
                marginBottom: '1rem',
              }}
            >
              <label
                htmlFor="profile-fullname"
                style={{ fontSize: '0.85rem', color: '#4b5563', fontWeight: 500 }}
              >
                Full Name
              </label>
              <input
                id="profile-fullname"
                type="text"
                className="input"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '160px 1fr',
                gap: '1rem',
                alignItems: 'center',
                marginBottom: '1rem',
              }}
            >
              <label
                htmlFor="profile-avatar"
                style={{ fontSize: '0.85rem', color: '#4b5563', fontWeight: 500 }}
              >
                Avatar URL
              </label>
              <input
                id="profile-avatar"
                type="url"
                className="input"
                placeholder="https://example.com/avatar.jpg"
                value={avatarUrl}
                onChange={(e) => {
                  setAvatarUrl(e.target.value);
                  setAvatarBroken(false);
                }}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '160px 1fr',
                gap: '1rem',
                alignItems: 'center',
                marginBottom: '1rem',
              }}
            >
              <span style={{ fontSize: '0.85rem', color: '#4b5563', fontWeight: 500 }}>
                Email Address
              </span>
              <div
                style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: '8px',
                  backgroundColor: '#fef9c3',
                  border: '1px solid #fde047',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  color: '#111827',
                }}
              >
                {user.email}
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '160px 1fr',
                gap: '1rem',
                alignItems: 'center',
                marginBottom: '1.5rem',
              }}
            >
              <span style={{ fontSize: '0.85rem', color: '#4b5563', fontWeight: 500 }}>
                Account Role
              </span>
              <span style={{ fontSize: '0.85rem', fontWeight: 600, textTransform: 'capitalize' }}>
                {user.role || 'user'}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ borderColor: '#fca5a5', color: '#dc2626' }}
                onClick={handleLogout}
              >
                <LogOut size={15} /> Log out
              </button>

              <button type="submit" className="btn btn-pink" disabled={savingProfile}>
                <Save size={15} /> {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div style={{ maxWidth: '860px', margin: '0 auto' }}>
          {loading ? (
            <p style={{ color: '#6b7280', textAlign: 'center', padding: '2rem' }}>
              Loading your bookings...
            </p>
          ) : bookings.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '4rem 1rem' }}>
              <Ticket size={46} color="#e93578" style={{ margin: '0 auto 0.75rem' }} />
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                You have no booking history !
              </h2>
              <p style={{ fontSize: '0.86rem', color: '#6b7280', marginBottom: '1.25rem' }}>
                Explore movies and reserve your favorite seats today.
              </p>
              <Link to="/movies" className="btn btn-pink">
                Browse Movies
              </Link>
            </div>
          ) : (
            <>
              {upcomingBookings.length > 0 && (
                <section style={{ marginBottom: '2rem' }}>
                  <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.85rem' }}>
                    Upcoming movies
                  </h2>
                  {upcomingBookings.map((b) => renderBookingRow(b, true))}
                </section>
              )}

              {pastBookings.length > 0 && (
                <section>
                  <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.85rem' }}>
                    Past movies
                  </h2>
                  {pastBookings.map((b) => renderBookingRow(b, false))}
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* Custom Cancel Booking Confirmation Modal */}
      {bookingToCancel && (
        <div
          className="modal-backdrop"
          onClick={() => !cancelling && setBookingToCancel(null)}
        >
          <div
            className="modal-card"
            style={{ maxWidth: '420px', textAlign: 'center' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '999px',
                backgroundColor: '#fef2f2',
                color: '#dc2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 0.85rem',
              }}
            >
              <Ban size={20} />
            </div>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#111827', marginBottom: '0.4rem' }}>
              Cancel Booking for "
              {bookingToCancel.movie_title ||
                bookingToCancel.showtime?.movie_title ||
                bookingToCancel.movie?.title ||
                'this show'}
              "?
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#6b7280', marginBottom: '1.25rem', lineHeight: 1.5 }}>
              Your reserved seats (<strong>{formatSeats(bookingToCancel)}</strong>) at{' '}
              <strong>
                {[bookingToCancel.theater_name || 'the cinema', bookingToCancel.city_name || bookingToCancel.city]
                  .filter(Boolean)
                  .join(', ')}
              </strong>{' '}
              will be released immediately for other moviegoers.
            </p>

            {cancelError && <div className="error-banner">{cancelError}</div>}

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={cancelling}
                onClick={() => setBookingToCancel(null)}
              >
                Keep Ticket
              </button>
              <button
                type="button"
                className="btn btn-pink"
                style={{ backgroundColor: '#dc2626' }}
                disabled={cancelling}
                onClick={confirmCancelBooking}
              >
                {cancelling ? 'Cancelling...' : 'Yes, Cancel Booking'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Vertical M-Ticket Modal */}
      {selectedTicket && (
        <div className="modal-backdrop" onClick={() => setSelectedTicket(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '410px',
              margin: '0 auto',
              backgroundColor: '#ffffff',
              borderRadius: '22px',
              border: '1px solid #e5e7eb',
              boxShadow: '0 22px 48px rgba(17, 24, 39, 0.22)',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedTicket(null)}
              aria-label="Close ticket"
              style={{
                position: 'absolute',
                top: '0.75rem',
                right: '0.75rem',
                zIndex: 3,
                width: '30px',
                height: '30px',
                borderRadius: '50%',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                backgroundColor: 'rgba(17, 24, 39, 0.55)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>

            <div
              style={{
                position: 'relative',
                background: 'linear-gradient(135deg, #111827 0%, #1f2937 55%, #3b0d24 100%)',
                padding: '1.35rem 2.35rem 1.35rem 1.25rem',
                color: '#ffffff',
                overflow: 'hidden',
              }}
            >
              {selectedTicketPoster && !brokenImages[`ticket-${selectedTicketId}`] && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `url(${selectedTicketPoster})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    filter: 'blur(18px) brightness(0.32)',
                    transform: 'scale(1.15)',
                    pointerEvents: 'none',
                  }}
                />
              )}

              <div
                style={{
                  position: 'relative',
                  zIndex: 1,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.95rem',
                }}
              >
                <div
                  style={{
                    width: '80px',
                    height: '116px',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    backgroundColor: '#111827',
                    border: '2px solid rgba(255, 255, 255, 0.2)',
                    boxShadow: '0 10px 24px rgba(0, 0, 0, 0.45)',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {selectedTicketPoster && !brokenImages[`ticket-${selectedTicketId}`] ? (
                    <img
                      src={selectedTicketPoster}
                      alt={selectedTicketMovieTitle}
                      onError={() =>
                        setBrokenImages((prev) => ({
                          ...prev,
                          [`ticket-${selectedTicketId}`]: true,
                        }))
                      }
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  ) : (
                    <Film size={26} color="#e93578" />
                  )}
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <span
                    style={{
                      display: 'inline-block',
                      backgroundColor: '#e93578',
                      color: '#ffffff',
                      fontSize: '0.64rem',
                      fontWeight: 800,
                      letterSpacing: '0.8px',
                      padding: '0.2rem 0.55rem',
                      borderRadius: '999px',
                      textTransform: 'uppercase',
                      marginBottom: '0.4rem',
                    }}
                  >
                    {[selectedTicket.language || 'Hindi', selectedTicket.format || '2D']
                      .filter(Boolean)
                      .join(' • ')}
                  </span>

                  <div
                    style={{
                      fontSize: '1.16rem',
                      fontWeight: 800,
                      color: '#ffffff',
                      lineHeight: 1.25,
                    }}
                  >
                    {selectedTicketMovieTitle}
                    {selectedTicketCertificate ? ` (${selectedTicketCertificate})` : ''}
                  </div>

                  <div
                    style={{
                      fontSize: '0.98rem',
                      fontWeight: 800,
                      color: '#fbcfe8',
                      marginTop: '0.45rem',
                      lineHeight: 1.3,
                    }}
                  >
                    {[selectedTicketTheater, selectedTicketCity].filter(Boolean).join(', ')}
                  </div>
                </div>
              </div>

              <span
                style={{
                  position: 'absolute',
                  right: '0.55rem',
                  top: '56%',
                  transform: 'translateY(-50%) rotate(-90deg)',
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  color: 'rgba(255, 255, 255, 0.65)',
                  letterSpacing: '1px',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                  zIndex: 1,
                }}
              >
                M-Ticket
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.85rem 1rem',
                padding: '1.15rem 1.35rem 0.9rem',
                backgroundColor: '#ffffff',
              }}
            >
              <div>
                <div
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: '#9ca3af',
                    letterSpacing: '0.6px',
                    textTransform: 'uppercase',
                  }}
                >
                  Date
                </div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginTop: '0.15rem' }}>
                  {selectedTicketDate}
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: '#9ca3af',
                    letterSpacing: '0.6px',
                    textTransform: 'uppercase',
                  }}
                >
                  Showtime
                </div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginTop: '0.15rem' }}>
                  {selectedTicketTime}
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: '#9ca3af',
                    letterSpacing: '0.6px',
                    textTransform: 'uppercase',
                  }}
                >
                  Screen / Audi
                </div>
                <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#111827', marginTop: '0.15rem' }}>
                  {selectedTicketScreen.toUpperCase()}
                </div>
              </div>

              <div>
                <div
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: '#9ca3af',
                    letterSpacing: '0.6px',
                    textTransform: 'uppercase',
                  }}
                >
                  Tickets
                </div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#111827', marginTop: '0.15rem' }}>
                  {selectedTicketCount} {selectedTicketCount > 1 ? 'Seats' : 'Seat'}
                </div>
              </div>
            </div>

            <div
              style={{
                position: 'relative',
                height: '24px',
                display: 'flex',
                alignItems: 'center',
                backgroundColor: '#ffffff',
              }}
            >
              <span
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(17, 24, 39, 0.55)',
                  marginLeft: '-12px',
                  flexShrink: 0,
                }}
              />
              <div
                style={{
                  flex: 1,
                  borderTop: '2px dashed #e5e7eb',
                }}
              />
              <span
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  backgroundColor: 'rgba(17, 24, 39, 0.55)',
                  marginRight: '-12px',
                  flexShrink: 0,
                }}
              />
            </div>

            <div style={{ textAlign: 'center', padding: '0.75rem 1.35rem 1.25rem' }}>
              <div
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  color: '#6b7280',
                  letterSpacing: '0.8px',
                  textTransform: 'uppercase',
                  marginBottom: '0.5rem',
                }}
              >
                Selected Seats
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'center',
                  gap: '0.4rem',
                  marginBottom: '1rem',
                }}
              >
                {selectedTicketSeatTokens.map((code) => (
                  <span
                    key={code}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      minWidth: '40px',
                      padding: '0.3rem 0.65rem',
                      borderRadius: '8px',
                      backgroundColor: '#fdf2f8',
                      border: '1.5px solid #f9a8d4',
                      color: '#be185d',
                      fontSize: '0.86rem',
                      fontWeight: 800,
                    }}
                  >
                    {code}
                  </span>
                ))}
              </div>

              <img
                src={selectedTicketQrUrl}
                alt={`Scan QR to open ticket ${selectedTicketRef}`}
                style={{
                  width: '124px',
                  height: '124px',
                  margin: '0 auto 0.45rem',
                  display: 'block',
                  padding: '6px',
                  borderRadius: '10px',
                  border: '1px solid #e5e7eb',
                  backgroundColor: '#ffffff',
                }}
              />

              <div style={{ fontSize: '0.68rem', color: '#6b7280', marginBottom: '0.4rem' }}>
                Scan QR to open e-ticket
              </div>

              <div
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  color: '#111827',
                  letterSpacing: '0.8px',
                }}
              >
                BOOKING ID: {selectedTicketRef}
              </div>
            </div>

            <div
              style={{
                backgroundColor: '#f9fafb',
                padding: '0.55rem 1rem',
                textAlign: 'center',
                fontSize: '0.74rem',
                color: selectedTicketStatus === 'CANCELLED' ? '#dc2626' : '#6b7280',
                fontWeight: selectedTicketStatus === 'CANCELLED' ? 700 : 500,
                borderTop: '1px solid #f3f4f6',
                borderBottom: '1px solid #f3f4f6',
              }}
            >
              {selectedTicketStatus === 'CANCELLED'
                ? 'Booking Cancelled'
                : selectedTicket.payment_method
                ? `Paid via ${selectedTicket.payment_method}`
                : `Status: ${selectedTicketStatus}`}
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.95rem 1.35rem',
                backgroundColor: '#ffffff',
              }}
            >
              <span style={{ color: '#4b5563', fontSize: '0.86rem', fontWeight: 600 }}>
                Total Amount
              </span>
              <strong
                style={{
                  color: selectedTicketStatus === 'CANCELLED' ? '#dc2626' : '#16a34a',
                  fontSize: '1.08rem',
                  fontWeight: 800,
                }}
              >
                ₹{Number(selectedTicket.total_amount || 0).toFixed(2)}
              </strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}