import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Star, Film } from 'lucide-react';
import api from '../api/axios';
import { useCity } from '../context/CityContext';

export default function MoviesList() {
  const { selectedCity } = useCity();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sectionParam = searchParams.get('section') || '';

  const [movies, setMovies] = useState([]);
  const [selectedLang, setSelectedLang] = useState('All');
  const [selectedGenre, setSelectedGenre] = useState('All');
  const [loading, setLoading] = useState(true);
  const [brokenImages, setBrokenImages] = useState({});

  useEffect(() => {
    api
      .get('/movies')
      .then((res) => {
        const list = res.data.movies || res.data || [];
        setMovies(Array.isArray(list) ? list : []);
      })
      .finally(() => setLoading(false));
  }, []);

  const languages = useMemo(() => {
    const s = new Set(['All']);
    movies.forEach((m) => {
      if (Array.isArray(m.languages)) m.languages.forEach((l) => s.add(l));
    });
    return Array.from(s);
  }, [movies]);

  const genres = useMemo(() => {
    const s = new Set(['All']);
    movies.forEach((m) => {
      if (Array.isArray(m.genres)) m.genres.forEach((g) => s.add(g));
    });
    return Array.from(s);
  }, [movies]);

  const filtered = useMemo(() => {
    // Match section_tag if available; fall back to all movies if none have that tag yet
    const sectionTagged = sectionParam
      ? movies.filter((m) => m.section_tag === sectionParam)
      : movies;
    const baseList = sectionTagged.length > 0 ? sectionTagged : movies;

    return baseList.filter((m) => {
      const langOk =
        selectedLang === 'All' ||
        (Array.isArray(m.languages) && m.languages.includes(selectedLang));
      const genreOk =
        selectedGenre === 'All' ||
        (Array.isArray(m.genres) && m.genres.includes(selectedGenre));
      return langOk && genreOk;
    });
  }, [movies, sectionParam, selectedLang, selectedGenre]);

  return (
    <div className="container">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.45rem', fontWeight: 700 }}>
          Movies in {selectedCity?.name || 'Your City'}
        </h1>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <select className="pill-select" value={selectedLang} onChange={(e) => setSelectedLang(e.target.value)}>
            {languages.map((l) => (
              <option key={l} value={l}>{l === 'All' ? 'Language: All' : l}</option>
            ))}
          </select>

          <select className="pill-select" value={selectedGenre} onChange={(e) => setSelectedGenre(e.target.value)}>
            {genres.map((g) => (
              <option key={g} value={g}>{g === 'All' ? 'Genre: All' : g}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <p style={{ color: '#6b7280' }}>Loading movies...</p>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', border: '1px solid #e5e7eb', borderRadius: '12px' }}>
          <Film size={34} color="#e93578" style={{ marginBottom: '0.5rem' }} />
          <h3>No matching movies</h3>
          <p style={{ color: '#6b7280', fontSize: '0.88rem', marginTop: '0.3rem' }}>
            Try resetting the language or genre filter above.
          </p>
        </div>
      ) : (
        <div className="grid-4">
          {filtered.map((movie) => {
            const rawScore = Number(movie.user_ratings) || 0;
            const hasRating = rawScore > 0;
            const meta = [
              movie.duration_mins ? `${movie.duration_mins}m` : '',
              Array.isArray(movie.genres) ? movie.genres.join(', ') : '',
              Array.isArray(movie.languages) ? movie.languages.join(', ') : '',
            ].filter(Boolean).join(' • ');

            const hasValidImg = movie.poster_url && !brokenImages[movie.id];

            return (
              <div
                key={movie.id}
                className="figma-movie-card"
                onClick={() => navigate(`/movies/${movie.id}`)}
              >
                <div className="figma-poster-box">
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
                <div className="movie-card-title">{movie.title}</div>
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
                <div className="movie-card-sub">{meta}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}