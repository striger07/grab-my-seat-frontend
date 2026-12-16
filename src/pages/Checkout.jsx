import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import {
  Clock,
  Info,
  X,
  CheckCircle2,
  Ticket,
  ArrowLeft,
  ShieldAlert,
  Film,
  Printer,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useCity } from '../context/CityContext';

const CARD_NETWORK_OPTIONS = [
  { label: 'VISA', sampleNumber: '4111 1111 1111 1111' },
  { label: 'RuPay', sampleNumber: '6070 9300 0000 0004' },
  { label: 'Mastercard', sampleNumber: '5500 0000 0000 0004' },
];

const NETBANKING_QUICK_OPTIONS = [
  { label: 'Union Bank', bankValue: 'Union Bank of India' },
  { label: 'Bank of Baroda', bankValue: 'Bank of Baroda' },
  { label: 'SBI', bankValue: 'State Bank of India' },
];

const UPI_APP_OPTIONS = [
  { label: 'Paytm', handle: 'demo.user@paytm' },
  { label: 'BHIM', handle: 'demo.user@upi' },
  { label: 'PhonePe', handle: 'demo.user@ybl' },
  { label: 'GPay', handle: 'demo.user@okaxis' },
];

export default function Checkout() {
  const { bookingId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { selectedCity } = useCity();

  const navState = location.state || {};
  const [booking, setBooking] = useState(navState.booking || null);
  const [showtime] = useState(navState.showtime || null);
  const [selectedSeats] = useState(navState.selectedSeats || []);
  const [fetchedPosterUrl, setFetchedPosterUrl] = useState('');

  // Cancel Transaction modal state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const allowLeaveRef = useRef(false);
  const releasedRef = useRef(false);
  const guardPushedRef = useRef(false);
  const confirmedGuardPushedRef = useRef(false);
  const pendingRedirectRef = useRef(null);

  // Payment modal state ('CARD' | 'NETBANKING' | 'UPI')
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('CARD');
  const [selectedCardNetwork, setSelectedCardNetwork] = useState('VISA');
  const [cardName, setCardName] = useState(user?.full_name || '');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [selectedBank, setSelectedBank] = useState('State Bank of India');
  const [selectedUpiApp, setSelectedUpiApp] = useState('GPay');
  const [upiId, setUpiId] = useState('');

  const [confirming, setConfirming] = useState(false);
  const [confirmedData, setConfirmedData] = useState(null);
  const [posterBroken, setPosterBroken] = useState(false);
  const confirmedRef = useRef(false);
  const [error, setError] = useState('');

  const storageKey = bookingId ? `checkout_showtime_${bookingId}` : null;
  const releasedStorageKey = bookingId ? `checkout_released_${bookingId}` : null;
  const completedStorageKey = bookingId ? `checkout_completed_${bookingId}` : null;

  const resolvedShowtimeId =
    navState.showtimeId ||
    showtime?.id ||
    booking?.showtime_id ||
    (storageKey ? localStorage.getItem(storageKey) : null) ||
    null;

  useEffect(() => {
    if (storageKey && resolvedShowtimeId) {
      localStorage.setItem(storageKey, resolvedShowtimeId);
    }
  }, [storageKey, resolvedShowtimeId]);

  // Fetch movie poster URL if not already present in navigation state
  useEffect(() => {
    const existingPoster =
      showtime?.poster_url ||
      showtime?.movie_poster ||
      booking?.poster_url ||
      navState.posterUrl ||
      '';
    if (existingPoster) return;

    const movieId = showtime?.movie_id || booking?.movie_id || navState.movieId;
    if (!movieId) return;

    api
      .get(`/movies/${movieId}`)
      .then((res) => {
        const m = res.data?.movie || res.data || {};
        if (m.poster_url) {
          setFetchedPosterUrl(m.poster_url);
        }
      })
      .catch(() => {});
  }, [showtime, booking, navState.posterUrl, navState.movieId]);

  const initialSeconds = useMemo(() => {
    const expiryRaw = navState.lockedUntil || navState.booking?.locked_until;
    if (expiryRaw) {
      const diff = Math.floor((new Date(expiryRaw).getTime() - Date.now()) / 1000);
      return diff > 0 ? diff : 0;
    }
    return 600;
  }, [navState.lockedUntil, navState.booking?.locked_until]);

  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const isExpired = secondsLeft <= 0 && !confirmedData;

  const redirectToSeatMapOrFallback = useCallback(
    (fallbackShowtimeId) => {
      allowLeaveRef.current = true;
      const targetShowtimeId =
        fallbackShowtimeId ||
        resolvedShowtimeId ||
        (storageKey ? localStorage.getItem(storageKey) : null);

      if (storageKey) {
        localStorage.removeItem(storageKey);
      }

      if (window.history.state && window.history.state.idx > 0) {
        navigate(-1);
      } else if (targetShowtimeId) {
        navigate(`/showtimes/${targetShowtimeId}/seats`, { replace: true, state: null });
      } else {
        navigate('/', { replace: true, state: null });
      }
    },
    [resolvedShowtimeId, storageKey, navigate]
  );

  // Single idempotent keepalive release helper so seats are NEVER left orphaned
  const fireKeepaliveRelease = useCallback(() => {
    if (!bookingId || releasedRef.current || confirmedRef.current || confirmedData) return;
    releasedRef.current = true;
    if (releasedStorageKey) {
      sessionStorage.setItem(releasedStorageKey, '1');
    }

    const baseUrl = (api.defaults.baseURL || '').replace(/\/$/, '');
    const authHeader =
      api.defaults.headers?.common?.Authorization ||
      api.defaults.headers?.Authorization ||
      (() => {
        const t =
          localStorage.getItem('token') ||
          localStorage.getItem('authToken') ||
          localStorage.getItem('access_token') ||
          sessionStorage.getItem('token');
        return t ? `Bearer ${t}` : '';
      })();

    fetch(`${baseUrl}/bookings/${bookingId}/release`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        ...(authHeader ? { Authorization: authHeader } : {}),
      },
      body: JSON.stringify({}),
    }).catch(() => {});
  }, [bookingId, confirmedData, releasedStorageKey]);

  useEffect(() => {
    if (!bookingId || confirmedData) return;

    // Prevent browser Forward button from re-opening an already completed payment checkout
    if (completedStorageKey && sessionStorage.getItem(completedStorageKey) === '1') {
      allowLeaveRef.current = true;
      navigate('/', { replace: true, state: null });
      return;
    }

    if (releasedStorageKey && sessionStorage.getItem(releasedStorageKey) === '1') {
      releasedRef.current = true;
      redirectToSeatMapOrFallback(resolvedShowtimeId);
      return;
    }

    if (booking) return;

    api
      .get(`/bookings/${bookingId}`)
      .then((res) => {
        const data = res.data?.booking || res.data;
        const stId = data?.showtime_id;
        if (stId && storageKey) {
          localStorage.setItem(storageKey, stId);
        }

        const statusUpper = String(data?.status || '').toUpperCase();
        if (statusUpper === 'CONFIRMED') {
          if (completedStorageKey) {
            sessionStorage.setItem(completedStorageKey, '1');
          }
          allowLeaveRef.current = true;
          navigate('/', { replace: true, state: null });
          return;
        }

        const remaining = data?.locked_until
          ? Math.floor((new Date(data.locked_until).getTime() - Date.now()) / 1000)
          : 0;

        if (
          statusUpper === 'CANCELLED' ||
          statusUpper === 'RELEASED' ||
          statusUpper === 'EXPIRED' ||
          (statusUpper === 'PENDING' && remaining <= 0)
        ) {
          releasedRef.current = true;
          if (releasedStorageKey) {
            sessionStorage.setItem(releasedStorageKey, '1');
          }
          redirectToSeatMapOrFallback(stId);
          return;
        }

        setBooking(data);
        if (data?.locked_until) {
          setSecondsLeft(remaining > 0 ? remaining : 0);
        }
      })
      .catch(() => {
        releasedRef.current = true;
        if (releasedStorageKey) {
          sessionStorage.setItem(releasedStorageKey, '1');
        }
        redirectToSeatMapOrFallback(null);
      });
  }, [
    booking,
    bookingId,
    confirmedData,
    storageKey,
    releasedStorageKey,
    completedStorageKey,
    resolvedShowtimeId,
    redirectToSeatMapOrFallback,
    navigate,
  ]);

  useEffect(() => {
    if (confirmedData || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [confirmedData, secondsLeft]);

  // Intercept browser Back button BEFORE payment (opens Cancel Transaction modal)
  useEffect(() => {
    if (confirmedData || isExpired) return;

    if (!guardPushedRef.current) {
      window.history.pushState({ checkoutGuard: true }, '', window.location.href);
      guardPushedRef.current = true;
    }

    const handlePopState = () => {
      if (allowLeaveRef.current) return;
      window.history.pushState({ checkoutGuard: true }, '', window.location.href);
      pendingRedirectRef.current = null;
      setPayModalOpen(false);
      setShowCancelModal(true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [confirmedData, isExpired]);

  // After payment succeeds: Back button goes straight to Home (/), and Forward cannot return to Checkout
  useEffect(() => {
    if (!confirmedData) return;

    if (!confirmedGuardPushedRef.current) {
      window.history.replaceState({ confirmedTicket: true }, '', window.location.href);
      window.history.pushState({ confirmedTicketGuard: true }, '', window.location.href);
      confirmedGuardPushedRef.current = true;
    }

    const handleConfirmedPopState = () => {
      navigate('/', { replace: true, state: null });
    };

    window.addEventListener('popstate', handleConfirmedPopState);
    return () => window.removeEventListener('popstate', handleConfirmedPopState);
  }, [confirmedData, navigate]);

  // Intercept in-app <Link> clicks BEFORE payment
  useEffect(() => {
    if (confirmedData || isExpired) return;

    const handleLinkClick = (e) => {
      if (allowLeaveRef.current) return;
      const anchor = e.target.closest('a[href]');
      if (!anchor) return;

      const targetUrl = new URL(anchor.href, window.location.origin);
      if (
        targetUrl.origin === window.location.origin &&
        targetUrl.pathname !== window.location.pathname
      ) {
        e.preventDefault();
        e.stopPropagation();
        pendingRedirectRef.current = `${targetUrl.pathname}${targetUrl.search}`;
        setPayModalOpen(false);
        setShowCancelModal(true);
      }
    };

    document.addEventListener('click', handleLinkClick, true);
    return () => document.removeEventListener('click', handleLinkClick, true);
  }, [confirmedData, isExpired]);

  // Release Redis seat locks if user closes tab/window
  useEffect(() => {
    if (confirmedData || isExpired || !bookingId) return;

    const handlePageHide = () => {
      allowLeaveRef.current = true;
      fireKeepaliveRelease();
    };

    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [confirmedData, isExpired, bookingId, fireKeepaliveRelease]);

  const returnToSeatMap = () => {
    allowLeaveRef.current = true;
    if (releasedStorageKey) {
      sessionStorage.setItem(releasedStorageKey, '1');
    }
    const savedShowtimeId =
      resolvedShowtimeId || (storageKey ? localStorage.getItem(storageKey) : null);
    if (storageKey) {
      localStorage.removeItem(storageKey);
    }
    const nextPath = pendingRedirectRef.current;
    pendingRedirectRef.current = null;

    if (nextPath) {
      navigate(nextPath, { replace: true, state: null });
      return;
    }

    if (savedShowtimeId) {
      navigate(`/showtimes/${savedShowtimeId}/seats`, { replace: true, state: null });
    } else {
      navigate('/', { replace: true, state: null });
    }
  };

  const handleConfirmCancelTransaction = async () => {
    setReleasing(true);
    releasedRef.current = true;
    if (releasedStorageKey) {
      sessionStorage.setItem(releasedStorageKey, '1');
    }
    try {
      await api.post(`/bookings/${bookingId}/release`);
    } catch {
      // Even if lock already expired, proceed back to seat selection
    } finally {
      setReleasing(false);
      setShowCancelModal(false);
      returnToSeatMap();
    }
  };

  const handleSelectCardNetwork = (networkOpt) => {
    setSelectedCardNetwork(networkOpt.label);
    setCardNumber(networkOpt.sampleNumber);
    if (!cardName.trim()) {
      setCardName(user?.full_name || 'Test User');
    }
    if (!cardExpiry) {
      setCardExpiry('12/29');
    }
    if (!cardCvv) {
      setCardCvv('123');
    }
  };

  const handleSelectNetbankingOption = (bankOpt) => {
    setSelectedBank(bankOpt.bankValue);
  };

  const handleSelectUpiApp = (upiOpt) => {
    setSelectedUpiApp(upiOpt.label);
    setUpiId(upiOpt.handle);
  };

  const fillDemoDetails = () => {
    if (activeTab === 'CARD') {
      const matchedNet =
        CARD_NETWORK_OPTIONS.find((n) => n.label === selectedCardNetwork) ||
        CARD_NETWORK_OPTIONS[0];
      setCardName(user?.full_name || 'Test User');
      setCardNumber(matchedNet.sampleNumber);
      setCardExpiry('12/29');
      setCardCvv('123');
    } else if (activeTab === 'UPI') {
      const matchedUpi =
        UPI_APP_OPTIONS.find((u) => u.label === selectedUpiApp) || UPI_APP_OPTIONS[3];
      setUpiId(matchedUpi.handle);
    }
  };

  const formattedTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

  const totalAmount = Number(
    booking?.total_amount ??
      navState.totalAmount ??
      selectedSeats.reduce((sum, s) => sum + Number(s.price || 0), 0)
  );
  const ticketCount = selectedSeats.length || 1;

  const handleCompletePayment = async (e) => {
    e.preventDefault();
    if (isExpired || confirming) return;

    setConfirming(true);
    setError('');

    const subMethodTag =
      activeTab === 'CARD'
        ? selectedCardNetwork
        : activeTab === 'NETBANKING'
        ? selectedBank
        : selectedUpiApp;

    const paymentRef = `GMS-${Date.now().toString().slice(-8)}`;
    const payload = {
      booking_id: bookingId,
      payment_method: `${activeTab} (${subMethodTag})`,
      payment_ref: paymentRef,
    };

    try {
      const res = await api.post(`/bookings/${bookingId}/confirm`, payload);

      const result = res.data?.booking || res.data || {};
      allowLeaveRef.current = true;
      releasedRef.current = true;
      confirmedRef.current = true;
      if (storageKey) {
        localStorage.removeItem(storageKey);
      }
      if (completedStorageKey) {
        sessionStorage.setItem(completedStorageKey, '1');
      }
      setPayModalOpen(false);
      setConfirmedData({
        id: result.id || bookingId,
        payment_method: result.payment_method || `${activeTab} (${subMethodTag})`,
        payment_ref: result.payment_ref || paymentRef,
        total_amount: result.total_amount ?? totalAmount,
      });
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Payment failed or your seat lock expired. Please try again.'
      );
      setPayModalOpen(false);
    } finally {
      setConfirming(false);
    }
  };

  const getMethodPillStyle = (isSelected) => ({
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '0.35rem 0.75rem',
    borderRadius: '6px',
    border: isSelected ? '1.5px solid #e93578' : '1px solid #d1d5db',
    backgroundColor: isSelected ? '#fdf2f8' : '#ffffff',
    color: isSelected ? '#e93578' : '#374151',
    fontSize: '0.76rem',
    fontWeight: isSelected ? 700 : 600,
    cursor: 'pointer',
    pointerEvents: 'auto',
    transition: 'all 0.15s ease',
  });

  if (confirmedData) {
    const movieTitle = showtime?.movie_title || booking?.movie_title || 'Movie Ticket';
    const certificate = showtime?.certificate || booking?.certificate || '';
    const moviePosterUrl =
      showtime?.poster_url ||
      showtime?.movie_poster ||
      booking?.poster_url ||
      navState.posterUrl ||
      fetchedPosterUrl ||
      '';
    const theaterLabel = showtime?.theater_name || booking?.theater_name || 'Cinema Hall';
    const cityLabel = showtime?.city_name || booking?.city_name || selectedCity?.name || '';
    const screenLabel = showtime?.screen_name || booking?.screen_name || 'Screen 1';
    const startTimeRaw = showtime?.start_time || booking?.start_time;
    const seatCodesList =
      selectedSeats.length > 0
        ? selectedSeats.map((s) => `${s.rowLabel}${s.seatNumber}`)
        : String(booking?.seats || 'Reserved')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
    const seatTiersList =
      selectedSeats.length > 0
        ? [...new Set(selectedSeats.map((s) => s.seatType).filter(Boolean))].join(' • ')
        : '';
    const formattedDateOnly = startTimeRaw
      ? new Date(startTimeRaw).toLocaleDateString('en-GB', {
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '-';
    const formattedTimeOnly = startTimeRaw
      ? new Date(startTimeRaw).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '-';

    const ticketRef = confirmedData.payment_ref || confirmedData.id;
    const ticketRedirectUrl = `${window.location.origin}/ticket/${encodeURIComponent(ticketRef)}`;
    const ticketQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&color=111827&bgcolor=ffffff&data=${encodeURIComponent(
      ticketRedirectUrl
    )}`;

    return (
      <div className="container" style={{ paddingTop: '2rem', paddingBottom: '3rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <CheckCircle2 size={46} color="#16a34a" style={{ margin: '0 auto 0.5rem' }} />
          <h1 style={{ fontSize: '1.45rem', fontWeight: 800, marginBottom: '0.2rem' }}>
            Booking Confirmed!
          </h1>
          <p style={{ fontSize: '0.84rem', color: '#6b7280' }}>
            Your seats are booked for {user?.email}.
          </p>
        </div>

        {/* Printable Ticket Card Only (#printable-ticket-area) */}
        <div
          id="printable-ticket-area"
          style={{
            maxWidth: '370px',
            margin: '0 auto 1.75rem',
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e5e7eb',
            boxShadow: '0 16px 38px rgba(17, 24, 39, 0.12)',
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          {/* Top Dark Header Banner */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.9rem',
              padding: '1.25rem 1.75rem 1.25rem 1.15rem',
              background: 'linear-gradient(135deg, #1f1716 0%, #2d1e1c 100%)',
              color: '#ffffff',
              position: 'relative',
            }}
          >
            <div
              style={{
                width: '72px',
                height: '104px',
                borderRadius: '10px',
                overflow: 'hidden',
                backgroundColor: '#111827',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {moviePosterUrl && !posterBroken ? (
                <img
                  src={moviePosterUrl}
                  alt={movieTitle}
                  onError={() => setPosterBroken(true)}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              ) : (
                <Film size={24} color="#e93578" />
              )}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: 'inline-block',
                  backgroundColor: '#e93578',
                  color: '#ffffff',
                  fontSize: '0.66rem',
                  fontWeight: 800,
                  letterSpacing: '0.6px',
                  padding: '0.18rem 0.6rem',
                  borderRadius: '999px',
                  textTransform: 'uppercase',
                  marginBottom: '0.45rem',
                }}
              >
                {[showtime?.language || 'Hindi', showtime?.format || '2D']
                  .filter(Boolean)
                  .join(' • ')}
              </span>

              <div
                style={{
                  fontSize: '1.18rem',
                  fontWeight: 800,
                  color: '#ffffff',
                  lineHeight: 1.25,
                }}
              >
                {movieTitle}
                {certificate ? ` (${certificate})` : ''}
              </div>

              <div
                style={{
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  color: '#f472b6',
                  marginTop: '0.3rem',
                  lineHeight: 1.3,
                }}
              >
                {[theaterLabel, cityLabel].filter(Boolean).join(', ')}
              </div>
            </div>

            <span
              style={{
                position: 'absolute',
                right: '0.45rem',
                top: '50%',
                transform: 'translateY(-50%) rotate(-90deg)',
                fontSize: '0.66rem',
                fontWeight: 700,
                color: 'rgba(255, 255, 255, 0.72)',
                letterSpacing: '0.8px',
                whiteSpace: 'nowrap',
              }}
            >
              M-TICKET
            </span>
          </div>

          {/* Date, Showtime, Screen & Tickets Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '0.9rem 1rem',
              padding: '1.15rem 1.25rem 0.85rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
                Date
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#111827', marginTop: '0.15rem' }}>
                {formattedDateOnly}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
                Showtime
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#111827', marginTop: '0.15rem' }}>
                {formattedTimeOnly}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
                Screen / Audi
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#111827', marginTop: '0.15rem' }}>
                {screenLabel.toUpperCase()}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
                Tickets
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#111827', marginTop: '0.15rem' }}>
                {ticketCount} {ticketCount > 1 ? 'Seats' : 'Seat'}
              </div>
            </div>
          </div>

          {/* Perforated Tear Divider with Side Notches */}
          <div
            style={{
              position: 'relative',
              height: '20px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                backgroundColor: '#f3f4f6',
                borderRight: '1px solid #e5e7eb',
                marginLeft: '-10px',
                flexShrink: 0,
              }}
            />
            <div
              style={{
                flex: 1,
                borderTop: '1.5px dashed #d1d5db',
              }}
            />
            <span
              style={{
                width: '20px',
                height: '20px',
                borderRadius: '50%',
                backgroundColor: '#f3f4f6',
                borderLeft: '1px solid #e5e7eb',
                marginRight: '-10px',
                flexShrink: 0,
              }}
            />
          </div>

          {/* Center Seat Badges, Redirect QR Code & Booking ID */}
          <div style={{ textAlign: 'center', padding: '0.85rem 1.25rem 1.15rem' }}>
            {seatTiersList && (
              <div
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: '#6b7280',
                  letterSpacing: '0.6px',
                  textTransform: 'uppercase',
                  marginBottom: '0.55rem',
                }}
              >
                {seatTiersList}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: '0.45rem',
                marginBottom: '0.9rem',
              }}
            >
              {seatCodesList.map((code) => (
                <span
                  key={code}
                  style={{
                    padding: '0.35rem 0.65rem',
                    borderRadius: '8px',
                    border: '1.5px solid #fbcfe8',
                    backgroundColor: '#fdf2f8',
                    color: '#e93578',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                  }}
                >
                  {code}
                </span>
              ))}
            </div>

            <img
              src={ticketQrUrl}
              alt={`Scan QR to open ticket ${ticketRef}`}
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
                fontSize: '0.82rem',
                fontWeight: 800,
                color: '#111827',
                letterSpacing: '0.4px',
              }}
            >
              BOOKING ID: {ticketRef}
            </div>
          </div>

          {/* Info Strip */}
          <div
            style={{
              backgroundColor: '#f9fafb',
              padding: '0.55rem 1rem',
              textAlign: 'center',
              fontSize: '0.74rem',
              color: '#6b7280',
              borderTop: '1px solid #e5e7eb',
              borderBottom: '1px solid #e5e7eb',
            }}
          >
            Paid via {confirmedData.payment_method}
          </div>

          {/* Total Amount Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.9rem 1.25rem',
              fontSize: '0.86rem',
            }}
          >
            <span style={{ color: '#4b5563', fontWeight: 500 }}>Total Amount</span>
            <strong style={{ color: '#16a34a', fontSize: '0.98rem', fontWeight: 800 }}>
              ₹{Number(confirmedData.total_amount).toFixed(2)}
            </strong>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => window.print()}
          >
            <Printer size={16} /> Print Ticket
          </button>
          <Link to="/bookings" className="btn btn-pink">
            <Ticket size={16} /> View Ticket History
          </Link>
          <Link to="/" className="btn btn-outline">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const theaterName = showtime?.theater_name || 'Cinema Hall';
  const seatSummaryLine =
    selectedSeats.length > 0
      ? selectedSeats.map((s) => `${s.rowLabel}${s.seatNumber} (${s.seatType})`).join(', ')
      : 'Selected Seats';

  return (
    <div className="container">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div className="breadcrumb" style={{ marginBottom: 0 }}>
          <Link to="/">Home</Link>
          <span>/</span>
          <span>Movie</span>
          <span>/</span>
          <span>Show time</span>
          <span>/</span>
          <span className="current">Show booking</span>
        </div>

        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            pendingRedirectRef.current = null;
            if (isExpired) {
              returnToSeatMap();
            } else {
              setShowCancelModal(true);
            }
          }}
        >
          <ArrowLeft size={14} /> Change Seats
        </button>
      </div>

      <div className="payment-summary-card" style={{ marginTop: '1rem' }}>
        {/* Live Seat Lock Countdown */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.55rem 0.85rem',
            borderRadius: '8px',
            backgroundColor: isExpired ? '#fef2f2' : '#fdf2f8',
            color: isExpired ? '#dc2626' : '#e93578',
            fontSize: '0.78rem',
            fontWeight: 600,
            marginBottom: '1.15rem',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <Clock size={14} />
            {isExpired ? 'Seat lock expired' : 'Seats locked for'}
          </span>
          {isExpired ? (
            <button
              type="button"
              onClick={returnToSeatMap}
              style={{
                background: 'none',
                border: 'none',
                color: '#dc2626',
                fontWeight: 700,
                textDecoration: 'underline',
                cursor: 'pointer',
              }}
            >
              Re-select Seats
            </button>
          ) : (
            <span>{formattedTimer}</span>
          )}
        </div>

        {error && <div className="error-banner">{error}</div>}

        {/* Movie & Theater Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.15rem' }}>
          <div className="theatre-logo">{theaterName.slice(0, 3).toUpperCase()}</div>
          <div>
            <h1 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
              {showtime?.movie_title || 'Movie Booking'}
            </h1>
            <p style={{ fontSize: '0.78rem', color: '#6b7280' }}>
              {[theaterName, showtime?.screen_name, selectedCity?.name].filter(Boolean).join(', ')}
            </p>
          </div>
        </div>

        {/* Date, Time & Tickets Box */}
        <div className="summary-box">
          <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#111827', paddingBottom: '0.65rem', borderBottom: '1px solid #e5e7eb' }}>
            {showtime?.start_time
              ? new Date(showtime.start_time).toLocaleString([], {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Scheduled Showtime'}
          </div>
          <div style={{ paddingTop: '0.65rem' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>
              {ticketCount} Ticket{ticketCount > 1 ? 's' : ''}
            </div>
            <div style={{ fontSize: '0.76rem', color: '#6b7280', marginTop: '0.15rem' }}>
              {seatSummaryLine}
            </div>
          </div>
        </div>

        {/* Payment Summary Breakdown */}
        <h2 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '0.55rem' }}>
          Payment Summary
        </h2>
        <div className="summary-box">
          <div className="summary-row">
            <span>Tickets ({ticketCount})</span>
            <span>Rs.{totalAmount.toFixed(2)}</span>
          </div>
          <div className="summary-row" style={{ marginBottom: 0 }}>
            <span>Booking Status</span>
            <span style={{ fontWeight: 600, color: '#d97706' }}>
              {booking?.status || 'PENDING'}
            </span>
          </div>
          <div className="summary-total">
            <span>Total amount</span>
            <span>Rs.{totalAmount.toFixed(2)}</span>
          </div>
        </div>

        {/* Your Details */}
        <h2 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '0.55rem' }}>
          Your details
        </h2>
        <div className="summary-box">
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#111827' }}>
            {user?.full_name || 'Guest User'}
          </div>
          <div style={{ fontSize: '0.78rem', color: '#6b7280', marginTop: '0.15rem' }}>
            {user?.email} {selectedCity?.name ? `• ${selectedCity.name}` : ''}
          </div>
        </div>

        <div
          className="summary-box"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1rem', fontSize: '0.82rem', fontWeight: 600 }}
        >
          <Info size={16} color="#6b7280" />
          <span>Simulated Checkout Demo • No real payment is charged</span>
        </div>

        <button
          type="button"
          className="proceed-pay-bar"
          disabled={isExpired}
          onClick={() => setPayModalOpen(true)}
        >
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontSize: '0.98rem', fontWeight: 800 }}>Rs.{totalAmount.toFixed(2)}</div>
            <div style={{ fontSize: '0.7rem', opacity: 0.9 }}>Total</div>
          </div>
          <span style={{ fontSize: '0.92rem', fontWeight: 700 }}>
            {isExpired ? 'Session Expired' : 'Proceed to Pay'}
          </span>
        </button>
      </div>

      {/* Cancel Transaction Confirmation Modal */}
      {showCancelModal && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!releasing) {
              pendingRedirectRef.current = null;
              setShowCancelModal(false);
            }
          }}
        >
          <div
            className="modal-card"
            style={{ maxWidth: '400px', textAlign: 'center', padding: '1.75rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#111827', marginBottom: '0.5rem' }}>
              Cancel Transaction?
            </h3>
            <p style={{ fontSize: '0.86rem', color: '#6b7280', lineHeight: 1.5, marginBottom: '1.35rem' }}>
              Your selected seats will be unblocked and may not be available later if you cancel.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ borderColor: '#f43f5e', color: '#f43f5e' }}
                disabled={releasing}
                onClick={handleConfirmCancelTransaction}
              >
                {releasing ? 'Unblocking...' : 'Yes, Cancel'}
              </button>
              <button
                type="button"
                className="btn btn-pink"
                disabled={releasing}
                onClick={() => {
                  pendingRedirectRef.current = null;
                  setShowCancelModal(false);
                }}
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment Options Modal */}
      {payModalOpen && (
        <div className="modal-backdrop" onClick={() => setPayModalOpen(false)}>
          <div className="payment-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="payment-modal-header">
              <span>Simulated Payment Options (Demo)</span>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.5rem',
                padding: '0.55rem 1rem',
                backgroundColor: '#fffbeb',
                borderBottom: '1px solid #fde68a',
                color: '#92400e',
                fontSize: '0.75rem',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <ShieldAlert size={14} />
                Portfolio demo only — do not enter real card or banking credentials.
              </span>
              {activeTab !== 'NETBANKING' && (
                <button
                  type="button"
                  onClick={fillDemoDetails}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#e93578',
                    fontWeight: 700,
                    fontSize: '0.74rem',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Fill Test Data
                </button>
              )}
            </div>

            <div className="payment-modal-body">
              <div className="payment-tabs-col">
                <button
                  type="button"
                  className={`payment-tab-btn ${activeTab === 'CARD' ? 'active' : ''}`}
                  onClick={() => setActiveTab('CARD')}
                >
                  Simulated Card
                </button>
                <button
                  type="button"
                  className={`payment-tab-btn ${activeTab === 'NETBANKING' ? 'active' : ''}`}
                  onClick={() => setActiveTab('NETBANKING')}
                >
                  Netbanking
                </button>
                <button
                  type="button"
                  className={`payment-tab-btn ${activeTab === 'UPI' ? 'active' : ''}`}
                  onClick={() => setActiveTab('UPI')}
                >
                  Test UPI ID
                </button>
              </div>

              <form onSubmit={handleCompletePayment} className="payment-form-col">
                {activeTab === 'CARD' && (
                  <>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                      Test Debit/Credit Card (Sandbox)
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.45rem',
                        marginBottom: '0.85rem',
                      }}
                    >
                      {CARD_NETWORK_OPTIONS.map((net) => {
                        const isSelected = selectedCardNetwork === net.label;
                        return (
                          <button
                            key={net.label}
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSelectCardNetwork(net);
                            }}
                            style={getMethodPillStyle(isSelected)}
                          >
                            {net.label}
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ marginBottom: '0.65rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                        Name on card
                      </label>
                      <input
                        type="text"
                        className="input"
                        placeholder="Test User"
                        autoComplete="off"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        required
                      />
                    </div>

                    <div style={{ marginBottom: '0.65rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                        Test Card Number ({selectedCardNetwork})
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="input"
                        placeholder="4111 1111 1111 1111"
                        autoComplete="off"
                        maxLength={19}
                        pattern="[0-9\s]{12,19}"
                        value={cardNumber}
                        onChange={(e) =>
                          setCardNumber(
                            e.target.value
                              .replace(/\D/g, '')
                              .slice(0, 16)
                              .replace(/(\d{4})(?=\d)/g, '$1 ')
                          )
                        }
                        required
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '1rem' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                          Expiry Date (MM/YY)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          className="input"
                          placeholder="12/29"
                          autoComplete="off"
                          maxLength={5}
                          pattern="(0[1-9]|1[0-2])\/\d{2}"
                          value={cardExpiry}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                            setCardExpiry(
                              digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
                            );
                          }}
                          required
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                          Test CVV
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          className="input"
                          placeholder="123"
                          autoComplete="off"
                          maxLength={4}
                          pattern="\d{3,4}"
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          required
                        />
                      </div>
                    </div>
                  </>
                )}

                {activeTab === 'NETBANKING' && (
                  <>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                      Simulated Netbanking
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.45rem',
                        marginBottom: '0.85rem',
                      }}
                    >
                      {NETBANKING_QUICK_OPTIONS.map((bankOpt) => {
                        const isSelected = selectedBank === bankOpt.bankValue;
                        return (
                          <button
                            key={bankOpt.label}
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSelectNetbankingOption(bankOpt);
                            }}
                            style={getMethodPillStyle(isSelected)}
                          >
                            {bankOpt.label}
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                        Select Demo Bank
                      </label>
                      <select
                        className="input"
                        value={selectedBank}
                        onChange={(e) => setSelectedBank(e.target.value)}
                      >
                        <option value="State Bank of India">State Bank of India</option>
                        <option value="HDFC Bank">HDFC Bank</option>
                        <option value="ICICI Bank">ICICI Bank</option>
                        <option value="Union Bank of India">Union Bank of India</option>
                        <option value="Bank of Baroda">Bank of Baroda</option>
                      </select>
                    </div>
                  </>
                )}

                {activeTab === 'UPI' && (
                  <>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                      Test UPI ID (Sandbox)
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '0.45rem',
                        marginBottom: '0.85rem',
                      }}
                    >
                      {UPI_APP_OPTIONS.map((upiOpt) => {
                        const isSelected = selectedUpiApp === upiOpt.label;
                        return (
                          <button
                            key={upiOpt.label}
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleSelectUpiApp(upiOpt);
                            }}
                            style={getMethodPillStyle(isSelected)}
                          >
                            {upiOpt.label}
                          </button>
                        );
                      })}
                    </div>

                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                        Demo UPI ID ({selectedUpiApp})
                      </label>
                      <input
                        type="text"
                        className="input"
                        placeholder="demo.user@okaxis"
                        autoComplete="off"
                        pattern="[\w.\-]+@[\w.\-]+"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  className="btn btn-pink"
                  style={{ width: '100%', padding: '0.7rem' }}
                  disabled={confirming || isExpired}
                >
                  {confirming ? 'Processing...' : `Confirm Demo Payment (Rs.${totalAmount.toFixed(2)})`}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}