import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, Armchair, AlertCircle, Pencil } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useCity } from '../context/CityContext';
import AuthModal from '../components/AuthModal';
import SeatCountModal from '../components/SeatCountModal';

const TIER_ORDER = ['RECLINER', 'PRIME', 'PREMIUM', 'REGULAR'];
const MAX_ALLOWED_SEATS = 10;

const normalizeSeats = (payload) => {
  const rawList = Array.isArray(payload)
    ? payload
    : payload.seats || payload.showtime_seats || [];

  return rawList.map((item) => {
    const seatInfo = item.seat || item;
    const showtimeSeatId = item.showtime_seat_id || item.id;
    const seatId = item.seat_id || seatInfo.id || showtimeSeatId;
    const status = String(item.status || 'AVAILABLE').toUpperCase();
    const seatType = String(seatInfo.seat_type || item.seat_type || 'REGULAR').toUpperCase();
    const unitPrice = Number(
      item.price ?? seatInfo.price ?? payload.showtime?.price ?? 250
    );

    return {
      seatId,
      showtimeSeatId,
      rowLabel: seatInfo.row_label || item.row_label || 'A',
      seatNumber: Number(seatInfo.seat_number || item.seat_number || 1),
      seatType,
      status,
      price: unitPrice,
      lockedUntil: item.locked_until || null,
    };
  });
};

