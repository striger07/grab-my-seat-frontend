import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Film,
  Building2,
  CalendarClock,
  Plus,
  Trash2,
  Monitor,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

const normalizeId = (val) => (/^\d+$/.test(String(val)) ? Number(val) : val);

const getTodayMinDateTime = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T00:00`;
};

export default function AdminDashboard() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('movies'); // 'movies' | 'venues' | 'showtimes'

  const [movies, setMovies] = useState([]);
  const [cities, setCities] = useState([]);
  const [theaters, setTheaters] = useState([]);
  const [screens, setScreens] = useState([]);
  const [movieShowtimes, setMovieShowtimes] = useState([]);

  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [movieToDelete, setMovieToDelete] = useState(null);
  const [deletingMovie, setDeletingMovie] = useState(false);
  const [showtimeToDelete, setShowtimeToDelete] = useState(null);
  const [deletingShowtime, setDeletingShowtime] = useState(false);

  // Movie Form State
  const [movieForm, setMovieForm] = useState({
    title: '',
    description: '',
    certificate: 'UA',
    poster_url: '',
    duration_mins: 150,
    genres: 'Action, Drama',
    languages: 'Hindi, English',
    formats: '2D, IMAX',
    section_tag: 'now_showing',
    release_date: new Date().toISOString().slice(0, 10),
  });

  // City Form State
  const [cityForm, setCityForm] = useState({ name: '', state: '' });

  // Theater Form State (defaults to empty so "Select City" shows first)
  const [theaterForm, setTheaterForm] = useState({
    city_id: '',
    name: '',
    address: '',
  });

  // Screen Form State (defaults to empty so "Select City" and "Select Theater" show first)
  const [screenCityId, setScreenCityId] = useState('');
  const [screenTheaterId, setScreenTheaterId] = useState('');
  const [screenForm, setScreenForm] = useState({
    name: 'Audi 1 (IMAX)',
    rows_count: 10,
    seats_per_row: 15,
  });

  // Showtime Form State (defaults to empty so placeholders show first)
  const [showtimeForm, setShowtimeForm] = useState({
    movie_id: '',
    city_id: '',
    theater_id: '',
    screen_id: '',
    start_time: '',
    language: 'Hindi',
    format: '2D',
    price: 350,
  });

  const notify = (type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner({ type: '', text: '' }), 5000);
  };

  const fetchBaseData = useCallback(async () => {
    try {
      const [moviesRes, citiesRes, theatersRes] = await Promise.all([
        api.get('/movies'),
        api.get('/cities'),
        api.get('/theaters'),
      ]);

      const movieList = moviesRes.data?.movies ?? moviesRes.data ?? [];
      const cityList = citiesRes.data?.cities ?? citiesRes.data ?? [];
      const theaterList = theatersRes.data?.theaters ?? theatersRes.data ?? [];

      setMovies(Array.isArray(movieList) ? movieList : []);
      setCities(Array.isArray(cityList) ? cityList : []);
      setTheaters(Array.isArray(theaterList) ? theaterList : []);
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to load catalog data');
    }
  }, []);

  useEffect(() => {
    if (String(user?.role || '').toLowerCase() === 'admin') {
      fetchBaseData();
    }
  }, [user, fetchBaseData]);

  // Filter theaters strictly by the selected city in Venues & Screens tab
  const filteredVenueTheaters = useMemo(() => {
    if (!screenCityId) return [];
    return theaters.filter((t) => String(t.city_id) === String(screenCityId));
  }, [theaters, screenCityId]);

  // Filter theaters strictly by the selected city in Showtimes tab
  const filteredShowtimeTheaters = useMemo(() => {
    if (!showtimeForm.city_id) return [];
    return theaters.filter((t) => String(t.city_id) === String(showtimeForm.city_id));
  }, [theaters, showtimeForm.city_id]);

  // Fetch screens whenever a theater is chosen
  const loadScreensForTheater = useCallback(async (theaterId) => {
    if (!theaterId) {
      setScreens([]);
      return;
    }
    try {
      const res = await api.get(`/theaters/${theaterId}/screens`);
      const list = res.data?.screens ?? res.data ?? [];
      setScreens(Array.isArray(list) ? list : []);
    } catch {
      setScreens([]);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'venues') {
      loadScreensForTheater(screenTheaterId);
    }
  }, [activeTab, screenTheaterId, loadScreensForTheater]);

  useEffect(() => {
    if (activeTab === 'showtimes') {
      loadScreensForTheater(showtimeForm.theater_id);
    }
  }, [activeTab, showtimeForm.theater_id, loadScreensForTheater]);

  // Load scheduled showtimes preview for selected movie
  const loadShowtimesForMovie = useCallback(async (movieId) => {
    if (!movieId) {
      setMovieShowtimes([]);
      return;
    }
    try {
      const res = await api.get(`/movies/${movieId}/showtimes`);
      const list = res.data?.showtimes ?? res.data ?? [];
      setMovieShowtimes(Array.isArray(list) ? list : []);
    } catch {
      setMovieShowtimes([]);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'showtimes') {
      loadShowtimesForMovie(showtimeForm.movie_id);
    }
  }, [activeTab, showtimeForm.movie_id, loadShowtimesForMovie]);

  if (!user || String(user.role).toLowerCase() !== 'admin') {
    return (
      <div className="container" style={{ textAlign: 'center', padding: '4rem 1rem' }}>
        <AlertCircle size={42} color="#e93578" style={{ margin: '0 auto 0.75rem' }} />
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>Admin Access Required</h2>
        <p style={{ color: '#6b7280', margin: '0.4rem 0 1.25rem' }}>
          Sign in with an administrator account to manage movies, theaters, and showtimes.
        </p>
        <Link to="/" className="btn btn-pink">
          Back to Home
        </Link>
      </div>
    );
  }

  // --- Handlers ---
  const handleCreateMovie = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const splitCSV = (str) =>
        str
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

      const payload = {
        title: movieForm.title.trim(),
        description: movieForm.description.trim(),
        certificate: movieForm.certificate,
        poster_url:
          movieForm.poster_url.trim() ||
          `https://placehold.co/500x750/111827/e93578?text=${encodeURIComponent(
            movieForm.title.trim()
          )}`,
        rating: 0,
        duration_mins: Number(movieForm.duration_mins),
        genres: splitCSV(movieForm.genres),
        languages: splitCSV(movieForm.languages),
        formats: splitCSV(movieForm.formats),
        section_tag: movieForm.section_tag,
        release_date: movieForm.release_date,
      };

      await api.post('/movies', payload);
      notify('success', `Movie "${payload.title}" added successfully.`);
      setMovieForm((prev) => ({ ...prev, title: '', description: '', poster_url: '' }));
      fetchBaseData();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to create movie');
    } finally {
      setLoading(false);
    }
  };

  const confirmDeleteMovie = async () => {
    if (!movieToDelete) return;
    setDeletingMovie(true);
    try {
      await api.delete(`/movies/${movieToDelete.id}`);
      notify('success', `Deleted "${movieToDelete.title}".`);
      if (String(showtimeForm.movie_id) === String(movieToDelete.id)) {
        setShowtimeForm((prev) => ({ ...prev, movie_id: '' }));
      }
      setMovieToDelete(null);
      fetchBaseData();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to delete movie');
    } finally {
      setDeletingMovie(false);
    }
  };

  const confirmDeleteShowtime = async () => {
    if (!showtimeToDelete) return;
    setDeletingShowtime(true);
    try {
      await api.delete(`/showtimes/${showtimeToDelete.id}`);
      notify(
        'success',
        `Deleted showtime at ${showtimeToDelete.theater_name} (${showtimeToDelete.screen_name}).`
      );
      setShowtimeToDelete(null);
      loadShowtimesForMovie(showtimeForm.movie_id);
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to delete showtime');
    } finally {
      setDeletingShowtime(false);
    }
  };

  const handleCreateCity = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/cities', {
        name: cityForm.name.trim(),
        state: cityForm.state.trim(),
      });
      notify('success', `City "${cityForm.name}" created.`);
      setCityForm({ name: '', state: '' });
      fetchBaseData();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to create city');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTheater = async (e) => {
    e.preventDefault();
    if (!theaterForm.city_id) {
      notify('error', 'Please select a city first.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/theaters', {
        city_id: normalizeId(theaterForm.city_id),
        name: theaterForm.name.trim(),
        address: theaterForm.address.trim(),
      });
      notify('success', `Theater "${theaterForm.name}" added.`);
      setTheaterForm({ city_id: '', name: '', address: '' });
      fetchBaseData();
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to create theater');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateScreen = async (e) => {
    e.preventDefault();
    if (!screenTheaterId) {
      notify('error', 'Please select a theater first.');
      return;
    }
    setLoading(true);
    try {
      await api.post(`/theaters/${screenTheaterId}/screens`, {
        name: screenForm.name.trim(),
        rows_count: Number(screenForm.rows_count),
        seats_per_row: Number(screenForm.seats_per_row),
      });
      notify(
        'success',
        `Screen "${screenForm.name}" created (${
          Number(screenForm.rows_count) * Number(screenForm.seats_per_row)
        } seats generated).`
      );
      setScreenForm((prev) => ({ ...prev, name: '' }));
      loadScreensForTheater(screenTheaterId);
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to create screen');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateShowtime = async (e) => {
    e.preventDefault();
    if (!showtimeForm.movie_id || !showtimeForm.city_id || !showtimeForm.screen_id || !showtimeForm.start_time) {
      notify('error', 'Please select a movie, city, theater, screen, and date/time.');
      return;
    }
    const selectedDate = new Date(showtimeForm.start_time);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    if (Number.isNaN(selectedDate.getTime()) || selectedDate < startOfToday) {
      notify('error', "Showtime and seats cannot be created before today's date.");
      return;
    }
    setLoading(true);
    try {
      await api.post('/showtimes', {
        movie_id: normalizeId(showtimeForm.movie_id),
        screen_id: normalizeId(showtimeForm.screen_id),
        start_time: selectedDate.toISOString(),
        language: showtimeForm.language,
        format: showtimeForm.format,
        price: Number(showtimeForm.price),
      });
      notify('success', `Showtime scheduled at ₹${showtimeForm.price}.`);
      setShowtimeForm((prev) => ({ ...prev, start_time: '' }));
      loadShowtimesForMovie(showtimeForm.movie_id);
    } catch (err) {
      notify('error', err.response?.data?.error || 'Failed to schedule showtime');
    } finally {
      setLoading(false);
    }
  };

  const cardStyle = {
    backgroundColor: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: '12px',
    padding: '1.5rem',
    marginBottom: '1.5rem',
  };

  const labelStyle = {
    display: 'block',
    fontSize: '0.8rem',
    fontWeight: 600,
    color: '#374151',
    marginBottom: '0.35rem',
  };

  return (
    <div>
      {/* Sub-Navigation Tabs */}
      <div className="subnav-tabs">
        <div className="subnav-tabs-inner">
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'movies' ? 'active' : ''}`}
            onClick={() => setActiveTab('movies')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Film size={15} /> Movies ({movies.length})
            </span>
          </button>
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'venues' ? 'active' : ''}`}
            onClick={() => setActiveTab('venues')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Building2 size={15} /> Theaters & Screens ({theaters.length})
            </span>
          </button>
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'showtimes' ? 'active' : ''}`}
            onClick={() => setActiveTab('showtimes')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <CalendarClock size={15} /> Showtimes
            </span>
          </button>
        </div>
      </div>

      <div className="container">
        <div style={{ marginBottom: '1.25rem' }}>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#111827' }}>
            Admin Studio
          </h1>
          <p style={{ fontSize: '0.85rem', color: '#6b7280' }}>
            Manage catalog titles, cinema halls, seat layouts, and screening schedules.
          </p>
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
                  }
                : { display: 'flex', alignItems: 'center', gap: '0.5rem' }
            }
          >
            {banner.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{banner.text}</span>
          </div>
        )}

        {/* TAB 1: MOVIES */}
        {activeTab === 'movies' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: '1.5rem', alignItems: 'start' }}>
            <form onSubmit={handleCreateMovie} style={cardStyle}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '1rem' }}>
                Add New Movie
              </h2>

              <div style={{ marginBottom: '0.85rem' }}>
                <label style={labelStyle}>Movie Title *</label>
                <input
                  type="text"
                  className="input"
                  required
                  placeholder="e.g. Ramayana: Part One"
                  value={movieForm.title}
                  onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })}
                />
              </div>

              <div style={{ marginBottom: '0.85rem' }}>
                <label style={labelStyle}>Synopsis / Description *</label>
                <textarea
                  className="input"
                  rows={3}
                  required
                  placeholder="Short storyline..."
                  value={movieForm.description}
                  onChange={(e) => setMovieForm({ ...movieForm, description: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <div>
                  <label style={labelStyle}>Certificate</label>
                  <select
                    className="input"
                    value={movieForm.certificate}
                    onChange={(e) => setMovieForm({ ...movieForm, certificate: e.target.value })}
                  >
                    <option value="U">U</option>
                    <option value="UA">UA</option>
                    <option value="A">A</option>
                    <option value="S">S</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Duration (mins)</label>
                  <input
                    type="number"
                    className="input"
                    min={30}
                    required
                    value={movieForm.duration_mins}
                    onChange={(e) => setMovieForm({ ...movieForm, duration_mins: e.target.value })}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Section Tag</label>
                  <select
                    className="input"
                    value={movieForm.section_tag}
                    onChange={(e) => setMovieForm({ ...movieForm, section_tag: e.target.value })}
                  >
                    <option value="now_showing">Now Showing</option>
                    <option value="recommended">Recommended</option>
                    <option value="upcoming">Upcoming</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <div>
                  <label style={labelStyle}>Release Date</label>
                  <input
                    type="date"
                    className="input"
                    required
                    value={movieForm.release_date}
                    onChange={(e) => setMovieForm({ ...movieForm, release_date: e.target.value })}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Poster Image URL (optional)</label>
                  <input
                    type="url"
                    className="input"
                    placeholder="https://..."
                    value={movieForm.poster_url}
                    onChange={(e) => setMovieForm({ ...movieForm, poster_url: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1.1rem' }}>
                <div>
                  <label style={labelStyle}>Genres (comma-separated)</label>
                  <input
                    type="text"
                    className="input"
                    value={movieForm.genres}
                    onChange={(e) => setMovieForm({ ...movieForm, genres: e.target.value })}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Languages</label>
                  <input
                    type="text"
                    className="input"
                    value={movieForm.languages}
                    onChange={(e) => setMovieForm({ ...movieForm, languages: e.target.value })}
                  />
                </div>

                <div>
                  <label style={labelStyle}>Formats</label>
                  <input
                    type="text"
                    className="input"
                    value={movieForm.formats}
                    onChange={(e) => setMovieForm({ ...movieForm, formats: e.target.value })}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-pink" disabled={loading}>
                <Plus size={16} /> {loading ? 'Saving...' : 'Publish Movie'}
              </button>
            </form>

            {/* Existing Movies Catalog */}
            <div style={cardStyle}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '1rem' }}>
                Active Catalog ({movies.length})
              </h2>

              {movies.length === 0 ? (
                <p style={{ color: '#6b7280', fontSize: '0.88rem' }}>No movies in database yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  {movies.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '0.75rem',
                        border: '1px solid #f3f4f6',
                        borderRadius: '8px',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#111827' }}>
                          {m.title}{' '}
                          <span style={{ fontSize: '0.72rem', color: '#6b7280', fontWeight: 500 }}>
                            ({m.certificate} • {m.duration_mins}m)
                          </span>
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#6b7280' }}>
                          {(m.languages || []).join(', ')} • Tag: <strong>{m.section_tag}</strong>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ borderColor: '#fca5a5', color: '#dc2626' }}
                        onClick={() => setMovieToDelete(m)}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: THEATERS & SCREENS */}
        {activeTab === 'venues' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', alignItems: 'start' }}>
            <div>
              {/* Step 1: Add City */}
              <form onSubmit={handleCreateCity} style={cardStyle}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.85rem' }}>
                  1. Add City
                </h2>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.85rem' }}>
                  <div>
                    <label style={labelStyle}>City Name *</label>
                    <input
                      type="text"
                      className="input"
                      required
                      placeholder="e.g. Noida"
                      value={cityForm.name}
                      onChange={(e) => setCityForm({ ...cityForm, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>State *</label>
                    <input
                      type="text"
                      className="input"
                      required
                      placeholder="e.g. Uttar Pradesh"
                      value={cityForm.state}
                      onChange={(e) => setCityForm({ ...cityForm, state: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-outline btn-sm" disabled={loading}>
                  <Plus size={14} /> Add City
                </button>
              </form>

              {/* Step 2: Add Theater */}
              <form onSubmit={handleCreateTheater} style={cardStyle}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.85rem' }}>
                  2. Add Theater / Multiplex
                </h2>
                <div style={{ marginBottom: '0.75rem' }}>
                  <label style={labelStyle}>City *</label>
                  <select
                    className="input"
                    required
                    value={theaterForm.city_id}
                    onChange={(e) => setTheaterForm({ ...theaterForm, city_id: e.target.value })}
                  >
                    <option value="">Select City</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.state ? `(${c.state})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginBottom: '0.75rem' }}>
                  <label style={labelStyle}>Theater Name *</label>
                  <input
                    type="text"
                    className="input"
                    required
                    placeholder="e.g. PVR Superplex Logix"
                    value={theaterForm.name}
                    onChange={(e) => setTheaterForm({ ...theaterForm, name: e.target.value })}
                  />
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label style={labelStyle}>Address *</label>
                  <input
                    type="text"
                    className="input"
                    required
                    placeholder="Logix City Center Mall, Sector 32, Noida"
                    value={theaterForm.address}
                    onChange={(e) => setTheaterForm({ ...theaterForm, address: e.target.value })}
                  />
                </div>

                <button type="submit" className="btn btn-pink" disabled={loading}>
                  <Plus size={16} /> Create Theater
                </button>
              </form>
            </div>

            {/* Step 3: Add Screen & Generate Seats */}
            <div style={cardStyle}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.85rem' }}>
                3. Configure Screens & Seat Layout
              </h2>

              <form onSubmit={handleCreateScreen}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <div>
                    <label style={labelStyle}>City *</label>
                    <select
                      className="input"
                      required
                      value={screenCityId}
                      onChange={(e) => {
                        setScreenCityId(e.target.value);
                        setScreenTheaterId('');
                        setScreens([]);
                      }}
                    >
                      <option value="">Select City</option>
                      {cities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={labelStyle}>Theater *</label>
                    <select
                      className="input"
                      required
                      disabled={!screenCityId}
                      value={screenTheaterId}
                      onChange={(e) => setScreenTheaterId(e.target.value)}
                    >
                      <option value="">
                        {screenCityId ? 'Select Theater' : 'Select City First'}
                      </option>
                      {filteredVenueTheaters.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div style={{ marginBottom: '0.75rem' }}>
                  <label style={labelStyle}>Screen / Audi Name *</label>
                  <input
                    type="text"
                    className="input"
                    required
                    placeholder="e.g. Audi 1 (IMAX)"
                    value={screenForm.name}
                    onChange={(e) => setScreenForm({ ...screenForm, name: e.target.value })}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <label style={labelStyle}>Rows Count *</label>
                    <input
                      type="number"
                      className="input"
                      min={1}
                      max={26}
                      required
                      value={screenForm.rows_count}
                      onChange={(e) => setScreenForm({ ...screenForm, rows_count: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Seats Per Row *</label>
                    <input
                      type="number"
                      className="input"
                      min={1}
                      max={30}
                      required
                      value={screenForm.seats_per_row}
                      onChange={(e) => setScreenForm({ ...screenForm, seats_per_row: e.target.value })}
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-pink" disabled={loading || !screenTheaterId}>
                  <Monitor size={15} /> Add Screen & Generate Seats
                </button>
              </form>

              <hr style={{ margin: '1.25rem 0', borderColor: '#f3f4f6' }} />

              <h3 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '0.6rem' }}>
                Existing Screens in Selected Theater ({screens.length})
              </h3>
              {!screenTheaterId ? (
                <p style={{ fontSize: '0.82rem', color: '#6b7280' }}>
                  Select a city and theater above to view configured screens.
                </p>
              ) : screens.length === 0 ? (
                <p style={{ fontSize: '0.82rem', color: '#6b7280' }}>
                  No screens configured for this theater yet.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {screens.map((sc) => (
                    <div
                      key={sc.id}
                      style={{
                        padding: '0.6rem 0.85rem',
                        backgroundColor: '#f9fafb',
                        borderRadius: '8px',
                        fontSize: '0.84rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                      }}
                    >
                      <strong>{sc.name}</strong>
                      <span style={{ color: '#6b7280' }}>
                        {sc.rows_count} rows × {sc.seats_per_row} seats
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SHOWTIMES */}
        {activeTab === 'showtimes' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', alignItems: 'start' }}>
            <form onSubmit={handleCreateShowtime} style={cardStyle}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '1rem' }}>
                Schedule a Showtime
              </h2>

              <div style={{ marginBottom: '0.75rem' }}>
                <label style={labelStyle}>Movie *</label>
                <select
                  className="input"
                  required
                  value={showtimeForm.movie_id}
                  onChange={(e) => setShowtimeForm({ ...showtimeForm, movie_id: e.target.value })}
                >
                  <option value="">Select Movie</option>
                  {movies.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <div>
                  <label style={labelStyle}>City *</label>
                  <select
                    className="input"
                    required
                    value={showtimeForm.city_id}
                    onChange={(e) => {
                      setShowtimeForm({
                        ...showtimeForm,
                        city_id: e.target.value,
                        theater_id: '',
                        screen_id: '',
                      });
                      setScreens([]);
                    }}
                  >
                    <option value="">Select City</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Theater *</label>
                  <select
                    className="input"
                    required
                    disabled={!showtimeForm.city_id}
                    value={showtimeForm.theater_id}
                    onChange={(e) => {
                      setShowtimeForm({
                        ...showtimeForm,
                        theater_id: e.target.value,
                        screen_id: '',
                      });
                      setScreens([]);
                    }}
                  >
                    <option value="">
                      {showtimeForm.city_id ? 'Select Theater' : 'Select City First'}
                    </option>
                    {filteredShowtimeTheaters.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <div>
                  <label style={labelStyle}>Screen *</label>
                  <select
                    className="input"
                    required
                    disabled={!showtimeForm.theater_id}
                    value={showtimeForm.screen_id}
                    onChange={(e) => setShowtimeForm({ ...showtimeForm, screen_id: e.target.value })}
                  >
                    <option value="">
                      {showtimeForm.theater_id ? 'Select Screen' : 'Select Theater First'}
                    </option>
                    {screens.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Date & Start Time *</label>
                  <input
                    type="datetime-local"
                    className="input"
                    min={getTodayMinDateTime()}
                    required
                    value={showtimeForm.start_time}
                    onChange={(e) => setShowtimeForm({ ...showtimeForm, start_time: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', marginBottom: '1.1rem' }}>
                <div>
                  <label style={labelStyle}>Language</label>
                  <select
                    className="input"
                    value={showtimeForm.language}
                    onChange={(e) => setShowtimeForm({ ...showtimeForm, language: e.target.value })}
                  >
                    <option value="Hindi">Hindi</option>
                    <option value="English">English</option>
                    <option value="Tamil">Tamil</option>
                    <option value="Telugu">Telugu</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Format</label>
                  <select
                    className="input"
                    value={showtimeForm.format}
                    onChange={(e) => setShowtimeForm({ ...showtimeForm, format: e.target.value })}
                  >
                    <option value="2D">2D</option>
                    <option value="3D">3D</option>
                    <option value="IMAX">IMAX</option>
                    <option value="4DX">4DX</option>
                  </select>
                </div>

                <div>
                  <label style={labelStyle}>Ticket Price (₹) *</label>
                  <input
                    type="number"
                    className="input"
                    min={50}
                    required
                    value={showtimeForm.price}
                    onChange={(e) => setShowtimeForm({ ...showtimeForm, price: e.target.value })}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-pink" disabled={loading}>
                <CalendarClock size={16} /> {loading ? 'Scheduling...' : 'Publish Showtime'}
              </button>
            </form>

            {/* Scheduled Showtimes Preview */}
            <div style={cardStyle}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '1rem' }}>
                Scheduled Showtimes for Selected Movie ({movieShowtimes.length})
              </h2>

              {!showtimeForm.movie_id ? (
                <p style={{ color: '#6b7280', fontSize: '0.86rem' }}>
                  Select a movie to view its scheduled showtimes.
                </p>
              ) : movieShowtimes.length === 0 ? (
                <p style={{ color: '#6b7280', fontSize: '0.86rem' }}>
                  No active showtimes scheduled for this movie yet.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {movieShowtimes.map((st) => (
                    <div
                      key={st.id}
                      style={{
                        padding: '0.75rem',
                        border: '1px solid #f3f4f6',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                          {st.theater_name} • {st.screen_name}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#6b7280' }}>
                          {new Date(st.start_time).toLocaleString([], {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          - {st.language} ({st.format})
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
                        <span
                          style={{
                            fontWeight: 700,
                            color: '#e93578',
                            fontSize: '0.9rem',
                          }}
                        >
                          ₹{Number(st.price).toFixed(0)}
                        </span>

                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ borderColor: '#fca5a5', color: '#dc2626' }}
                          onClick={() => setShowtimeToDelete(st)}
                        >
                          <Trash2 size={14} /> Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Custom Delete Movie Confirmation Modal */}
      {movieToDelete && (
        <div className="modal-backdrop" onClick={() => !deletingMovie && setMovieToDelete(null)}>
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
              <Trash2 size={20} />
            </div>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#111827', marginBottom: '0.4rem' }}>
              Delete "{movieToDelete.title}"?
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#6b7280', marginBottom: '1.25rem', lineHeight: 1.5 }}>
              This will permanently remove the movie along with all of its scheduled showtimes and bookings.
            </p>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={deletingMovie}
                onClick={() => setMovieToDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-pink"
                style={{ backgroundColor: '#dc2626' }}
                disabled={deletingMovie}
                onClick={confirmDeleteMovie}
              >
                {deletingMovie ? 'Deleting...' : 'Yes, Delete Movie'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Showtime Confirmation Modal */}
      {showtimeToDelete && (
        <div
          className="modal-backdrop"
          onClick={() => !deletingShowtime && setShowtimeToDelete(null)}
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
              <Trash2 size={20} />
            </div>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#111827', marginBottom: '0.4rem' }}>
              Delete This Showtime?
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#6b7280', marginBottom: '1.25rem', lineHeight: 1.5 }}>
              Remove the{' '}
              <strong>
                {new Date(showtimeToDelete.start_time).toLocaleString([], {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </strong>{' '}
              ({showtimeToDelete.language} • {showtimeToDelete.format}) screening at{' '}
              <strong>
                {showtimeToDelete.theater_name} — {showtimeToDelete.screen_name}
              </strong>
              ? Any bookings for this showtime will also be removed.
            </p>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={deletingShowtime}
                onClick={() => setShowtimeToDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-pink"
                style={{ backgroundColor: '#dc2626' }}
                disabled={deletingShowtime}
                onClick={confirmDeleteShowtime}
              >
                {deletingShowtime ? 'Deleting...' : 'Yes, Delete Showtime'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}