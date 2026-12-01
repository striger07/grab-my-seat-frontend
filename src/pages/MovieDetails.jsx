import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Star, Film } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function MovieDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [movie, setMovie] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [brokenImages, setBrokenImages] = useState({});

  const [rateOpen, setRateOpen] = useState(false);
  const [userRating, setUserRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [reviews, setReviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = () =>
    api
      .get(`/movies/${id}/reviews`)
      .then((res) => {
        const list = res.data?.reviews ?? res.data;
        setReviews(Array.isArray(list) ? list : []);
      })
      .catch(() => setReviews([]));

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/movies/${id}`),
      api.get('/movies'),
      api.get(`/movies/${id}/reviews`).catch(() => ({ data: { reviews: [] } })),
    ])
      .then(([movieRes, allRes, reviewsRes]) => {
        setMovie(movieRes.data.movie || movieRes.data);

        const rawAll = allRes.data.movies ?? allRes.data;
        const all = Array.isArray(rawAll) ? rawAll : [];
        setRelated(all.filter((m) => String(m.id) !== String(id)).slice(0, 4));

        const rawReviews = reviewsRes.data?.reviews ?? reviewsRes.data;
        setReviews(Array.isArray(rawReviews) ? rawReviews : []);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const handleToggleRate = () => {
    if (!user) {
      alert('Please sign in to rate and review this movie.');
      return;
    }

    if (!rateOpen) {
      const existing = reviews.find((r) => String(r.user_id) === String(user.id));
      if (existing) {
        setUserRating(existing.rating || 5);
        setReviewText(existing.review_text || '');
      } else {
        setUserRating(5);
        setReviewText('');
      }
    }
    setRateOpen((prev) => !prev);
  };

  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!user) {
      alert('Please sign in to rate and review this movie.');
      return;
    }
    if (!reviewText.trim()) return;

    setSubmitting(true);
    try {
      const res = await api.post(`/movies/${id}/reviews`, {
        rating: userRating,
        review_text: reviewText.trim(),
      });

      if (res.data?.user_ratings !== undefined) {
        setMovie((prev) =>
          prev ? { ...prev, user_ratings: res.data.user_ratings } : prev
        );
      }

      await loadReviews();
      setReviewText('');
      setRateOpen(false);
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to submit review');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="container" style={{ color: '#6b7280' }}>Loading movie...</div>;
  }

  if (!movie) {
    return <div className="container">Movie not found.</div>;
  }

  const rawScore = Number(movie.user_ratings) || 0;
  const hasRating = rawScore > 0;

  const metaLine = [
    movie.duration_mins ? `${movie.duration_mins}m` : '',
    Array.isArray(movie.genres) ? movie.genres.join(', ') : '',
    movie.certificate ? `(${movie.certificate})` : '',
    Array.isArray(movie.languages) ? movie.languages.join(', ') : '',
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <div className="container">
      {/* Breadcrumb */}
      <div className="breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to="/movies">Movie</Link>
        <span>/</span>
        <span className="current">{movie.title}</span>
      </div>

      {/* Movie Top Info & Book Now CTA */}
      <div className="movie-desc-top">
        <div className="figma-poster-box" style={{ height: '300px', marginBottom: 0 }}>
          {movie.poster_url && !brokenImages[movie.id] ? (
            <img
              src={movie.poster_url}
              alt={movie.title}
              onError={() => setBrokenImages((prev) => ({ ...prev, [movie.id]: true }))}
            />
          ) : (
            <div className="poster-placeholder">
              <Film size={36} color="#e93578" />
              <span>{movie.title}</span>
            </div>
          )}
        </div>

        <div>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800, marginBottom: '0.35rem' }}>
            {movie.title}
          </h1>
          <p style={{ fontSize: '0.86rem', color: '#6b7280', marginBottom: '1.25rem' }}>
            {metaLine}
          </p>

          <h3 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.4rem' }}>
            About the movie
          </h3>
          <p style={{ fontSize: '0.9rem', color: '#4b5563', lineHeight: 1.65, maxWidth: '640px', marginBottom: '1.5rem' }}>
            {movie.description ||
              'Experience an unforgettable theatrical journey packed with emotion, drama, and edge-of-your-seat moments.'}
          </p>

          <button
            type="button"
            className="btn btn-pink"
            style={{ padding: '0.65rem 2rem' }}
            onClick={() => navigate(`/movies/${movie.id}/showtimes`)}
          >
            Book Now
          </button>
        </div>
      </div>

      {/* Ratings and Review */}
      <h2 className="section-title" style={{ marginBottom: '0.85rem' }}>Ratings and Review</h2>
      <div className="review-summary-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span
            style={{
              fontSize: hasRating ? '1.35rem' : '0.95rem',
              fontWeight: hasRating ? 800 : 600,
              color: hasRating ? '#111827' : '#6b7280',
            }}
          >
            {hasRating ? rawScore.toFixed(1) : 'No ratings yet'}
          </span>
          {[...Array(5)].map((_, i) => (
            <Star
              key={i}
              size={16}
              fill={hasRating && i < Math.round(rawScore) ? '#f59e0b' : 'none'}
              color="#f59e0b"
            />
          ))}
        </div>

        <button
          type="button"
          className="btn btn-pink btn-sm"
          onClick={handleToggleRate}
        >
          Rate Now
        </button>

        {rateOpen && (
          <form
            onSubmit={handleAddReview}
            style={{
              position: 'absolute',
              right: '1rem',
              top: '115%',
              background: '#fff',
              border: '1px solid #e5e7eb',
              borderRadius: '10px',
              padding: '1rem',
              boxShadow: '0 12px 28px rgba(0,0,0,0.12)',
              width: '280px',
              zIndex: 30,
            }}
          >
            <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.4rem' }}>
              Ratings and Review
            </div>
            <div style={{ display: 'flex', gap: '0.3rem', marginBottom: '0.6rem' }}>
              {[1, 2, 3, 4, 5].map((num) => {
                const active = num <= (hoverRating || userRating);
                return (
                  <button
                    key={num}
                    type="button"
                    onMouseEnter={() => setHoverRating(num)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setUserRating(num)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                  >
                    <Star
                      size={20}
                      fill={active ? '#f59e0b' : 'none'}
                      color={active ? '#f59e0b' : '#d1d5db'}
                    />
                  </button>
                );
              })}
            </div>
            <textarea
              className="input"
              rows={3}
              placeholder="Write your review..."
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              style={{ marginBottom: '0.6rem', fontSize: '0.82rem' }}
              required
            />
            <button
              type="submit"
              className="btn btn-pink btn-sm"
              style={{ width: '100%' }}
              disabled={submitting}
            >
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
          </form>
        )}
      </div>

      {reviews.length === 0 ? (
        <p style={{ fontSize: '0.88rem', color: '#6b7280', marginBottom: '2rem' }}>
          No reviews yet. Click <strong>Rate Now</strong> to be the first to review this movie!
        </p>
      ) : (
        <div className="review-cards-grid">
          {reviews.map((rev) => (
            <div key={rev.id} className="review-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                  {rev.user_name || rev.author || 'User'}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.8rem', fontWeight: 600 }}>
                  {rev.rating} <Star size={12} fill="#f59e0b" color="#f59e0b" />
                </span>
              </div>
              <p style={{ fontSize: '0.82rem', color: '#6b7280' }}>
                {rev.review_text || rev.text}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* You might also like */}
      {related.length > 0 && (
        <section className="section-block">
          <div className="section-header">
            <h2 className="section-title">You might also like</h2>
            <Link to="/movies" className="see-all-link">See all &gt;</Link>
          </div>

          <div className="grid-4">
            {related.map((m) => {
              const relScore = Number(m.user_ratings) || 0;
              const relHasRating = relScore > 0;
              return (
                <div
                  key={m.id}
                  className="figma-movie-card"
                  onClick={() => navigate(`/movies/${m.id}`)}
                >
                  <div className="figma-poster-box">
                    {m.poster_url && !brokenImages[m.id] ? (
                      <img
                        src={m.poster_url}
                        alt={m.title}
                        onError={() => setBrokenImages((prev) => ({ ...prev, [m.id]: true }))}
                      />
                    ) : (
                      <div className="poster-placeholder">
                        <Film size={28} color="#e93578" />
                        <span>{m.title}</span>
                      </div>
                    )}
                  </div>
                  <div className="movie-card-title">{m.title}</div>
                  <div className="rating-row">
                    <span
                      style={{
                        fontWeight: 600,
                        color: relHasRating ? '#111827' : '#9ca3af',
                        fontSize: relHasRating ? undefined : '0.78rem',
                      }}
                    >
                      {relHasRating ? relScore.toFixed(1) : 'No ratings yet'}
                    </span>
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        size={12}
                        fill={relHasRating && i < Math.round(relScore) ? '#f59e0b' : 'none'}
                        color="#f59e0b"
                      />
                    ))}
                  </div>
                  <div className="movie-card-sub">
                    {[
                      m.duration_mins ? `${m.duration_mins}m` : '',
                      Array.isArray(m.genres) ? m.genres.join(', ') : '',
                      Array.isArray(m.languages) ? m.languages.join(', ') : '',
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}