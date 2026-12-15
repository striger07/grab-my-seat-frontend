import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Film, Calendar } from 'lucide-react';
import api from '../api/axios';
import { useCity } from '../context/CityContext';
import SeatCountModal from '../components/SeatCountModal';

export default function TheatreSelection() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { selectedCity } = useCity();

  const [movie, setMovie] = useState(null);
  const [showtimes, setShowtimes] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [languageFilter, setLanguageFilter] = useState('ALL');
  const [timeFilter, setTimeFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [imgBroken, setImgBroken] = useState(false);
  const [pendingSlot, setPendingSlot] = useState(null);

  useEffect(() => {
    setLoading(true);
    setImgBroken(false);
    const params = selectedCity?.id ? { city_id: selectedCity.id } : {};

    Promise.all([
      api.get(`/movies/${id}`),
      api.get(`/movies/${id}/showtimes`, { params }),
    ])
      .then(([movieRes, showtimeRes]) => {
        setMovie(movieRes.data.movie || movieRes.data);
        const raw = showtimeRes.data.showtimes ?? showtimeRes.data;
        setShowtimes(Array.isArray(raw) ? raw : []);
      })
      .catch(() => setShowtimes([]))
      .finally(() => setLoading(false));
  }, [id, selectedCity?.id]);

  const availableDates = useMemo(() => {
    const set = new Set();
    showtimes.forEach((st) => {
      if (st.start_time) {
        set.add(new Date(st.start_time).toLocaleDateString('en-CA'));
      }
    });
    return Array.from(set).sort();
  }, [showtimes]);

  const availableLanguages = useMemo(() => {
    const set = new Set(['ALL']);
    showtimes.forEach((st) => {
      if (st.language) set.add(st.language);
    });
    return Array.from(set);
  }, [showtimes]);

  useEffect(() => {
    if (availableDates.length > 0 && !availableDates.includes(selectedDate)) {
      setSelectedDate(availableDates[0]);
    } else if (availableDates.length === 0) {
      setSelectedDate('');
    }
  }, [availableDates, selectedDate]);

  const theaters = useMemo(() => {
    const grouped = {};
    showtimes.forEach((st) => {
      if (!st.start_time) return;
      const dt = new Date(st.start_time);
      const dateKey = dt.toLocaleDateString('en-CA');
      if (selectedDate && dateKey !== selectedDate) return;

      if (languageFilter !== 'ALL' && st.language !== languageFilter) return;

      const hour = dt.getHours();
      if (timeFilter === 'MORNING' && hour >= 12) return;
      if (timeFilter === 'AFTERNOON' && (hour < 12 || hour >= 17)) return;
      if (timeFilter === 'EVENING' && hour < 17) return;

      const key = st.theater_id || st.theater?.id || st.theater_name || 'default';
      if (!grouped[key]) {
        grouped[key] = {
          id: key,
          name: st.theater_name || st.theater?.name || 'PVR Cinemas',
          address: st.theater_address || st.address || st.theater?.address || selectedCity?.name || '',
          logoUrl: st.theater_logo_url || st.logo_url || st.theater?.logo_url || '',
          slots: [],
        };
      }
      grouped[key].slots.push(st);
    });

    return Object.values(grouped).map((t) => ({
      ...t,
      slots: t.slots.sort((a, b) => new Date(a.start_time) - new Date(b.start_time)),
    }));
  }, [showtimes, selectedDate, languageFilter, timeFilter, selectedCity?.name]);

  const handleOpenSeatCountDialog = (theater, slot) => {
    setPendingSlot({
      ...slot,
      movie_id: slot.movie_id || movie?.id || id,
      movie_title: slot.movie_title || movie?.title || '',
      poster_url: slot.poster_url || movie?.poster_url || '',
      certificate: slot.certificate || movie?.certificate || '',
      theater_name: slot.theater_name || theater.name,
      city_name: slot.city_name || selectedCity?.name || '',
    });
  };

  if (loading) {
    return <div className="container" style={{ color: '#6b7280' }}>Loading showtimes...</div>;
  }

  return (
    <div className="container">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to={`/movies/${id}`}>Movie</Link>
        <span>/</span>
        <span className="current">Show time</span>
      </div>

      {/* Movie Top Strip + Horizontal Date Selector */}
      {movie && (
        <div className="theatre-header-box">
          <div style={{ width: '115px', flexShrink: 0 }}>
            <div className="figma-poster-box" style={{ height: '155px', marginBottom: 0 }}>
              {movie.poster_url && !imgBroken ? (
                <img
                  src={movie.poster_url}
                  alt={movie.title}
                  onError={() => setImgBroken(true)}
                />
              ) : (
                <div className="poster-placeholder">
                  <Film size={24} color="#e93578" />
                </div>
              )}
            </div>
          </div>

          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: '0.2rem' }}>
              {movie.title}
            </h1>
            <p style={{ fontSize: '0.82rem', color: '#6b7280' }}>
              {[
                movie.duration_mins ? `${movie.duration_mins}m` : '',
                Array.isArray(movie.genres) ? movie.genres.join(', ') : '',
                movie.certificate ? `(${movie.certificate})` : '',
                Array.isArray(movie.languages) ? movie.languages.join(', ') : '',
              ]
                .filter(Boolean)
                .join(' • ')}
            </p>

            {availableDates.length > 0 && (
              <div className="date-pill-group">
                {availableDates.map((d) => {
                  const dt = new Date(`${d}T00:00:00`);
                  const month = dt.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
                  const day = dt.getDate();
                  const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });

                  return (
                    <button
                      key={d}
                      type="button"
                      className={`date-pill ${selectedDate === d ? 'active' : ''}`}
                      onClick={() => setSelectedDate(d)}
                    >
                      <div style={{ fontSize: '0.68rem', fontWeight: 600 }}>{month}</div>
                      <div style={{ fontSize: '1rem', fontWeight: 800, lineHeight: 1.1 }}>{day}</div>
                      <div style={{ fontSize: '0.68rem', color: '#6b7280' }}>{weekday}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Language & Preferred Time Slots Dropdowns */}
      <div className="filter-select-row">
        <select
          className="pill-select"
          value={languageFilter}
          onChange={(e) => setLanguageFilter(e.target.value)}
        >
          {availableLanguages.map((lang) => (
            <option key={lang} value={lang}>
              {lang === 'ALL' ? 'Language' : lang}
            </option>
          ))}
        </select>

        <select
          className="pill-select"
          value={timeFilter}
          onChange={(e) => setTimeFilter(e.target.value)}
        >
          <option value="ALL">Preferred time slots</option>
          <option value="MORNING">Morning (Before 12 PM)</option>
          <option value="AFTERNOON">Afternoon (12 PM – 5 PM)</option>
          <option value="EVENING">Evening &amp; Night (After 5 PM)</option>
        </select>
      </div>

      {/* Stacked Theater Cards with Green Showtime Slots */}
      {theaters.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
          <Calendar size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
          <h3>No showtimes found in {selectedCity?.name || 'this city'}</h3>
          <p style={{ color: '#6b7280', fontSize: '0.88rem', marginTop: '0.3rem' }}>
            Try switching your city in the top bar or selecting another date.
          </p>
        </div>
      ) : (
        theaters.map((theater) => (
          <div key={theater.id} className="theatre-row-card">
            <div className="theatre-info">
              {theater.logoUrl ? (
                <img
                  src={theater.logoUrl}
                  alt={theater.name}
                  style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                <div className="theatre-logo">{theater.name.slice(0, 3).toUpperCase()}</div>
              )}
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{theater.name}</div>
                <div style={{ fontSize: '0.78rem', color: '#6b7280' }}>{theater.address}</div>
                <div style={{ fontSize: '0.72rem', color: '#9ca3af', marginTop: '0.15rem' }}>
                  Allows cancellation
                </div>
              </div>
            </div>

            <div className="slot-grid">
              {theater.slots.map((slot) => {
                const timeText = new Date(slot.start_time).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <button
                    key={slot.id}
                    type="button"
                    className="green-slot-btn"
                    onClick={() => handleOpenSeatCountDialog(theater, slot)}
                    title={`${slot.format || '2D'} • ${slot.language || ''} • ₹${slot.price}`}
                  >
                    {timeText}
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* How Many Seats? Dialog (1 to 10 seats) */}
      <SeatCountModal
        isOpen={Boolean(pendingSlot)}
        onClose={() => setPendingSlot(null)}
        showtime={pendingSlot}
        initialCount={2}
        maxSeats={10}
        onConfirm={(chosenCount, updatedShowtime) => {
          const targetSt = updatedShowtime || pendingSlot;
          const targetId = targetSt?.id;
          setPendingSlot(null);
          if (targetId) {
            navigate(`/showtimes/${targetId}/seats`, {
              state: {
                showtime: targetSt,
                seatLimit: chosenCount,
              },
            });
          }
        }}
      />
    </div>
  );
}