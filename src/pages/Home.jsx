import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Star, Film, Clock, MapPin, Armchair, Ticket } from 'lucide-react';
import api from '../api/axios';
import { useCity } from '../context/CityContext';

const FEATURED_MOVIE_STORAGE_KEY = 'gms_featured_movie_id_v1';

export default function Home() {
  const { selectedCity } = useCity();
  const navigate = useNavigate();

  const [movies, setMovies] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [brokenImages, setBrokenImages] = useState({});

  useEffect(() => {
    setLoading(true);
    api
      .get('/movies')
      .then((res) => {
        const list = res.data.movies || res.data || [];
        setMovies(Array.isArray(list) ? list : []);
      })
      .catch(() => setMovies([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return movies;
    return movies.filter((m) => {
      const genresText = Array.isArray(m.genres) ? m.genres.join(' ').toLowerCase() : '';
      const langsText = Array.isArray(m.languages) ? m.languages.join(' ').toLowerCase() : '';
      return (
        m.title?.toLowerCase().includes(q) ||
        genresText.includes(q) ||
        langsText.includes(q)
      );
    });
  }, [movies, search]);

  const latestMovies = useMemo(() => {
    const tagged = filtered.filter((m) => m.section_tag === 'latest');
    return (tagged.length > 0 ? tagged : filtered).slice(0, 4);
  }, [filtered]);

  const nowShowing = useMemo(() => {
    const tagged = filtered.filter((m) => m.section_tag === 'now_showing');
    return (tagged.length > 0 ? tagged : filtered).slice(0, 3);
  }, [filtered]);

  const trendingMovies = useMemo(() => {
    const tagged = filtered.filter((m) => m.section_tag === 'trending');
    return (tagged.length > 0 ? tagged : filtered).slice(0, 4);
  }, [filtered]);

  const featuredMovie = useMemo(() => {
    if (filtered.length === 0) return null;
    const backendFeatured = filtered.find((m) => Boolean(m.is_featured));
    if (backendFeatured) return backendFeatured;

    try {
      const savedId = localStorage.getItem(FEATURED_MOVIE_STORAGE_KEY);
      if (savedId) {
        const localFeatured = filtered.find((m) => String(m.id) === String(savedId));
        if (localFeatured) return localFeatured;
      }
    } catch {
      // Ignore storage errors
    }

    return filtered[0];
  }, [filtered]);

  const formatMeta = (movie) => {
    const mins = movie.duration_mins ? `${movie.duration_mins}m` : '';
    const genres = Array.isArray(movie.genres) && movie.genres.length > 0 ? movie.genres.join(', ') : '';
    const langs = Array.isArray(movie.languages) && movie.languages.length > 0 ? movie.languages.join(', ') : '';
    return [mins, genres, langs].filter(Boolean).join(' • ');
  };

  const renderPoster = (movie, wide = false) => {
    const hasValidImg = movie.poster_url && !brokenImages[movie.id];
    return (
      <div className={`figma-poster-box ${wide ? 'wide' : ''}`}>
        {hasValidImg ? (
          <img
            src={movie.poster_url}
            alt={movie.title}
            onError={() =>
              setBrokenImages((prev) => ({ ...prev, [movie.id]: true }))
            }
          />
        ) : (
          <div className="poster-placeholder">
            <Film size={28} color="#e93578" />
            <span>{movie.title}</span>
          </div>
        )}
      </div>
    );
  };

  const renderRatingRow = (movie) => {
    const rawScore = Number(movie.user_ratings) || 0;
    const hasRating = rawScore > 0;

    return (
      <div className="rating-row">
        <span
          style={{
            fontWeight: 600,
            color: hasRating ? '#111827' : '#9ca3af',
            fontSize: hasRating ? undefined : '0.78rem',
          }}
        >
          {hasRating ? rawScore.toFixed(1) : 'No ratings yet'}
        </span>
        {[...Array(5)].map((_, i) => (
          <Star
            key={i}
            size={12}
            fill={hasRating && i < Math.round(rawScore) ? '#f59e0b' : 'none'}
            color="#f59e0b"
          />
        ))}
      </div>
    );
  };

  return (
    <div className="container">
      {/* Hero Banner + Floating Search Bar */}
      <div className="hero-wrapper">
        <div
          className="hero-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '2rem',
            padding: '2.25rem 2.75rem 3.25rem',
            overflow: 'hidden',
          }}
        >
          {featuredMovie?.poster_url && !brokenImages[featuredMovie.id] && (
            <img
              src={featuredMovie.poster_url}
              alt=""
              className="hero-bg-img"
              style={{
                filter: 'blur(18px) brightness(0.45)',
                transform: 'scale(1.12)',
              }}
              onError={() =>
                setBrokenImages((prev) => ({ ...prev, [featuredMovie.id]: true }))
              }
            />
          )}

          <div className="hero-content" style={{ flex: 1, minWidth: 0 }}>
            {featuredMovie && (
              <span
                style={{
                  display: 'inline-block',
                  backgroundColor: 'rgba(233, 53, 120, 0.92)',
                  color: '#fff',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  letterSpacing: '0.8px',
                  textTransform: 'uppercase',
                  padding: '0.25rem 0.7rem',
                  borderRadius: '999px',
                  marginBottom: '0.65rem',
                }}
              >
                Featured Movie
              </span>
            )}

            <h1 style={{ marginBottom: '0.4rem' }}>
              {featuredMovie ? featuredMovie.title : 'Redefined Movie Experience!'}
            </h1>

            {featuredMovie && formatMeta(featuredMovie) && (
              <div
                style={{
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  color: '#fbcfe8',
                  marginBottom: '0.5rem',
                }}
              >
                {formatMeta(featuredMovie)}
              </div>
            )}

            <p>
              {selectedCity
                ? `Discover blockbusters and reserve the best seats in ${selectedCity.name}.`
                : 'Discover blockbusters and reserve the best seats near you.'}
            </p>

            <button
              type="button"
              className="btn btn-pink"
              onClick={() =>
                navigate(featuredMovie ? `/movies/${featuredMovie.id}` : '/movies')
              }
            >
              Book Now
            </button>
          </div>

          {featuredMovie && (
            <div
              onClick={() => navigate(`/movies/${featuredMovie.id}`)}
              title={`View ${featuredMovie.title}`}
              style={{
                position: 'relative',
                zIndex: 2,
                flexShrink: 0,
                width: '175px',
                height: '250px',
                borderRadius: '14px',
                overflow: 'hidden',
                border: '2px solid rgba(255, 255, 255, 0.28)',
                boxShadow: '0 16px 36px rgba(0, 0, 0, 0.45)',
                backgroundColor: '#111827',
                cursor: 'pointer',
              }}
            >
              {featuredMovie.poster_url && !brokenImages[featuredMovie.id] ? (
                <img
                  src={featuredMovie.poster_url}
                  alt={featuredMovie.title}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                  onError={() =>
                    setBrokenImages((prev) => ({ ...prev, [featuredMovie.id]: true }))
                  }
                />
              ) : (
                <div
                  className="poster-placeholder"
                  style={{ height: '100%', padding: '1rem', textAlign: 'center' }}
                >
                  <Film size={32} color="#e93578" />
                  <span style={{ color: '#fff', fontWeight: 700, fontSize: '0.85rem' }}>
                    {featuredMovie.title}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="hero-search-float">
          <Search size={18} color="#9ca3af" />
          <input
            type="text"
            placeholder="Search for movies, genres, or languages..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <p style={{ color: '#6b7280', textAlign: 'center', padding: '2rem' }}>Loading movies...</p>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
          <Film size={36} color="#e93578" style={{ marginBottom: '0.5rem' }} />
          <h3>No movies available yet</h3>
          <p style={{ color: '#6b7280', fontSize: '0.9rem', marginTop: '0.3rem' }}>
            Add movies via your Admin panel to see them here.
          </p>
        </div>
      ) : (
        <>
          {/* Watch latest movie */}
          <section className="section-block">
            <div className="section-header">
              <h2 className="section-title">Watch latest movie</h2>
              <Link to="/movies?section=latest" className="see-all-link">See all &gt;</Link>
            </div>

            <div className="grid-4">
              {latestMovies.map((movie) => (
                <div
                  key={movie.id}
                  className="figma-movie-card"
                  onClick={() => navigate(`/movies/${movie.id}`)}
                >
                  {renderPoster(movie)}
                  <div className="movie-card-title">{movie.title}</div>
                  {renderRatingRow(movie)}
                  <div className="movie-card-sub">{formatMeta(movie)}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Now Showing in Theatres */}
          <section className="section-block">
            <div className="section-header">
              <h2 className="section-title">Now Showing in Theatres</h2>
              <Link to="/movies?section=now_showing" className="see-all-link">See all &gt;</Link>
            </div>

            <div className="grid-3">
              {nowShowing.map((movie) => (
                <div
                  key={movie.id}
                  className="figma-movie-card"
                  onClick={() => navigate(`/movies/${movie.id}`)}
                >
                  {renderPoster(movie, true)}
                  <div className="movie-card-title">{movie.title}</div>
                  {renderRatingRow(movie)}
                  <div className="movie-card-sub" style={{ marginBottom: '0.6rem' }}>
                    {formatMeta(movie)}
                  </div>
                  <div>
                    <button
                      type="button"
                      className="btn btn-pink btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/movies/${movie.id}/showtimes`);
                      }}
                    >
                      Book Now
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Book Your Show in 4 Easy Steps */}
          <section className="steps-section">
            <h2 className="section-title" style={{ marginBottom: '0.35rem' }}>
              Book Your Show in 4 Easy Steps
            </h2>
            <p style={{ color: '#6b7280', fontSize: '0.86rem', maxWidth: '520px', margin: '0 auto' }}>
              Booking your favorite movie is quick and effortless. Just follow these four simple steps and get ready for an unforgettable experience.
            </p>

            <div className="steps-row">
              <div className="step-item">
                <div className="step-circle"><MapPin size={22} /></div>
                <span className="step-label">Select Movie &amp; Location</span>
              </div>
              <div className="step-item">
                <div className="step-circle"><Clock size={22} /></div>
                <span className="step-label">Pick Date &amp; Show Timing</span>
              </div>
              <div className="step-item">
                <div className="step-circle"><Armchair size={22} /></div>
                <span className="step-label">Choose Seats &amp; Theatre</span>
              </div>
              <div className="step-item">
                <div className="step-circle"><Ticket size={22} /></div>
                <span className="step-label">Payment &amp; Confirm Booking</span>
              </div>
            </div>
          </section>

          {/* Bollywood Trending */}
          <section className="section-block">
            <div className="section-header">
              <h2 className="section-title">Bollywood Trending</h2>
              <Link to="/movies?section=trending" className="see-all-link">See all &gt;</Link>
            </div>

            <div className="grid-4">
              {trendingMovies.map((movie) => (
                <div
                  key={movie.id}
                  className="figma-movie-card"
                  onClick={() => navigate(`/movies/${movie.id}`)}
                >
                  {renderPoster(movie)}
                  <div className="movie-card-title">{movie.title}</div>
                  {renderRatingRow(movie)}
                  <div className="movie-card-sub">{formatMeta(movie)}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Coming Soon Banner */}
          <div className="promo-banner">
            <div>
              <span style={{ fontSize: '0.75rem', letterSpacing: '1.5px', color: '#f472b6', fontWeight: 700 }}>
                COMING SOON TO THEATRES
              </span>
              <h3 style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '0.2rem' }}>
                Experience IMAX &amp; Dolby Atmos
              </h3>
            </div>
            <Link to="/movies" className="btn btn-pink">
              Explore All Movies
            </Link>
          </div>
        </>
      )}
    </div>
  );
}