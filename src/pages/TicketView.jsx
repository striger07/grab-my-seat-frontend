import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Film, CheckCircle2, XCircle, Ticket, Printer } from 'lucide-react';
import api from '../api/axios';

export default function TicketView() {
  const { ref } = useParams();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [posterBroken, setPosterBroken] = useState(false);

  useEffect(() => {
    if (!ref) return;
    setLoading(true);
    setError('');

    api
      .get(`/tickets/${encodeURIComponent(ref)}`)
      .then((res) => {
        setTicket(res.data?.ticket || res.data?.booking || res.data);
      })
      .catch((err) => {
        const backendError = err.response?.data?.error;
        const statusCode = err.response?.status;
        const fullUrl = `${err.config?.baseURL || ''}${err.config?.url || ''}`;
        setError(
          backendError
            ? `${backendError} (HTTP ${statusCode})`
            : `${err.message || 'Request failed'} -> ${fullUrl}`
        );
      })
      .finally(() => {
        setLoading(false);
      });
  }, [ref]);

  if (loading) {
    return (
      <div className="container" style={{ textAlign: 'center', padding: '4rem 1rem', color: '#6b7280' }}>
        Verifying e-ticket...
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="container" style={{ textAlign: 'center', padding: '4rem 1rem' }}>
        <XCircle size={46} color="#dc2626" style={{ margin: '0 auto 0.65rem' }} />
        <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '0.35rem' }}>
          Invalid or Expired Ticket
        </h2>
        <p style={{ fontSize: '0.86rem', color: '#6b7280', marginBottom: '1.25rem', wordBreak: 'break-word' }}>
          {error}
        </p>
        <Link to="/" className="btn btn-pink">
          Go to Grab My Seat
        </Link>
      </div>
    );
  }

  const statusUpper = String(ticket.status || 'CONFIRMED').toUpperCase();
  const isConfirmed = statusUpper === 'CONFIRMED';
  const startTimeRaw = ticket.start_time || ticket.showtime?.start_time;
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

  const seatCodesList = Array.isArray(ticket.seats)
    ? ticket.seats.map((s) => `${s.row_label || ''}${s.seat_number || ''}`).filter(Boolean)
    : String(ticket.seats || ticket.seat_labels || 'Reserved')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const ticketRef = ticket.payment_ref || ticket.booking_id || ticket.id || ref;
  const ticketShareUrl = `${window.location.origin}/ticket/${encodeURIComponent(ticketRef)}`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&color=111827&bgcolor=ffffff&data=${encodeURIComponent(
    ticketShareUrl
  )}`;

  return (
    <div className="container" style={{ paddingTop: '2rem', paddingBottom: '3rem' }}>
      {/* Verification Status Pill */}
      <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.4rem 0.95rem',
            borderRadius: '999px',
            backgroundColor: isConfirmed ? '#ecfdf5' : '#fef2f2',
            color: isConfirmed ? '#16a34a' : '#dc2626',
            border: `1px solid ${isConfirmed ? '#6ee7b7' : '#fca5a5'}`,
            fontSize: '0.8rem',
            fontWeight: 800,
          }}
        >
          {isConfirmed ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
          <span>{isConfirmed ? 'VERIFIED E-TICKET' : `TICKET ${statusUpper}`}</span>
        </div>
      </div>

      {/* Printable Vertical M-Ticket Card */}
      <div
        id="printable-ticket-area"
        style={{
          maxWidth: '370px',
          margin: '0 auto 1.5rem',
          backgroundColor: '#ffffff',
          borderRadius: '18px',
          border: '1px solid #e5e7eb',
          boxShadow: '0 16px 38px rgba(17, 24, 39, 0.12)',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Top Dark Header */}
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
            {ticket.poster_url && !posterBroken ? (
              <img
                src={ticket.poster_url}
                alt={ticket.movie_title}
                onError={() => setPosterBroken(true)}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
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
              {[ticket.language || 'Hindi', ticket.format || '2D'].filter(Boolean).join(' • ')}
            </span>

            <div style={{ fontSize: '1.18rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.25 }}>
              {ticket.movie_title}
              {ticket.certificate ? ` (${ticket.certificate})` : ''}
            </div>

            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#f472b6', marginTop: '0.3rem' }}>
              {[ticket.theater_name, ticket.city_name].filter(Boolean).join(', ')}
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
            }}
          >
            M-TICKET
          </span>
        </div>

        {/* Details Grid */}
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
              {String(ticket.screen_name || 'Screen 1').toUpperCase()}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase' }}>
              Tickets
            </div>
            <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#111827', marginTop: '0.15rem' }}>
              {seatCodesList.length} {seatCodesList.length > 1 ? 'Seats' : 'Seat'}
            </div>
          </div>
        </div>

        {/* Perforated Tear Divider */}
        <div style={{ position: 'relative', height: '20px', display: 'flex', alignItems: 'center' }}>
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
          <div style={{ flex: 1, borderTop: '1.5px dashed #d1d5db' }} />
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

        {/* Seats + Scannable Redirect QR Code */}
        <div style={{ textAlign: 'center', padding: '0.85rem 1.25rem 1.2rem' }}>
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
            src={qrImageUrl}
            alt={`QR Code for ${ticketRef}`}
            style={{
              width: '124px',
              height: '124px',
              margin: '0 auto 0.5rem',
              display: 'block',
              padding: '6px',
              borderRadius: '10px',
              border: '1px solid #e5e7eb',
              backgroundColor: '#ffffff',
            }}
          />

          <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#111827', letterSpacing: '0.4px' }}>
            BOOKING ID: {ticketRef}
          </div>
        </div>

        {/* Payment Method Strip */}
        {ticket.payment_method && (
          <div
            style={{
              backgroundColor: '#f9fafb',
              padding: '0.55rem 1rem',
              textAlign: 'center',
              fontSize: '0.74rem',
              color: '#6b7280',
              borderTop: '1px solid #e5e7eb',
            }}
          >
            Paid via {ticket.payment_method}
          </div>
        )}

        {/* Total Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0.9rem 1.25rem',
            borderTop: '1px solid #e5e7eb',
            fontSize: '0.86rem',
          }}
        >
          <span style={{ color: '#4b5563', fontWeight: 500 }}>Total Amount</span>
          <strong style={{ color: '#16a34a', fontSize: '0.98rem', fontWeight: 800 }}>
            ₹{Number(ticket.total_amount || 0).toFixed(2)}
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
        <Link to="/" className="btn btn-pink">
          <Ticket size={16} /> Book Another Movie
        </Link>
      </div>
    </div>
  );
}