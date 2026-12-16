import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Film,
  Building2,
  CalendarClock,
  Calendar,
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
  ChevronLeft,
  ChevronRight,
  Search,
  Star,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useCity } from '../context/CityContext';

const normalizeId = (val) => (/^\d+$/.test(String(val)) ? Number(val) : val);

const getLocalDateKey = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getLocalTimeInput = (dateInput) => {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '18:00';
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${mins}`;
};

const formatShowtimeDateHeading = (dateKey) => {
  if (!dateKey) return '';
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const getTodayDate = () => getLocalDateKey(new Date());

const MOVIES_PER_PAGE = 10;
const THEATERS_PER_PAGE = 10;
const SHOWTIMES_PER_PAGE = 10;

const DEFAULT_LANGUAGE_OPTIONS = ['Hindi', 'English', 'Tamil', 'Telugu', 'Spanish', 'German', 'French'];
const DEFAULT_GENRE_OPTIONS = ['Action', 'Drama', 'Thriller', 'Sci-Fi', 'Comedy', 'Romance', 'Adventure'];
const DEFAULT_CERTIFICATE_OPTIONS = ['U', 'UA', 'A'];
const DEFAULT_FORMAT_OPTIONS = ['2D', '3D', 'IMAX', '4DX'];
const STATUS_OPTIONS = ['Active', 'Inactive'];

const CUSTOM_METADATA_STORAGE_KEY = 'gms_custom_movie_metadata_v1';
const POPULAR_CITIES_STORAGE_KEY = 'gms_popular_city_ids_v1';
const FEATURED_MOVIE_STORAGE_KEY = 'gms_featured_movie_id_v1';

const loadStoredFeaturedMovieId = () => {
  try {
    return localStorage.getItem(FEATURED_MOVIE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
};

const saveStoredFeaturedMovieId = (movieId) => {
  try {
    if (movieId) {
      localStorage.setItem(FEATURED_MOVIE_STORAGE_KEY, String(movieId));
    } else {
      localStorage.removeItem(FEATURED_MOVIE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

const loadStoredPopularCityIds = () => {
  try {
    const raw = localStorage.getItem(POPULAR_CITIES_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : null;
  } catch {
    return null;
  }
};

const saveStoredPopularCityIds = (ids) => {
  try {
    localStorage.setItem(POPULAR_CITIES_STORAGE_KEY, JSON.stringify(ids.map(String)));
  } catch {
    // Ignore storage errors
  }
};

const mergeUniqueStrings = (...lists) => {
  const seen = new Map();
  lists.flat().forEach((item) => {
    const cleaned = String(item || '').trim();
    if (!cleaned) return;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, cleaned);
    }
  });
  return Array.from(seen.values());
};

const loadStoredMovieMetadata = () => {
  try {
    const raw = localStorage.getItem(CUSTOM_METADATA_STORAGE_KEY);
    if (!raw) return { genres: [], languages: [], certificates: [], formats: [] };
    const parsed = JSON.parse(raw);
    return {
      genres: Array.isArray(parsed?.genres) ? parsed.genres : [],
      languages: Array.isArray(parsed?.languages) ? parsed.languages : [],
      certificates: Array.isArray(parsed?.certificates) ? parsed.certificates : [],
      formats: Array.isArray(parsed?.formats) ? parsed.formats : [],
    };
  } catch {
    return { genres: [], languages: [], certificates: [], formats: [] };
  }
};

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

const formatTheaterStatusLabel = (rawStatus) =>
  String(rawStatus || 'ACTIVE').trim().toUpperCase() === 'INACTIVE' ? 'Inactive' : 'Active';

const VALID_TABS = ['movies', 'theaters', 'cities', 'showtimes'];
const VALID_VIEWS = ['list', 'form', 'screens'];

export default function AdminDashboard() {
  const { user } = useAuth();
  const { refreshCities } = useCity();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab');
  const rawView = searchParams.get('view');
  const activeTab = VALID_TABS.includes(rawTab) ? rawTab : 'movies';
  const subView = VALID_VIEWS.includes(rawView) ? rawView : 'list';

  // Core catalog data (paginated page slices from backend)
  const [movies, setMovies] = useState([]);
  const [totalMovies, setTotalMovies] = useState(0);
  const [cities, setCities] = useState([]);
  const [theaters, setTheaters] = useState([]);
  const [allTheatersLookup, setAllTheatersLookup] = useState([]);
  const [totalTheaters, setTotalTheaters] = useState(0);
  const [allShowtimes, setAllShowtimes] = useState([]);
  const [screens, setScreens] = useState([]);

  // Persisted custom movie metadata (genres, languages, certificates, formats)
  const [customMovieMeta, setCustomMovieMeta] = useState(loadStoredMovieMetadata);

  const persistCustomMovieMeta = useCallback((updater) => {
    setCustomMovieMeta((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(CUSTOM_METADATA_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  // Movie list search, sort & pagination state (server-side)
  const [movieListSearch, setMovieListSearch] = useState('');
  const [movieSort, setMovieSort] = useState('latest_created');
  const [moviePage, setMoviePage] = useState(1);

  // Theatre list filters, search, sort & pagination state (server-side)
  const [selectedCityFilter, setSelectedCityFilter] = useState('ALL');
  const [cityFilterSearch, setCityFilterSearch] = useState('');
  const [theaterFilterSearch, setTheaterFilterSearch] = useState('');
  const [theaterSort, setTheaterSort] = useState('alpha');
  const [theaterPage, setTheaterPage] = useState(1);

  // Manage Cities tab state
  const [manageCitySearch, setManageCitySearch] = useState('');
  const [manageCityPopularFilter, setManageCityPopularFilter] = useState('ALL');
  const [cityForm, setCityForm] = useState({ name: '', state: '', is_popular: false });
  const [cityStateSearchQuery, setCityStateSearchQuery] = useState('');
  const [cityStateDropdownOpen, setCityStateDropdownOpen] = useState(false);

  // Showtime list search, city filter & pagination state
  const [showtimeMovieSearch, setShowtimeMovieSearch] = useState('');
  const [showtimeTheaterSearch, setShowtimeTheaterSearch] = useState('');
  const [showtimeCitySearch, setShowtimeCitySearch] = useState('');
  const [showtimeCityFilter, setShowtimeCityFilter] = useState('ALL');
  const [showtimeDateFilter, setShowtimeDateFilter] = useState('');
  const [showtimePage, setShowtimePage] = useState(1);

  // Searchable combobox state for Movie Form (Genre, Language, Certificate & Formats)
  const [genreSearchQuery, setGenreSearchQuery] = useState('');
  const [genreDropdownOpen, setGenreDropdownOpen] = useState(false);
  const [languageSearchQuery, setLanguageSearchQuery] = useState('');
  const [languageDropdownOpen, setLanguageDropdownOpen] = useState(false);
  const [certificateSearchQuery, setCertificateSearchQuery] = useState('UA');
  const [certificateDropdownOpen, setCertificateDropdownOpen] = useState(false);
  const [formatSearchQuery, setFormatSearchQuery] = useState('');
  const [formatDropdownOpen, setFormatDropdownOpen] = useState(false);
  const [movieFormErrors, setMovieFormErrors] = useState({
    genres: '',
    languages: '',
    certificate: '',
    formats: '',
  });

  // Searchable combobox state for Theatre Form (City & Status)
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const [cityDropdownOpen, setCityDropdownOpen] = useState(false);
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
  const [processingConfirm, setProcessingConfirm] = useState(false);
  const [duplicateMovieTitle, setDuplicateMovieTitle] = useState('');
  const [duplicateTheaterMsg, setDuplicateTheaterMsg] = useState('');

  // Movie Form State (Add / Edit)
  const [editingMovieId, setEditingMovieId] = useState(null);
  const [movieForm, setMovieForm] = useState({
    title: '',
    description: '',
    certificate: 'UA',
    poster_url: '',
    duration_mins: 150,
    genres: [],
    languages: [],
    formats: ['2D', 'IMAX'],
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
    tiers: [
      { label: 'BASIC', rows_count: 4, seats_per_row: 12 },
      { label: 'PRIME', rows_count: 4, seats_per_row: 12 },
      { label: 'RECLINER', rows_count: 2, seats_per_row: 10 },
    ],
  });

  // Showtime Form State (Add & Single-Slot Carousel Edit on a date)
  const [isEditingShowtimeGroup, setIsEditingShowtimeGroup] = useState(false);
  const [editingShowtimeSlotId, setEditingShowtimeSlotId] = useState(null);
  const [scheduleGroupDate, setScheduleGroupDate] = useState(getTodayDate());
  const [showtimeMovieLanguages, setShowtimeMovieLanguages] = useState([]);
  const timingCarouselRef = useRef(null);
  const [showtimeForm, setShowtimeForm] = useState({
    movie_id: '',
    city_id: '',
    theater_id: '',
    screen_id: '',
    date: getTodayDate(),
    language: 'Hindi',
    format: '2D',
    price: 350,
    tierPrices: {},
    slotTime: '12:00',
    queuedSlots: [],
  });

  const navigateAdminView = useCallback(
    (nextTab, nextView = 'list') => {
      const nextParams = new URLSearchParams();
      nextParams.set('tab', nextTab);
      if (nextView && nextView !== 'list') {
        nextParams.set('view', nextView);
      }
      setSearchParams(nextParams, { replace: false });
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (subView === 'list') {
      setIsEditingShowtimeGroup(false);
      setEditingShowtimeSlotId(null);
      setEditingMovieId(null);
      setEditingTheaterId(null);
    }
  }, [subView]);

  const showToast = (type, text) => {
    setSnackbar({ type, text });
    setTimeout(() => {
      setSnackbar({ type: '', text: '' });
    }, 4000);
  };

  useEffect(() => {
    const closeMenus = () => setOpenMenuId(null);
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  const fetchCities = useCallback(async () => {
    try {
      const citiesRes = await api.get('/cities');
      const rawList = Array.isArray(citiesRes.data?.cities ?? citiesRes.data)
        ? citiesRes.data?.cities ?? citiesRes.data
        : [];
      const storedPopularIds = loadStoredPopularCityIds();
      const hydratedList = rawList.map((c) => ({
        ...c,
        is_popular:
          typeof c.is_popular === 'boolean'
            ? c.is_popular
            : storedPopularIds
            ? storedPopularIds.includes(String(c.id))
            : false,
      }));
      setCities(hydratedList);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to load cities');
    }
  }, []);

  const fetchAllTheatersForLookup = useCallback(async () => {
    try {
      const res = await api.get('/theaters', { params: { sort: 'alpha' } });
      const list = Array.isArray(res.data?.theaters ?? res.data)
        ? res.data?.theaters ?? res.data
        : [];
      setAllTheatersLookup(list);
    } catch {
      // Keep existing lookup list
    }
  }, []);

  const fetchAllShowtimes = useCallback(async (movieSourceList = null) => {
    try {
      let targetMovies = movieSourceList;
      if (!targetMovies) {
        const res = await api.get('/movies', { params: { sort: 'latest_created' } });
        targetMovies = Array.isArray(res.data?.movies ?? res.data)
          ? res.data?.movies ?? res.data
          : [];
      }
      if (targetMovies.length > 0) {
        const stResults = await Promise.all(
          targetMovies.map((m) =>
            api
              .get(`/movies/${m.id}/showtimes`, { params: { include_past: 'true' } })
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
    } catch {
      // Keep existing showtimes if background refresh fails
    }
  }, []);

  const fetchMoviesFromBackend = useCallback(async () => {
    try {
      const params = {
        sort: movieSort,
        page: moviePage,
        limit: MOVIES_PER_PAGE,
      };
      if (movieListSearch.trim()) {
        params.search = movieListSearch.trim();
      }
      const moviesRes = await api.get('/movies', { params });
      const rawMovieList = Array.isArray(moviesRes.data?.movies ?? moviesRes.data)
        ? moviesRes.data?.movies ?? moviesRes.data
        : [];
      const total = Number(moviesRes.data?.total ?? rawMovieList.length);
      const hasBackendFeatured = rawMovieList.some((m) => Boolean(m.is_featured));
      const storedFeaturedId = loadStoredFeaturedMovieId();

      const hydratedMovies = rawMovieList.map((m) => ({
        ...m,
        is_featured: hasBackendFeatured
          ? Boolean(m.is_featured)
          : storedFeaturedId
          ? String(m.id) === String(storedFeaturedId)
          : false,
      }));

      setMovies(hydratedMovies);
      setTotalMovies(total);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to load movies');
    }
  }, [movieSort, moviePage, movieListSearch]);

  const fetchTheatersFromBackend = useCallback(async () => {
    try {
      const params = {
        sort: theaterSort,
        page: theaterPage,
        limit: THEATERS_PER_PAGE,
      };
      if (selectedCityFilter && selectedCityFilter !== 'ALL') {
        params.city_id = selectedCityFilter;
      }
      if (cityFilterSearch.trim()) {
        params.city_search = cityFilterSearch.trim();
      }
      if (theaterFilterSearch.trim()) {
        params.search = theaterFilterSearch.trim();
      }

      const theatersRes = await api.get('/theaters', { params });
      const theaterList = Array.isArray(theatersRes.data?.theaters ?? theatersRes.data)
        ? theatersRes.data?.theaters ?? theatersRes.data
        : [];
      const total = Number(theatersRes.data?.total ?? theaterList.length);

      setTheaters(theaterList);
      setTotalTheaters(total);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to fetch theaters');
    }
  }, [
    theaterSort,
    theaterPage,
    selectedCityFilter,
    cityFilterSearch,
    theaterFilterSearch,
  ]);

  const fetchShowtimeFormOptions = useCallback(async (cityId = '') => {
    try {
      const theaterParams = cityId ? { city_id: cityId, sort: 'alpha' } : { sort: 'alpha' };
      const [moviesRes, theatersRes] = await Promise.all([
        api.get('/movies', { params: { sort: 'alpha' } }),
        api.get('/theaters', { params: theaterParams }),
      ]);
      const movieList = Array.isArray(moviesRes.data?.movies ?? moviesRes.data)
        ? moviesRes.data?.movies ?? moviesRes.data
        : [];
      const theaterList = Array.isArray(theatersRes.data?.theaters ?? theatersRes.data)
        ? theatersRes.data?.theaters ?? theatersRes.data
        : [];
      setMovies(movieList);
      setTheaters(theaterList);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to load form options');
    }
  }, []);

  const fetchCatalog = useCallback(async () => {
    await Promise.all([
      fetchCities(),
      fetchAllTheatersForLookup(),
      fetchMoviesFromBackend(),
      fetchTheatersFromBackend(),
      fetchAllShowtimes(),
    ]);
  }, [
    fetchCities,
    fetchAllTheatersForLookup,
    fetchMoviesFromBackend,
    fetchTheatersFromBackend,
    fetchAllShowtimes,
  ]);

  useEffect(() => {
    if (String(user?.role || '').toLowerCase() === 'admin') {
      fetchCities();
      fetchAllTheatersForLookup();
      fetchAllShowtimes();
    }
  }, [user, fetchCities, fetchAllTheatersForLookup, fetchAllShowtimes]);

  useEffect(() => {
    if (String(user?.role || '').toLowerCase() === 'admin') {
      if (activeTab === 'showtimes' && subView === 'form') return;
      fetchMoviesFromBackend();
    }
  }, [user, activeTab, subView, fetchMoviesFromBackend]);

  useEffect(() => {
    if (String(user?.role || '').toLowerCase() === 'admin') {
      if (activeTab === 'showtimes' && subView === 'form') return;
      fetchTheatersFromBackend();
    }
  }, [user, activeTab, subView, fetchTheatersFromBackend]);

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

  useEffect(() => {
    if (activeTab === 'showtimes' && subView === 'form') {
      fetchShowtimeFormOptions(showtimeForm.city_id || '');
    }
  }, [activeTab, subView, showtimeForm.city_id, fetchShowtimeFormOptions]);

  // Fetch available languages from backend whenever a movie is selected in Showtime form
  useEffect(() => {
    if (activeTab !== 'showtimes' || subView !== 'form' || !showtimeForm.movie_id) {
      setShowtimeMovieLanguages([]);
      return;
    }

    let cancelled = false;
    api
      .get(`/movies/${showtimeForm.movie_id}`)
      .then((res) => {
        if (cancelled) return;
        const movieData = res.data?.movie || res.data || {};
        const langs =
          Array.isArray(movieData.languages) && movieData.languages.length > 0
            ? movieData.languages
            : [];
        setShowtimeMovieLanguages(langs);
        if (langs.length > 0) {
          setShowtimeForm((prev) =>
            langs.includes(prev.language) ? prev : { ...prev, language: langs[0] }
          );
        }
      })
      .catch(() => {
        if (cancelled) return;
        const fallbackMovie = movies.find((m) => String(m.id) === String(showtimeForm.movie_id));
        const langs =
          Array.isArray(fallbackMovie?.languages) && fallbackMovie.languages.length > 0
            ? fallbackMovie.languages
            : [];
        setShowtimeMovieLanguages(langs);
        if (langs.length > 0) {
          setShowtimeForm((prev) =>
            langs.includes(prev.language) ? prev : { ...prev, language: langs[0] }
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, subView, showtimeForm.movie_id, movies]);

  // Smoothly scroll the selected timing card into view inside the carousel
  useEffect(() => {
    if (activeTab !== 'showtimes' || subView !== 'form' || !editingShowtimeSlotId) return;
    const container = timingCarouselRef.current;
    if (!container) return;
    const activeEl = container.querySelector(`[data-slot-id="${editingShowtimeSlotId}"]`);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeTab, subView, editingShowtimeSlotId]);

  const scrollTimingCarousel = (direction) => {
    const container = timingCarouselRef.current;
    if (!container) return;
    container.scrollBy({ left: direction * 280, behavior: 'smooth' });
  };

  // Master lists combining defaults + persisted custom items + values from existing DB movies
  const allGenreOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_GENRE_OPTIONS,
        customMovieMeta.genres,
        movies.flatMap((m) => (Array.isArray(m.genres) ? m.genres : []))
      ),
    [customMovieMeta.genres, movies]
  );

  const allLanguageOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_LANGUAGE_OPTIONS,
        customMovieMeta.languages,
        movies.flatMap((m) => (Array.isArray(m.languages) ? m.languages : []))
      ),
    [customMovieMeta.languages, movies]
  );

  const allCertificateOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_CERTIFICATE_OPTIONS,
        customMovieMeta.certificates,
        movies.map((m) => m.certificate)
      ),
    [customMovieMeta.certificates, movies]
  );

  const allFormatOptions = useMemo(
    () =>
      mergeUniqueStrings(
        DEFAULT_FORMAT_OPTIONS,
        customMovieMeta.formats,
        movies.flatMap((m) => (Array.isArray(m.formats) ? m.formats : []))
      ),
    [customMovieMeta.formats, movies]
  );

  const availableLanguagesForShowtimeForm = useMemo(() => {
    if (showtimeMovieLanguages.length > 0) {
      return showtimeMovieLanguages;
    }
    const matchedMovie = movies.find((m) => String(m.id) === String(showtimeForm.movie_id));
    if (Array.isArray(matchedMovie?.languages) && matchedMovie.languages.length > 0) {
      return matchedMovie.languages;
    }
    return allLanguageOptions;
  }, [showtimeMovieLanguages, movies, showtimeForm.movie_id, allLanguageOptions]);

  const selectedScreenObj = useMemo(
    () => screens.find((sc) => String(sc.id) === String(showtimeForm.screen_id)) || null,
    [screens, showtimeForm.screen_id]
  );

  const selectedScreenTiers = useMemo(() => {
    const raw = selectedScreenObj?.seat_tiers;
    return Array.isArray(raw) && raw.length > 0 ? raw : [];
  }, [selectedScreenObj]);

  // Derived lookups
  const cityMap = useMemo(() => {
    const map = {};
    cities.forEach((c) => {
      map[String(c.id)] = c;
    });
    return map;
  }, [cities]);

  const combinedTheaterList = useMemo(() => {
    const map = {};
    allTheatersLookup.forEach((t) => {
      map[String(t.id)] = t;
    });
    theaters.forEach((t) => {
      map[String(t.id)] = t;
    });
    return Object.values(map);
  }, [allTheatersLookup, theaters]);

  // Reset movie pagination to page 1 whenever search or sort changes
  useEffect(() => {
    setMoviePage(1);
  }, [movieListSearch, movieSort]);

  const totalMoviePages = Math.max(1, Math.ceil(totalMovies / MOVIES_PER_PAGE));
  const movieRangeStart = totalMovies === 0 ? 0 : (moviePage - 1) * MOVIES_PER_PAGE + 1;
  const movieRangeEnd = Math.min(moviePage * MOVIES_PER_PAGE, totalMovies);

  // Searchable Genres, Languages, Certificates & Formats for Add/Edit Movie Form
  const searchedGenres = useMemo(() => {
    const q = genreSearchQuery.trim().toLowerCase();
    return allGenreOptions.filter(
      (g) => !movieForm.genres.includes(g) && (!q || g.toLowerCase().includes(q))
    );
  }, [allGenreOptions, genreSearchQuery, movieForm.genres]);

  const canCreateNewGenre = useMemo(() => {
    const q = genreSearchQuery.trim();
    if (!q) return false;
    return !allGenreOptions.some((g) => g.toLowerCase() === q.toLowerCase());
  }, [genreSearchQuery, allGenreOptions]);

  const searchedLanguages = useMemo(() => {
    const q = languageSearchQuery.trim().toLowerCase();
    return allLanguageOptions.filter(
      (l) => !movieForm.languages.includes(l) && (!q || l.toLowerCase().includes(q))
    );
  }, [allLanguageOptions, languageSearchQuery, movieForm.languages]);

  const canCreateNewLanguage = useMemo(() => {
    const q = languageSearchQuery.trim();
    if (!q) return false;
    return !allLanguageOptions.some((l) => l.toLowerCase() === q.toLowerCase());
  }, [languageSearchQuery, allLanguageOptions]);

  const searchedCertificates = useMemo(() => {
    const q = certificateSearchQuery.trim().toLowerCase();
    const currentCert = String(movieForm.certificate || '').trim().toLowerCase();
    if (!q || (currentCert && q === currentCert)) return allCertificateOptions;
    return allCertificateOptions.filter((cert) => cert.toLowerCase().includes(q));
  }, [allCertificateOptions, certificateSearchQuery, movieForm.certificate]);

  const canCreateNewCertificate = useMemo(() => {
    const q = certificateSearchQuery.trim();
    if (!q) return false;
    return !allCertificateOptions.some((cert) => cert.toLowerCase() === q.toLowerCase());
  }, [certificateSearchQuery, allCertificateOptions]);

  const searchedFormats = useMemo(() => {
    const q = formatSearchQuery.trim().toLowerCase();
    return allFormatOptions.filter(
      (fmt) => !movieForm.formats.includes(fmt) && (!q || fmt.toLowerCase().includes(q))
    );
  }, [allFormatOptions, formatSearchQuery, movieForm.formats]);

  const canCreateNewFormat = useMemo(() => {
    const q = formatSearchQuery.trim();
    if (!q) return false;
    return !allFormatOptions.some((fmt) => fmt.toLowerCase() === q.toLowerCase());
  }, [formatSearchQuery, allFormatOptions]);

  const handleCreateAndSelectGenre = (rawVal) => {
    const cleaned = String(rawVal || '').trim();
    if (!cleaned) return;
    const existing = allGenreOptions.find((g) => g.toLowerCase() === cleaned.toLowerCase());
    const finalLabel = existing || cleaned;

    if (!existing) {
      persistCustomMovieMeta((prev) => ({
        ...prev,
        genres: mergeUniqueStrings(prev.genres, [finalLabel]),
      }));
      showToast('success', `Genre "${finalLabel}" created and saved!`);
    }

    setMovieForm((prev) => ({
      ...prev,
      genres: mergeUniqueStrings(prev.genres, [finalLabel]),
    }));
    setMovieFormErrors((prev) => ({ ...prev, genres: '' }));
    setGenreSearchQuery('');
    setGenreDropdownOpen(false);
  };

  const handleCreateAndSelectLanguage = (rawVal) => {
    const cleaned = String(rawVal || '').trim();
    if (!cleaned) return;
    const existing = allLanguageOptions.find((l) => l.toLowerCase() === cleaned.toLowerCase());
    const finalLabel = existing || cleaned;

    if (!existing) {
      persistCustomMovieMeta((prev) => ({
        ...prev,
        languages: mergeUniqueStrings(prev.languages, [finalLabel]),
      }));
      showToast('success', `Language "${finalLabel}" created and saved!`);
    }

    setMovieForm((prev) => ({
      ...prev,
      languages: mergeUniqueStrings(prev.languages, [finalLabel]),
    }));
    setMovieFormErrors((prev) => ({ ...prev, languages: '' }));
    setLanguageSearchQuery('');
    setLanguageDropdownOpen(false);
  };

  const handleCreateAndSelectCertificate = (rawVal) => {
    const cleaned = String(rawVal || '').trim().toUpperCase();
    if (!cleaned) return;
    const existing = allCertificateOptions.find(
      (cert) => cert.toLowerCase() === cleaned.toLowerCase()
    );
    const finalLabel = existing || cleaned;

    if (!existing) {
      persistCustomMovieMeta((prev) => ({
        ...prev,
        certificates: mergeUniqueStrings(prev.certificates, [finalLabel]),
      }));
      showToast('success', `Certificate "${finalLabel}" created and saved!`);
    }

    setMovieForm((prev) => ({
      ...prev,
      certificate: finalLabel,
    }));
    setMovieFormErrors((prev) => ({ ...prev, certificate: '' }));
    setCertificateSearchQuery(finalLabel);
    setCertificateDropdownOpen(false);
  };

  const handleCreateAndSelectFormat = (rawVal) => {
    const cleaned = String(rawVal || '').trim();
    if (!cleaned) return;
    const existing = allFormatOptions.find((fmt) => fmt.toLowerCase() === cleaned.toLowerCase());
    const finalLabel = existing || cleaned;

    if (!existing) {
      persistCustomMovieMeta((prev) => ({
        ...prev,
        formats: mergeUniqueStrings(prev.formats, [finalLabel]),
      }));
      showToast('success', `Format "${finalLabel}" created and saved!`);
    }

    setMovieForm((prev) => ({
      ...prev,
      formats: mergeUniqueStrings(prev.formats, [finalLabel]),
    }));
    setMovieFormErrors((prev) => ({ ...prev, formats: '' }));
    setFormatSearchQuery('');
    setFormatDropdownOpen(false);
  };

  // Searchable States list for Manage Cities form
  const searchedCityStates = useMemo(() => {
    const q = cityStateSearchQuery.trim().toLowerCase();
    if (!q) return INDIAN_STATES_AND_UTS;
    return INDIAN_STATES_AND_UTS.filter((st) => st.toLowerCase().includes(q));
  }, [cityStateSearchQuery]);

  // Filtered & sorted list for Manage Cities tab
  const popularCitiesCount = useMemo(
    () => cities.filter((c) => Boolean(c.is_popular)).length,
    [cities]
  );

  const filteredManagedCities = useMemo(() => {
    const q = manageCitySearch.trim().toLowerCase();
    return cities
      .filter((c) => {
        if (manageCityPopularFilter === 'POPULAR' && !c.is_popular) return false;
        if (manageCityPopularFilter === 'OTHER' && c.is_popular) return false;
        if (!q) return true;
        return (
          String(c.name || '').toLowerCase().includes(q) ||
          String(c.state || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.is_popular) !== Boolean(b.is_popular)) {
          return a.is_popular ? -1 : 1;
        }
        return String(a.name || '').localeCompare(String(b.name || ''));
      });
  }, [cities, manageCitySearch, manageCityPopularFilter]);

  // Reset theater pagination to page 1 whenever filters or sort change
  useEffect(() => {
    setTheaterPage(1);
  }, [
    selectedCityFilter,
    cityFilterSearch,
    theaterFilterSearch,
    theaterSort,
  ]);

  const totalTheaterPages = Math.max(1, Math.ceil(totalTheaters / THEATERS_PER_PAGE));

  const searchedCities = useMemo(() => {
    const q = citySearchQuery.trim().toLowerCase();
    const selectedCityName = String(cityMap[String(theaterForm.city_id)]?.name || '')
      .trim()
      .toLowerCase();
    if (!q || (selectedCityName && q === selectedCityName)) return cities;
    return cities.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.state || '').toLowerCase().includes(q)
    );
  }, [cities, citySearchQuery, theaterForm.city_id, cityMap]);

  const searchedStatuses = useMemo(() => {
    const q = statusSearchQuery.trim().toLowerCase();
    const currentStatus = String(theaterForm.status || '').trim().toLowerCase();
    if (!q || (currentStatus && q === currentStatus)) return STATUS_OPTIONS;
    return STATUS_OPTIONS.filter((s) => s.toLowerCase().includes(q));
  }, [statusSearchQuery, theaterForm.status]);

  // Searchable dropdown filtered options for Add Showtime form (only Active theatres; city filtered by backend)
  const filteredShowtimeTheaters = useMemo(() => {
    return theaters.filter(
      (t) => String(t.status || 'ACTIVE').trim().toUpperCase() === 'ACTIVE'
    );
  }, [theaters]);

  const searchedShowtimeCities = useMemo(() => {
    const q = stCitySearchQuery.trim().toLowerCase();
    const selectedStCityName = String(cityMap[String(showtimeForm.city_id)]?.name || '')
      .trim()
      .toLowerCase();
    if (!q || (selectedStCityName && q === selectedStCityName)) return cities;
    return cities.filter(
      (c) =>
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.state || '').toLowerCase().includes(q)
    );
  }, [cities, stCitySearchQuery, showtimeForm.city_id, cityMap]);

  const searchedShowtimeTheaters = useMemo(() => {
    const q = stTheaterSearchQuery.trim().toLowerCase();
    const selectedStTheaterName = String(
      filteredShowtimeTheaters.find((t) => String(t.id) === String(showtimeForm.theater_id))?.name || ''
    )
      .trim()
      .toLowerCase();
    if (!q || (selectedStTheaterName && q === selectedStTheaterName)) {
      return filteredShowtimeTheaters;
    }
    return filteredShowtimeTheaters.filter(
      (t) =>
        String(t.name || '').toLowerCase().includes(q) ||
        String(t.address || '').toLowerCase().includes(q)
    );
  }, [filteredShowtimeTheaters, stTheaterSearchQuery, showtimeForm.theater_id]);

  // Group showtimes by movie + theater + date so each date has its own card with resolved City
  const groupedShowtimeCards = useMemo(() => {
    const theaterById = {};
    combinedTheaterList.forEach((t) => {
      theaterById[String(t.id)] = t;
    });

    const groups = {};
    allShowtimes.forEach((st) => {
      const matchedTheater =
        theaterById[String(st.theater_id)] ||
        combinedTheaterList.find(
          (t) =>
            String(t.name || '').trim().toLowerCase() ===
            String(st.theater_name || '').trim().toLowerCase()
        );
      const matchedCity = matchedTheater
        ? cityMap[String(matchedTheater.city_id)]
        : null;
      const resolvedCityId = String(st.city_id || matchedTheater?.city_id || matchedCity?.id || '');
      const resolvedCityName = st.city_name || matchedCity?.name || '';
      const dateKey = getLocalDateKey(st.start_time);

      const key = `${st.movie_id}_${st.theater_id || st.theater_name || st.screen_id}_${dateKey}`;
      if (!groups[key]) {
        groups[key] = {
          key,
          movie_id: st.movie_id,
          movie_title: st.movie_title || 'Untitled Movie',
          movie_poster: st.movie_poster || '',
          theater_id: st.theater_id || matchedTheater?.id || '',
          theater_name: st.theater_name || 'Cinema Hall',
          city_id: resolvedCityId,
          city_name: resolvedCityName,
          dateKey,
          dateLabel: formatShowtimeDateHeading(dateKey),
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

    const movieQ = showtimeMovieSearch.trim().toLowerCase();
    const theaterQ = showtimeTheaterSearch.trim().toLowerCase();
    const cityQ = showtimeCitySearch.trim().toLowerCase();

    return Object.values(groups)
      .map((card) => ({
        ...card,
        slots: [...card.slots].sort(
          (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
        ),
      }))
      .filter((card) => {
        const matchesMovie =
          !movieQ || String(card.movie_title || '').toLowerCase().includes(movieQ);
        const matchesTheater =
          !theaterQ || String(card.theater_name || '').toLowerCase().includes(theaterQ);
        const matchesCitySearch =
          !cityQ || String(card.city_name || '').toLowerCase().includes(cityQ);
        const matchesCityDropdown =
          showtimeCityFilter === 'ALL' || String(card.city_id) === String(showtimeCityFilter);
        const matchesDate =
          !showtimeDateFilter || card.dateKey === showtimeDateFilter;

        return (
          matchesMovie &&
          matchesTheater &&
          matchesCitySearch &&
          matchesCityDropdown &&
          matchesDate
        );
      })
      .sort((a, b) => {
        if (a.dateKey !== b.dateKey) {
          return a.dateKey.localeCompare(b.dateKey);
        }
        return String(a.movie_title || '').localeCompare(String(b.movie_title || ''));
      });
  }, [
    allShowtimes,
    combinedTheaterList,
    cityMap,
    showtimeMovieSearch,
    showtimeTheaterSearch,
    showtimeCitySearch,
    showtimeCityFilter,
    showtimeDateFilter,
  ]);

  // Reset showtime pagination to page 1 whenever filters change
  useEffect(() => {
    setShowtimePage(1);
  }, [
    showtimeMovieSearch,
    showtimeTheaterSearch,
    showtimeCitySearch,
    showtimeCityFilter,
    showtimeDateFilter,
  ]);

  const totalShowtimePages = Math.max(
    1,
    Math.ceil(groupedShowtimeCards.length / SHOWTIMES_PER_PAGE)
  );

  const paginatedShowtimeCards = useMemo(() => {
    const safePage = Math.min(showtimePage, totalShowtimePages);
    const startIdx = (safePage - 1) * SHOWTIMES_PER_PAGE;
    return groupedShowtimeCards.slice(startIdx, startIdx + SHOWTIMES_PER_PAGE);
  }, [groupedShowtimeCards, showtimePage, totalShowtimePages]);

  const showtimeRangeStart =
    groupedShowtimeCards.length === 0 ? 0 : (showtimePage - 1) * SHOWTIMES_PER_PAGE + 1;
  const showtimeRangeEnd = Math.min(
    showtimePage * SHOWTIMES_PER_PAGE,
    groupedShowtimeCards.length
  );

  const BUFFER_MINS = 20;

  // Existing showtimes for the selected movie + theatre + date (used in Update Showtime mode)
  const activeCarouselDateKey = isEditingShowtimeGroup
    ? scheduleGroupDate
    : showtimeForm.date;

  const existingShowtimesForMovieAndDate = useMemo(() => {
    if (!showtimeForm.movie_id || !activeCarouselDateKey) return [];
    return allShowtimes
      .filter((st) => {
        if (String(st.movie_id) !== String(showtimeForm.movie_id)) return false;
        if (String(st.status || 'ACTIVE').toUpperCase() === 'ARCHIVED') return false;
        if (getLocalDateKey(st.start_time) !== activeCarouselDateKey) return false;
        if (
          showtimeForm.theater_id &&
          st.theater_id &&
          String(st.theater_id) !== String(showtimeForm.theater_id)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
  }, [allShowtimes, showtimeForm.movie_id, activeCarouselDateKey, showtimeForm.theater_id]);

  const activeEditingSlotObj = useMemo(
    () =>
      existingShowtimesForMovieAndDate.find(
        (sl) => String(sl.id) === String(editingShowtimeSlotId)
      ) || null,
    [existingShowtimesForMovieAndDate, editingShowtimeSlotId]
  );

  const selectedMovieObjForShowtime = useMemo(
    () => movies.find((m) => String(m.id) === String(showtimeForm.movie_id)) || null,
    [movies, showtimeForm.movie_id]
  );

  const selectedTheaterObjForShowtime = useMemo(
    () =>
      combinedTheaterList.find((t) => String(t.id) === String(showtimeForm.theater_id)) ||
      null,
    [combinedTheaterList, showtimeForm.theater_id]
  );

  const occupiedScreenSlots = useMemo(() => {
    if (!showtimeForm.screen_id || !showtimeForm.date) return [];
    return allShowtimes
      .filter((st) => {
        if (editingShowtimeSlotId && String(st.id) === String(editingShowtimeSlotId)) {
          return false;
        }
        if (String(st.screen_id) !== String(showtimeForm.screen_id)) return false;
        if (String(st.status || 'ACTIVE').toUpperCase() === 'ARCHIVED') return false;
        const stDate = getLocalDateKey(st.start_time);
        return stDate === showtimeForm.date;
      })
      .map((st) => {
        const stMovie = movies.find((m) => String(m.id) === String(st.movie_id));
        const stDuration = Number(stMovie?.duration_mins || 150) + BUFFER_MINS;
        const startMs = new Date(st.start_time).getTime();
        const endMs = st.end_time
          ? new Date(st.end_time).getTime()
          : startMs + stDuration * 60 * 1000;
        return {
          id: st.id,
          movieTitle: st.movie_title || 'Scheduled Movie',
          startLabel: new Date(startMs).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
          endLabel: new Date(endMs).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
      })
      .sort((a, b) => a.startLabel.localeCompare(b.startLabel));
  }, [allShowtimes, movies, showtimeForm.screen_id, showtimeForm.date, editingShowtimeSlotId]);

  const findShowtimeCollision = (
    screenId,
    dateStr,
    timeStr,
    movieId,
    queuedList = [],
    ignoreShowtimeId = null
  ) => {
    const selectedMovie = movies.find((m) => String(m.id) === String(movieId));
    const durationMins = Number(selectedMovie?.duration_mins || 150) + BUFFER_MINS;
    const newStart = new Date(`${dateStr}T${timeStr}:00`).getTime();
    const newEnd = newStart + durationMins * 60 * 1000;

    const existingConflict = allShowtimes.find((st) => {
      if (ignoreShowtimeId && String(st.id) === String(ignoreShowtimeId)) return false;
      if (String(st.screen_id) !== String(screenId)) return false;
      if (String(st.status || 'ACTIVE').toUpperCase() === 'ARCHIVED') return false;

      const stMovie = movies.find((m) => String(m.id) === String(st.movie_id));
      const stDuration = Number(stMovie?.duration_mins || 150) + BUFFER_MINS;
      const stStart = new Date(st.start_time).getTime();
      const stEnd = st.end_time
        ? new Date(st.end_time).getTime()
        : stStart + stDuration * 60 * 1000;

      return newStart < stEnd && newEnd > stStart;
    });

    if (existingConflict) {
      const startFmt = new Date(existingConflict.start_time).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `Screen collision: "${existingConflict.movie_title}" is already scheduled at ${startFmt} on this screen.`;
    }

    const queueConflict = queuedList.find((qSlot) => {
      if (qSlot === timeStr) return false;
      const qStart = new Date(`${dateStr}T${qSlot}:00`).getTime();
      const qEnd = qStart + durationMins * 60 * 1000;
      return newStart < qEnd && newEnd > qStart;
    });

    if (queueConflict) {
      return `Slot ${timeStr} overlaps with queued slot ${queueConflict} (needs ${durationMins} mins incl. 20m buffer).`;
    }

    return null;
  };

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
    setOpenMenuId(null);
    setIsEditingShowtimeGroup(false);
    setEditingShowtimeSlotId(null);
    navigateAdminView(tab, 'list');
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
      formats: ['2D', 'IMAX'],
      section_tag: 'now_showing',
      release_date: getTodayDate(),
    });
    setGenreSearchQuery('');
    setLanguageSearchQuery('');
    setCertificateSearchQuery('UA');
    setFormatSearchQuery('');
    setGenreDropdownOpen(false);
    setLanguageDropdownOpen(false);
    setCertificateDropdownOpen(false);
    setFormatDropdownOpen(false);
    setMovieFormErrors({ genres: '', languages: '', certificate: '', formats: '' });
    navigateAdminView('movies', 'form');
  };

  const openEditMovieForm = (movie) => {
    setEditingMovieId(movie.id);
    const initialCert = String(movie.certificate || 'UA').trim() || 'UA';
    const initialFormats = Array.isArray(movie.formats)
      ? movie.formats
      : typeof movie.formats === 'string'
      ? movie.formats.split(',').map((s) => s.trim()).filter(Boolean)
      : ['2D'];

    setMovieForm({
      title: movie.title || '',
      description: movie.description || '',
      certificate: initialCert,
      poster_url: movie.poster_url || '',
      duration_mins: movie.duration_mins || 150,
      genres: Array.isArray(movie.genres) ? movie.genres : [],
      languages: Array.isArray(movie.languages) ? movie.languages : [],
      formats: initialFormats,
      section_tag: movie.section_tag || 'now_showing',
      release_date: movie.release_date ? String(movie.release_date).slice(0, 10) : getTodayDate(),
    });
    setGenreSearchQuery('');
    setLanguageSearchQuery('');
    setCertificateSearchQuery(initialCert);
    setFormatSearchQuery('');
    setGenreDropdownOpen(false);
    setLanguageDropdownOpen(false);
    setCertificateDropdownOpen(false);
    setFormatDropdownOpen(false);
    setMovieFormErrors({ genres: '', languages: '', certificate: '', formats: '' });
    navigateAdminView('movies', 'form');
  };

  const openAddTheaterForm = () => {
    setEditingTheaterId(null);
    const defaultCity =
      selectedCityFilter !== 'ALL' ? cityMap[String(selectedCityFilter)] : null;

    setTheaterForm({
      city_id: defaultCity ? String(defaultCity.id) : '',
      name: '',
      address: '',
      logo_url: '',
      status: 'Active',
    });
    setCitySearchQuery(defaultCity ? defaultCity.name : '');
    setStatusSearchQuery('Active');
    setCityDropdownOpen(false);
    setStatusDropdownOpen(false);
    navigateAdminView('theaters', 'form');
  };

  const openEditTheaterForm = (theater) => {
    setEditingTheaterId(theater.id);
    const matchedCity = cityMap[String(theater.city_id)];
    const initialStatus = formatTheaterStatusLabel(theater.status);
    setTheaterForm({
      city_id: String(theater.city_id || ''),
      name: theater.name || '',
      address: theater.address || '',
      logo_url: theater.logo_url || '',
      status: initialStatus,
    });
    setCitySearchQuery(matchedCity?.name || '');
    setStatusSearchQuery(initialStatus);
    setCityDropdownOpen(false);
    setStatusDropdownOpen(false);
    navigateAdminView('theaters', 'form');
  };

  const openManageScreens = (theater) => {
    setSelectedTheaterForScreens(theater);
    setScreenForm({
      name: 'Audi 1 (IMAX)',
      tiers: [
        { label: 'BASIC', rows_count: 4, seats_per_row: 12 },
        { label: 'PRIME', rows_count: 4, seats_per_row: 12 },
        { label: 'RECLINER', rows_count: 2, seats_per_row: 10 },
      ],
    });
    loadScreensForTheater(theater.id);
    navigateAdminView('theaters', 'screens');
  };

  const openAddShowtimeForm = (preselectedMovieId = '') => {
    setIsEditingShowtimeGroup(false);
    setEditingShowtimeSlotId(null);
    setScheduleGroupDate(getTodayDate());
    setShowtimeForm({
      movie_id: preselectedMovieId ? String(preselectedMovieId) : '',
      city_id: '',
      theater_id: '',
      screen_id: '',
      date: getTodayDate(),
      language: 'Hindi',
      format: '2D',
      price: 350,
      tierPrices: {},
      slotTime: '12:00',
      queuedSlots: [],
    });
    setStCitySearchQuery('');
    setStTheaterSearchQuery('');
    setStCityDropdownOpen(false);
    setStTheaterDropdownOpen(false);
    setScreens([]);
    navigateAdminView('showtimes', 'form');
  };

  const openEditShowtimeGroup = (card, targetSlot = null) => {
    const activeSlot = targetSlot || card.slots?.[0] || null;
    const matchedTheater =
      combinedTheaterList.find((t) => String(t.id) === String(card.theater_id)) ||
      combinedTheaterList.find(
        (t) =>
          String(t.name || '').trim().toLowerCase() ===
          String(card.theater_name || '').trim().toLowerCase()
      );
    const resolvedCityId = String(card.city_id || matchedTheater?.city_id || '');
    const resolvedCityName =
      card.city_name || cityMap[resolvedCityId]?.name || '';
    const resolvedTheaterId = String(card.theater_id || matchedTheater?.id || '');
    const resolvedTheaterName = card.theater_name || matchedTheater?.name || '';
    const resolvedDate = card.dateKey || getTodayDate();

    const initialTierPrices = {};
    if (activeSlot?.tier_prices && typeof activeSlot.tier_prices === 'object') {
      Object.entries(activeSlot.tier_prices).forEach(([k, v]) => {
        initialTierPrices[k] = Number(v);
      });
    }

    setIsEditingShowtimeGroup(true);
    setEditingShowtimeSlotId(activeSlot ? String(activeSlot.id) : null);
    setScheduleGroupDate(resolvedDate);
    setShowtimeForm({
      movie_id: String(card.movie_id || ''),
      city_id: resolvedCityId,
      theater_id: resolvedTheaterId,
      screen_id: activeSlot ? String(activeSlot.screen_id || '') : '',
      date: resolvedDate,
      language: activeSlot?.language || 'Hindi',
      format: activeSlot?.format || '2D',
      price: activeSlot ? Number(activeSlot.price || 350) : 350,
      tierPrices: initialTierPrices,
      slotTime: activeSlot ? getLocalTimeInput(activeSlot.start_time) : '12:00',
      queuedSlots: [],
    });
    setStCitySearchQuery(resolvedCityName);
    setStTheaterSearchQuery(resolvedTheaterName);
    setStCityDropdownOpen(false);
    setStTheaterDropdownOpen(false);
    if (resolvedTheaterId) {
      loadScreensForTheater(resolvedTheaterId);
    } else {
      setScreens([]);
    }
    navigateAdminView('showtimes', 'form');
  };

  const handleSelectSlotForEditing = (sl) => {
    const nextTierPrices = {};
    if (sl.tier_prices && typeof sl.tier_prices === 'object') {
      Object.entries(sl.tier_prices).forEach(([k, v]) => {
        nextTierPrices[k] = Number(v);
      });
    } else {
      const scObj = screens.find((sc) => String(sc.id) === String(sl.screen_id));
      (scObj?.seat_tiers || []).forEach((lbl) => {
        nextTierPrices[lbl] = Number(sl.price || 250);
      });
    }

    setEditingShowtimeSlotId(String(sl.id));
    setShowtimeForm((prevForm) => ({
      ...prevForm,
      screen_id: String(sl.screen_id || prevForm.screen_id),
      date: getLocalDateKey(sl.start_time),
      language: sl.language || prevForm.language,
      format: sl.format || prevForm.format,
      price: Number(sl.price || prevForm.price),
      tierPrices: nextTierPrices,
      slotTime: getLocalTimeInput(sl.start_time),
      queuedSlots: [],
    }));
  };

  const handleDeleteSingleShowtimeSlot = async (slotId) => {
    setLoading(true);
    try {
      await api.delete(`/showtimes/${slotId}`);
      setAllShowtimes((prev) => prev.filter((st) => String(st.id) !== String(slotId)));
      if (String(editingShowtimeSlotId) === String(slotId)) {
        setEditingShowtimeSlotId(null);
      }
      showToast('success', 'Showtime slot deleted!');
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to delete showtime slot');
    } finally {
      setLoading(false);
    }
  };

  // --- CRUD Handlers ---
  const handleSetFeaturedMovie = async (movie) => {
    setMovies((prev) =>
      prev.map((m) => ({
        ...m,
        is_featured: String(m.id) === String(movie.id),
      }))
    );
    saveStoredFeaturedMovieId(movie.id);

    try {
      await api.patch(`/movies/${movie.id}/featured`);
      showToast('success', `"${movie.title}" is now featured on the front page!`);
      fetchMoviesFromBackend();
    } catch {
      showToast('success', `"${movie.title}" is now featured on the front page!`);
    }
  };

  const handleSaveMovie = async (e) => {
    e.preventDefault();

    const trimmedTitle = movieForm.title.trim();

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
      certificate: !String(movieForm.certificate || '').trim() ? 'Certificate is required' : '',
      formats: movieForm.formats.length === 0 ? 'Format is required' : '',
    };
    setMovieFormErrors(nextErrors);

    if (
      nextErrors.genres ||
      nextErrors.languages ||
      nextErrors.certificate ||
      nextErrors.formats
    ) {
      return;
    }

    setLoading(true);
    try {
      const cleanedCert = String(movieForm.certificate || 'UA').trim();
      const cleanedFormats = Array.isArray(movieForm.formats)
        ? movieForm.formats.map((s) => String(s).trim()).filter(Boolean)
        : [];

      // Persist all chosen genres, languages, certificate, and formats forever
      persistCustomMovieMeta((prev) => ({
        genres: mergeUniqueStrings(prev.genres, movieForm.genres),
        languages: mergeUniqueStrings(prev.languages, movieForm.languages),
        certificates: mergeUniqueStrings(prev.certificates, [cleanedCert]),
        formats: mergeUniqueStrings(prev.formats, cleanedFormats),
      }));

      const payload = {
        title: trimmedTitle,
        description: movieForm.description.trim(),
        certificate: cleanedCert,
        poster_url:
          movieForm.poster_url.trim() ||
          `https://placehold.co/500x750/111827/e93578?text=${encodeURIComponent(
            trimmedTitle
          )}`,
        rating: 0,
        duration_mins: Number(movieForm.duration_mins),
        genres: movieForm.genres,
        languages: movieForm.languages,
        formats: cleanedFormats,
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

      navigateAdminView('movies', 'list');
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
      const res = await api.post('/cities', {
        name: trimmedName,
        state: matchedValidState,
        is_popular: Boolean(cityForm.is_popular),
      });

      const createdCity = res.data?.city || res.data || null;
      if (cityForm.is_popular) {
        const currentPopularIds = cities
          .filter((c) => c.is_popular)
          .map((c) => String(c.id));
        if (createdCity?.id) {
          saveStoredPopularCityIds([...currentPopularIds, String(createdCity.id)]);
        }
      }

      showToast(
        'success',
        `City "${trimmedName}" (${matchedValidState}) added${
          cityForm.is_popular ? ' & marked Popular!' : '!'
        }`
      );
      setCityForm({ name: '', state: '', is_popular: false });
      setCityStateSearchQuery('');
      await fetchCities();
      refreshCities();
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to add city');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleCityPopular = async (city) => {
    const nextPopular = !Boolean(city.is_popular);

    setCities((prev) => {
      const updated = prev.map((c) =>
        String(c.id) === String(city.id) ? { ...c, is_popular: nextPopular } : c
      );
      saveStoredPopularCityIds(
        updated.filter((c) => c.is_popular).map((c) => String(c.id))
      );
      return updated;
    });

    try {
      await api.patch(`/cities/${city.id}/popular`, { is_popular: nextPopular });
      showToast(
        'success',
        nextPopular
          ? `"${city.name}" marked as Popular City!`
          : `"${city.name}" removed from Popular Cities.`
      );
      refreshCities();
    } catch {
      try {
        await api.put(`/cities/${city.id}`, {
          name: city.name,
          state: city.state,
          is_popular: nextPopular,
        });
        showToast(
          'success',
          nextPopular
            ? `"${city.name}" marked as Popular City!`
            : `"${city.name}" removed from Popular Cities.`
        );
        refreshCities();
      } catch {
        showToast(
          'success',
          nextPopular
            ? `"${city.name}" marked as Popular City!`
            : `"${city.name}" removed from Popular Cities.`
        );
        refreshCities();
      }
    }
  };

  const handleSaveTheater = async (e) => {
    e.preventDefault();
    if (!theaterForm.city_id) {
      showToast('error', 'City not found. Please select a valid city from the list.');
      return;
    }

    const trimmedName = theaterForm.name.trim();
    const trimmedAddress = theaterForm.address.trim();

    const duplicateTheater = theaters.find(
      (t) =>
        String(t.city_id) === String(theaterForm.city_id) &&
        String(t.address || '').trim().toLowerCase() === trimmedAddress.toLowerCase() &&
        (!editingTheaterId || String(t.id) !== String(editingTheaterId))
    );
    if (duplicateTheater) {
      setDuplicateTheaterMsg(
        `This theatre already exists at "${trimmedAddress}" (${duplicateTheater.name}).`
      );
      showToast('error', 'This theatre already exists!');
      return;
    }

    setLoading(true);
    try {
      const normalizedStatus =
        String(theaterForm.status || 'Active').trim().toUpperCase() === 'INACTIVE'
          ? 'INACTIVE'
          : 'ACTIVE';

      const payload = {
        city_id: normalizeId(theaterForm.city_id),
        name: trimmedName,
        address: trimmedAddress,
        logo_url: theaterForm.logo_url.trim() || null,
        status: normalizedStatus,
      };

      if (editingTheaterId) {
        await api.put(`/theaters/${editingTheaterId}`, payload);
        showToast('success', 'Theatre has been successfully updated!');
      } else {
        await api.post('/theaters', payload);
        showToast('success', 'Theatre has been successfully added!');
      }

      navigateAdminView('theaters', 'list');
      setEditingTheaterId(null);
      fetchCatalog();
    } catch (err) {
      const status = err.response?.status;
      if (status === 409) {
        setDuplicateTheaterMsg(`This theatre already exists at "${trimmedAddress}".`);
        showToast('error', err.response?.data?.error || 'This theatre already exists!');
      } else if (editingTheaterId && (status === 404 || status === 405)) {
        showToast('error', 'PUT /theaters/:id route is missing on your Go backend.');
      } else {
        showToast('error', err.response?.data?.error || 'Failed to save theatre');
      }
    } finally {
      setLoading(false);
    }
  };

  const addScreenTierRow = () => {
    setScreenForm((prev) => ({
      ...prev,
      tiers: [...prev.tiers, { label: '', rows_count: 2, seats_per_row: 12 }],
    }));
  };

  const updateScreenTierRow = (idx, field, value) => {
    setScreenForm((prev) => ({
      ...prev,
      tiers: prev.tiers.map((t, i) => (i === idx ? { ...t, [field]: value } : t)),
    }));
  };

  const removeScreenTierRow = (idx) => {
    setScreenForm((prev) => ({
      ...prev,
      tiers: prev.tiers.length > 1 ? prev.tiers.filter((_, i) => i !== idx) : prev.tiers,
    }));
  };

  const totalConfiguredRows = useMemo(
    () => screenForm.tiers.reduce((sum, t) => sum + Number(t.rows_count || 0), 0),
    [screenForm.tiers]
  );

  const totalConfiguredSeats = useMemo(
    () =>
      screenForm.tiers.reduce(
        (sum, t) => sum + Number(t.rows_count || 0) * Number(t.seats_per_row || 0),
        0
      ),
    [screenForm.tiers]
  );

  const handleCreateScreen = async (e) => {
    e.preventDefault();
    if (!selectedTheaterForScreens) return;

    const cleanedTiers = screenForm.tiers.map((t) => ({
      label: String(t.label || '').trim().toUpperCase(),
      rows_count: Number(t.rows_count),
      seats_per_row: Number(t.seats_per_row),
    }));

    if (cleanedTiers.some((t) => !t.label || t.rows_count < 1 || t.seats_per_row < 1)) {
      showToast('error', 'Each category needs a label, at least 1 row, and 1 seat per row.');
      return;
    }

    if (totalConfiguredRows < 1 || totalConfiguredRows > 26) {
      showToast('error', 'Total rows across all categories must be between 1 and 26.');
      return;
    }

    setLoading(true);
    try {
      await api.post(`/theaters/${selectedTheaterForScreens.id}/screens`, {
        name: screenForm.name.trim(),
        rows_count: totalConfiguredRows,
        seats_per_row: cleanedTiers[0].seats_per_row,
        tiers: cleanedTiers,
      });
      showToast(
        'success',
        `Screen "${screenForm.name}" created (${totalConfiguredSeats} seats generated)!`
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
    if (!showtimeForm.movie_id || !showtimeForm.screen_id || !showtimeForm.date) {
      showToast('error', 'Please select a movie, screen, and date first.');
      return;
    }
    if (showtimeForm.queuedSlots.includes(showtimeForm.slotTime)) return;

    const collisionMsg = findShowtimeCollision(
      showtimeForm.screen_id,
      showtimeForm.date,
      showtimeForm.slotTime,
      showtimeForm.movie_id,
      showtimeForm.queuedSlots,
      editingShowtimeSlotId
    );
    if (collisionMsg) {
      showToast('error', collisionMsg);
      return;
    }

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

    const tierPricesPayload = {};
    let basePrice = Number(showtimeForm.price || 0);

    if (selectedScreenTiers.length > 0) {
      const prices = [];
      for (const tierLabel of selectedScreenTiers) {
        const val = Number(showtimeForm.tierPrices?.[tierLabel] || 0);
        if (val <= 0) {
          showToast('error', `Please enter a valid price for ${tierLabel} seats.`);
          return;
        }
        tierPricesPayload[tierLabel] = val;
        prices.push(val);
      }
      basePrice = Math.min(...prices);
    } else if (basePrice <= 0) {
      showToast('error', 'Please enter a valid ticket price.');
      return;
    }

    // Editing a single selected showtime slot via PUT /showtimes/:id
    if (editingShowtimeSlotId) {
      if (!showtimeForm.slotTime) {
        showToast('error', 'Please pick a start time.');
        return;
      }

      const collisionMsg = findShowtimeCollision(
        showtimeForm.screen_id,
        showtimeForm.date,
        showtimeForm.slotTime,
        showtimeForm.movie_id,
        [],
        editingShowtimeSlotId
      );
      if (collisionMsg) {
        showToast('error', collisionMsg);
        return;
      }

      setLoading(true);
      try {
        const dt = new Date(`${showtimeForm.date}T${showtimeForm.slotTime}:00`);
        await api.put(`/showtimes/${editingShowtimeSlotId}`, {
          movie_id: normalizeId(showtimeForm.movie_id),
          screen_id: normalizeId(showtimeForm.screen_id),
          start_time: dt.toISOString(),
          language: showtimeForm.language,
          format: showtimeForm.format,
          price: basePrice,
          tier_prices: tierPricesPayload,
        });

        showToast('success', 'Showtime has been successfully updated!');
        await fetchAllShowtimes();
        if (isEditingShowtimeGroup) {
          setScheduleGroupDate(showtimeForm.date);
        } else {
          setEditingShowtimeSlotId(null);
          navigateAdminView('showtimes', 'list');
        }
      } catch (err) {
        showToast('error', err.response?.data?.error || 'Failed to update showtime');
      } finally {
        setLoading(false);
      }
      return;
    }

    const timesToCreate =
      showtimeForm.queuedSlots.length > 0 ? showtimeForm.queuedSlots : [showtimeForm.slotTime];

    if (timesToCreate.length === 0 || !timesToCreate[0]) {
      showToast('error', 'Please pick at least one start time.');
      return;
    }

    for (const timeStr of timesToCreate) {
      const collisionMsg = findShowtimeCollision(
        showtimeForm.screen_id,
        showtimeForm.date,
        timeStr,
        showtimeForm.movie_id,
        timesToCreate,
        null
      );
      if (collisionMsg) {
        showToast('error', collisionMsg);
        return;
      }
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
          price: basePrice,
          tier_prices: tierPricesPayload,
        });
      }

      showToast('success', 'Showtime has been successfully added!');
      await fetchAllShowtimes();
      if (isEditingShowtimeGroup) {
        setScheduleGroupDate(showtimeForm.date);
        setShowtimeForm((prev) => ({ ...prev, queuedSlots: [] }));
      } else {
        navigateAdminView('showtimes', 'list');
      }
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
        if (String(loadStoredFeaturedMovieId()) === String(item.id)) {
          saveStoredFeaturedMovieId('');
        }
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

  const getMovieBadge = (movie) => {
    const tag = String(movie.section_tag || '').toLowerCase();
    if (tag === 'upcoming') return { label: 'Upcoming', cls: 'upcoming' };
    if (tag === 'expired') return { label: 'Expired', cls: 'expired' };
    return { label: 'Now Showing', cls: 'now-showing' };
  };

  const resetAllTheaterFilters = () => {
    setSelectedCityFilter('ALL');
    setCityFilterSearch('');
    setTheaterFilterSearch('');
    setTheaterPage(1);
  };

  const resetAllShowtimeFilters = () => {
    setShowtimeMovieSearch('');
    setShowtimeTheaterSearch('');
    setShowtimeCitySearch('');
    setShowtimeCityFilter('ALL');
    setShowtimeDateFilter('');
    setShowtimePage(1);
  };

  const selectedCityObj = cityMap[String(theaterForm.city_id)];
  const hasActiveFilter =
    selectedCityFilter !== 'ALL' ||
    cityFilterSearch.trim() !== '' ||
    theaterFilterSearch.trim() !== '';

  const hasActiveShowtimeFilter =
    showtimeMovieSearch.trim() !== '' ||
    showtimeTheaterSearch.trim() !== '' ||
    showtimeCitySearch.trim() !== '' ||
    showtimeCityFilter !== 'ALL' ||
    showtimeDateFilter !== '';

  const emptyResultHeading = useMemo(() => {
    if (cityFilterSearch.trim()) {
      return `No theatres found for city "${cityFilterSearch.trim()}"`;
    }
    if (theaterFilterSearch.trim()) {
      return `Theatre "${theaterFilterSearch.trim()}" not found`;
    }
    return 'Theatre not found';
  }, [cityFilterSearch, theaterFilterSearch]);

  const theaterRangeStart =
    totalTheaters === 0 ? 0 : (theaterPage - 1) * THEATERS_PER_PAGE + 1;
  const theaterRangeEnd = Math.min(theaterPage * THEATERS_PER_PAGE, totalTheaters);

  return (
    <div>
      {/* Top-Center Snackbar Toast */}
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
              <Film size={15} /> Movie Management ({totalMovies})
            </span>
          </button>
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'theaters' ? 'active' : ''}`}
            onClick={() => switchTab('theaters')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <Building2 size={15} /> Theatre Management ({totalTheaters})
            </span>
          </button>
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'cities' ? 'active' : ''}`}
            onClick={() => switchTab('cities')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <MapPin size={15} /> Manage Cities ({cities.length})
            </span>
          </button>
          <button
            type="button"
            className={`subnav-tab-btn ${activeTab === 'showtimes' ? 'active' : ''}`}
            onClick={() => switchTab('showtimes')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <CalendarClock size={15} /> Showtime Scheduling ({groupedShowtimeCards.length})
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

            {/* Search & Sort Filter Bar for Movies (Backend-driven) */}
            {(totalMovies > 0 || movieListSearch.trim() !== '') && (
              <div
                className="cities-strip-bar"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                  marginBottom: '1rem',
                }}
              >
                <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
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
                    placeholder="Search movies by title, genre, or language..."
                    value={movieListSearch}
                    onChange={(e) => setMovieListSearch(e.target.value)}
                    style={{
                      paddingLeft: '2.1rem',
                      paddingRight: movieListSearch ? '2rem' : '0.75rem',
                      fontSize: '0.84rem',
                    }}
                  />
                  {movieListSearch && (
                    <button
                      type="button"
                      onClick={() => setMovieListSearch('')}
                      aria-label="Clear movie search"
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

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <label
                    htmlFor="movie-sort-select"
                    style={{ fontSize: '0.8rem', fontWeight: 700, color: '#6b7280' }}
                  >
                    Sort by:
                  </label>
                  <select
                    id="movie-sort-select"
                    className="input"
                    value={movieSort}
                    onChange={(e) => setMovieSort(e.target.value)}
                    style={{ width: 'auto', minWidth: '170px', fontSize: '0.84rem' }}
                  >
                    <option value="latest_created">Latest Created</option>
                    <option value="first_created">First Created</option>
                    <option value="alpha">Alphabetical (A–Z)</option>
                  </select>
                </div>
              </div>
            )}

            {totalMovies === 0 && movieListSearch.trim() === '' ? (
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
            ) : movies.length === 0 ? (
              <div className="admin-empty-box">
                <Film size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
                <h3>Movie "{movieListSearch.trim()}" not found</h3>
                <p style={{ color: '#6b7280', fontSize: '0.86rem', margin: '0.3rem 0 1rem' }}>
                  No movies matched your search query.
                </p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setMovieListSearch('')}
                >
                  Clear Search
                </button>
              </div>
            ) : (
              <>
                <div className="admin-card-list">
                  {movies.map((m) => {
                    const badge = getMovieBadge(m);
                    const isFeatured = Boolean(m.is_featured);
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
                              {isFeatured && (
                                <span
                                  className="meta-count-pill"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem',
                                    backgroundColor: '#fdf2f8',
                                    color: '#e93578',
                                    borderColor: '#fbcfe8',
                                  }}
                                >
                                  <Star size={11} fill="currentColor" /> Front Page
                                </span>
                              )}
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

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <button
                            type="button"
                            onClick={() => handleSetFeaturedMovie(m)}
                            className={isFeatured ? 'btn btn-pink btn-sm' : 'btn-pink-outline btn-sm'}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Star size={13} fill={isFeatured ? '#fff' : 'none'} />
                            {isFeatured ? 'On Front Page' : 'Show on Front Page'}
                          </button>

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
                                    handleSetFeaturedMovie(m);
                                  }}
                                >
                                  <Star size={14} /> Show on Front Page
                                </button>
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
                      </div>
                    );
                  })}
                </div>

                {/* Pagination Bar (10 Movies per Page) */}
                {totalMoviePages > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                      marginTop: '1.25rem',
                      padding: '0.75rem 1rem',
                      backgroundColor: '#fff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '10px',
                    }}
                  >
                    <span style={{ fontSize: '0.82rem', color: '#6b7280', fontWeight: 500 }}>
                      Showing <strong>{movieRangeStart}</strong>–<strong>{movieRangeEnd}</strong> of{' '}
                      <strong>{totalMovies}</strong> movies
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={moviePage <= 1}
                        onClick={() => setMoviePage((p) => Math.max(1, p - 1))}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                      >
                        <ChevronLeft size={14} /> Prev
                      </button>

                      {Array.from({ length: totalMoviePages }, (_, i) => i + 1).map((pageNum) => {
                        const isActivePage = pageNum === moviePage;
                        return (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setMoviePage(pageNum)}
                            style={{
                              minWidth: '32px',
                              height: '32px',
                              padding: '0 0.5rem',
                              borderRadius: '8px',
                              border: `1px solid ${isActivePage ? '#e93578' : '#e5e7eb'}`,
                              backgroundColor: isActivePage ? '#e93578' : '#fff',
                              color: isActivePage ? '#fff' : '#111827',
                              fontWeight: isActivePage ? 700 : 500,
                              fontSize: '0.82rem',
                              cursor: 'pointer',
                            }}
                          >
                            {pageNum}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={moviePage >= totalMoviePages}
                        onClick={() => setMoviePage((p) => Math.min(totalMoviePages, p + 1))}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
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
                onClick={() => navigateAdminView('movies', 'list')}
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
                {/* Searchable Genre Multi-Select Combobox + Create New */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>Genre</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      placeholder="Search or create genre (e.g. Action, Horror)..."
                      style={{
                        paddingRight: '2.2rem',
                        borderColor: movieFormErrors.genres ? '#dc2626' : undefined,
                      }}
                      value={genreSearchQuery}
                      onFocus={() => setGenreDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setGenreDropdownOpen(false), 150)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && genreSearchQuery.trim()) {
                          e.preventDefault();
                          handleCreateAndSelectGenre(genreSearchQuery);
                        }
                      }}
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
                        maxHeight: '210px',
                        overflowY: 'auto',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {canCreateNewGenre && (
                        <button
                          type="button"
                          onMouseDown={() => handleCreateAndSelectGenre(genreSearchQuery)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.65rem 0.85rem',
                            border: 'none',
                            borderBottom: '1px solid #f3f4f6',
                            backgroundColor: '#fdf2f8',
                            color: '#e93578',
                            fontWeight: 700,
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                          }}
                        >
                          <Plus size={14} /> Create new genre "{genreSearchQuery.trim()}"
                        </button>
                      )}

                      {searchedGenres.length === 0 && !canCreateNewGenre ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#6b7280',
                            fontWeight: 600,
                          }}
                        >
                          {genreSearchQuery.trim()
                            ? 'Genre already selected'
                            : 'All genres selected — type to create a new one'}
                        </div>
                      ) : (
                        searchedGenres.map((g) => (
                          <button
                            key={g}
                            type="button"
                            onMouseDown={() => handleCreateAndSelectGenre(g)}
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

                {/* Searchable Language(s) Multi-Select Combobox + Create New */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>Language(s)</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      placeholder="Search or create language (e.g. Hindi, Punjabi)..."
                      style={{
                        paddingRight: '2.2rem',
                        borderColor: movieFormErrors.languages ? '#dc2626' : undefined,
                      }}
                      value={languageSearchQuery}
                      onFocus={() => setLanguageDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setLanguageDropdownOpen(false), 150)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && languageSearchQuery.trim()) {
                          e.preventDefault();
                          handleCreateAndSelectLanguage(languageSearchQuery);
                        }
                      }}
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
                        maxHeight: '210px',
                        overflowY: 'auto',
                        backgroundColor: '#fff',
                        border: '1px solid #e5e7eb',
                        borderRadius: '10px',
                        boxShadow: '0 10px 25px rgba(0, 0, 0, 0.08)',
                      }}
                    >
                      {canCreateNewLanguage && (
                        <button
                          type="button"
                          onMouseDown={() => handleCreateAndSelectLanguage(languageSearchQuery)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '0.65rem 0.85rem',
                            border: 'none',
                            borderBottom: '1px solid #f3f4f6',
                            backgroundColor: '#fdf2f8',
                            color: '#e93578',
                            fontWeight: 700,
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                          }}
                        >
                          <Plus size={14} /> Create new language "{languageSearchQuery.trim()}"
                        </button>
                      )}

                      {searchedLanguages.length === 0 && !canCreateNewLanguage ? (
                        <div
                          style={{
                            padding: '0.65rem 0.85rem',
                            fontSize: '0.82rem',
                            color: '#6b7280',
                            fontWeight: 600,
                          }}
                        >
                          {languageSearchQuery.trim()
                            ? 'Language already selected'
                            : 'All languages selected — type to create a new one'}
                        </div>
                      ) : (
                        searchedLanguages.map((lang) => (
                          <button
                            key={lang}
                            type="button"
                            onMouseDown={() => handleCreateAndSelectLanguage(lang)}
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

                {/* Searchable Certificate & Formats Dropdowns + Create New */}
                <div className="figma-form-grid-2" style={{ gap: '0.65rem' }}>
                  {/* Certificate Searchable Dropdown */}
                  <div className="floating-field" style={{ position: 'relative' }}>
                    <label>Certificate</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        required
                        placeholder="Search or create..."
                        style={{
                          paddingRight: '2rem',
                          borderColor: movieFormErrors.certificate ? '#dc2626' : undefined,
                        }}
                        value={certificateSearchQuery}
                        onFocus={() => setCertificateDropdownOpen(true)}
                        onBlur={() => {
                          setTimeout(() => {
                            setCertificateDropdownOpen(false);
                            setCertificateSearchQuery(movieForm.certificate || '');
                          }, 150);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && certificateSearchQuery.trim()) {
                            e.preventDefault();
                            handleCreateAndSelectCertificate(certificateSearchQuery);
                          }
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCertificateSearchQuery(val);
                          setCertificateDropdownOpen(true);
                          const exactCert = allCertificateOptions.find(
                            (c) => c.toLowerCase() === val.trim().toLowerCase()
                          );
                          setMovieForm((prev) => ({
                            ...prev,
                            certificate: exactCert || '',
                          }));
                        }}
                      />
                      <ChevronDown
                        size={16}
                        color="#6b7280"
                        style={{
                          position: 'absolute',
                          right: '0.65rem',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          pointerEvents: 'none',
                        }}
                      />
                    </div>

                    {certificateDropdownOpen && (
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
                        {canCreateNewCertificate && (
                          <button
                            type="button"
                            onMouseDown={() =>
                              handleCreateAndSelectCertificate(certificateSearchQuery)
                            }
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.6rem 0.75rem',
                              border: 'none',
                              borderBottom: '1px solid #f3f4f6',
                              backgroundColor: '#fdf2f8',
                              color: '#e93578',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                            }}
                          >
                            <Plus size={13} /> Create "{certificateSearchQuery.trim().toUpperCase()}"
                          </button>
                        )}

                        {searchedCertificates.map((cert) => {
                          const isSelected =
                            String(movieForm.certificate).toLowerCase() === cert.toLowerCase();
                          return (
                            <button
                              key={cert}
                              type="button"
                              onMouseDown={() => handleCreateAndSelectCertificate(cert)}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.55rem 0.75rem',
                                border: 'none',
                                borderBottom: '1px solid #f3f4f6',
                                backgroundColor: isSelected ? '#fdf2f8' : '#fff',
                                color: isSelected ? '#e93578' : '#111827',
                                fontWeight: isSelected ? 700 : 500,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                              }}
                            >
                              {cert}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {movieFormErrors.certificate && (
                      <div
                        style={{
                          color: '#dc2626',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          marginTop: '0.3rem',
                        }}
                      >
                        {movieFormErrors.certificate}
                      </div>
                    )}
                  </div>

                  {/* Format(s) Multi-Select Searchable Dropdown */}
                  <div className="floating-field" style={{ position: 'relative' }}>
                    <label>Format(s)</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        placeholder="Search or create format..."
                        style={{
                          paddingRight: '2rem',
                          borderColor: movieFormErrors.formats ? '#dc2626' : undefined,
                        }}
                        value={formatSearchQuery}
                        onFocus={() => setFormatDropdownOpen(true)}
                        onBlur={() => setTimeout(() => setFormatDropdownOpen(false), 150)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && formatSearchQuery.trim()) {
                            e.preventDefault();
                            handleCreateAndSelectFormat(formatSearchQuery);
                          }
                        }}
                        onChange={(e) => {
                          setFormatSearchQuery(e.target.value);
                          setFormatDropdownOpen(true);
                        }}
                      />
                      <ChevronDown
                        size={16}
                        color="#6b7280"
                        style={{
                          position: 'absolute',
                          right: '0.65rem',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          pointerEvents: 'none',
                        }}
                      />
                    </div>

                    {formatDropdownOpen && (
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
                        {canCreateNewFormat && (
                          <button
                            type="button"
                            onMouseDown={() => handleCreateAndSelectFormat(formatSearchQuery)}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '0.6rem 0.75rem',
                              border: 'none',
                              borderBottom: '1px solid #f3f4f6',
                              backgroundColor: '#fdf2f8',
                              color: '#e93578',
                              fontWeight: 700,
                              fontSize: '0.8rem',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                            }}
                          >
                            <Plus size={13} /> Create new format "{formatSearchQuery.trim()}"
                          </button>
                        )}

                        {searchedFormats.length === 0 && !canCreateNewFormat ? (
                          <div
                            style={{
                              padding: '0.6rem 0.75rem',
                              fontSize: '0.8rem',
                              color: '#6b7280',
                              fontWeight: 600,
                            }}
                          >
                            {formatSearchQuery.trim()
                              ? 'Format already selected'
                              : 'All formats selected — type to create new'}
                          </div>
                        ) : (
                          searchedFormats.map((fmt) => (
                            <button
                              key={fmt}
                              type="button"
                              onMouseDown={() => handleCreateAndSelectFormat(fmt)}
                              style={{
                                width: '100%',
                                textAlign: 'left',
                                padding: '0.55rem 0.75rem',
                                border: 'none',
                                borderBottom: '1px solid #f3f4f6',
                                backgroundColor: '#fff',
                                color: '#111827',
                                fontWeight: 500,
                                fontSize: '0.84rem',
                                cursor: 'pointer',
                              }}
                            >
                              {fmt}
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    {movieForm.formats.length > 0 && (
                      <div className="removable-chips-wrap">
                        {movieForm.formats.map((fmt) => (
                          <span key={fmt} className="removable-chip">
                            {fmt}
                            <button
                              type="button"
                              onClick={() =>
                                setMovieForm({
                                  ...movieForm,
                                  formats: movieForm.formats.filter((x) => x !== fmt),
                                })
                              }
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {movieFormErrors.formats && (
                      <div
                        style={{
                          color: '#dc2626',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          marginTop: '0.3rem',
                        }}
                      >
                        {movieFormErrors.formats}
                      </div>
                    )}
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
                  onClick={() => navigateAdminView('movies', 'list')}
                >
                  Cancel
                </button>
              </div>
            </form>
          </>
        )}

        {/* ================================================================= */}
        {/* TAB 2: THEATRE MANAGEMENT                                         */}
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
              <button type="button" className="btn-pink-outline" onClick={openAddTheaterForm}>
                + Add New Theatre
              </button>
            </div>

            {/* Search City, Search Theatre, All Cities Dropdown & Sort Bar */}
            {cities.length > 0 && (
              <div
                className="cities-strip-bar"
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.75rem' }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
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

                  {/* All Cities Dropdown */}
                  <div>
                    <select
                      aria-label="Filter theatres by city"
                      className="input"
                      value={selectedCityFilter}
                      onChange={(e) => {
                        setSelectedCityFilter(e.target.value);
                        if (cityFilterSearch) {
                          setCityFilterSearch('');
                        }
                      }}
                      style={{ fontSize: '0.84rem' }}
                    >
                      <option value="ALL">All Cities</option>
                      {cities.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name}
                          {c.state ? `, ${c.state}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Sort Filter Dropdown (Default: Alphabetical) */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <label
                      htmlFor="theater-sort-select"
                      style={{
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        color: '#6b7280',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Sort by:
                    </label>
                    <select
                      id="theater-sort-select"
                      className="input"
                      value={theaterSort}
                      onChange={(e) => setTheaterSort(e.target.value)}
                      style={{ fontSize: '0.84rem' }}
                    >
                      <option value="alpha">Alphabetical (A–Z)</option>
                      <option value="latest">Latest Created</option>
                    </select>
                  </div>
                </div>

                {hasActiveFilter && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
                    <button
                      type="button"
                      onClick={resetAllTheaterFilters}
                      style={{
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
                  </div>
                )}
              </div>
            )}

            {totalTheaters === 0 && !hasActiveFilter ? (
              <div className="admin-empty-box">
                <Building2 size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
                <h3>No theatres added yet</h3>
                <p style={{ color: '#6b7280', fontSize: '0.86rem', margin: '0.3rem 0 1rem' }}>
                  Add a city under Manage Cities if needed, then click "+ Add New Theatre".
                </p>
                <button type="button" className="btn btn-pink btn-sm" onClick={openAddTheaterForm}>
                  + Add New Theatre
                </button>
              </div>
            ) : theaters.length === 0 ? (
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
              <>
                <div className="admin-card-list">
                  {theaters.map((t) => {
                    const city = cityMap[String(t.city_id)];
                    const statusLabel = formatTheaterStatusLabel(t.status);
                    const isTheaterActive = statusLabel === 'Active';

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
                              <span
                                className={`status-pill ${
                                  isTheaterActive ? 'now-showing' : 'expired'
                                }`}
                              >
                                {statusLabel}
                              </span>
                              <button
                                type="button"
                                className="meta-count-pill clickable"
                                onClick={() => openManageScreens(t)}
                                title="Configure screens & seats"
                              >
                                Configure Screens & Seats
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
                                <Monitor size={14} /> Screens & Seats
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

                {/* Pagination Bar (10 Theatres per Page) */}
                {totalTheaterPages > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                      marginTop: '1.25rem',
                      padding: '0.75rem 1rem',
                      backgroundColor: '#fff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '10px',
                    }}
                  >
                    <span style={{ fontSize: '0.82rem', color: '#6b7280', fontWeight: 500 }}>
                      Showing <strong>{theaterRangeStart}</strong>–<strong>{theaterRangeEnd}</strong> of{' '}
                      <strong>{totalTheaters}</strong> theatres
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={theaterPage <= 1}
                        onClick={() => setTheaterPage((p) => Math.max(1, p - 1))}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                      >
                        <ChevronLeft size={14} /> Prev
                      </button>

                      {Array.from({ length: totalTheaterPages }, (_, i) => i + 1).map((pageNum) => {
                        const isActivePage = pageNum === theaterPage;
                        return (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setTheaterPage(pageNum)}
                            style={{
                              minWidth: '32px',
                              height: '32px',
                              padding: '0 0.5rem',
                              borderRadius: '8px',
                              border: `1px solid ${isActivePage ? '#e93578' : '#e5e7eb'}`,
                              backgroundColor: isActivePage ? '#e93578' : '#fff',
                              color: isActivePage ? '#fff' : '#111827',
                              fontWeight: isActivePage ? 700 : 500,
                              fontSize: '0.82rem',
                              cursor: 'pointer',
                            }}
                          >
                            {pageNum}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={theaterPage >= totalTheaterPages}
                        onClick={() => setTheaterPage((p) => Math.min(totalTheaterPages, p + 1))}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ADD / EDIT THEATRE FORM */}
        {activeTab === 'theaters' && subView === 'form' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <button
                type="button"
                className="breadcrumb-link-btn"
                onClick={() => navigateAdminView('theaters', 'list')}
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
                  placeholder="Enter theatre name"
                  value={theaterForm.name}
                  onChange={(e) => setTheaterForm({ ...theaterForm, name: e.target.value })}
                />
              </div>

              <div className="floating-field">
                <label>Theatre Address</label>
                <input
                  type="text"
                  required
                  placeholder="Enter address to that theatre"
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

                {/* Read-Only Auto-Filled State Field */}
                <div className="floating-field">
                  <label>State</label>
                  <input
                    type="text"
                    readOnly
                    placeholder="Select city first"
                    value={selectedCityObj?.state || ''}
                    style={{
                      backgroundColor: '#f9fafb',
                      color: '#374151',
                      cursor: 'not-allowed',
                    }}
                  />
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
                  onClick={() => navigateAdminView('theaters', 'list')}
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
                onClick={() => navigateAdminView('theaters', 'list')}
              >
                Theatre Management
              </button>
              <span>/</span>
              <span className="current">{selectedTheaterForScreens.name} — Screens</span>
            </div>

            <div className="figma-form-container">
              <h2 className="figma-form-heading">
                Configure Screens & Seats ({selectedTheaterForScreens.name})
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

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '0.65rem',
                  }}
                >
                  <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#111827' }}>
                    Seat Categories — Lower (A, Closest to Screen) → Upper (Z) ({totalConfiguredRows}/26 rows • {totalConfiguredSeats} seats)
                  </span>
                  <button
                    type="button"
                    className="btn-pink-outline btn-sm"
                    onClick={addScreenTierRow}
                    disabled={totalConfiguredRows >= 26}
                  >
                    <Plus size={14} /> Add Category
                  </button>
                </div>

                {(() => {
                  let startIdx = 0;
                  return screenForm.tiers.map((tier, idx) => {
                    const count = Math.max(0, Number(tier.rows_count || 0));
                    const startLetter = count > 0 && startIdx < 26 ? String.fromCharCode(65 + startIdx) : '-';
                    const endLetter =
                      count > 0 && startIdx + count - 1 < 26
                        ? String.fromCharCode(65 + startIdx + count - 1)
                        : '-';
                    startIdx += count;
                    const rowRangeLabel =
                      startLetter === '-'
                        ? 'Row'
                        : startLetter === endLetter
                        ? `Row ${startLetter}`
                        : `Rows ${startLetter}–${endLetter}`;

                    return (
                      <div
                        key={idx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1.4fr 1fr 1fr auto',
                          gap: '0.65rem',
                          alignItems: 'end',
                          marginBottom: '0.65rem',
                        }}
                      >
                        <div className="floating-field" style={{ marginBottom: 0 }}>
                          <label>Category Label ({rowRangeLabel})</label>
                          <input
                            type="text"
                            required
                            maxLength={20}
                            placeholder="e.g. BASIC, PRIME, RECLINER"
                            value={tier.label}
                            onChange={(e) => updateScreenTierRow(idx, 'label', e.target.value)}
                          />
                        </div>
                        <div className="floating-field" style={{ marginBottom: 0 }}>
                          <label>Rows Count</label>
                          <input
                            type="number"
                            min={1}
                            max={26}
                            required
                            value={tier.rows_count}
                            onChange={(e) => updateScreenTierRow(idx, 'rows_count', e.target.value)}
                          />
                        </div>
                        <div className="floating-field" style={{ marginBottom: 0 }}>
                          <label>Seats Per Row</label>
                          <input
                            type="number"
                            min={1}
                            max={30}
                            required
                            value={tier.seats_per_row}
                            onChange={(e) => updateScreenTierRow(idx, 'seats_per_row', e.target.value)}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          disabled={screenForm.tiers.length <= 1}
                          onClick={() => removeScreenTierRow(idx)}
                          style={{ height: '42px', color: '#dc2626', borderColor: '#fecaca' }}
                          aria-label="Remove category"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  });
                })()}

                <div className="figma-form-actions" style={{ marginBottom: '1.75rem', marginTop: '1rem' }}>
                  <button type="submit" className="btn btn-pink" disabled={loading}>
                    <Monitor size={15} /> Add Screen & Generate Seats
                  </button>
                  <button
                    type="button"
                    className="btn-pink-outline"
                    onClick={() => navigateAdminView('theaters', 'list')}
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
                      <div>
                        <strong>{sc.name}</strong>
                        {Array.isArray(sc.seat_tiers) && sc.seat_tiers.length > 0 && (
                          <div style={{ fontSize: '0.76rem', color: '#6b7280', marginTop: '0.2rem' }}>
                            Categories: {sc.seat_tiers.join(', ')}
                          </div>
                        )}
                      </div>
                      <span className="meta-count-pill">
                        Total Seats : {sc.total_seats}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ================================================================= */}
        {/* TAB 3: MANAGE CITIES (ADD CITY & MARK POPULAR)                    */}
        {/* ================================================================= */}
        {activeTab === 'cities' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <span className="current">Manage Cities</span>
            </div>

            <div className="admin-page-header">
              <div>
                <h1 className="admin-page-title">Manage Cities</h1>
                <p style={{ color: '#6b7280', fontSize: '0.85rem', marginTop: '0.2rem' }}>
                  Popular Cities ({popularCitiesCount}) appear first in the user city picker; all remaining cities appear under "View All Cities".
                </p>
              </div>
            </div>

            {/* Add New City Card */}
            <form
              onSubmit={handleCreateCity}
              className="figma-form-container"
              style={{ marginBottom: '1.5rem' }}
            >
              <h2 className="figma-form-heading">Add New City</h2>

              <div className="figma-form-grid-2">
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>State / Union Territory</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      required
                      placeholder="Search state (e.g. Uttar Pradesh, Delhi)..."
                      style={{ paddingRight: '2.2rem' }}
                      value={cityStateSearchQuery}
                      onFocus={() => setCityStateDropdownOpen(true)}
                      onBlur={() => setTimeout(() => setCityStateDropdownOpen(false), 150)}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCityStateSearchQuery(val);
                        setCityStateDropdownOpen(true);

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

                  {cityStateDropdownOpen && (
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
                      {searchedCityStates.length === 0 ? (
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
                        searchedCityStates.map((st) => {
                          const isSelected = cityForm.state === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onMouseDown={() => {
                                setCityForm((prev) => ({ ...prev, state: st }));
                                setCityStateSearchQuery(st);
                                setCityStateDropdownOpen(false);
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
                    placeholder="e.g. Noida, Mumbai, Bengaluru"
                    value={cityForm.name}
                    onChange={(e) => setCityForm({ ...cityForm, name: e.target.value })}
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  marginTop: '0.5rem',
                }}
              >
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    cursor: 'pointer',
                    fontSize: '0.86rem',
                    fontWeight: 600,
                    color: '#111827',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(cityForm.is_popular)}
                    onChange={(e) =>
                      setCityForm((prev) => ({ ...prev, is_popular: e.target.checked }))
                    }
                    style={{ width: '16px', height: '16px', accentColor: '#e93578' }}
                  />
                  <Star size={15} color="#e93578" fill={cityForm.is_popular ? '#e93578' : 'none'} />
                  Mark as Popular City (shown in top Popular Cities section)
                </label>

                <button type="submit" className="btn btn-pink" disabled={loading}>
                  <Plus size={15} /> {loading ? 'Adding...' : 'Add City'}
                </button>
              </div>
            </form>

            {/* Filter & Search Bar for Existing Cities */}
            <div
              className="cities-strip-bar"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap',
                marginBottom: '1rem',
              }}
            >
              <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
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
                  placeholder="Search city or state..."
                  value={manageCitySearch}
                  onChange={(e) => setManageCitySearch(e.target.value)}
                  style={{
                    paddingLeft: '2.1rem',
                    paddingRight: manageCitySearch ? '2rem' : '0.75rem',
                    fontSize: '0.84rem',
                  }}
                />
                {manageCitySearch && (
                  <button
                    type="button"
                    onClick={() => setManageCitySearch('')}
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

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                {[
                  { id: 'ALL', label: `All Cities (${cities.length})` },
                  { id: 'POPULAR', label: `Popular Cities (${popularCitiesCount})` },
                  { id: 'OTHER', label: `Other Cities (${cities.length - popularCitiesCount})` },
                ].map((pill) => {
                  const active = manageCityPopularFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setManageCityPopularFilter(pill.id)}
                      className="city-badge-chip"
                      style={{
                        cursor: 'pointer',
                        borderColor: active ? '#e93578' : '#e5e7eb',
                        backgroundColor: active ? '#e93578' : '#fff',
                        color: active ? '#fff' : '#111827',
                        fontWeight: active ? 700 : 500,
                      }}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredManagedCities.length === 0 ? (
              <div className="admin-empty-box">
                <MapPin size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
                <h3>No matching cities found</h3>
                <p style={{ color: '#6b7280', fontSize: '0.86rem', margin: '0.3rem 0 1rem' }}>
                  Add a city above or clear your search filter.
                </p>
              </div>
            ) : (
              <div className="admin-card-list">
                {filteredManagedCities.map((c) => {
                  const isPop = Boolean(c.is_popular);
                  const theaterCountInCity = allTheatersLookup.filter(
                    (t) => String(t.city_id) === String(c.id)
                  ).length;

                  return (
                    <div key={c.id} className="admin-row-card" style={{ padding: '0.85rem 1.1rem' }}>
                      <div className="admin-row-left">
                        <div
                          className="admin-theatre-circle-fallback"
                          style={{
                            backgroundColor: isPop ? '#fdf2f8' : '#f3f4f6',
                            color: isPop ? '#e93578' : '#4b5563',
                          }}
                        >
                          <MapPin size={18} />
                        </div>

                        <div>
                          <div className="admin-pill-row">
                            <span className="admin-row-title" style={{ marginBottom: 0 }}>
                              {c.name}
                            </span>
                            {isPop && (
                              <span
                                className="status-pill now-showing"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                }}
                              >
                                <Star size={11} fill="currentColor" /> Popular
                              </span>
                            )}
                            <span className="meta-count-pill">
                              Theatres : {theaterCountInCity}
                            </span>
                          </div>
                          {c.state && (
                            <div className="admin-row-sub" style={{ marginTop: '0.2rem' }}>
                              {c.state}
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleCityPopular(c)}
                        className={isPop ? 'btn btn-pink btn-sm' : 'btn-pink-outline btn-sm'}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                        }}
                      >
                        <Star size={14} fill={isPop ? '#fff' : 'none'} />
                        {isPop ? 'Popular' : 'Make Popular'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ================================================================= */}
        {/* TAB 4: SHOWTIME SCHEDULING                                        */}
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

            {/* Search Inputs (Movie, Theatre, City) + Date & City Filters */}
            {allShowtimes.length > 0 && (
              <div
                className="cities-strip-bar"
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.75rem' }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
                    gap: '0.65rem',
                    width: '100%',
                  }}
                >
                  {/* Search Movie */}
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
                      placeholder="Search movie..."
                      value={showtimeMovieSearch}
                      onChange={(e) => setShowtimeMovieSearch(e.target.value)}
                      style={{
                        paddingLeft: '2.1rem',
                        paddingRight: showtimeMovieSearch ? '2rem' : '0.75rem',
                        fontSize: '0.84rem',
                      }}
                    />
                    {showtimeMovieSearch && (
                      <button
                        type="button"
                        onClick={() => setShowtimeMovieSearch('')}
                        aria-label="Clear movie search"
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

                  {/* Search Theatre */}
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
                      placeholder="Search theatre..."
                      value={showtimeTheaterSearch}
                      onChange={(e) => setShowtimeTheaterSearch(e.target.value)}
                      style={{
                        paddingLeft: '2.1rem',
                        paddingRight: showtimeTheaterSearch ? '2rem' : '0.75rem',
                        fontSize: '0.84rem',
                      }}
                    />
                    {showtimeTheaterSearch && (
                      <button
                        type="button"
                        onClick={() => setShowtimeTheaterSearch('')}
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

                  {/* Search City */}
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
                      placeholder="Search city..."
                      value={showtimeCitySearch}
                      onChange={(e) => {
                        setShowtimeCitySearch(e.target.value);
                        if (showtimeCityFilter !== 'ALL') {
                          setShowtimeCityFilter('ALL');
                        }
                      }}
                      style={{
                        paddingLeft: '2.1rem',
                        paddingRight: showtimeCitySearch ? '2rem' : '0.75rem',
                        fontSize: '0.84rem',
                      }}
                    />
                    {showtimeCitySearch && (
                      <button
                        type="button"
                        onClick={() => setShowtimeCitySearch('')}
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

                  {/* Particular City Filter Dropdown */}
                  <div>
                    <select
                      aria-label="Filter showtimes by city"
                      className="input"
                      value={showtimeCityFilter}
                      onChange={(e) => setShowtimeCityFilter(e.target.value)}
                      style={{ fontSize: '0.84rem' }}
                    >
                      <option value="ALL">All Cities</option>
                      {cities.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name}
                          {c.state ? `, ${c.state}` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Date Filter */}
                  <div>
                    <input
                      type="date"
                      aria-label="Filter showtimes by date"
                      className="input"
                      value={showtimeDateFilter}
                      onChange={(e) => setShowtimeDateFilter(e.target.value)}
                      style={{ fontSize: '0.84rem' }}
                    />
                  </div>
                </div>

                {hasActiveShowtimeFilter && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', width: '100%' }}>
                    <button
                      type="button"
                      onClick={resetAllShowtimeFilters}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#e93578',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                      }}
                    >
                      Clear Showtime Filters
                    </button>
                  </div>
                )}
              </div>
            )}

            {allShowtimes.length === 0 ? (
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
            ) : groupedShowtimeCards.length === 0 ? (
              <div className="admin-empty-box">
                <CalendarClock size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
                <h3>No matching showtimes found</h3>
                <p style={{ color: '#6b7280', fontSize: '0.86rem', margin: '0.3rem 0 1rem' }}>
                  Try adjusting your movie, theatre, city, or date filters.
                </p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={resetAllShowtimeFilters}
                >
                  Show All Showtimes
                </button>
              </div>
            ) : (
              <>
                <div className="admin-card-list">
                  {paginatedShowtimeCards.map((card) => (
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
                          <div className="admin-pill-row" style={{ marginBottom: '0.25rem' }}>
                            <span className="admin-row-title" style={{ marginBottom: 0 }}>
                              {card.movie_title}
                            </span>
                            <span
                              className="meta-count-pill"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                backgroundColor: '#fdf2f8',
                                color: '#e93578',
                                borderColor: '#fbcfe8',
                              }}
                            >
                              <Calendar size={12} /> {card.dateLabel}
                            </span>
                          </div>

                          <div
                            className="admin-row-sub"
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              marginBottom: '0.45rem',
                            }}
                          >
                            <MapPin size={13} color="#6b7280" />
                            <span>
                              {card.theater_name}
                              {card.city_name ? ` | ${card.city_name}` : ''}
                            </span>
                          </div>

                          <div className="admin-chip-row" style={{ marginBottom: '0.35rem' }}>
                            {card.slots.map((sl) => {
                              const startLabel = new Date(sl.start_time).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              });
                              const endLabel = sl.end_time
                                ? new Date(sl.end_time).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '';
                              const timeWindowLabel = endLabel
                                ? `${startLabel} – ${endLabel}`
                                : startLabel;
                              const tierEntries = Object.entries(sl.tier_prices || {});
                              const priceSummary =
                                tierEntries.length > 0
                                  ? tierEntries
                                      .map(([lbl, pr]) => `${lbl}: ₹${Number(pr).toFixed(0)}`)
                                      .join(' | ')
                                  : `₹${Number(sl.price).toFixed(0)}`;
                              return (
                                <button
                                  key={sl.id}
                                  type="button"
                                  onClick={() => openEditShowtimeGroup(card, sl)}
                                  title="Click to view or edit this showtime"
                                  className="tiny-tag-chip"
                                  style={{
                                    cursor: 'pointer',
                                    borderColor: '#fbcfe8',
                                    backgroundColor: '#fff',
                                    color: '#111827',
                                    textDecoration: 'underline',
                                    textDecorationColor: '#e93578',
                                  }}
                                >
                                  <strong style={{ color: '#e93578' }}>{timeWindowLabel}</strong>{' '}
                                  ({sl.screen_name || sl.format}) • {priceSummary}
                                </button>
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
                                openEditShowtimeGroup(card);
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

                {/* Pagination Bar (10 Showtime Cards per Page) */}
                {totalShowtimePages > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                      marginTop: '1.25rem',
                      padding: '0.75rem 1rem',
                      backgroundColor: '#fff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '10px',
                    }}
                  >
                    <span style={{ fontSize: '0.82rem', color: '#6b7280', fontWeight: 500 }}>
                      Showing <strong>{showtimeRangeStart}</strong>–
                      <strong>{showtimeRangeEnd}</strong> of{' '}
                      <strong>{groupedShowtimeCards.length}</strong> showtime schedules
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={showtimePage <= 1}
                        onClick={() => setShowtimePage((p) => Math.max(1, p - 1))}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                      >
                        <ChevronLeft size={14} /> Prev
                      </button>

                      {Array.from({ length: totalShowtimePages }, (_, i) => i + 1).map((pageNum) => {
                        const isActivePage = pageNum === showtimePage;
                        return (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setShowtimePage(pageNum)}
                            style={{
                              minWidth: '32px',
                              height: '32px',
                              padding: '0 0.5rem',
                              borderRadius: '8px',
                              border: `1px solid ${isActivePage ? '#e93578' : '#e5e7eb'}`,
                              backgroundColor: isActivePage ? '#e93578' : '#fff',
                              color: isActivePage ? '#fff' : '#111827',
                              fontWeight: isActivePage ? 700 : 500,
                              fontSize: '0.82rem',
                              cursor: 'pointer',
                            }}
                          >
                            {pageNum}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={showtimePage >= totalShowtimePages}
                        onClick={() => setShowtimePage((p) => Math.min(totalShowtimePages, p + 1))}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                      >
                        Next <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}

        {/* ADD / UPDATE SHOWTIME FORM */}
        {activeTab === 'showtimes' && subView === 'form' && (
          <>
            <div className="breadcrumb">
              <Link to="/">Home</Link>
              <span>/</span>
              <button
                type="button"
                className="breadcrumb-link-btn"
                onClick={() => navigateAdminView('showtimes', 'list')}
              >
                Showtime Scheduling
              </button>
              <span>/</span>
              <span className="current">
                {isEditingShowtimeGroup ? 'Update Showtimes' : 'Add New Showtime'}
              </span>
            </div>

            <form onSubmit={handleSaveShowtimes} className="figma-form-container">
              {/* 1ST SECTION (UPDATE MODE): Horizontal Sideways Carousel of Scheduled Timings */}
              {isEditingShowtimeGroup && showtimeForm.movie_id && activeCarouselDateKey && (
                <div
                  className="nested-showtime-card"
                  style={{ marginBottom: '1.25rem', backgroundColor: '#fafafa' }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      marginBottom: '0.75rem',
                    }}
                  >
                    <div>
                      <h3 style={{ fontSize: '0.92rem', fontWeight: 700, margin: 0 }}>
                        Scheduled Showtimes on {formatShowtimeDateHeading(activeCarouselDateKey)} (
                        {existingShowtimesForMovieAndDate.length})
                      </h3>
                      {(stTheaterSearchQuery || selectedTheaterObjForShowtime?.name) && (
                        <div style={{ fontSize: '0.78rem', color: '#6b7280', marginTop: '0.15rem' }}>
                          Theatre:{' '}
                          <strong>
                            {stTheaterSearchQuery || selectedTheaterObjForShowtime?.name}
                          </strong>
                          {stCitySearchQuery ? ` • ${stCitySearchQuery}` : ''}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      {existingShowtimesForMovieAndDate.length > 1 && (
                        <>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => scrollTimingCarousel(-1)}
                            aria-label="Scroll timings left"
                            style={{ padding: '0.3rem 0.45rem' }}
                          >
                            <ChevronLeft size={15} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => scrollTimingCarousel(1)}
                            aria-label="Scroll timings right"
                            style={{ padding: '0.3rem 0.45rem' }}
                          >
                            <ChevronRight size={15} />
                          </button>
                        </>
                      )}

                      {editingShowtimeSlotId && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setEditingShowtimeSlotId(null);
                            setShowtimeForm((prev) => ({
                              ...prev,
                              date: activeCarouselDateKey,
                              slotTime: '12:00',
                              queuedSlots: [],
                            }));
                          }}
                        >
                          + Switch to Add New Slot
                        </button>
                      )}
                    </div>
                  </div>

                  {existingShowtimesForMovieAndDate.length === 0 ? (
                    <p style={{ fontSize: '0.82rem', color: '#6b7280', margin: 0 }}>
                      No existing showtimes for this movie on{' '}
                      {formatShowtimeDateHeading(activeCarouselDateKey)}.
                    </p>
                  ) : (
                    <div
                      ref={timingCarouselRef}
                      style={{
                        display: 'flex',
                        flexDirection: 'row',
                        gap: '0.75rem',
                        overflowX: 'auto',
                        paddingBottom: '0.35rem',
                        scrollSnapType: 'x mandatory',
                      }}
                    >
                      {existingShowtimesForMovieAndDate.map((sl) => {
                        const isBeingEdited = String(editingShowtimeSlotId) === String(sl.id);
                        const startLabel = new Date(sl.start_time).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                        const endLabel = sl.end_time
                          ? new Date(sl.end_time).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';
                        const tierEntries = Object.entries(sl.tier_prices || {});
                        const priceSummary =
                          tierEntries.length > 0
                            ? tierEntries
                                .map(([lbl, pr]) => `${lbl}: ₹${Number(pr).toFixed(0)}`)
                                .join(' | ')
                            : `₹${Number(sl.price).toFixed(0)}`;

                        return (
                          <div
                            key={sl.id}
                            data-slot-id={sl.id}
                            onClick={() => handleSelectSlotForEditing(sl)}
                            style={{
                              flex: '0 0 295px',
                              minWidth: '295px',
                              scrollSnapAlign: 'start',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                              gap: '0.55rem',
                              padding: '0.75rem 0.9rem',
                              borderRadius: '10px',
                              border: `1.5px solid ${isBeingEdited ? '#e93578' : '#e5e7eb'}`,
                              backgroundColor: isBeingEdited ? '#fdf2f8' : '#fff',
                              cursor: 'pointer',
                              transition: 'border-color 0.15s ease, background-color 0.15s ease',
                            }}
                          >
                            <div style={{ fontSize: '0.83rem', lineHeight: 1.45 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '0.35rem',
                                  marginBottom: '0.2rem',
                                }}
                              >
                                <strong style={{ color: isBeingEdited ? '#e93578' : '#111827' }}>
                                  {startLabel}
                                  {endLabel ? ` – ${endLabel}` : ''}
                                </strong>
                                <span
                                  style={{
                                    fontSize: '0.72rem',
                                    fontWeight: 600,
                                    color: '#6b7280',
                                    backgroundColor: '#f3f4f6',
                                    padding: '0.1rem 0.45rem',
                                    borderRadius: '999px',
                                  }}
                                >
                                  {sl.screen_name || 'Screen'}
                                </span>
                              </div>
                              <div style={{ color: '#6b7280', fontSize: '0.78rem' }}>
                                {sl.format} • {sl.language}
                              </div>
                              <div style={{ color: '#374151', fontSize: '0.77rem', marginTop: '0.15rem' }}>
                                {priceSummary}
                              </div>
                            </div>

                            <div
                              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => handleSelectSlotForEditing(sl)}
                                style={{
                                  borderColor: isBeingEdited ? '#e93578' : undefined,
                                  color: isBeingEdited ? '#e93578' : undefined,
                                  backgroundColor: '#fff',
                                }}
                              >
                                <Pencil size={13} /> {isBeingEdited ? 'Editing' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                disabled={loading}
                                onClick={() => handleDeleteSingleShowtimeSlot(sl.id)}
                                style={{
                                  color: '#dc2626',
                                  borderColor: '#fecaca',
                                  backgroundColor: '#fff',
                                }}
                                aria-label="Delete slot"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 2ND SECTION: Movie Showing (Read-Only Header Details in Update Mode) */}
              <h2 className="figma-form-heading">
                {isEditingShowtimeGroup ? 'Movie Showing' : 'Basic Info'}
              </h2>

              <div className="floating-field">
                <label>{isEditingShowtimeGroup ? 'Movie Showing' : 'Movie'}</label>
                {isEditingShowtimeGroup ? (
                  <input
                    type="text"
                    readOnly
                    value={selectedMovieObjForShowtime?.title || ''}
                    style={{
                      backgroundColor: '#f9fafb',
                      color: '#111827',
                      fontWeight: 600,
                      cursor: 'not-allowed',
                    }}
                  />
                ) : (
                  <select
                    required
                    value={showtimeForm.movie_id}
                    onChange={(e) =>
                      setShowtimeForm({
                        ...showtimeForm,
                        movie_id: e.target.value,
                        queuedSlots: [],
                      })
                    }
                  >
                    <option value="">Select Movie</option>
                    {movies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="figma-form-grid-2">
                {/* City Field (Read-Only when updating a scheduled showtime) */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>City</label>
                  {isEditingShowtimeGroup ? (
                    <input
                      type="text"
                      readOnly
                      value={
                        stCitySearchQuery ||
                        cityMap[String(showtimeForm.city_id)]?.name ||
                        'City not assigned'
                      }
                      style={{
                        backgroundColor: '#f9fafb',
                        color: '#374151',
                        fontWeight: 600,
                        cursor: 'not-allowed',
                      }}
                    />
                  ) : (
                    <>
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
                              tierPrices: {},
                              queuedSlots: [],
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
                                      tierPrices: {},
                                      queuedSlots: [],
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
                    </>
                  )}
                </div>

                {/* Theatre Field (Read-Only when updating a scheduled showtime) */}
                <div className="floating-field" style={{ position: 'relative' }}>
                  <label>Theatre</label>
                  {isEditingShowtimeGroup ? (
                    <input
                      type="text"
                      readOnly
                      value={
                        stTheaterSearchQuery ||
                        selectedTheaterObjForShowtime?.name ||
                        ''
                      }
                      style={{
                        backgroundColor: '#f9fafb',
                        color: '#374151',
                        fontWeight: 600,
                        cursor: 'not-allowed',
                      }}
                    />
                  ) : (
                    <>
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
                              (t) =>
                                String(t.name || '').trim().toLowerCase() ===
                                val.trim().toLowerCase()
                            );

                            if (exactTheater) {
                              const matchedCity = cityMap[String(exactTheater.city_id)];
                              setShowtimeForm((prev) => ({
                                ...prev,
                                city_id: exactTheater.city_id
                                  ? String(exactTheater.city_id)
                                  : prev.city_id,
                                theater_id: String(exactTheater.id),
                                screen_id: '',
                                tierPrices: {},
                                queuedSlots: [],
                              }));
                              if (matchedCity?.name || exactTheater.city_name) {
                                setStCitySearchQuery(matchedCity?.name || exactTheater.city_name);
                              }
                            } else {
                              setShowtimeForm((prev) => ({
                                ...prev,
                                theater_id: '',
                                screen_id: '',
                                tierPrices: {},
                                queuedSlots: [],
                              }));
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
                                      city_id: t.city_id ? String(t.city_id) : prev.city_id,
                                      theater_id: String(t.id),
                                      screen_id: '',
                                      tierPrices: {},
                                      queuedSlots: [],
                                    }));
                                    if (tCity?.name || t.city_name) {
                                      setStCitySearchQuery(tCity?.name || t.city_name);
                                    }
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
                                  {(tCity?.name || t.city_name) && (
                                    <span style={{ fontSize: '0.75rem', color: '#6b7280' }}>
                                      {tCity?.name || t.city_name}
                                    </span>
                                  )}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <div className="figma-form-grid-2">
                <div className="floating-field">
                  <label>Date</label>
                  {isEditingShowtimeGroup ? (
                    <input
                      type="text"
                      readOnly
                      value={formatShowtimeDateHeading(
                        activeEditingSlotObj
                          ? getLocalDateKey(activeEditingSlotObj.start_time)
                          : scheduleGroupDate
                      )}
                      style={{
                        backgroundColor: '#f9fafb',
                        color: '#374151',
                        fontWeight: 600,
                        cursor: 'not-allowed',
                      }}
                    />
                  ) : (
                    <input
                      type="date"
                      min={getTodayDate()}
                      required
                      value={showtimeForm.date}
                      onChange={(e) => {
                        setEditingShowtimeSlotId(null);
                        setShowtimeForm({ ...showtimeForm, date: e.target.value, queuedSlots: [] });
                      }}
                    />
                  )}
                </div>

                <div className="floating-field">
                  <label>Language (Available for Movie)</label>
                  {isEditingShowtimeGroup ? (
                    <input
                      type="text"
                      readOnly
                      value={activeEditingSlotObj?.language || showtimeForm.language || ''}
                      style={{
                        backgroundColor: '#f9fafb',
                        color: '#374151',
                        fontWeight: 600,
                        cursor: 'not-allowed',
                      }}
                    />
                  ) : (
                    <select
                      value={showtimeForm.language}
                      onChange={(e) => setShowtimeForm({ ...showtimeForm, language: e.target.value })}
                    >
                      {availableLanguagesForShowtimeForm.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* 3RD SECTION (ALONG WITH 2ND): Edit / Add Selected Showtime Slot Card */}
              <div className="nested-showtime-card">
                <h3 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: '0.9rem' }}>
                  {editingShowtimeSlotId ? 'Edit Selected Showtime Slot' : 'Add Showtime'}
                </h3>

                {occupiedScreenSlots.length > 0 && (
                  <div
                    style={{
                      backgroundColor: '#fff7ed',
                      border: '1px solid #fed7aa',
                      borderRadius: '8px',
                      padding: '0.65rem 0.85rem',
                      marginBottom: '0.9rem',
                      fontSize: '0.8rem',
                      color: '#9a3412',
                    }}
                  >
                    <strong>Occupied on this screen ({showtimeForm.date}):</strong>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.35rem' }}>
                      {occupiedScreenSlots.map((slot) => (
                        <span key={slot.id} className="tiny-tag-chip">
                          {slot.movieTitle}: {slot.startLabel} – {slot.endLabel}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="figma-form-grid-2">
                  <div className="floating-field">
                    <label>Screen / Audi</label>
                    <select
                      required
                      disabled={!showtimeForm.theater_id}
                      value={showtimeForm.screen_id}
                      onChange={(e) => {
                        const nextScreenId = e.target.value;
                        const nextScreen = screens.find((sc) => String(sc.id) === String(nextScreenId));
                        const nextTierPrices = {};
                        (nextScreen?.seat_tiers || []).forEach((lbl, idx) => {
                          nextTierPrices[lbl] =
                            showtimeForm.tierPrices?.[lbl] ?? 150 + idx * 150;
                        });
                        setShowtimeForm({
                          ...showtimeForm,
                          screen_id: nextScreenId,
                          tierPrices: nextTierPrices,
                          queuedSlots: [],
                        });
                      }}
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

                {isEditingShowtimeGroup && (
                  <div className="figma-form-grid-2">
                    <div className="floating-field">
                      <label>Date</label>
                      <input
                        type="date"
                        required
                        value={showtimeForm.date}
                        onChange={(e) =>
                          setShowtimeForm({ ...showtimeForm, date: e.target.value })
                        }
                      />
                    </div>

                    <div className="floating-field">
                      <label>Language (Available for Movie)</label>
                      <select
                        value={showtimeForm.language}
                        onChange={(e) =>
                          setShowtimeForm({ ...showtimeForm, language: e.target.value })
                        }
                      >
                        {availableLanguagesForShowtimeForm.map((l) => (
                          <option key={l} value={l}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div className="figma-form-grid-2">
                  <div className="floating-field" style={{ marginBottom: 0 }}>
                    <label>Format</label>
                    <select
                      value={showtimeForm.format}
                      onChange={(e) => setShowtimeForm({ ...showtimeForm, format: e.target.value })}
                    >
                      {mergeUniqueStrings(
                        allFormatOptions,
                        selectedMovieObjForShowtime?.formats || []
                      ).map((fmt) => (
                        <option key={fmt} value={fmt}>
                          {fmt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedScreenTiers.length === 0 && (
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
                  )}
                </div>

                {selectedScreenTiers.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                      gap: '0.65rem',
                      marginTop: '0.85rem',
                    }}
                  >
                    {selectedScreenTiers.map((tierLabel) => (
                      <div key={tierLabel} className="floating-field" style={{ marginBottom: 0 }}>
                        <label>{tierLabel} Price (₹)</label>
                        <input
                          type="number"
                          min={50}
                          required
                          value={showtimeForm.tierPrices?.[tierLabel] ?? ''}
                          onChange={(e) =>
                            setShowtimeForm((prev) => ({
                              ...prev,
                              tierPrices: {
                                ...prev.tierPrices,
                                [tierLabel]: e.target.value,
                              },
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}

                {!editingShowtimeSlotId && showtimeForm.queuedSlots.length > 0 && (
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

                {!editingShowtimeSlotId && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
                    <button
                      type="button"
                      className="btn-pink-outline btn-sm"
                      onClick={addShowtimeSlotToQueue}
                    >
                      <Plus size={14} /> Add Showtime
                    </button>
                  </div>
                )}
              </div>

              <div className="figma-form-actions">
                <button type="submit" className="btn btn-pink" disabled={loading}>
                  {loading
                    ? 'Saving...'
                    : editingShowtimeSlotId
                    ? 'Update Showtime'
                    : 'Add'}
                </button>
                <button
                  type="button"
                  className="btn-pink-outline"
                  onClick={() => navigateAdminView('showtimes', 'list')}
                >
                  {isEditingShowtimeGroup ? 'Done' : 'Cancel'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>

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
      {/* DUPLICATE THEATRE POPUP MODAL                                       */}
      {/* =================================================================== */}
      {duplicateTheaterMsg && (
        <div
          className="modal-backdrop"
          onClick={() => setDuplicateTheaterMsg('')}
        >
          <div
            className="modal-card figma-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertCircle size={38} color="#e93578" style={{ margin: '0 auto 0.6rem' }} />
            <h3 className="figma-confirm-title">Theatre Already Exists</h3>

            <p className="figma-confirm-body">
              {duplicateTheaterMsg}
            </p>

            <div
              className="figma-confirm-actions"
              style={{ display: 'flex', justifyContent: 'center' }}
            >
              <button
                type="button"
                className="btn btn-pink"
                style={{ minWidth: '140px' }}
                onClick={() => setDuplicateTheaterMsg('')}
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