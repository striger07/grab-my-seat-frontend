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
  ChevronDown,
  Search,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useCity } from '../context/CityContext';

const normalizeId = (val) => (/^\d+$/.test(String(val)) ? Number(val) : val);

const getTodayDate = () => new Date().toISOString().slice(0, 10);

const LANGUAGE_OPTIONS = ['Hindi', 'English', 'Tamil', 'Telugu', 'Spanish', 'German', 'French'];
const GENRE_OPTIONS = ['Action', 'Drama', 'Thriller', 'Sci-Fi', 'Comedy', 'Romance', 'Adventure'];
const STATUS_OPTIONS = ['Active', 'Inactive'];

const INDIAN_STATES_AND_UTS = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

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

  // Theatre list filters & search inputs (State, City, Theatre Name)
  const [selectedStateFilter, setSelectedStateFilter] = useState('ALL');
  const [selectedCityFilter, setSelectedCityFilter] = useState('ALL');
  const [cityFilterSearch, setCityFilterSearch] = useState('');
  const [theaterFilterSearch, setTheaterFilterSearch] = useState('');

  // Searchable combobox state for Movie Form (Genre & Language)
  const [genreSearchQuery, setGenreSearchQuery] = useState('');
  const [genreDropdownOpen, setGenreDropdownOpen] = useState(false);
  const [languageSearchQuery, setLanguageSearchQuery] = useState('');
  const [languageDropdownOpen, setLanguageDropdownOpen] = useState(false);
  const [movieFormErrors, setMovieFormErrors] = useState({ genres: '', languages: '' });

  // Searchable combobox state for Theatre Form (Theatre Name, City, State & Status)
  const [theaterNameDropdownOpen, setTheaterNameDropdownOpen] = useState(false);
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
  const [stateSearchQuery, setStateSearchQuery] = useState('');
  const [stateDropdownOpen, setStateDropdownOpen] = useState(false);
  const [statusSearchQuery, setStatusSearchQuery] = useState('Active');
  const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);

  // Searchable combobox state for Showtime Form (City & Theatre)
  const [stCitySearchQuery, setStCitySearchQuery] = useState('');
  const [stCityDropdownOpen, setStCityDropdownOpen] = useState(false);
  const [stTheaterSearchQuery, setStTheaterSearchQuery] = useState('');
  const [stTheaterDropdownOpen, setStTheaterDropdownOpen] = useState(false);

  // UI controls
  const [loading, setLoading] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [snackbar, setSnackbar] = useState({ type: '', text: '' });
  const [confirmModal, setConfirmModal] = useState(null);
  // confirmModal shape: { mode: 'delete' | 'archive', entity: 'movie' | 'theater' | 'showtime', item }
  const [processingConfirm, setProcessingConfirm] = useState(false);
  const [duplicateMovieTitle, setDuplicateMovieTitle] = useState('');

  // City inline/modal creator state + Searchable State Dropdown
  const [showCityModal, setShowCityModal] = useState(false);
  const [cityForm, setCityForm] = useState({ name: '', state: '' });
  const [modalStateSearchQuery, setModalStateSearchQuery] = useState('');
  const [modalStateDropdownOpen, setModalStateDropdownOpen] = useState(false);

  // Movie Form State (Add / Edit) — genres & languages start empty
  const [editingMovieId, setEditingMovieId] = useState(null);
  const [movieForm, setMovieForm] = useState({
    title: '',
    description: '',
    certificate: 'UA',
    poster_url: '',
    duration_mins: 150,
    genres: [],
    languages: [],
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

  // Unique normalized states from cities list (for Theatre Filter Bar)
  const uniqueStates = useMemo(() => {
    const seen = new Map();
    cities.forEach((c) => {
      const raw = String(c.state || '').trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, raw);
      }
    });
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [cities]);

  // Searchable Genres & Languages for Add/Edit Movie Form
  const searchedGenres = useMemo(() => {
    const q = genreSearchQuery.trim().toLowerCase();
    return GENRE_OPTIONS.filter(
      (g) => !movieForm.genres.includes(g) && (!q || g.toLowerCase().includes(q))
    );
  }, [genreSearchQuery, movieForm.genres]);

  const searchedLanguages = useMemo(() => {
    const q = languageSearchQuery.trim().toLowerCase();
    return LANGUAGE_OPTIONS.filter(
      (l) => !movieForm.languages.includes(l) && (!q || l.toLowerCase().includes(q))
    );
  }, [languageSearchQuery, movieForm.languages]);

  // Searchable States list for Add City Modal (All 36 Indian States & UTs)
  const searchedModalStates = useMemo(() => {
    const q = modalStateSearchQuery.trim().toLowerCase();
    if (!q) return INDIAN_STATES_AND_UTS;
    return INDIAN_STATES_AND_UTS.filter((st) => st.toLowerCase().includes(q));
  }, [modalStateSearchQuery]);

  // Filtered cities bar based on selected State + City Search Input
  const visibleFilterCities = useMemo(() => {
    const q = cityFilterSearch.trim().toLowerCase();
    return cities.filter((c) => {
      const matchesState =
        selectedStateFilter === 'ALL' ||
        String(c.state || '').trim().toLowerCase() === selectedStateFilter.toLowerCase();
      const matchesSearch =
        !q ||
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.state || '').toLowerCase().includes(q);
      return matchesState && matchesSearch;
    });
  }, [cities, selectedStateFilter, cityFilterSearch]);

  // Filtered theatres based on selected State, City, City Search, and Theatre Search
  const filteredTheaters = useMemo(() => {
    const cityQ = cityFilterSearch.trim().toLowerCase();
    const theaterQ = theaterFilterSearch.trim().toLowerCase();

    return theaters.filter((t) => {
      const matchedCity =
        cityMap[String(t.city_id)] ||
        cities.find(
          (c) =>
            String(c.name || '').trim().toLowerCase() ===
            String(t.city_name || '').trim().toLowerCase()
        );

      const theaterState = String(t.state || matchedCity?.state || '')
        .trim()
        .toLowerCase();
      const theaterCityName = String(t.city_name || matchedCity?.name || '')
        .trim()
        .toLowerCase();
      const theaterCityId = String(t.city_id || matchedCity?.id || '');
      const theaterName = String(t.name || '').trim().toLowerCase();
      const theaterAddress = String(t.address || '').trim().toLowerCase();

      const matchesState =
        selectedStateFilter === 'ALL' ||
        theaterState === selectedStateFilter.toLowerCase();

      const matchesCity =
        selectedCityFilter === 'ALL' || theaterCityId === String(selectedCityFilter);

      const matchesCitySearch =
        !cityQ || theaterCityName.includes(cityQ) || theaterState.includes(cityQ);

      const matchesTheaterSearch =
        !theaterQ || theaterName.includes(theaterQ) || theaterAddress.includes(theaterQ);

      return matchesState && matchesCity && matchesCitySearch && matchesTheaterSearch;
    });
  }, [
    theaters,
    cityMap,
    cities,
    selectedStateFilter,
    selectedCityFilter,
    cityFilterSearch,
    theaterFilterSearch,
  ]);

  // Searchable dropdown filtered options for Add/Edit Theatre form
  const searchedTheaterNames = useMemo(() => {
    const q = String(theaterForm.name || '').trim().toLowerCase();
    const seen = new Set();
    return theaters.filter((t) => {
      const name = String(t.name || '').trim();
      const key = name.toLowerCase();
      if (!name || seen.has(key)) return false;
      seen.add(key);
      return !q || key.includes(q);
    });
  }, [theaters, theaterForm.name]);

  const searchedCities = useMemo(() => {
    const q = citySearchQuery.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.state || '').toLowerCase().includes(q)
    );
  }, [cities, citySearchQuery]);

  const searchedFormStates = useMemo(() => {
    const q = stateSearchQuery.trim().toLowerCase();
    if (!q) return uniqueStates;
    return uniqueStates.filter((st) => st.toLowerCase().includes(q));
  }, [uniqueStates, stateSearchQuery]);

  const searchedStatuses = useMemo(() => {
    const q = statusSearchQuery.trim().toLowerCase();
    if (!q) return STATUS_OPTIONS;
    return STATUS_OPTIONS.filter((s) => s.toLowerCase().includes(q));
  }, [statusSearchQuery]);

  // Searchable dropdown filtered options for Add Showtime form
  const filteredShowtimeTheaters = useMemo(() => {
    if (!showtimeForm.city_id) return theaters;
    return theaters.filter((t) => String(t.city_id) === String(showtimeForm.city_id));
  }, [theaters, showtimeForm.city_id]);

  const searchedShowtimeCities = useMemo(() => {
    const q = stCitySearchQuery.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.state || '').toLowerCase().includes(q)
    );
  }, [cities, stCitySearchQuery]);

  const searchedShowtimeTheaters = useMemo(() => {
    const q = stTheaterSearchQuery.trim().toLowerCase();
    if (!q) return filteredShowtimeTheaters;
    return filteredShowtimeTheaters.filter(
      (t) =>
        String(t.name || '').toLowerCase().includes(q) ||
        String(t.address || '').toLowerCase().includes(q)
    );
  }, [filteredShowtimeTheaters, stTheaterSearchQuery]);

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

  const openCityCreatorModal = () => {
    const defaultState = selectedStateFilter !== 'ALL' ? selectedStateFilter : '';
    setCityForm({ name: '', state: defaultState });
    setModalStateSearchQuery(defaultState);
    setModalStateDropdownOpen(false);
    setShowCityModal(true);
  };

  const openAddMovieForm = () => {
    setEditingMovieId(null);
    setMovieForm({
      title: '',
      description: '',
      certificate: 'UA',
      poster_url: '',
      duration_mins: 150,
      genres: [],
      languages: [],
      formats: '2D, IMAX',
      section_tag: 'now_showing',
      release_date: getTodayDate(),
    });
    setGenreSearchQuery('');
    setLanguageSearchQuery('');
    setGenreDropdownOpen(false);
    setLanguageDropdownOpen(false);
    setMovieFormErrors({ genres: '', languages: '' });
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
      genres: Array.isArray(movie.genres) ? movie.genres : [],
      languages: Array.isArray(movie.languages) ? movie.languages : [],
      formats: Array.isArray(movie.formats) ? movie.formats.join(', ') : '2D',
      section_tag: movie.section_tag || 'now_showing',
      release_date: movie.release_date ? String(movie.release_date).slice(0, 10) : getTodayDate(),
    });
    setGenreSearchQuery('');
    setLanguageSearchQuery('');
    setGenreDropdownOpen(false);
    setLanguageDropdownOpen(false);
    setMovieFormErrors({ genres: '', languages: '' });
    setSubView('form');
  };

  const openAddTheaterForm = () => {
    setEditingTheaterId(null);
    const defaultCity =
      selectedCityFilter !== 'ALL'
        ? cityMap[String(selectedCityFilter)]
        : visibleFilterCities.length === 1
        ? visibleFilterCities[0]
        : null;

    setTheaterForm({
      city_id: defaultCity ? String(defaultCity.id) : '',
      name: '',
      address: '',
      logo_url: '',
      status: 'Active',
    });
    setCitySearchQuery(defaultCity ? defaultCity.name : '');
    setStateSearchQuery(defaultCity?.state || '');
    setStatusSearchQuery('Active');
    setTheaterNameDropdownOpen(false);
    setCityDropdownOpen(false);
    setStateDropdownOpen(false);
    setStatusDropdownOpen(false);
    setSubView('form');
  };

  const openEditTheaterForm = (theater) => {
    setEditingTheaterId(theater.id);
    const matchedCity = cityMap[String(theater.city_id)];
    const initialStatus = theater.status || 'Active';
    setTheaterForm({
      city_id: String(theater.city_id || ''),
      name: theater.name || '',
      address: theater.address || '',
      logo_url: theater.logo_url || '',
      status: initialStatus,
    });
    setCitySearchQuery(matchedCity?.name || '');
    setStateSearchQuery(matchedCity?.state || '');
    setStatusSearchQuery(initialStatus);
    setTheaterNameDropdownOpen(false);
    setCityDropdownOpen(false);
    setStateDropdownOpen(false);
    setStatusDropdownOpen(false);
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
    setStCitySearchQuery('');
    setStTheaterSearchQuery('');
    setStCityDropdownOpen(false);
    setStTheaterDropdownOpen(false);
    setScreens([]);
    setSubView('form');
  };

  // --- CRUD Handlers ---
  const handleSaveMovie = async (e) => {
    e.preventDefault();

    const trimmedTitle = movieForm.title.trim();

    // Check if a movie with the same title already exists
    const duplicateMovie = movies.find(
      (m) =>
        String(m.title || '').trim().toLowerCase() === trimmedTitle.toLowerCase() &&
        (!editingMovieId || String(m.id) !== String(editingMovieId))
    );
    if (duplicateMovie) {
      setDuplicateMovieTitle(duplicateMovie.title || trimmedTitle);
      showToast('error', `This movie "${duplicateMovie.title || trimmedTitle}" already exists!`);
      return;
    }

    const nextErrors = {
      genres: movieForm.genres.length === 0 ? 'Genre is required' : '',
      languages: movieForm.languages.length === 0 ? 'Language is required' : '',
    };
    setMovieFormErrors(nextErrors);

    if (nextErrors.genres || nextErrors.languages) {
      return;
    }

    setLoading(true);
    try {
      const splitCSV = (str) =>
        String(str)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

      const payload = {
        title: trimmedTitle,
        description: movieForm.description.trim(),
        certificate: movieForm.certificate,
        poster_url:
          movieForm.poster_url.trim() ||
          `https://placehold.co/500x750/111827/e93578?text=${encodeURIComponent(
            trimmedTitle
          )}`,
        rating: 0,
        duration_mins: Number(movieForm.duration_mins),
        genres: movieForm.genres,
        languages: movieForm.languages,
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
      if (status === 409) {
        setDuplicateMovieTitle(trimmedTitle);
        showToast('error', `This movie "${trimmedTitle}" already exists!`);
      } else if (editingMovieId && (status === 404 || status === 405)) {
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
    const trimmedName = cityForm.name.trim();
    const matchedValidState = INDIAN_STATES_AND_UTS.find(
      (st) => st.toLowerCase() === String(cityForm.state || '').trim().toLowerCase()
    );

    if (!trimmedName) {
      showToast('error', 'Please enter a city name.');
      return;
    }

    if (!matchedValidState) {
      showToast('error', 'Please select a valid State / Union Territory from the dropdown.');
      return;
    }

    const alreadyExists = cities.some(
      (c) => String(c.name || '').trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (alreadyExists) {
      showToast('error', `City "${trimmedName}" already exists!`);
      return;
    }

    setLoading(true);
    try {
      await api.post('/cities', {
        name: trimmedName,
        state: matchedValidState,
      });
      showToast('success', `City "${trimmedName}" (${matchedValidState}) has been added!`);
      setCityForm({ name: '', state: '' });
      setModalStateSearchQuery('');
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
      showToast('error', 'City not found. Please select a valid city from the list.');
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
    if (!showtimeForm.movie_id || !showtimeForm.theater_id || !showtimeForm.screen_id || !showtimeForm.date) {
      showToast('error', 'Please select a valid movie, theatre, screen, and date.');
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

  const resetAllTheaterFilters = () => {
    setSelectedStateFilter('ALL');
    setSelectedCityFilter('ALL');
    setCityFilterSearch('');
    setTheaterFilterSearch('');
  };

  const selectedCityObj = cityMap[String(theaterForm.city_id)];
  const hasActiveFilter =
    selectedStateFilter !== 'ALL' ||
    selectedCityFilter !== 'ALL' ||
    cityFilterSearch.trim() !== '' ||
    theaterFilterSearch.trim() !== '';

  const emptyResultHeading = useMemo(() => {
    if (cityFilterSearch.trim() && visibleFilterCities.length === 0) {
      return `City "${cityFilterSearch.trim()}" not found`;
    }
    if (theaterFilterSearch.trim()) {
      return `Theatre "${theaterFilterSearch.trim()}" not found`;
    }
    return 'Theatre not found';
  }, [cityFilterSearch, visibleFilterCities.length, theaterFilterSearch]);

  return (
    <div>
      {/* Top-Center Green Snackbar Toast */}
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

        {/* ADD / EDIT MOVIE FORM */}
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
                {/* Searchable Genre Multi-Select Combobox */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>Genre</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      placeholder="Search genre (e.g. Action, Sci-Fi)..."
                      style={{
                        paddingRight: '2.2rem',
                        borderColor: movieFormErrors.genres ? '#dc2626' : undefined,
                      }}
                      value={genreSearchQuery}
                      onFocus={() => setGenreDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setGenreDropdownOpen(false), 150)}
                      onChange={(e) => {
                        setGenreSearchQuery(e.target.value);
                        setGenreDropdownOpen(true);
                      }}
                    />
                    <ChevronDown
                      size={16}
                      color="#6b7280"
                      style={{
                        position: 'absolute',
                        right: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  {genreDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: '4px',
                        maxHeight: '190px',
                        overflowY: 'auto',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {searchedGenres.length === 0 ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#dc2626',
                            fontWeight: 600,
                          }}
                        >
                          {genreSearchQuery.trim()
                            ? 'Genre not found'
                            : 'All genres selected'}
                        </div>
                      ) : (
                        searchedGenres.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onMouseDown={() => {
                              setMovieForm((prev) => ({
                                ...prev,
                                genres: [...prev.genres, g],
                              }));
                              setMovieFormErrors((prev) => ({ ...prev, genres: '' }));
                              setGenreSearchQuery('');
                              setGenreDropdownOpen(false);
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.6rem 0.85rem',
                              border: 'none',
                              borderBottom: '1px solid #f3f4f6',
                              backgroundColor: '#fff',
                              color: '#111827',
                              fontWeight: 500,
                              fontSize: '0.84rem',
                              cursor: 'pointer',
                            }}
                          >
                            {g}
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {movieForm.genres.length > 0 && (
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
                  )}

                  {movieFormErrors.genres && (
                    <div
                      style={{
                        color: '#dc2626',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        marginTop: '0.35rem',
                      }}
                    >
                      {movieFormErrors.genres}
                    </div>
                  )}
                </div>

                {/* Searchable Language(s) Multi-Select Combobox */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>Language(s)</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      placeholder="Search language (e.g. Hindi, Tamil)..."
                      style={{
                        paddingRight: '2.2rem',
                        borderColor: movieFormErrors.languages ? '#dc2626' : undefined,
                      }}
                      value={languageSearchQuery}
                      onFocus={() => setLanguageDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setLanguageDropdownOpen(false), 150)}
                      onChange={(e) => {
                        setLanguageSearchQuery(e.target.value);
                        setLanguageDropdownOpen(true);
                      }}
                    />
                    <ChevronDown
                      size={16}
                      color="#6b7280"
                      style={{
                        position: 'absolute',
                        right: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  {languageDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: '4px',
                        maxHeight: '190px',
                        overflowY: 'auto',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {searchedLanguages.length === 0 ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#dc2626',
                            fontWeight: 600,
                          }}
                        >
                          {languageSearchQuery.trim()
                            ? 'Language not found'
                            : 'All languages selected'}
                        </div>
                      ) : (
                        searchedLanguages.map((lang) => (
                          <button
                            key={lang}
                            type="button"
                            onMouseDown={() => {
                              setMovieForm((prev) => ({
                                ...prev,
                                languages: [...prev.languages, lang],
                              }));
                              setMovieFormErrors((prev) => ({ ...prev, languages: '' }));
                              setLanguageSearchQuery('');
                              setLanguageDropdownOpen(false);
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.6rem 0.85rem',
                              border: 'none',
                              borderBottom: '1px solid #f3f4f6',
                              backgroundColor: '#fff',
                              color: '#111827',
                              fontWeight: 500,
                              fontSize: '0.84rem',
                              cursor: 'pointer',
                            }}
                          >
                            {lang}
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  {movieForm.languages.length > 0 && (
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
                  )}

                  {movieFormErrors.languages && (
                    <div
                      style={{
                        color: '#dc2626',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        marginTop: '0.35rem',
                      }}
                    >
                      {movieFormErrors.languages}
                    </div>
                  )}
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
                  onClick={openCityCreatorModal}
                >
                  + Add City ({cities.length})
                </button>
                <button type="button" className="btn-pink-outline" onClick={openAddTheaterForm}>
                  + Add New Theatre
                </button>
              </div>
            </div>

            {/* Live Search Inputs + State & City Filter Bar */}
            {cities.length > 0 && (
              <div
                className="cities-strip-bar"
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.75rem' }}
              >
                {/* Row 1: Search City & Search Theatre Inputs */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: '0.65rem',
                    width: '100%',
                  }}
                >
                  {/* Search City Input */}
                  <div style={{ position: 'relative' }}>
                    <Search
                      size={15}
                      color="#9ca3af"
                      style={{
                        position: 'absolute',
                        left: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      type="text"
                      className="input"
                      placeholder="Search city (e.g. Delhi, Mumbai)..."
                      value={cityFilterSearch}
                      onChange={(e) => {
                        setCityFilterSearch(e.target.value);
                        if (selectedCityFilter !== 'ALL') {
                          setSelectedCityFilter('ALL');
                        }
                      }}
                      style={{
                        paddingLeft: '2.1rem',
                        paddingRight: cityFilterSearch ? '2rem' : '0.75rem',
                        fontSize: '0.84rem',
                      }}
                    />
                    {cityFilterSearch && (
                      <button
                        type="button"
                        onClick={() => setCityFilterSearch('')}
                        aria-label="Clear city search"
                        style={{
                          position: 'absolute',
                          right: '0.65rem',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: '#6b7280',
                          cursor: 'pointer',
                          fontSize: '1rem',
                          lineHeight: 1,
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>

                  {/* Search Theatre Input */}
                  <div style={{ position: 'relative' }}>
                    <Search
                      size={15}
                      color="#9ca3af"
                      style={{
                        position: 'absolute',
                        left: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                    <input
                      type="text"
                      className="input"
                      placeholder="Search theatre (e.g. PVR, INOX, Cinepolis)..."
                      value={theaterFilterSearch}
                      onChange={(e) => setTheaterFilterSearch(e.target.value)}
                      style={{
                        paddingLeft: '2.1rem',
                        paddingRight: theaterFilterSearch ? '2rem' : '0.75rem',
                        fontSize: '0.84rem',
                      }}
                    />
                    {theaterFilterSearch && (
                      <button
                        type="button"
                        onClick={() => setTheaterFilterSearch('')}
                        aria-label="Clear theatre search"
                        style={{
                          position: 'absolute',
                          right: '0.65rem',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: '#6b7280',
                          cursor: 'pointer',
                          fontSize: '1rem',
                          lineHeight: 1,
                        }}
                      >
                        ×
                      </button>
                    )}
                  </div>
                </div>

                {/* Row 2: State Filter Pills */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                    width: '100%',
                  }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#6b7280' }}>
                    Filter by State:
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStateFilter('ALL');
                      setSelectedCityFilter('ALL');
                    }}
                    className="city-badge-chip"
                    style={{
                      cursor: 'pointer',
                      borderColor: selectedStateFilter === 'ALL' ? '#e93578' : '#e5e7eb',
                      backgroundColor: selectedStateFilter === 'ALL' ? '#e93578' : '#fff',
                      color: selectedStateFilter === 'ALL' ? '#fff' : '#111827',
                    }}
                  >
                    All States ({theaters.length})
                  </button>

                  {uniqueStates.map((st) => {
                    const isStateActive = selectedStateFilter === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setSelectedStateFilter(isStateActive ? 'ALL' : st);
                          setSelectedCityFilter('ALL');
                        }}
                        className="city-badge-chip"
                        style={{
                          cursor: 'pointer',
                          borderColor: isStateActive ? '#e93578' : '#e5e7eb',
                          backgroundColor: isStateActive ? '#e93578' : '#fff',
                          color: isStateActive ? '#fff' : '#111827',
                        }}
                      >
                        {st}
                      </button>
                    );
                  })}

                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={resetAllTheaterFilters}
                      style={{
                        marginLeft: 'auto',
                        background: 'none',
                        border: 'none',
                        color: '#e93578',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                    >
                      Clear All Filters
                    </button>
                  )}
                </div>

                {/* Row 3: Clickable Active Cities Pills */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#6b7280' }}>
                    Active Cities:
                  </span>

                  {visibleFilterCities.length === 0 ? (
                    <span style={{ fontSize: '0.8rem', color: '#dc2626', fontWeight: 600 }}>
                      City not found
                    </span>
                  ) : (
                    visibleFilterCities.map((c) => {
                      const isCityActive = String(selectedCityFilter) === String(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            setSelectedCityFilter(isCityActive ? 'ALL' : String(c.id))
                          }
                          className="city-badge-chip"
                          style={{
                            cursor: 'pointer',
                            borderColor: isCityActive ? '#e93578' : '#e5e7eb',
                            backgroundColor: isCityActive ? '#fdf2f8' : '#fff',
                            color: isCityActive ? '#e93578' : '#111827',
                            fontWeight: isCityActive ? 700 : 500,
                          }}
                        >
                          <Building2 size={13} color="#e93578" />
                          {c.name}
                          {c.state ? `, ${c.state}` : ''}
                        </button>
                      );
                    })
                  )}
                </div>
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
            ) : filteredTheaters.length === 0 ? (
              <div className="admin-empty-box">
                <Building2 size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
                <h3>{emptyResultHeading}</h3>
                <p style={{ color: '#6b7280', fontSize: '0.86rem', margin: '0.3rem 0 1rem' }}>
                  Try searching another city or theatre name, or clear your current filters.
                </p>
                <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={resetAllTheaterFilters}
                  >
                    Show All Theatres
                  </button>
                  <button type="button" className="btn btn-pink btn-sm" onClick={openAddTheaterForm}>
                    + Add New Theatre
                  </button>
                </div>
              </div>
            ) : (
              <div className="admin-card-list">
                {filteredTheaters.map((t) => {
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
                              {city?.state ? ` (${city.state})` : ''}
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

        {/* ADD / EDIT THEATRE FORM (With Searchable Theatre Name, City, State & Status Comboboxes) */}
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

              {/* Searchable Theatre Name Combobox */}
              <div className="floating-field" style={{ position: 'relative' }}>
                <label>Theatre Name</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    required
                    placeholder="Search or enter theatre (e.g. PVR, INOX, Cinepolis)..."
                    style={{ paddingRight: '2.2rem' }}
                    value={theaterForm.name}
                    onFocus={() => setTheaterNameDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setTheaterNameDropdownOpen(false), 150)}
                    onChange={(e) => {
                      setTheaterForm({ ...theaterForm, name: e.target.value });
                      setTheaterNameDropdownOpen(true);
                    }}
                  />
                  <ChevronDown
                    size={16}
                    color="#6b7280"
                    style={{
                      position: 'absolute',
                      right: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      pointerEvents: 'none',
                    }}
                  />
                </div>

                {theaterNameDropdownOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 30,
                      marginTop: '4px',
                      maxHeight: '200px',
                      overflowY: 'auto',
                      backgroundColor: '#fff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                    }}
                  >
                    {searchedTheaterNames.length === 0 ? (
                      <div
                        style={{
                          padding: '0.65rem 0.85rem',
                          fontSize: '0.82rem',
                          color: '#dc2626',
                          fontWeight: 600,
                        }}
                      >
                        Theatre not found
                        {theaterForm.name.trim()
                          ? ` — will add "${theaterForm.name.trim()}" as new`
                          : ''}
                      </div>
                    ) : (
                      searchedTheaterNames.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onMouseDown={() => {
                            setTheaterForm((prev) => ({ ...prev, name: t.name }));
                            setTheaterNameDropdownOpen(false);
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.6rem 0.85rem',
                            border: 'none',
                            borderBottom: '1px solid #f3f4f6',
                            backgroundColor: '#fff',
                            color: '#111827',
                            fontWeight: 500,
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span>{t.name}</span>
                          {cityMap[String(t.city_id)]?.name && (
                            <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                              {cityMap[String(t.city_id)].name}
                            </span>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                )}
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
                {/* Searchable City Dropdown */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>City</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      required
                      placeholder="Search city (e.g. Delhi, Mumbai)..."
                      style={{ paddingRight: '2.2rem' }}
                      value={citySearchQuery}
                      onFocus={() => setCityDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setCityDropdownOpen(false), 150)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCitySearchQuery(val);
                        setCityDropdownOpen(true);

                        const exactMatch = cities.find(
                          (c) => String(c.name || '').trim().toLowerCase() === val.trim().toLowerCase()
                        );
                        setTheaterForm((prev) => ({
                          ...prev,
                          city_id: exactMatch ? String(exactMatch.id) : '',
                        }));
                        if (exactMatch) {
                          setStateSearchQuery(exactMatch.state || '');
                        }
                      }}
                    />
                    <ChevronDown
                      size={16}
                      color="#6b7280"
                      style={{
                        position: 'absolute',
                        right: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  {cityDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: '4px',
                        maxHeight: '210px',
                        overflowY: 'auto',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {searchedCities.length === 0 ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#dc2626',
                            fontWeight: 600,
                          }}
                        >
                          City not found
                        </div>
                      ) : (
                        searchedCities.map((c) => {
                          const isSelected = String(theaterForm.city_id) === String(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={() => {
                                setTheaterForm((prev) => ({ ...prev, city_id: String(c.id) }));
                                setCitySearchQuery(c.name);
                                setStateSearchQuery(c.state || '');
                                setCityDropdownOpen(false);
                              }}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.6rem 0.85rem',
                                border: 'none',
                                borderBottom: '1px solid #f3f4f6',
                                backgroundColor: isSelected ? '#fdf2f8' : '#fff',
                                color: isSelected ? '#e93578' : '#111827',
                                fontWeight: isSelected ? 700 : 500,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                              }}
                            >
                              <span>{c.name}</span>
                              {c.state && (
                                <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                  {c.state}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Searchable State + Auto-filled from City */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>State</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      placeholder="Search state or auto-filled from City..."
                      style={{ paddingRight: '2.2rem' }}
                      value={selectedCityObj?.state || stateSearchQuery}
                      onFocus={() => setStateDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setStateDropdownOpen(false), 150)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStateSearchQuery(val);
                        setStateDropdownOpen(true);
                        if (
                          selectedCityObj &&
                          String(selectedCityObj.state || '').toLowerCase() !==
                            val.trim().toLowerCase()
                        ) {
                          setTheaterForm((prev) => ({ ...prev, city_id: '' }));
                        }
                      }}
                    />
                    <ChevronDown
                      size={16}
                      color="#6b7280"
                      style={{
                        position: 'absolute',
                        right: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  {stateDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: '4px',
                        maxHeight: '210px',
                        overflowY: 'auto',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {searchedFormStates.length === 0 ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#dc2626',
                            fontWeight: 600,
                          }}
                        >
                          State not found
                        </div>
                      ) : (
                        searchedFormStates.map((st) => (
                          <button
                            key={st}
                            type="button"
                            onMouseDown={() => {
                              setStateSearchQuery(st);
                              setCitySearchQuery(st);
                              setCityDropdownOpen(true);
                              setStateDropdownOpen(false);
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.6rem 0.85rem',
                              border: 'none',
                              borderBottom: '1px solid #f3f4f6',
                              backgroundColor: '#fff',
                              color: '#111827',
                              fontWeight: 500,
                              fontSize: '0.84rem',
                              cursor: 'pointer',
                            }}
                          >
                            {st}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="figma-form-grid-2">
                {/* Searchable Status Dropdown */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>Status</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      required
                      placeholder="Search status..."
                      style={{ paddingRight: '2.2rem' }}
                      value={statusSearchQuery}
                      onFocus={() => setStatusDropdownOpen(true)}
                      onBlur={() => {
                        setTimeout(() => {
                          setStatusDropdownOpen(false);
                          setStatusSearchQuery(theaterForm.status || 'Active');
                        }, 150);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStatusSearchQuery(val);
                        setStatusDropdownOpen(true);

                        const exactStatus = STATUS_OPTIONS.find(
                          (s) => s.toLowerCase() === val.trim().toLowerCase()
                        );
                        if (exactStatus) {
                          setTheaterForm((prev) => ({ ...prev, status: exactStatus }));
                        }
                      }}
                    />
                    <ChevronDown
                      size={16}
                      color="#6b7280"
                      style={{
                        position: 'absolute',
                        right: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  {statusDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: '4px',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {searchedStatuses.length === 0 ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#dc2626',
                            fontWeight: 600,
                          }}
                        >
                          Status not found
                        </div>
                      ) : (
                        searchedStatuses.map((st) => {
                          const isSelected = theaterForm.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onMouseDown={() => {
                                setTheaterForm((prev) => ({ ...prev, status: st }));
                                setStatusSearchQuery(st);
                                setStatusDropdownOpen(false);
                              }}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.6rem 0.85rem',
                                border: 'none',
                                borderBottom: '1px solid #f3f4f6',
                                backgroundColor: isSelected ? '#fdf2f8' : '#fff',
                                color: isSelected ? '#e93578' : '#111827',
                                fontWeight: isSelected ? 700 : 500,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                              }}
                            >
                              {st}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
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

        {/* ADD NEW SHOWTIME FORM (With Searchable City & Theatre Comboboxes) */}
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
                {/* Searchable City Combobox for Showtime */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>City</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      placeholder="Search city (e.g. Delhi, Mumbai)..."
                      style={{ paddingRight: '2.2rem' }}
                      value={stCitySearchQuery}
                      onFocus={() => setStCityDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setStCityDropdownOpen(false), 150)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStCitySearchQuery(val);
                        setStCityDropdownOpen(true);

                        const exactMatch = cities.find(
                          (c) => String(c.name || '').trim().toLowerCase() === val.trim().toLowerCase()
                        );
                        setShowtimeForm((prev) => ({
                          ...prev,
                          city_id: exactMatch ? String(exactMatch.id) : '',
                          theater_id: '',
                          screen_id: '',
                        }));
                        setStTheaterSearchQuery('');
                        setScreens([]);
                      }}
                    />
                    <ChevronDown
                      size={16}
                      color="#6b7280"
                      style={{
                        position: 'absolute',
                        right: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  {stCityDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: '4px',
                        maxHeight: '210px',
                        overflowY: 'auto',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {searchedShowtimeCities.length === 0 ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#dc2626',
                            fontWeight: 600,
                          }}
                        >
                          City not found
                        </div>
                      ) : (
                        searchedShowtimeCities.map((c) => {
                          const isSelected = String(showtimeForm.city_id) === String(c.id);
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={() => {
                                setShowtimeForm((prev) => ({
                                  ...prev,
                                  city_id: String(c.id),
                                  theater_id: '',
                                  screen_id: '',
                                }));
                                setStCitySearchQuery(c.name);
                                setStTheaterSearchQuery('');
                                setScreens([]);
                                setStCityDropdownOpen(false);
                              }}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.6rem 0.85rem',
                                border: 'none',
                                borderBottom: '1px solid #f3f4f6',
                                backgroundColor: isSelected ? '#fdf2f8' : '#fff',
                                color: isSelected ? '#e93578' : '#111827',
                                fontWeight: isSelected ? 700 : 500,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                              }}
                            >
                              <span>{c.name}</span>
                              {c.state && (
                                <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                  {c.state}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Searchable Theatre Combobox for Showtime */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>Theatre</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      required
                      placeholder="Search theatre (e.g. PVR, INOX)..."
                      style={{ paddingRight: '2.2rem' }}
                      value={stTheaterSearchQuery}
                      onFocus={() => setStTheaterDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setStTheaterDropdownOpen(false), 150)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStTheaterSearchQuery(val);
                        setStTheaterDropdownOpen(true);

                        const exactTheater = filteredShowtimeTheaters.find(
                          (t) => String(t.name || '').trim().toLowerCase() === val.trim().toLowerCase()
                        );
                        setShowtimeForm((prev) => ({
                          ...prev,
                          theater_id: exactTheater ? String(exactTheater.id) : '',
                          screen_id: '',
                        }));
                        if (!exactTheater) {
                          setScreens([]);
                        }
                      }}
                    />
                    <ChevronDown
                      size={16}
                      color="#6b7280"
                      style={{
                        position: 'absolute',
                        right: '0.75rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                      }}
                    />
                  </div>

                  {stTheaterDropdownOpen && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        zIndex: 30,
                        marginTop: '4px',
                        maxHeight: '210px',
                        overflowY: 'auto',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {searchedShowtimeTheaters.length === 0 ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#dc2626',
                            fontWeight: 600,
                          }}
                        >
                          Theatre not found
                        </div>
                      ) : (
                        searchedShowtimeTheaters.map((t) => {
                          const isSelected = String(showtimeForm.theater_id) === String(t.id);
                          const tCity = cityMap[String(t.city_id)];
                          return (
                            <button
                              key={t.id}
                              type="button"
                              onMouseDown={() => {
                                setShowtimeForm((prev) => ({
                                  ...prev,
                                  theater_id: String(t.id),
                                  screen_id: '',
                                }));
                                setStTheaterSearchQuery(t.name);
                                setStTheaterDropdownOpen(false);
                              }}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.6rem 0.85rem',
                                border: 'none',
                                borderBottom: '1px solid #f3f4f6',
                                backgroundColor: isSelected ? '#fdf2f8' : '#fff',
                                color: isSelected ? '#e93578' : '#111827',
                                fontWeight: isSelected ? 700 : 500,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                              }}
                            >
                              <span>{t.name}</span>
                              {tCity?.name && (
                                <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                  {tCity.name}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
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

              {/* Nested Add Showtime Slot Card */}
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
      {/* ADD CITY MODAL (With Searchable Indian States & UTs Dropdown)       */}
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
              {/* Searchable State / UT Combobox */}
              <div className="floating-field" style={{ position: 'relative' }}>
                <label>State / Union Territory</label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    required
                    placeholder="Search state (e.g. Uttar Pradesh, Delhi)..."
                    style={{ paddingRight: '2.2rem' }}
                    value={modalStateSearchQuery}
                    onFocus={() => setModalStateDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setModalStateDropdownOpen(false), 150)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setModalStateSearchQuery(val);
                      setModalStateDropdownOpen(true);

                      const exactState = INDIAN_STATES_AND_UTS.find(
                        (st) => st.toLowerCase() === val.trim().toLowerCase()
                      );
                      setCityForm((prev) => ({
                        ...prev,
                        state: exactState || '',
                      }));
                    }}
                  />
                  <ChevronDown
                    size={16}
                    color="#6b7280"
                    style={{
                      position: 'absolute',
                      right: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      pointerEvents: 'none',
                    }}
                  />
                </div>

                {modalStateDropdownOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      zIndex: 40,
                      marginTop: '4px',
                      maxHeight: '200px',
                      overflowY: 'auto',
                      backgroundColor: '#fff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.1)',
                    }}
                  >
                    {searchedModalStates.length === 0 ? (
                      <div
                        style={{
                          padding: '0.65rem 0.85rem',
                          fontSize: '0.82rem',
                          color: '#dc2626',
                          fontWeight: 600,
                        }}
                      >
                        State not found
                      </div>
                    ) : (
                      searchedModalStates.map((st) => {
                        const isSelected = cityForm.state === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onMouseDown={() => {
                              setCityForm((prev) => ({ ...prev, state: st }));
                              setModalStateSearchQuery(st);
                              setModalStateDropdownOpen(false);
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.6rem 0.85rem',
                              border: 'none',
                              borderBottom: '1px solid #f3f4f6',
                              backgroundColor: isSelected ? '#fdf2f8' : '#fff',
                              color: isSelected ? '#e93578' : '#111827',
                              fontWeight: isSelected ? 700 : 500,
                              fontSize: '0.84rem',
                              cursor: 'pointer',
                            }}
                          >
                            {st}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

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
      {/* DUPLICATE MOVIE POPUP MODAL                                         */}
      {/* =================================================================== */}
      {duplicateMovieTitle && (
        <div
          className="modal-backdrop"
          onClick={() => setDuplicateMovieTitle('')}
        >
          <div
            className="modal-card figma-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertCircle size={38} color="#e93578" style={{ margin: '0 auto 0.6rem' }} />
            <h3 className="figma-confirm-title">Movie Already Exists</h3>

            <p className="figma-confirm-body">
              This movie <strong>"{duplicateMovieTitle}"</strong> already exists in your catalog.
            </p>

            <div
              className="figma-confirm-actions"
              style={{ display: 'flex', justifyContent: 'center' }}
            >
              <button
                type="button"
                className="btn btn-pink"
                style={{ minWidth: '140px' }}
                onClick={() => setDuplicateMovieTitle('')}
              >
                OK
              </button>
            </div>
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