export default function SeatSelection() {
  const { id } = useParams(); // showtime_id
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { selectedCity } = useCity();

  const initialLimitFromNav = Number(location.state?.seatLimit);
  const hasInitialLimit =
    Number.isFinite(initialLimitFromNav) &&
    initialLimitFromNav >= 1 &&
    initialLimitFromNav <= MAX_ALLOWED_SEATS;

  const [showtime, setShowtime] = useState(location.state?.showtime || null);
  const [seatLimit, setSeatLimit] = useState(hasInitialLimit ? initialLimitFromNav : 2);
  const [seatCountModalOpen, setSeatCountModalOpen] = useState(!hasInitialLimit);
  const [limitNotice, setLimitNotice] = useState('');
  const [remainingSeatsModal, setRemainingSeatsModal] = useState('');

  const [seats, setSeats] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [locking, setLocking] = useState(false);
  const [error, setError] = useState('');
  const [seatConflictModal, setSeatConflictModal] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingProceed, setPendingProceed] = useState(false);
  const initialCityIdRef = useRef(selectedCity?.id ?? null);

  const fetchSeats = useCallback(
    (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError('');
      }

      api
        .get(`/showtimes/${id}/seats`)
        .then((res) => {
          const payload = res.data || {};
          if (payload.showtime) {
            setShowtime((prev) => ({ ...(prev || {}), ...payload.showtime }));
          }

          const normalized = normalizeSeats(payload);
          setSeats(normalized);

          // Automatically deselect any seat that became locked or booked while viewing
          const availableSet = new Set(
            normalized
              .filter((s) => s.status === 'AVAILABLE')
              .map((s) => s.showtimeSeatId)
          );
          setSelectedIds((prev) => prev.filter((sid) => availableSet.has(sid)));
        })
        .catch((err) => {
          if (!silent) {
            setError(err.response?.data?.error || 'Failed to load seat map');
          }
        })
        .finally(() => {
          if (!silent) {
            setLoading(false);
          }
        });
    },
    [id]
  );

  useEffect(() => {
    fetchSeats(false);
  }, [fetchSeats]);

  useEffect(() => {
    const currentCityId = selectedCity?.id ?? null;
    if (initialCityIdRef.current === null && currentCityId !== null) {
      initialCityIdRef.current = currentCityId;
      return;
    }
    if (
      initialCityIdRef.current !== null &&
      currentCityId !== null &&
      String(initialCityIdRef.current) !== String(currentCityId)
    ) {
      navigate(showtime?.movie_id ? `/movies/${showtime.movie_id}` : '/', {
        replace: true,
      });
    }
  }, [selectedCity?.id, showtime?.movie_id, navigate]);

  // Listen to SSE seat updates and refresh on tab visibility
  useEffect(() => {
    if (!id) return;

    const baseUrl = (api.defaults.baseURL || '').replace(/\/$/, '');
    const eventSource = new EventSource(`${baseUrl}/showtimes/${id}/stream`);

    eventSource.addEventListener('seat-update', (event) => {
      const update = JSON.parse(event.data);
      const changedIds = new Set(
        (update.showtime_seat_ids || update.seat_ids || []).map(String)
      );
      const nextStatus = String(update.status || 'AVAILABLE').toUpperCase();

      setSeats((prev) =>
        prev.map((seat) =>
          changedIds.has(String(seat.showtimeSeatId)) || changedIds.has(String(seat.seatId))
            ? {
                ...seat,
                status: nextStatus,
                lockedUntil: update.locked_until || null,
              }
            : seat
        )
      );

      if (nextStatus !== 'AVAILABLE') {
        setSelectedIds((prev) =>
          prev.filter((sid) => !changedIds.has(String(sid)))
        );
      }
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchSeats(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      eventSource.close();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [id, fetchSeats]);

  useEffect(() => {
    const expiryTimer = setInterval(() => {
      const now = Date.now();
      setSeats((prev) => {
        let changed = false;
        const next = prev.map((seat) => {
          if (
            seat.status === 'LOCKED' &&
            seat.lockedUntil &&
            new Date(seat.lockedUntil).getTime() <= now
          ) {
            changed = true;
            return { ...seat, status: 'AVAILABLE', lockedUntil: null };
          }
          return seat;
        });
        return changed ? next : prev;
      });
    }, 1000);

    return () => clearInterval(expiryTimer);
  }, []);

  // Group seats by tier -> row_label -> sorted seat_number
  const groupedByTier = useMemo(() => {
    const tierMap = {};

    seats.forEach((seat) => {
      const tier = seat.seatType || 'REGULAR';
      if (!tierMap[tier]) {
        tierMap[tier] = {
          tier,
          price: seat.price,
          rows: {},
        };
      }
      if (!tierMap[tier].rows[seat.rowLabel]) {
        tierMap[tier].rows[seat.rowLabel] = [];
      }
      tierMap[tier].rows[seat.rowLabel].push(seat);
    });

    const tierGroups = Object.keys(tierMap).map((tierKey) => {
      const group = tierMap[tierKey];
      const sortedRows = Object.keys(group.rows)
        .sort((a, b) => b.localeCompare(a))
        .map((rowLabel) => ({
          rowLabel,
          seats: group.rows[rowLabel].sort((a, b) => a.seatNumber - b.seatNumber),
        }));

      return {
        tier: tierKey,
        price: group.price,
        rows: sortedRows,
      };
    });

    return tierGroups.sort((a, b) => {
      const topRowA = a.rows[0]?.rowLabel || '';
      const topRowB = b.rows[0]?.rowLabel || '';
      if (topRowA && topRowB && topRowA !== topRowB) {
        return topRowB.localeCompare(topRowA);
      }
      if (Number(b.price) !== Number(a.price)) {
        return Number(b.price) - Number(a.price);
      }
      const idxA = TIER_ORDER.indexOf(a.tier);
      const idxB = TIER_ORDER.indexOf(b.tier);
      if (idxA === -1 && idxB === -1) return a.tier.localeCompare(b.tier);
      if (idxA === -1) return 1;
      if (idxB === -1) return -1;
      return idxA - idxB;
    });
  }, [seats]);

  const isShowtimePassed = useMemo(() => {
    if (!showtime?.start_time) return false;
    return new Date(showtime.start_time).getTime() <= Date.now();
  }, [showtime?.start_time]);

  // Hard cap: allow unselecting anytime, block adding beyond seatLimit with inline notice
  const toggleSeat = (seat) => {
    if (isShowtimePassed || seat.status !== 'AVAILABLE') return;
    setError('');

    const isAlreadySelected = selectedIds.includes(seat.showtimeSeatId);
    if (isAlreadySelected) {
      setLimitNotice('');
      setSelectedIds((prev) => prev.filter((sid) => sid !== seat.showtimeSeatId));
      return;
    }

    if (selectedIds.length >= seatLimit) {
      setLimitNotice(
        `You can select up to ${seatLimit} seat${seatLimit > 1 ? 's' : ''}. Unselect a seat or click "${seatLimit} Ticket${seatLimit > 1 ? 's' : ''}" at the top right to change count.`
      );
      return;
    }

    setLimitNotice('');
    setSelectedIds((prev) => [...prev, seat.showtimeSeatId]);
  };

  const handleUpdateSeatLimit = (newCount, updatedShowtime) => {
    const clamped = Math.min(MAX_ALLOWED_SEATS, Math.max(1, Number(newCount) || 1));
    setSeatLimit(clamped);
    setLimitNotice('');
    if (updatedShowtime) {
      setShowtime((prev) => ({ ...(prev || {}), ...updatedShowtime }));
    }
    setSelectedIds((prev) => prev.slice(0, clamped));
    setSeatCountModalOpen(false);
  };

  const selectedSeats = useMemo(
    () => seats.filter((s) => selectedIds.includes(s.showtimeSeatId)),
    [seats, selectedIds]
  );

  const totalAmount = useMemo(
    () => selectedSeats.reduce((sum, s) => sum + Number(s.price || 0), 0),
    [selectedSeats]
  );

  const handleProceed = useCallback(async () => {
    if (isShowtimePassed || selectedIds.length === 0) return;

    // Require user to select all seats matching their chosen seatLimit
    if (selectedIds.length < seatLimit) {
      const remaining = seatLimit - selectedIds.length;
      setRemainingSeatsModal(
        `Please select the remaining ${remaining} seat${remaining > 1 ? 's' : ''} (you selected ${selectedIds.length} of ${seatLimit}).`
      );
      return;
    }

    if (!user) {
      setPendingProceed(true);
      setAuthOpen(true);
      return;
    }

    setLocking(true);
    setError('');

    try {
      const res = await api.post('/bookings/lock', {
        showtime_id: id,
        showtime_seat_ids: selectedIds,
      });

      const data = res.data || {};
      const bookingObj = data.booking || data;
      const bookingId = bookingObj.id || data.booking_id;

      navigate(`/checkout/${bookingId}`, {
        replace: true,
        state: {
          booking: bookingObj,
          showtime,
          showtimeId: id,
          selectedSeats,
          totalAmount: bookingObj.total_amount ?? totalAmount,
          lockedUntil: data.locked_until || bookingObj.locked_until,
        },
      });
    } catch (err) {
      const status = err.response?.status;
      const backendMsg = String(err.response?.data?.error || '').toLowerCase();
      if (
        status === 409 ||
        backendMsg.includes('unavailable') ||
        backendMsg.includes('booked') ||
        backendMsg.includes('lock')
      ) {
        setSeatConflictModal('These seats are booked please select another one');
        setSelectedIds([]);
        fetchSeats(false);
      } else {
        setError(err.response?.data?.error || 'Could not lock selected seats. Please try again.');
      }
    } finally {
      setLocking(false);
    }
  }, [
    isShowtimePassed,
    selectedIds,
    seatLimit,
    user,
    id,
    navigate,
    showtime,
    selectedSeats,
    totalAmount,
    fetchSeats,
  ]);

  // Automatically close AuthModal and lock the selected seats once the user signs in
  useEffect(() => {
    if (user && authOpen) {
      setAuthOpen(false);
      if (pendingProceed && selectedIds.length > 0) {
        setPendingProceed(false);
        handleProceed();
      }
    }
  }, [user, authOpen, pendingProceed, selectedIds.length, handleProceed]);

  const showDateTime = showtime?.start_time
    ? new Date(showtime.start_time).toLocaleString([], {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div className="container">
      {/* Top Showtime Bar with Top-Right "✎ N Tickets" Button */}
      <div className="seat-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              if (window.history.state && window.history.state.idx > 0) {
                navigate(-1);
              } else {
                navigate(showtime?.movie_id ? `/movies/${showtime.movie_id}` : '/', { replace: true });
              }
            }}
          >
            <ArrowLeft size={16} /> Back
          </button>

          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 800 }}>
              {showtime?.movie_title || 'Select Your Seats'}
            </h1>
            <p style={{ fontSize: '0.82rem', color: '#6b7280' }}>
              {[
                showtime?.theater_name,
                showtime?.screen_name,
                showDateTime,
                showtime?.format,
                showtime?.language,
              ]
                .filter(Boolean)
                .join(' • ')}
            </p>
          </div>
        </div>

        {/* Top-Right Editable Seat Count Pill */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <span style={{ fontSize: '0.8rem', color: '#6b7280', fontWeight: 500 }}>
            {selectedIds.length} / {seatLimit} selected
          </span>

          <button
            type="button"
            onClick={() => setSeatCountModalOpen(true)}
            title="Change number of seats"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.9rem',
              borderRadius: '8px',
              border: '1.5px solid #e93578',
              backgroundColor: '#ffffff',
              color: '#e93578',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Pencil size={13} />
            <span>
              {seatLimit} Ticket{seatLimit > 1 ? 's' : ''}
            </span>
          </button>
        </div>
      </div>

      {isShowtimePassed && (
        <div className="error-banner">
          This showtime has already started and is no longer available for booking.
        </div>
      )}

      {error && <div className="error-banner">{error}</div>}

      {limitNotice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            padding: '0.6rem 0.95rem',
            marginBottom: '0.9rem',
            borderRadius: '8px',
            backgroundColor: '#fdf2f8',
            border: '1px solid #fbcfe8',
            color: '#be185d',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          <span>{limitNotice}</span>
          <button
            type="button"
            onClick={() => setLimitNotice('')}
            style={{
              background: 'none',
              border: 'none',
              color: '#be185d',
              fontWeight: 700,
              cursor: 'pointer',
              fontSize: '1rem',
              lineHeight: 1,
            }}
            aria-label="Dismiss notice"
          >
            ×
          </button>
        </div>
      )}

      {/* Seat Legend */}
      <div className="seat-legend">
        <div className="legend-item">
          <span className="legend-box available" />
          <span>Available</span>
        </div>
        <div className="legend-item">
          <span className="legend-box selected" />
          <span>Selected</span>
        </div>
        <div className="legend-item">
          <span className="legend-box occupied" />
          <span>Booked / Locked</span>
        </div>
      </div>

      {loading ? (
        <p style={{ textAlign: 'center', color: '#6b7280', padding: '2rem' }}>
          Loading seat layout...
        </p>
      ) : seats.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
          <Armchair size={36} color="#e93578" style={{ marginBottom: '0.5rem' }} />
          <h3>No seats configured for this screen</h3>
          <p style={{ color: '#6b7280', fontSize: '0.88rem', marginTop: '0.3rem' }}>
            Generate seats for this screen in the Admin panel to enable booking.
          </p>
          <Link to="/" className="btn btn-outline btn-sm" style={{ marginTop: '1rem' }}>
            Back to Home
          </Link>
        </div>
      ) : (
        <>
          {/* Seat Rows Grouped by Tier */}
          <div className="seat-map-wrapper">
            {groupedByTier.map((tierGroup) => (
              <div key={tierGroup.tier} className="seat-tier-block">
                <div className="seat-tier-title">
                  <span>{tierGroup.tier}</span>
                  <span>₹{Number(tierGroup.price).toFixed(0)}</span>
                </div>

                {tierGroup.rows.map((row) => (
                  <div key={row.rowLabel} className="seat-row">
                    <span className="row-label">{row.rowLabel}</span>
                    <div className="seat-row-slots">
                      {row.seats.map((seat) => {
                        const isSelected = selectedIds.includes(seat.showtimeSeatId);
                        const isAvailable = seat.status === 'AVAILABLE';
                        const stateClass = isSelected
                          ? 'selected'
                          : isAvailable
                          ? 'available'
                          : 'occupied';

                        return (
                          <button
                            key={seat.showtimeSeatId}
                            type="button"
                            disabled={!isAvailable || isShowtimePassed}
                            onClick={() => toggleSeat(seat)}
                            className={`seat-btn ${stateClass} ${
                              seat.seatType === 'RECLINER' ? 'recliner' : ''
                            }`}
                            title={`${seat.rowLabel}${seat.seatNumber} • ${seat.seatType} • ₹${seat.price}`}
                          >
                            {seat.seatNumber}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>

          {/* Curved Screen Indicator */}
          <div className="screen-container" style={{ marginTop: '2.5rem', marginBottom: '2rem' }}>
            <div className="screen-curve" />
            <div className="screen-label">All eyes this way please</div>
          </div>
        </>
      )}

      {/* Sticky Bottom Summary Bar */}
      {selectedIds.length > 0 && !isShowtimePassed && (
        <div className="booking-bottom-bar">
          <div className="booking-bottom-inner">
            <div>
              <div style={{ fontSize: '0.78rem', color: '#6b7280' }}>
                Selected Seats ({selectedSeats.length} of {seatLimit}):{' '}
                <strong style={{ color: '#111827' }}>
                  {selectedSeats.map((s) => `${s.rowLabel}${s.seatNumber}`).join(', ')}
                </strong>
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827' }}>
                ₹{totalAmount.toFixed(2)}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-pink"
              style={{ padding: '0.7rem 2rem' }}
              disabled={locking}
              onClick={handleProceed}
            >
              {locking
                ? 'Locking Seats...'
                : user
                ? `Grab ${selectedSeats.length} Seat${selectedSeats.length > 1 ? 's' : ''}`
                : 'Sign In to Grab Seats'}
            </button>
          </div>
        </div>
      )}

      {/* Please Select Remaining Seats Popup Modal */}
      {remainingSeatsModal && (
        <div
          className="modal-backdrop"
          onClick={() => setRemainingSeatsModal('')}
        >
          <div
            className="modal-card figma-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertCircle size={38} color="#e93578" style={{ margin: '0 auto 0.6rem' }} />
            <h3 className="figma-confirm-title">Please Select the Remaining Seats</h3>
            <p className="figma-confirm-body">{remainingSeatsModal}</p>
            <div
              className="figma-confirm-actions"
              style={{ display: 'flex', justifyContent: 'center' }}
            >
              <button
                type="button"
                className="btn btn-pink"
                style={{ minWidth: '150px' }}
                onClick={() => setRemainingSeatsModal('')}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* How Many Seats? Dialog (Re-opened from top-right "✎ N Tickets" pill) */}
      <SeatCountModal
        isOpen={seatCountModalOpen}
        onClose={() => setSeatCountModalOpen(false)}
        showtime={showtime || { id }}
        initialCount={seatLimit}
        maxSeats={MAX_ALLOWED_SEATS}
        onConfirm={handleUpdateSeatLimit}
      />

      {/* Seats Already Booked / Locked Popup Modal */}
      {seatConflictModal && (
        <div
          className="modal-backdrop"
          onClick={() => setSeatConflictModal('')}
        >
          <div
            className="modal-card figma-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertCircle size={38} color="#e93578" style={{ margin: '0 auto 0.6rem' }} />
            <h3 className="figma-confirm-title">Seats Unavailable</h3>
            <p className="figma-confirm-body">{seatConflictModal}</p>
            <div
              className="figma-confirm-actions"
              style={{ display: 'flex', justifyContent: 'center' }}
            >
              <button
                type="button"
                className="btn btn-pink"
                style={{ minWidth: '150px' }}
                onClick={() => setSeatConflictModal('')}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Please Sign In Prompt Banner over Seat Map */}
      {authOpen && !user && (
        <div
          style={{
            position: 'fixed',
            top: '1.1rem',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1100,
            backgroundColor: '#111827',
            color: '#fff',
            padding: '0.6rem 1.15rem',
            borderRadius: '999px',
            fontSize: '0.84rem',
            fontWeight: 600,
            boxShadow: '0 10px 25px rgba(0, 0, 0, 0.25)',
          }}
        >
          Please sign in to lock your selected seats and continue to checkout.
        </div>
      )}

      <AuthModal
        isOpen={authOpen}
        onClose={() => {
          setAuthOpen(false);
          setPendingProceed(false);
        }}
      />
    </div>
  );
}