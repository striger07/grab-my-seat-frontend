import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useLocation, useNavigate, Link } from 'react-router-dom';
import { Clock, Info, X, CheckCircle2, Ticket, ArrowLeft } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useCity } from '../context/CityContext';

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

  // Cancel Transaction modal state
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const allowLeaveRef = useRef(false);
  const pendingRedirectRef = useRef(null);

  // Payment modal state ('CARD' | 'NETBANKING' | 'UPI')
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('CARD');
  const [cardName, setCardName] = useState(user?.full_name || '');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [selectedBank, setSelectedBank] = useState('State Bank of India');
  const [upiId, setUpiId] = useState('');

  const [confirming, setConfirming] = useState(false);
  const [confirmedData, setConfirmedData] = useState(null);
  const [error, setError] = useState('');

  const resolvedShowtimeId =
    navState.showtimeId || showtime?.id || booking?.showtime_id || null;

  // Seat lock countdown from showtime_seats.locked_until
  const initialSeconds = useMemo(() => {
    const expiryRaw = navState.lockedUntil || navState.booking?.locked_until;
    if (expiryRaw) {
      const diff = Math.floor((new Date(expiryRaw).getTime() - Date.now()) / 1000);
      return diff > 0 ? diff : 0;
    }
    return 600;
  }, [navState.lockedUntil, navState.booking?.locked_until]);

  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    if (booking || !bookingId) return;
    api
      .get(`/bookings/${bookingId}`)
      .then((res) => {
        const data = res.data?.booking || res.data;
        setBooking(data);
        if (data?.locked_until) {
          const diff = Math.floor((new Date(data.locked_until).getTime() - Date.now()) / 1000);
          setSecondsLeft(diff > 0 ? diff : 0);
        }
      })
      .catch(() => setError('Could not load booking session. Please re-select your seats.'));
  }, [booking, bookingId]);

  useEffect(() => {
    if (confirmedData || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [confirmedData, secondsLeft]);

  const isExpired = secondsLeft <= 0 && !confirmedData;

  // Intercept browser Back button while booking is active so seats are unblocked cleanly
  useEffect(() => {
    if (confirmedData || isExpired) return;

    window.history.pushState({ checkoutGuard: true }, '', window.location.href);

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

  const returnToSeatMap = () => {
    allowLeaveRef.current = true;
    const nextPath = pendingRedirectRef.current;
    pendingRedirectRef.current = null;
    if (nextPath) {
      navigate(nextPath, { replace: true });
    } else if (resolvedShowtimeId) {
      navigate(`/showtimes/${resolvedShowtimeId}/seats`, { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  const handleConfirmCancelTransaction = async () => {
    setReleasing(true);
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

  const formattedTimer = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;

  // Exact total_amount from bookings table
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

    const paymentRef = `GMS-${Date.now().toString().slice(-8)}`;
    const payload = {
      booking_id: bookingId,
      payment_method: activeTab,
      payment_ref: paymentRef,
    };

    try {
      const res = await api.post(`/bookings/${bookingId}/confirm`, payload);

      const result = res.data?.booking || res.data || {};
      allowLeaveRef.current = true;
      setPayModalOpen(false);
      setConfirmedData({
        id: result.id || bookingId,
        payment_method: result.payment_method || activeTab,
        payment_ref: result.payment_ref || paymentRef,
        total_amount: result.total_amount ?? totalAmount,
      });
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Payment failed or your seat lock expired. Please try again.'
      );
    } finally {
      setConfirming(false);
    }
  };

  if (confirmedData) {
    return (
      <div className="container">
        <div className="ticket-success-box">
          <CheckCircle2 size={52} color="#16a34a" style={{ margin: '0 auto 0.75rem' }} />
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '0.25rem' }}>
            Booking Confirmed!
          </h1>
          <p style={{ fontSize: '0.84rem', color: '#6b7280', marginBottom: '1.35rem' }}>
            Your seats are booked for {user?.email}.
          </p>

          <div className="summary-box" style={{ textAlign: 'left', backgroundColor: '#f8f9fa' }}>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: '0.2rem' }}>
              {showtime?.movie_title || 'Movie Ticket'}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#6b7280', marginBottom: '0.75rem' }}>
              {[showtime?.theater_name, showtime?.screen_name].filter(Boolean).join(' • ')}
            </div>

            {selectedSeats.length > 0 && (
              <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#e93578', marginBottom: '0.75rem' }}>
                Seats: {selectedSeats.map((s) => `${s.rowLabel}${s.seatNumber}`).join(', ')}
              </div>
            )}

            <div className="summary-row">
              <span>Booking ID</span>
              <strong style={{ color: '#111827', fontSize: '0.75rem' }}>{confirmedData.id}</strong>
            </div>
            <div className="summary-row">
              <span>Payment Ref ({confirmedData.payment_method})</span>
              <strong style={{ color: '#111827' }}>{confirmedData.payment_ref}</strong>
            </div>
            <div className="summary-total">
              <span>Total Paid</span>
              <span style={{ color: '#16a34a' }}>Rs.{Number(confirmedData.total_amount).toFixed(2)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
            <Link to="/bookings" className="btn btn-pink">
              <Ticket size={16} /> View Ticket History
            </Link>
            <Link to="/" className="btn btn-outline">
              Back to Home
            </Link>
          </div>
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

        {/* Payment Summary Breakdown (Exact bookings.total_amount) */}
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

        {/* Your Details (users.full_name & users.email) */}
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
          <span>Terms and conditions</span>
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
              <span>Payment options</span>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="payment-modal-body">
              <div className="payment-tabs-col">
                <button
                  type="button"
                  className={`payment-tab-btn ${activeTab === 'CARD' ? 'active' : ''}`}
                  onClick={() => setActiveTab('CARD')}
                >
                  Add Credit and Debit card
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
                  Add UPI ID
                </button>
              </div>

              <form onSubmit={handleCompletePayment} className="payment-form-col">
                {activeTab === 'CARD' && (
                  <>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                      Add Debit/Credit/ATM card
                    </div>
                    <div className="method-badges">
                      <span className="method-pill">VISA</span>
                      <span className="method-pill">RuPay</span>
                      <span className="method-pill">Mastercard</span>
                    </div>

                    <div style={{ marginBottom: '0.65rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                        Name on card
                      </label>
                      <input
                        type="text"
                        className="input"
                        placeholder="Enter name"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        required
                      />
                    </div>

                    <div style={{ marginBottom: '0.65rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                        Card Number
                      </label>
                      <input
                        type="text"
                        className="input"
                        placeholder="Enter number"
                        maxLength={19}
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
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
                          className="input"
                          placeholder="MM/YY"
                          maxLength={5}
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          required
                        />
                      </div>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                          CVV
                        </label>
                        <input
                          type="password"
                          className="input"
                          placeholder="Enter number"
                          maxLength={4}
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                  </>
                )}

                {activeTab === 'NETBANKING' && (
                  <>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.45rem' }}>
                      Netbanking
                    </div>
                    <div className="method-badges">
                      <span className="method-pill">Union Bank</span>
                      <span className="method-pill">Bank of Baroda</span>
                      <span className="method-pill">SBI</span>
                    </div>

                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                        Select Bank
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
                      Add UPI ID
                    </div>
                    <div className="method-badges">
                      <span className="method-pill">Paytm</span>
                      <span className="method-pill">BHIM</span>
                      <span className="method-pill">PhonePe</span>
                      <span className="method-pill">GPay</span>
                    </div>

                    <div style={{ marginBottom: '1.25rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', marginBottom: '0.25rem' }}>
                        Add UPI ID
                      </label>
                      <input
                        type="text"
                        className="input"
                        placeholder="Enter UPI ID (e.g. name@okaxis)"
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
                  {confirming ? 'Processing...' : `Pay Rs.${totalAmount.toFixed(2)}`}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}