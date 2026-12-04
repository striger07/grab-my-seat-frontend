import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Film,
  Building2,
  CalendarClock,
  Plus,
  MoreVertical,
  Pencil,
  Trash2,
  Archive,
  MapPin,
  Monitor,
  CheckCircle2,
  AlertCircle,
  X,
  Image as ImageIcon,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useCity } from '../context/CityContext';

const normalizeId = (val) => (/^\d+$/.test(String(val)) ? Number(val) : val);

const getTodayDate = () => new Date().toISOString().slice(0, 10);

const LANGUAGE_OPTIONS = ['Hindi', 'English', 'Tamil', 'Telugu', 'Spanish', 'German', 'French'];
const GENRE_OPTIONS = ['Action', 'Drama', 'Thriller', 'Sci-Fi', 'Comedy', 'Romance', 'Adventure'];

export default function AdminDashboard() {
  const { user } = useAuth();
  const { refreshCities } = useCity();
  const [activeTab, setActiveTab] = useState('movies'); // 'movies' | 'theaters' | 'showtimes'
  const [subView, setSubView] = useState('list'); // 'list' | 'form' | 'screens'

  // Core catalog data
  const [movies, setMovies] = useState([]);
  const [cities, setCities] = useState([]);
  const [theaters, setTheaters] = useState([]);
  const [allShowtimes, setAllShowtimes] = useState([]);
  const [screens, setScreens] = useState([]);

  // UI controls
  const [loading, setLoading] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [snackbar, setSnackbar] = useState({ type: '', text: '' });
  const [confirmModal, setConfirmModal] = useState(null);
  // confirmModal shape: { mode: 'delete' | 'archive', entity: 'movie' | 'theater' | 'showtime', item }
  const [processingConfirm, setProcessingConfirm] = useState(false);

  // City inline/modal creator state (kept intact!)
  const [showCityModal, setShowCityModal] = useState(false);
  const [cityForm, setCityForm] = useState({ name: '', state: '', icon_url: '' });

  // Movie Form State (Add / Edit)
  const [editingMovieId, setEditingMovieId] = useState(null);
  const [movieForm, setMovieForm] = useState({
    title: '',
    description: '',
    certificate: 'UA',
    poster_url: '',
    duration_mins: 150,
    genres: ['Action', 'Drama'],
    languages: ['Hindi', 'English'],
    formats: '2D, IMAX',
    section_tag: 'now_showing',
    release_date: getTodayDate(),
  });

  // Theater Form State (Add / Edit)
  const [editingTheaterId, setEditingTheaterId] = useState(null);
  const [theaterForm, setTheaterForm] = useState({
    city_id: '',
    name: '',
    address: '',
    logo_url: '',
    status: 'Active',
  });

  // Screen & Seat Generator State
  const [selectedTheaterForScreens, setSelectedTheaterForScreens] = useState(null);
  const [screenForm, setScreenForm] = useState({
    name: 'Audi 1 (IMAX)',
    rows_count: 10,
    seats_per_row: 12,
  });

  // Showtime Form State
  const [showtimeForm, setShowtimeForm] = useState({
    movie_id: '',
    city_id: '',
    theater_id: '',
    screen_id: '',
    date: getTodayDate(),
    language: 'Hindi',
    format: '2D',
    price: 350,
    slotTime: '18:00',
    queuedSlots: [],
  });

  const showToast = (type, text) => {
    setSnackbar({ type, text });
    setTimeout(() => {
      setSnackbar({ type: '', text: '' });
    }, 4000);
  };

  // Close 3-dot popovers on outside click
  useEffect(() => {
    const closeMenus = () => setOpenMenuId(null);
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  const fetchCatalog = useCallback(async () => {
    try {
      const [moviesRes, citiesRes, theatersRes] = await Promise.all([
        api.get('/movies'),
        api.get('/cities'),
        api.get('/theaters'),
      ]);

      const movieList = Array.isArray(moviesRes.data?.movies ?? moviesRes.data)
        ? moviesRes.data?.movies ?? moviesRes.data
        : [];
      const cityList = Array.isArray(citiesRes.data?.cities ?? citiesRes.data)
        ? citiesRes.data?.cities ?? citiesRes.data
        : [];
      const theaterList = Array.isArray(theatersRes.data?.theaters ?? theatersRes.data)
        ? theatersRes.data?.theaters ?? theatersRes.data
        : [];

      setMovies(movieList);
      setCities(cityList);
      setTheaters(theaterList);

      // Load showtimes across movies so Schedule Showtimes & movie show counts stay accurate
      if (movieList.length > 0) {
        const stResults = await Promise.all(
          movieList.map((m) =>
            api
              .get(`/movies/${m.id}/showtimes`)
              .then((r) => {
                const list = r.data?.showtimes ?? r.data ?? [];
                return (Array.isArray(list) ? list : []).map((st) => ({
                  ...st,
                  movie_id: st.movie_id || m.id,
                  movie_title: st.movie_title || m.title,
                  movie_poster: st.poster_url || m.poster_url,
                  movie_languages: m.languages || [],
                }));
              })
              .catch(() => [])
          )
        );
        setAllShowtimes(stResults.flat());
      } else {
        setAllShowtimes([]);
      }
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to load admin catalog');
    }
  }, []);

  useEffect(() => {
    if (String(user?.role || '').toLowerCase() === 'admin') {
      fetchCatalog();
    }
  }, [user, fetchCatalog]);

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
    if (activeTab === 'showtimes' && subView === 'form' && showtimeForm.theater_id) {
      loadScreensForTheater(showtimeForm.theater_id);
    }
  }, [activeTab, subView, showtimeForm.theater_id, loadScreensForTheater]);

  // Derived lookups
  const cityMap = useMemo(() => {
    const map = {};
    cities.forEach((c) => {
      map[String(c.id)] = c;
    });
    return map;
  }, [cities]);

  const filteredShowtimeTheaters = useMemo(() => {
    if (!showtimeForm.city_id) return theaters;
    return theaters.filter((t) => String(t.city_id) === String(showtimeForm.city_id));
  }, [theaters, showtimeForm.city_id]);

  // Group showtimes by movie + theater for the Figma Schedule Showtimes cards
  const groupedShowtimeCards = useMemo(() => {
    const groups = {};
    allShowtimes.forEach((st) => {
      const key = `${st.movie_id}_${st.theater_name || st.screen_id}`;
      if (!groups[key]) {
        groups[key] = {
          key,
          movie_id: st.movie_id,
          movie_title: st.movie_title || 'Untitled Movie',
          movie_poster: st.movie_poster || '',
          theater_name: st.theater_name || 'Cinema Hall',
          city_name: st.city_name || '',
          languages: st.movie_languages || [st.language],
          slots: [],
          allArchived: true,
        };
      }
      groups[key].slots.push(st);
      if (String(st.status || 'ACTIVE').toUpperCase() !== 'ARCHIVED') {
        groups[key].allArchived = false;
      }
    });
    return Object.values(groups);
  }, [allShowtimes]);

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

  // --- Navigation Switchers ---
  const switchTab = (tab) => {
    setActiveTab(tab);
    setSubView('list');
    setOpenMenuId(null);
  };

  const openAddMovieForm = () => {
    setEditingMovieId(null);
    setMovieForm({
      title: '',
      description: '',
      certificate: 'UA',
      poster_url: '',
      duration_mins: 150,
      genres: ['Action', 'Drama'],
      languages: ['Hindi', 'English'],
      formats: '2D, IMAX',
      section_tag: 'now_showing',
      release_date: getTodayDate(),
    });
    setSubView('form');
  };

  const openEditMovieForm = (movie) => {
    setEditingMovieId(movie.id);
    setMovieForm({
      title: movie.title || '',
      description: movie.description || '',
      certificate: movie.certificate || 'UA',
      poster_url: movie.poster_url || '',
      duration_mins: movie.duration_mins || 150,
      genres: Array.isArray(movie.genres) && movie.genres.length > 0 ? movie.genres : ['Drama'],
      languages:
        Array.isArray(movie.languages) && movie.languages.length > 0 ? movie.languages : ['Hindi'],
      formats: Array.isArray(movie.formats) ? movie.formats.join(', ') : '2D',
      section_tag: movie.section_tag || 'now_showing',
      release_date: movie.release_date ? String(movie.release_date).slice(0, 10) : getTodayDate(),
    });
    setSubView('form');
  };

  const openAddTheaterForm = () => {
    setEditingTheaterId(null);
    setTheaterForm({
      city_id: '',
      name: '',
      address: '',
      logo_url: '',
      status: 'Active',
    });
    setSubView('form');
  };

  const openEditTheaterForm = (theater) => {
    setEditingTheaterId(theater.id);
    setTheaterForm({
      city_id: String(theater.city_id || ''),
      name: theater.name || '',
      address: theater.address || '',
      logo_url: theater.logo_url || '',
      status: 'Active',
    });
    setSubView('form');
  };

  const openManageScreens = (theater) => {
    setSelectedTheaterForScreens(theater);
    setScreenForm({ name: 'Audi 1 (IMAX)', rows_count: 10, seats_per_row: 12 });
    loadScreensForTheater(theater.id);
    setSubView('screens');
  };

  const openAddShowtimeForm = (preselectedMovieId = '') => {
    setShowtimeForm({
      movie_id: preselectedMovieId ? String(preselectedMovieId) : '',
      city_id: '',
      theater_id: '',
      screen_id: '',
      date: getTodayDate(),
      language: 'Hindi',
      format: '2D',
      price: 350,
      slotTime: '18:00',
      queuedSlots: [],
    });
    setScreens([]);
    setSubView('form');
  };

  // --- CRUD Handlers ---
  const handleSaveMovie = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const splitCSV = (str) =>
        String(str)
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
        genres: movieForm.genres.length > 0 ? movieForm.genres : ['Drama'],
        languages: movieForm.languages.length > 0 ? movieForm.languages : ['Hindi'],
        formats: splitCSV(movieForm.formats),
        section_tag: movieForm.section_tag,
        release_date: movieForm.release_date,
      };

      if (editingMovieId) {
        await api.put(`/movies/${editingMovieId}`, payload);
        showToast('success', 'Movie has been successfully updated!');
      } else {
        await api.post('/movies', payload);
        showToast('success', 'Movie has been successfully added!');
      }

      setSubView('list');
      setEditingMovieId(null);
      fetchCatalog();
    } catch (err) {
      const status = err.response?.status;
      if (editingMovieId && (status === 404 || status === 405)) {
        showToast('error', 'PUT /movies/:id route is missing on your Go backend.');
      } else {
        showToast('error', err.response?.data?.error || 'Failed to save movie');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCity = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/cities', {
        name: cityForm.name.trim(),
        state: cityForm.state.trim(),
        icon_url: cityForm.icon_url.trim() || null,
      });
      showToast('success', `City "${cityForm.name.trim()}" has been successfully added!`);
      setCityForm({ name: '', state: '', icon_url: '' });
      setShowCityModal(false);
      fetchCatalog();
      refreshCities();
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to add city');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTheater = async (e) => {
    e.preventDefault();
    if (!theaterForm.city_id) {
      showToast('error', 'Please select a city first.');
      return;
    }
    setLoading(true);
    try {
      const payload = {
        city_id: normalizeId(theaterForm.city_id),
        name: theaterForm.name.trim(),
        address: theaterForm.address.trim(),
        logo_url: theaterForm.logo_url.trim() || null,
      };

      if (editingTheaterId) {
        await api.put(`/theaters/${editingTheaterId}`, payload);
        showToast('success', 'Theatre has been successfully updated!');
      } else {
        await api.post('/theaters', payload);
        showToast('success', 'Theatre has been successfully added!');
      }

      setSubView('list');
      setEditingTheaterId(null);
      fetchCatalog();
    } catch (err) {
      const status = err.response?.status;
      if (editingTheaterId && (status === 404 || status === 405)) {
        showToast('error', 'PUT /theaters/:id route is missing on your Go backend.');
      } else {
        showToast('error', err.response?.data?.error || 'Failed to save theatre');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCreateScreen = async (e) => {
    e.preventDefault();
    if (!selectedTheaterForScreens) return;
    setLoading(true);
    try {
      await api.post(`/theaters/${selectedTheaterForScreens.id}/screens`, {
        name: screenForm.name.trim(),
        rows_count: Number(screenForm.rows_count),
        seats_per_row: Number(screenForm.seats_per_row),
      });
      showToast(
        'success',
        `Screen "${screenForm.name}" created (${
          Number(screenForm.rows_count) * Number(screenForm.seats_per_row)
        } seats generated)!`
      );
      setScreenForm((prev) => ({ ...prev, name: '' }));
      loadScreensForTheater(selectedTheaterForScreens.id);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to create screen');
    } finally {
      setLoading(false);
    }
  };

  const addShowtimeSlotToQueue = () => {
    if (!showtimeForm.slotTime) return;
    if (showtimeForm.queuedSlots.includes(showtimeForm.slotTime)) return;
    setShowtimeForm((prev) => ({
      ...prev,
      queuedSlots: [...prev.queuedSlots, prev.slotTime].sort(),
    }));
  };

  const handleSaveShowtimes = async (e) => {
    e.preventDefault();
    if (!showtimeForm.movie_id || !showtimeForm.screen_id || !showtimeForm.date) {
      showToast('error', 'Please select a movie, theatre, screen, and date.');
      return;
    }

    const timesToCreate =
      showtimeForm.queuedSlots.length > 0 ? showtimeForm.queuedSlots : [showtimeForm.slotTime];

    if (timesToCreate.length === 0 || !timesToCreate[0]) {
      showToast('error', 'Please pick at least one start time.');
      return;
    }

    setLoading(true);
    try {
      for (const timeStr of timesToCreate) {
        const dt = new Date(`${showtimeForm.date}T${timeStr}:00`);
        await api.post('/showtimes', {
          movie_id: normalizeId(showtimeForm.movie_id),
          screen_id: normalizeId(showtimeForm.screen_id),
          start_time: dt.toISOString(),
          language: showtimeForm.language,
          format: showtimeForm.format,
          price: Number(showtimeForm.price),
        });
      }

      showToast('success', 'Showtime has been successfully added!');
      setSubView('list');
      fetchCatalog();
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to schedule showtime');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmModal) return;
    setProcessingConfirm(true);
    const { entity, item } = confirmModal;

    try {
      if (entity === 'movie') {
        await api.delete(`/movies/${item.id}`);
        showToast('success', 'Movie has been successfully deleted!');
        fetchCatalog();
      } else if (entity === 'theater') {
        await api.delete(`/theaters/${item.id}`);
        showToast('success', 'Theatre has been successfully deleted!');
        fetchCatalog();
      } else if (entity === 'showtime') {
        // Archive all active slots in the selected card (removes from active booking + marks archived in UI)
        const slotsToArchive = item.slots || [item];
        for (const sl of slotsToArchive) {
          await api.delete(`/showtimes/${sl.id}`).catch(() => null);
        }
        setAllShowtimes((prev) =>
          prev.map((st) =>
            slotsToArchive.some((s) => String(s.id) === String(st.id))
              ? { ...st, status: 'ARCHIVED' }
              : st
          )
        );
        showToast('success', 'Showtime has been successfully Archived!');
      }
      setConfirmModal(null);
    } catch (err) {
      showToast('error', err.response?.data?.error || `Failed to ${confirmModal.mode} ${entity}`);
    } finally {
      setProcessingConfirm(false);
    }
  };

  // Helper for Movie status badge matching Figma
  const getMovieBadge = (movie) => {
    const tag = String(movie.section_tag || '').toLowerCase();
    if (tag === 'upcoming') return { label: 'Upcoming', cls: 'upcoming' };
    if (tag === 'expired') return { label: 'Expired', cls: 'expired' };
    return { label: 'Now Showing', cls: 'now-showing' };
  };

  const selectedCityObj = cityMap[String(theaterForm.city_id)];

  return (
    <div>
      {/* Top-Center Green Snackbar Toast (Matches Figma) */}
      {snackbar.text && (
        <div className={`figma-snackbar ${snackbar.type === 'error' ? 'error' : 'success'}`}>
          {snackbar.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{snackbar.text}</span>
        </div>
      )}

      {/* Sub-Navigation Bar */}
      <div className="subnav-tabs">
        <div className="subnav-tabs-inner">
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'movies' ? 'active' : ''}`}
            onClick={() => switchTab('movies')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Film size={15} /> Movie Management ({movies.length})
            </span>
          </button>
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'theaters' ? 'active' : ''}`}
            onClick={() => switchTab('theaters')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Building2 size={15} /> Theatre &amp; Cities ({theaters.length})
            </span>
          </button>
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'showtimes' ? 'active' : ''}`}
            onClick={() => switchTab('showtimes')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <CalendarClock size={15} /> Showtime Scheduling
            </span>
          </button>
        </div>
      </div>

      <div className="container">
        {/* ================================================================= */}
        {/* TAB 1: MOVIE MANAGEMENT                                           */}
        {/* ================================================================= */}
        {activeTab === 'movies' && subView === 'list' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <span className="current">Movie Management</span>
            </div>

            <div className="admin-page-header">
              <h1 className="admin-page-title">Manage Movies</h1>
              <button type="button" className="btn-pink-outline" onClick={openAddMovieForm}>
                + Add New Movie
              </button>
            </div>

            {movies.length === 0 ? (
              <div className="admin-empty-box">
                <Film size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
                <h3>No movies added yet</h3>
                <p style={{ color: '#6b7280', fontSize: '0.86rem', margin: '0.3rem 0 1rem' }}>
                  Click "+ Add New Movie" to publish your first title.
                </p>
                <button type="button" className="btn btn-pink btn-sm" onClick={openAddMovieForm}>
                  + Add New Movie
                </button>
              </div>
            ) : (
              <div className="admin-card-list">
                {movies.map((m) => {
                  const badge = getMovieBadge(m);
                  const showsCount = allShowtimes.filter(
                    (s) => String(s.movie_id) === String(m.id)
                  ).length;

                  return (
                    <div key={m.id} className="admin-row-card">
                      <div className="admin-row-left">
                        <img
                          src={
                            m.poster_url ||
                            `https://placehold.co/120x160/111827/e93578?text=${encodeURIComponent(
                              m.title
                            )}`
                          }
                          alt={m.title}
                          className="admin-movie-thumb"
                        />

                        <div>
                          <div className="admin-pill-row">
                            <span className={`status-pill ${badge.cls}`}>{badge.label}</span>
                            <span className="meta-count-pill">Shows Added : {showsCount}</span>
                          </div>

                          <div className="admin-row-title">{m.title}</div>

                          <div className="admin-chip-row">
                            {(m.languages || []).map((lang) => (
                              <span key={lang} className="tiny-tag-chip">
                                {lang}
                              </span>
                            ))}
                          </div>

                          <div className="admin-row-sub">
                            {(m.genres || []).join(', ')} • {m.certificate} • {m.duration_mins}m
                          </div>
                        </div>
                      </div>

                      <div
                        className="admin-kebab-wrap"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(openMenuId === `m-${m.id}` ? null : `m-${m.id}`);
                        }}
                      >
                        <button type="button" className="kebab-btn" aria-label="Actions">
                          <MoreVertical size={18} />
                        </button>

                        {openMenuId === `m-${m.id}` && (
                          <div className="admin-popover-menu">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                openEditMovieForm(m);
                              }}
                            >
                              <Pencil size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              className="danger"
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmModal({ mode: 'delete', entity: 'movie', item: m });
                              }}
                            >
                              <Trash2 size={14} /> Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ADD / EDIT MOVIE FORM (Matches Figma Basic Info Screen) */}
        {activeTab === 'movies' && subView === 'form' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <button
                type="button"
                className="breadcrumb-link-btn"
                onClick={() => setSubView('list')}
              >
                Movie Management
              </button>
              <span>/</span>
              <span className="current">{editingMovieId ? 'Edit Movie' : 'Add New Movie'}</span>
            </div>

            <form onSubmit={handleSaveMovie} className="figma-form-container">
              <h2 className="figma-form-heading">Basic Info</h2>

              <div className="floating-field">
                <label>Movie Title</label>
                <input
                  type="text"
                  required
                  placeholder="Harry Potter Season 3"
                  value={movieForm.title}
                  onChange={(e) => setMovieForm({ ...movieForm, title: e.target.value })}
                />
              </div>

              <div className="floating-field">
                <label>Movie Description</label>
                <textarea
                  rows={4}
                  required
                  placeholder="Enter movie storyline..."
                  value={movieForm.description}
                  onChange={(e) => setMovieForm({ ...movieForm, description: e.target.value })}
                />
              </div>

              <div className="figma-form-grid-2">
                <div className="floating-field">
                  <label>Genre</label>
                  <select
                    value=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val && !movieForm.genres.includes(val)) {
                        setMovieForm({ ...movieForm, genres: [...movieForm.genres, val] });
                      }
                    }}
                  >
                    <option value="">Add Genre...</option>
                    {GENRE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <div className="removable-chips-wrap">
                    {movieForm.genres.map((g) => (
                      <span key={g} className="removable-chip">
                        {g}
                        <button
                          type="button"
                          onClick={() =>
                            setMovieForm({
                              ...movieForm,
                              genres: movieForm.genres.filter((x) => x !== g),
                            })
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="floating-field">
                  <label>Language(s)</label>
                  <select
                    value=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val && !movieForm.languages.includes(val)) {
                        setMovieForm({ ...movieForm, languages: [...movieForm.languages, val] });
                      }
                    }}
                  >
                    <option value="">Add Language...</option>
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <div className="removable-chips-wrap">
                    {movieForm.languages.map((lang) => (
                      <span key={lang} className="removable-chip">
                        {lang}
                        <button
                          type="button"
                          onClick={() =>
                            setMovieForm({
                              ...movieForm,
                              languages: movieForm.languages.filter((x) => x !== lang),
                            })
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="figma-form-grid-2">
                <div className="floating-field">
                  <label>Release Date</label>
                  <input
                    type="date"
                    required
                    value={movieForm.release_date}
                    onChange={(e) => setMovieForm({ ...movieForm, release_date: e.target.value })}
                  />
                </div>

                <div className="floating-field">
                  <label>Duration (mins)</label>
                  <input
                    type="number"
                    min={30}
                    required
                    value={movieForm.duration_mins}
                    onChange={(e) => setMovieForm({ ...movieForm, duration_mins: e.target.value })}
                  />
                </div>
              </div>

              <div className="figma-form-grid-2">
                <div className="floating-field">
                  <label>Status</label>
                  <select
                    value={movieForm.section_tag}
                    onChange={(e) => setMovieForm({ ...movieForm, section_tag: e.target.value })}
                  >
                    <option value="now_showing">Now Showing</option>
                    <option value="upcoming">Upcoming</option>
                    <option value="latest">Latest</option>
                    <option value="trending">Trending</option>
                  </select>
                </div>

                <div className="floating-field">
                  <label>Certificate &amp; Formats</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <select
                      style={{ width: '90px' }}
                      value={movieForm.certificate}
                      onChange={(e) => setMovieForm({ ...movieForm, certificate: e.target.value })}
                    >
                      <option value="U">U</option>
                      <option value="UA">UA</option>
                      <option value="A">A</option>
                    </select>
                    <input
                      type="text"
                      placeholder="2D, IMAX"
                      value={movieForm.formats}
                      onChange={(e) => setMovieForm({ ...movieForm, formats: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Poster URL + Live Preview Box */}
              <div style={{ marginTop: '0.5rem' }}>
                <label className="upload-section-label">Upload Poster (Image URL)</label>
                <div className="floating-field" style={{ marginBottom: '0.75rem' }}>
                  <label>Poster URL</label>
                  <input
                    type="url"
                    placeholder="https://image.tmdb.org/t/p/w500/..."
                    value={movieForm.poster_url}
                    onChange={(e) => setMovieForm({ ...movieForm, poster_url: e.target.value })}
                  />
                </div>

                {movieForm.poster_url ? (
                  <div className="url-preview-box">
                    <img src={movieForm.poster_url} alt="Poster preview" />
                    <button
                      type="button"
                      className="preview-clear-x"
                      onClick={() => setMovieForm({ ...movieForm, poster_url: '' })}
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <div className="dashed-upload-placeholder">
                    <ImageIcon size={24} color="#9ca3af" />
                    <span>Paste image URL above to preview poster</span>
                  </div>
                )}
              </div>

              <div className="figma-form-actions">
                <button type="submit" className="btn btn-pink" disabled={loading}>
                  {loading ? 'Saving...' : editingMovieId ? 'Update' : 'Add'}
                </button>
                <button
                  type="button"
                  className="btn-pink-outline"
                  onClick={() => setSubView('list')}
                >
                  Cancel
                </button>
              </div>
            </form>
          </>
        )}

        {/* ================================================================= */}
        {/* TAB 2: THEATRE & CITY MANAGEMENT                                  */}
        {/* ================================================================= */}
        {activeTab === 'theaters' && subView === 'list' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <span className="current">Theatre Management</span>
            </div>

            <div className="admin-page-header">
              <h1 className="admin-page-title">Manage Theatres</h1>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowCityModal(true)}
                >
                  + Add City ({cities.length})
                </button>
                <button type="button" className="btn-pink-outline" onClick={openAddTheaterForm}>
                  + Add New Theatre
                </button>
              </div>
            </div>

            {/* Active Cities Strip (Keeps City management visible and accessible) */}
            {cities.length > 0 && (
              <div className="cities-strip-bar">
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#6b7280' }}>
                  Active Cities:
                </span>
                {cities.map((c) => (
                  <span key={c.id} className="city-badge-chip">
                    {c.icon_url && (
                      <img
                        src={c.icon_url}
                        alt=""
                        style={{ width: '14px', height: '14px', objectFit: 'contain' }}
                      />
                    )}
                    {c.name}
                    {c.state ? `, ${c.state}` : ''}
                  </span>
                ))}
              </div>
            )}

            {theaters.length === 0 ? (
              <div className="admin-empty-box">
                <Building2 size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
                <h3>No theatres added yet</h3>
                <p style={{ color: '#6b7280', fontSize: '0.86rem', margin: '0.3rem 0 1rem' }}>
                  Add a city first if needed, then click "+ Add New Theatre".
                </p>
                <button type="button" className="btn btn-pink btn-sm" onClick={openAddTheaterForm}>
                  + Add New Theatre
                </button>
              </div>
            ) : (
              <div className="admin-card-list">
                {theaters.map((t) => {
                  const city = cityMap[String(t.city_id)];
                  const theaterShows = allShowtimes.filter(
                    (s) =>
                      String(s.theater_id) === String(t.id) ||
                      String(s.theater_name || '').toLowerCase() ===
                        String(t.name || '').toLowerCase()
                  );
                  const uniqueMovieTitles = [
                    ...new Set(theaterShows.map((s) => s.movie_title).filter(Boolean)),
                  ];

                  return (
                    <div key={t.id} className="admin-row-card">
                      <div className="admin-row-left">
                        {t.logo_url ? (
                          <img src={t.logo_url} alt={t.name} className="admin-theatre-circle-img" />
                        ) : (
                          <div className="admin-theatre-circle-fallback">
                            {String(t.name || 'TH').slice(0, 3).toUpperCase()}
                          </div>
                        )}

                        <div>
                          <div className="admin-pill-row">
                            <span className="admin-row-title" style={{ marginBottom: 0 }}>
                              {t.name}
                            </span>
                            <span className="status-pill now-showing">Active</span>
                            <button
                              type="button"
                              className="meta-count-pill clickable"
                              onClick={() => openManageScreens(t)}
                              title="Configure screens & seats"
                            >
                              Configure Screens &amp; Seats
                            </button>
                          </div>

                          <div
                            className="admin-row-sub"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              marginTop: '0.3rem',
                            }}
                          >
                            <MapPin size={13} color="#6b7280" />
                            <span>
                              {t.address}
                              {city ? `, ${city.name}` : ''}
                            </span>
                          </div>

                          <div className="admin-chip-row" style={{ marginTop: '0.4rem' }}>
                            {uniqueMovieTitles.length > 0 ? (
                              uniqueMovieTitles.map((title) => (
                                <span key={title} className="tiny-tag-chip">
                                  {title}
                                </span>
                              ))
                            ) : (
                              <span className="tiny-tag-chip">Ready for showtimes</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div
                        className="admin-kebab-wrap"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(openMenuId === `t-${t.id}` ? null : `t-${t.id}`);
                        }}
                      >
                        <button type="button" className="kebab-btn" aria-label="Actions">
                          <MoreVertical size={18} />
                        </button>

                        {openMenuId === `t-${t.id}` && (
                          <div className="admin-popover-menu">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                openManageScreens(t);
                              }}
                            >
                              <Monitor size={14} /> Screens &amp; Seats
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                openEditTheaterForm(t);
                              }}
                            >
                              <Pencil size={14} /> Edit
                            </button>
                            <button
                              type="button"
                              className="danger"
                              onClick={() => {
                                setOpenMenuId(null);
                                setConfirmModal({ mode: 'delete', entity: 'theater', item: t });
                              }}
                            >
                              <Trash2 size={14} /> Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ADD / EDIT THEATRE FORM (Matches Figma Add New Theatre) */}
        {activeTab === 'theaters' && subView === 'form' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <button
                type="button"
                className="breadcrumb-link-btn"
                onClick={() => setSubView('list')}
              >
                Theatre Management
              </button>
              <span>/</span>
              <span className="current">
                {editingTheaterId ? 'Edit Theatre' : 'Add New Theatre'}
              </span>
            </div>

            <form onSubmit={handleSaveTheater} className="figma-form-container">
              <h2 className="figma-form-heading">Basic Info</h2>

              <div className="floating-field">
                <label>Theatre Name</label>
                <input
                  type="text"
                  required
                  placeholder="Cinepolis"
                  value={theaterForm.name}
                  onChange={(e) => setTheaterForm({ ...theaterForm, name: e.target.value })}
                />
              </div>

              <div className="floating-field">
                <label>Theatre Address</label>
                <input
                  type="text"
                  required
                  placeholder="2nd Floor, Viviana Mall, Thane West, Mumbai"
                  value={theaterForm.address}
                  onChange={(e) => setTheaterForm({ ...theaterForm, address: e.target.value })}
                />
              </div>

              <div className="figma-form-grid-2">
                <div className="floating-field">
                  <label>City</label>
                  <select
                    required
                    value={theaterForm.city_id}
                    onChange={(e) => setTheaterForm({ ...theaterForm, city_id: e.target.value })}
                  >
                    <option value="">Select City</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="floating-field">
                  <label>State</label>
                  <input
                    type="text"
                    readOnly
                    placeholder="Auto-filled from City"
                    value={selectedCityObj?.state || ''}
                  />
                </div>
              </div>

              <div className="figma-form-grid-2">
                <div className="floating-field">
                  <label>Status</label>
                  <select
                    value={theaterForm.status}
                    onChange={(e) => setTheaterForm({ ...theaterForm, status: e.target.value })}
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                <div className="floating-field">
                  <label>Theatre Logo URL</label>
                  <input
                    type="url"
                    placeholder="https://.../theatre-logo.png"
                    value={theaterForm.logo_url}
                    onChange={(e) => setTheaterForm({ ...theaterForm, logo_url: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ marginTop: '0.5rem' }}>
                <label className="upload-section-label">Upload Theatre Icon (URL Preview)</label>
                {theaterForm.logo_url ? (
                  <div className="url-preview-box circle">
                    <img src={theaterForm.logo_url} alt="Theatre icon preview" />
                    <button
                      type="button"
                      className="preview-clear-x"
                      onClick={() => setTheaterForm({ ...theaterForm, logo_url: '' })}
                    >
                      ×
                    </button>
                  </div>
                ) : (
                  <div className="dashed-upload-placeholder">
                    <ImageIcon size={24} color="#9ca3af" />
                    <span>Paste logo URL above to preview icon</span>
                  </div>
                )}
              </div>

              <div className="figma-form-actions">
                <button type="submit" className="btn btn-pink" disabled={loading}>
                  {loading ? 'Saving...' : editingTheaterId ? 'Update' : 'Add'}
                </button>
                <button
                  type="button"
                  className="btn-pink-outline"
                  onClick={() => setSubView('list')}
                >
                  Cancel
                </button>
              </div>
            </form>
          </>
        )}

        {/* CONFIGURE SCREENS & SEATS SUB-VIEW */}
        {activeTab === 'theaters' && subView === 'screens' && selectedTheaterForScreens && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <button
                type="button"
                className="breadcrumb-link-btn"
                onClick={() => setSubView('list')}
              >
                Theatre Management
              </button>
              <span>/</span>
              <span className="current">{selectedTheaterForScreens.name} — Screens</span>
            </div>

            <div className="figma-form-container">
              <h2 className="figma-form-heading">
                Configure Screens &amp; Seats ({selectedTheaterForScreens.name})
              </h2>

              <form onSubmit={handleCreateScreen}>
                <div className="floating-field">
                  <label>Screen / Audi Name</label>
                  <input
                    type="text"
                    required
                    placeholder="Audi 1 (IMAX)"
                    value={screenForm.name}
                    onChange={(e) => setScreenForm({ ...screenForm, name: e.target.value })}
                  />
                </div>

                <div className="figma-form-grid-2">
                  <div className="floating-field">
                    <label>Rows Count (A–Z)</label>
                    <input
                      type="number"
                      min={1}
                      max={26}
                      required
                      value={screenForm.rows_count}
                      onChange={(e) =>
                        setScreenForm({ ...screenForm, rows_count: e.target.value })
                      }
                    />
                  </div>
                  <div className="floating-field">
                    <label>Seats Per Row</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      required
                      value={screenForm.seats_per_row}
                      onChange={(e) =>
                        setScreenForm({ ...screenForm, seats_per_row: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="figma-form-actions" style={{ marginBottom: '1.75rem' }}>
                  <button type="submit" className="btn btn-pink" disabled={loading}>
                    <Monitor size={15} /> Add Screen &amp; Generate Seats
                  </button>
                  <button
                    type="button"
                    className="btn-pink-outline"
                    onClick={() => setSubView('list')}
                  >
                    Back to Theatres
                  </button>
                </div>
              </form>

              <h3 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '0.65rem' }}>
                Existing Screens ({screens.length})
              </h3>
              {screens.length === 0 ? (
                <p style={{ fontSize: '0.84rem', color: '#6b7280' }}>
                  No screens configured for this theatre yet.
                </p>
              ) : (
                <div className="admin-card-list">
                  {screens.map((sc) => (
                    <div key={sc.id} className="admin-row-card" style={{ padding: '0.8rem 1rem' }}>
                      <strong>{sc.name}</strong>
                      <span className="meta-count-pill">
                        Total Seats : {sc.total_seats || sc.rows_count * sc.seats_per_row}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ================================================================= */}
        {/* TAB 3: SHOWTIME SCHEDULING                                        */}
        {/* ================================================================= */}
        {activeTab === 'showtimes' && subView === 'list' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <span className="current">Showtime Scheduling</span>
            </div>

            <div className="admin-page-header">
              <h1 className="admin-page-title">Schedule Showtimes</h1>
              <button
                type="button"
                className="btn-pink-outline"
                onClick={() => openAddShowtimeForm()}
              >
                + Add New Showtime
              </button>
            </div>

            {groupedShowtimeCards.length === 0 ? (
              <div className="admin-empty-box">
                <CalendarClock size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
                <h3>No showtimes scheduled yet</h3>
                <p style={{ color: '#6b7280', fontSize: '0.86rem', margin: '0.3rem 0 1rem' }}>
                  Click "+ Add New Showtime" to assign screening slots to a movie and theatre.
                </p>
                <button
                  type="button"
                  className="btn btn-pink btn-sm"
                  onClick={() => openAddShowtimeForm()}
                >
                  + Add New Showtime
                </button>
              </div>
            ) : (
              <div className="admin-card-list">
                {groupedShowtimeCards.map((card) => (
                  <div
                    key={card.key}
                    className={`admin-row-card ${card.allArchived ? 'archived-faded' : ''}`}
                  >
                    <div className="admin-row-left">
                      <img
                        src={
                          card.movie_poster ||
                          `https://placehold.co/120x160/111827/e93578?text=${encodeURIComponent(
                            card.movie_title
                          )}`
                        }
                        alt={card.movie_title}
                        className="admin-movie-thumb"
                      />

                      <div>
                        <div className="admin-row-title">{card.movie_title}</div>
                        <div className="admin-row-sub" style={{ marginBottom: '0.45rem' }}>
                          {card.theater_name}
                          {card.city_name ? ` | ${card.city_name}` : ''}
                        </div>

                        <div className="admin-chip-row" style={{ marginBottom: '0.35rem' }}>
                          {card.slots.map((sl) => {
                            const timeLabel = new Date(sl.start_time).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            });
                            return (
                              <span key={sl.id} className="tiny-tag-chip">
                                {timeLabel} ({sl.screen_name || sl.format}) • ₹
                                {Number(sl.price).toFixed(0)}
                              </span>
                            );
                          })}
                        </div>

                        <div className="admin-row-sub">
                          {[...new Set(card.slots.map((s) => s.language))].join(', ')}
                        </div>
                      </div>
                    </div>

                    <div
                      className="admin-kebab-wrap"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId(openMenuId === `st-${card.key}` ? null : `st-${card.key}`);
                      }}
                    >
                      <button type="button" className="kebab-btn" aria-label="Actions">
                        <MoreVertical size={18} />
                      </button>

                      {openMenuId === `st-${card.key}` && (
                        <div className="admin-popover-menu">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              openAddShowtimeForm(card.movie_id);
                            }}
                          >
                            <Pencil size={14} /> Update
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              setConfirmModal({ mode: 'archive', entity: 'showtime', item: card });
                            }}
                          >
                            <Archive size={14} /> Archive
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ADD NEW SHOWTIME FORM (Matches Figma Add New Showtime) */}
        {activeTab === 'showtimes' && subView === 'form' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <button
                type="button"
                className="breadcrumb-link-btn"
                onClick={() => setSubView('list')}
              >
                Showtime Scheduling
              </button>
              <span>/</span>
              <span className="current">Add New Showtime</span>
            </div>

            <form onSubmit={handleSaveShowtimes} className="figma-form-container">
              <h2 className="figma-form-heading">Basic Info</h2>

              <div className="floating-field">
                <label>Movie</label>
                <select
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

              <div className="figma-form-grid-2">
                <div className="floating-field">
                  <label>City</label>
                  <select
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
                    <option value="">All Cities</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="floating-field">
                  <label>Theatre</label>
                  <select
                    required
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
                    <option value="">Select Theatre</option>
                    {filteredShowtimeTheaters.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="figma-form-grid-2">
                <div className="floating-field">
                  <label>Date</label>
                  <input
                    type="date"
                    min={getTodayDate()}
                    required
                    value={showtimeForm.date}
                    onChange={(e) => setShowtimeForm({ ...showtimeForm, date: e.target.value })}
                  />
                </div>

                <div className="floating-field">
                  <label>Language</label>
                  <select
                    value={showtimeForm.language}
                    onChange={(e) => setShowtimeForm({ ...showtimeForm, language: e.target.value })}
                  >
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Nested Add Showtime Slot Card (Matches Figma) */}
              <div className="nested-showtime-card">
                <h3 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '0.9rem' }}>
                  Add Showtime
                </h3>

                <div className="figma-form-grid-2">
                  <div className="floating-field">
                    <label>Screen / Audi</label>
                    <select
                      required
                      disabled={!showtimeForm.theater_id}
                      value={showtimeForm.screen_id}
                      onChange={(e) =>
                        setShowtimeForm({ ...showtimeForm, screen_id: e.target.value })
                      }
                    >
                      <option value="">
                        {showtimeForm.theater_id ? 'Select Screen' : 'Select Theatre First'}
                      </option>
                      {screens.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="floating-field">
                    <label>Start Time</label>
                    <input
                      type="time"
                      required
                      value={showtimeForm.slotTime}
                      onChange={(e) =>
                        setShowtimeForm({ ...showtimeForm, slotTime: e.target.value })
                      }
                    />
                  </div>
                </div>

                <div className="figma-form-grid-2">
                  <div className="floating-field" style={{ marginBottom: 0 }}>
                    <label>Format</label>
                    <select
                      value={showtimeForm.format}
                      onChange={(e) => setShowtimeForm({ ...showtimeForm, format: e.target.value })}
                    >
                      <option value="2D">2D</option>
                      <option value="3D">3D</option>
                      <option value="IMAX">IMAX</option>
                      <option value="4DX">4DX</option>
                    </select>
                  </div>

                  <div className="floating-field" style={{ marginBottom: 0 }}>
                    <label>Ticket Price (₹)</label>
                    <input
                      type="number"
                      min={50}
                      required
                      value={showtimeForm.price}
                      onChange={(e) => setShowtimeForm({ ...showtimeForm, price: e.target.value })}
                    />
                  </div>
                </div>

                {showtimeForm.queuedSlots.length > 0 && (
                  <div className="removable-chips-wrap" style={{ marginTop: '0.85rem' }}>
                    {showtimeForm.queuedSlots.map((slot) => (
                      <span key={slot} className="removable-chip">
                        {slot}
                        <button
                          type="button"
                          onClick={() =>
                            setShowtimeForm((prev) => ({
                              ...prev,
                              queuedSlots: prev.queuedSlots.filter((s) => s !== slot),
                            }))
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
                  <button
                    type="button"
                    className="btn-pink-outline btn-sm"
                    onClick={addShowtimeSlotToQueue}
                  >
                    <Plus size={14} /> Add Showtime
                  </button>
                </div>
              </div>

              <div className="figma-form-actions">
                <button type="submit" className="btn btn-pink" disabled={loading}>
                  {loading ? 'Saving...' : 'Add'}
                </button>
                <button
                  type="button"
                  className="btn-pink-outline"
                  onClick={() => setSubView('list')}
                >
                  Cancel
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* =================================================================== */}
      {/* ADD CITY MODAL (Preserves City Management Workflow)                 */}
      {/* =================================================================== */}
      {showCityModal && (
        <div className="modal-backdrop" onClick={() => setShowCityModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="modal-close"
              onClick={() => setShowCityModal(false)}
            >
              <X size={20} />
            </button>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1rem' }}>
              Add New City
            </h3>

            <form onSubmit={handleCreateCity}>
              <div className="floating-field">
                <label>City Name</label>
                <input
                  type="text"
                  required
                  placeholder="Noida"
                  value={cityForm.name}
                  onChange={(e) => setCityForm({ ...cityForm, name: e.target.value })}
                />
              </div>

              <div className="floating-field">
                <label>State</label>
                <input
                  type="text"
                  required
                  placeholder="Uttar Pradesh"
                  value={cityForm.state}
                  onChange={(e) => setCityForm({ ...cityForm, state: e.target.value })}
                />
              </div>

              <div className="floating-field">
                <label>City Icon URL (optional)</label>
                <input
                  type="url"
                  placeholder="https://.../city-icon.png"
                  value={cityForm.icon_url}
                  onChange={(e) => setCityForm({ ...cityForm, icon_url: e.target.value })}
                />
              </div>

              <div className="figma-form-actions" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn-pink-outline"
                  onClick={() => setShowCityModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-pink" disabled={loading}>
                  {loading ? 'Adding...' : 'Add City'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* FIGMA DELETE / ARCHIVE CONFIRMATION MODAL                           */}
      {/* =================================================================== */}
      {confirmModal && (
        <div
          className="modal-backdrop"
          onClick={() => !processingConfirm && setConfirmModal(null)}
        >
          <div
            className="modal-card figma-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="figma-confirm-title">
              {confirmModal.mode === 'archive' ? 'Archive ?' : 'Delete ?'}
            </h3>

            <p className="figma-confirm-body">
              {confirmModal.mode === 'archive' ? (
                <>
                  Are you sure you want to archive this
                  <br />
                  <strong>Showtime?</strong>
                </>
              ) : (
                <>
                  Are you sure you want to delete this
                  <br />
                  <strong>
                    {confirmModal.entity === 'movie'
                      ? `Movie : ${confirmModal.item.title} ?`
                      : `Theatre : ${confirmModal.item.name}?`}
                  </strong>
                </>
              )}
            </p>

            <div className="figma-confirm-actions">
              <button
                type="button"
                className="btn-pink-outline"
                disabled={processingConfirm}
                onClick={() => setConfirmModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-pink"
                disabled={processingConfirm}
                onClick={handleConfirmAction}
              >
                {processingConfirm
                  ? 'Please wait...'
                  : confirmModal.mode === 'archive'
                  ? 'Archive'
                  : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}