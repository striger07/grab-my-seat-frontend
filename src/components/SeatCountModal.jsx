import { useState, useEffect, useMemo } from 'react';
import { X, Armchair } from 'lucide-react';
import api from '../api/axios';

const TIER_ORDER = ['RECLINER', 'PRIME', 'PREMIUM', 'REGULAR'];

export default function SeatCountModal({
  isOpen,
  onClose,
  showtime,
  initialCount = 2,
  maxSeats = 10,
  onConfirm,
}) {
  const [seatCount, setSeatCount] = useState(
    Math.min(maxSeats, Math.max(1, Number(initialCount) || 2))
  );
  const [liveShowtime, setLiveShowtime] = useState(showtime || null);
  const [liveSeats, setLiveSeats] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    setLiveShowtime(showtime || null);
    setSeatCount(Math.min(maxSeats, Math.max(1, Number(initialCount) || 2)));
  }, [showtime, initialCount, maxSeats, isOpen]);

  useEffect(() => {
    if (!isOpen || !showtime?.id) return;

    let cancelled = false;
    setLoadingData(true);

    api
      .get(`/showtimes/${showtime.id}/seats`)
      .then((res) => {
        if (cancelled) return;
        const payload = res.data || {};
        if (payload.showtime) {
          setLiveShowtime((prev) => ({ ...prev, ...payload.showtime }));
        }
        const rawSeats = Array.isArray(payload)
          ? payload
          : payload.seats || payload.showtime_seats || [];
        setLiveSeats(Array.isArray(rawSeats) ? rawSeats : []);
      })
      .catch(() => {
        if (!cancelled) setLiveSeats([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingData(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, showtime?.id]);

  const pricingTiers = useMemo(() => {
    const activeSt = liveShowtime || showtime;
    if (!activeSt) return [];

    // 1. Build tier stats directly from live seat map so prices & SOLD OUT / ALMOST FULL / AVAILABLE are 100% accurate
    if (liveSeats.length > 0) {
      const map = {};
      liveSeats.forEach((item) => {
        const seatInfo = item.seat || item;
        const label = String(seatInfo.seat_type || item.seat_type || 'REGULAR').toUpperCase();
        const price = Number(item.price ?? seatInfo.price ?? activeSt.price ?? 0);
        const status = String(item.status || 'AVAILABLE').toUpperCase();

        if (!map[label]) {
          map[label] = {
            label,
            price,
            total: 0,
            available: 0,
          };
        }
        map[label].total += 1;
        if (status === 'AVAILABLE') {
          map[label].available += 1;
        }
      });

      return Object.values(map)
        .map((t) => {
          let availabilityLabel = 'AVAILABLE';
          if (t.available === 0) {
            availabilityLabel = 'SOLD OUT';
          } else if (t.total > 0 && t.available / t.total <= 0.25) {
            availabilityLabel = 'ALMOST FULL';
          }
          return {
            label: t.label,
            price: t.price,
            availableCount: t.available,
            status: availabilityLabel,
          };
        })
        .sort((a, b) => {
          if (Number(b.price) !== Number(a.price)) {
            return Number(b.price) - Number(a.price);
          }
          const idxA = TIER_ORDER.indexOf(a.label);
          const idxB = TIER_ORDER.indexOf(b.label);
          if (idxA === -1 && idxB === -1) return a.label.localeCompare(b.label);
          if (idxA === -1) return 1;
          if (idxB === -1) return -1;
          return idxA - idxB;
        });
    }

    // 2. Fallback to tier_prices or base price on showtime object
    const rawTiers = activeSt.tier_prices;
    if (rawTiers && typeof rawTiers === 'object' && Object.keys(rawTiers).length > 0) {
      return Object.entries(rawTiers)
        .map(([label, amount]) => ({
          label: String(label).toUpperCase(),
          price: Number(amount || 0),
          availableCount: null,
          status: activeSt.status === 'SOLD_OUT' ? 'SOLD OUT' : 'AVAILABLE',
        }))
        .sort((a, b) => Number(b.price) - Number(a.price));
    }

    return [
      {
        label: activeSt.format ? `${activeSt.format} TICKET` : 'STANDARD',
        price: Number(activeSt.price || 0),
        availableCount: null,
        status: activeSt.status === 'SOLD_OUT' ? 'SOLD OUT' : 'AVAILABLE',
      },
    ];
  }, [liveSeats, liveShowtime, showtime]);

  if (!isOpen || !showtime) return null;

  const activeSt = liveShowtime || showtime;
  const seatOptions = Array.from({ length: maxSeats }, (_, idx) => idx + 1);
  const startLabel = activeSt.start_time
    ? new Date(activeSt.start_time).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const getStatusColor = (statusText) => {
    if (statusText === 'SOLD OUT') return '#9ca3af';
    if (statusText === 'ALMOST FULL') return '#d97706';
    return '#16a34a';
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{
          maxWidth: '500px',
          width: '94%',
          padding: '1.75rem 1.5rem 1.5rem',
          borderRadius: '14px',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close seat count selector"
        >
          <X size={20} />
        </button>

        <h3
          style={{
            fontSize: '1.18rem',
            fontWeight: 700,
            color: '#111827',
            textAlign: 'center',
            marginBottom: '0.25rem',
          }}
        >
          How many seats?
        </h3>

        <p
          style={{
            fontSize: '0.78rem',
            color: '#6b7280',
            textAlign: 'center',
            marginBottom: '1.35rem',
          }}
        >
          {[activeSt.movie_title, activeSt.theater_name, startLabel]
            .filter(Boolean)
            .join(' • ')}
        </p>

        {/* 1 to 10 Seat Count Selector */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: '0.45rem',
            marginBottom: '1.5rem',
          }}
        >
          {seatOptions.map((num) => {
            const isSelected = seatCount === num;
            return (
              <button
                key={num}
                type="button"
                onClick={() => setSeatCount(num)}
                aria-pressed={isSelected}
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '999px',
                  border: isSelected ? '2px solid #e93578' : '1px solid transparent',
                  backgroundColor: isSelected ? '#e93578' : 'transparent',
                  color: isSelected ? '#ffffff' : '#374151',
                  fontSize: '0.9rem',
                  fontWeight: isSelected ? 700 : 500,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.15s ease',
                  boxShadow: isSelected ? '0 6px 14px rgba(233, 53, 120, 0.28)' : 'none',
                }}
              >
                {num}
              </button>
            );
          })}
        </div>

        {/* Backend Ticket Tier Prices & Availability */}
        <div
          style={{
            borderTop: '1px solid #e5e7eb',
            paddingTop: '1.1rem',
            marginBottom: '1.2rem',
          }}
        >
          {loadingData ? (
            <div
              style={{
                textAlign: 'center',
                fontSize: '0.8rem',
                color: '#6b7280',
                padding: '0.5rem 0',
              }}
            >
              Fetching ticket prices...
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.min(pricingTiers.length || 1, 4)}, minmax(0, 1fr))`,
                gap: '0.75rem',
                textAlign: 'center',
              }}
            >
              {pricingTiers.map((tier) => (
                <div key={tier.label}>
                  <div
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 600,
                      color: '#6b7280',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                      marginBottom: '0.2rem',
                    }}
                  >
                    {tier.label}
                  </div>
                  <div
                    style={{
                      fontSize: '0.95rem',
                      fontWeight: 800,
                      color: '#111827',
                      marginBottom: '0.15rem',
                    }}
                  >
                    ₹{Number(tier.price || 0).toFixed(0)}
                  </div>
                  <div
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 700,
                      color: getStatusColor(tier.status),
                      textTransform: 'uppercase',
                    }}
                  >
                    {tier.status}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Info Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
            backgroundColor: '#f3f4f6',
            color: '#4b5563',
            fontSize: '0.75rem',
            padding: '0.55rem 0.75rem',
            borderRadius: '6px',
            marginBottom: '1.15rem',
          }}
        >
          <Armchair size={14} color="#e93578" />
          <span>
            Select up to <strong>{maxSeats}</strong> seats per booking.
          </span>
        </div>

        {/* Select Seats Button */}
        <button
          type="button"
          className="btn btn-pink"
          style={{
            width: '100%',
            padding: '0.8rem 1rem',
            fontSize: '0.95rem',
            fontWeight: 700,
            borderRadius: '8px',
          }}
          onClick={() => onConfirm(seatCount, activeSt)}
        >
          Select Seats
        </button>
      </div>
    </div>
  );
}