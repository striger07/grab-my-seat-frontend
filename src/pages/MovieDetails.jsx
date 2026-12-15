import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Star, Film, X } from 'lucide-react';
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
  const [summaryHoverRating, setSummaryHoverRating] = useState(0);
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

  // Close the centered review modal when pressing Escape
  useEffect(() => {
    if (!rateOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setRateOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rateOpen]);

  const existingUserReview = useMemo(() => {
    if (!user) return null;
    const currentUserId = user.id ?? user.user_id ?? user._id;
    const currentUserName = String(user.full_name || user.name || '').trim().toLowerCase();
    const currentUserEmail = String(user.email || '').trim().toLowerCase();

    return (
      reviews.find((r) => {
        if (currentUserId && r.user_id && String(r.user_id) === String(currentUserId)) {
          return true;
        }
        if (currentUserEmail && r.user_email && String(r.user_email).trim().toLowerCase() === currentUserEmail) {
          return true;
        }
        const revName = String(r.user_name || r.author || '').trim().toLowerCase();
        return Boolean(currentUserName && revName && revName === currentUserName);
      }) || null
    );
  }, [reviews, user]);

  const openRatingModalWithScore = (chosenScore = null) => {
    if (!user) {
      alert('Please sign in to rate and review this movie.');
      return;
    }

    if (existingUserReview) {
      setUserRating(chosenScore ?? (existingUserReview.rating || 5));
      setReviewText(existingUserReview.review_text || existingUserReview.text || '');
    } else {
      setUserRating(chosenScore ?? 5);
      setReviewText('');
    }
    setRateOpen(true);
  };

  const handleToggleRate = () => {
    if (!user) {
      alert('Please sign in to rate and review this movie.');
      return;
    }

    if (rateOpen) {
      setRateOpen(false);
      return;
    }

    openRatingModalWithScore(null);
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
          <div
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', position: 'relative', zIndex: 5 }}
            onMouseLeave={() => setSummaryHoverRating(0)}
          >
            {[1, 2, 3, 4, 5].map((starNum) => {
              const isHoveringSummary = summaryHoverRating > 0;
              const isHighlighted = isHoveringSummary
                ? starNum <= summaryHoverRating
                : hasRating && starNum <= Math.round(rawScore);
              const starColor = isHoveringSummary && isHighlighted ? '#b45309' : '#f59e0b';

              return (
                <button
                  key={starNum}
                  type="button"
                  aria-label={`Rate ${starNum} star${starNum > 1 ? 's' : ''}`}
                  onMouseEnter={() => setSummaryHoverRating(starNum)}
                  onClick={() => openRatingModalWithScore(starNum)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    transform: isHoveringSummary && starNum <= summaryHoverRating ? 'scale(1.18)' : 'scale(1)',
                    transition: 'transform 0.12s ease',
                  }}
                >
                  <Star
                    size={18}
                    fill={isHighlighted ? starColor : 'none'}
                    color={starColor}
                    style={{ pointerEvents: 'none' }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-pink btn-sm"
          onClick={handleToggleRate}
        >
          {existingUserReview ? 'Edit Review' : 'Rate Now'}
        </button>
      </div>

      {/* Centered Ratings & Review Modal (Add & Edit) */}
      {rateOpen && (
        <div className="modal-backdrop" onClick={() => setRateOpen(false)}>
          <div
            className="modal-card"
            style={{ maxWidth: '480px', width: '92%', padding: '1.75rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setRateOpen(false)}
              aria-label="Close review modal"
            >
              <X size={20} />
            </button>

            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, marginBottom: '0.25rem' }}>
              {existingUserReview ? 'Edit Your Review' : 'Rate & Review'}
            </h3>
            <p style={{ fontSize: '0.84rem', color: '#6b7280', marginBottom: '1.1rem' }}>
              {movie.title}
            </p>

            <form onSubmit={handleAddReview}>
              <div style={{ marginBottom: '1rem' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: '#374151',
                    marginBottom: '0.45rem',
                  }}
                >
                  Your Rating
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  {[1, 2, 3, 4, 5].map((num) => {
                    const active = num <= (hoverRating || userRating);
                    return (
                      <button
                        key={num}
                        type="button"
                        onMouseEnter={() => setHoverRating(num)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => setUserRating(num)}
                        style={{
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          padding: '2px',
                          transform: active ? 'scale(1.1)' : 'scale(1)',
                          transition: 'transform 0.12s ease',
                        }}
                      >
                        <Star
                          size={28}
                          fill={active ? '#f59e0b' : 'none'}
                          color={active ? '#f59e0b' : '#d1d5db'}
                          style={{ pointerEvents: 'none' }}
                        />
                      </button>
                    );
                  })}
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#111827', marginLeft: '0.35rem' }}>
                    {hoverRating || userRating} / 5
                  </span>
                </div>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    color: '#374151',
                    marginBottom: '0.45rem',
                  }}
                >
                  Your Review
                </label>
                <textarea
                  className="input"
                  rows={5}
                  placeholder="Share what you liked about the story, acting, or visuals..."
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  style={{ fontSize: '0.9rem', lineHeight: 1.5 }}
                  required
                />
              </div>

              <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setRateOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-pink"
                  style={{ minWidth: '140px' }}
                  disabled={submitting}
                >
                  {submitting
                    ? 'Submitting...'
                    : existingUserReview
                    ? 'Update Review'
                    : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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