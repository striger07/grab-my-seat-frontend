import { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Armchair,
  ChevronDown,
  User,
  UserCircle,
  Building2,
  X,
  Ticket,
  ShieldCheck,
  LogOut,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCity } from '../context/CityContext';
import AuthModal from './AuthModal';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { cities, selectedCity, selectCity } = useCity();
  const navigate = useNavigate();

  const [locationOpen, setLocationOpen] = useState(false);
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const [showAllCities, setShowAllCities] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const userMenuRef = useRef(null);

  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [menuOpen]);

  const handleOpenLocationModal = () => {
    setCitySearchQuery('');
    setShowAllCities(false);
    setLocationOpen(true);
  };

  const handleCloseLocationModal = () => {
    setLocationOpen(false);
    setCitySearchQuery('');
    setShowAllCities(false);
  };

  const handleSelectCityAndClose = (city) => {
    selectCity(city);
    handleCloseLocationModal();
  };

  const { popularCities, otherCities } = useMemo(() => {
    const q = citySearchQuery.trim().toLowerCase();
    const matching = cities.filter(
      (c) =>
        !q ||
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.state || '').toLowerCase().includes(q)
    );

    const hasAnyPopular = cities.some((c) => Boolean(c.is_popular));
    if (!hasAnyPopular) {
      return {
        popularCities: matching,
        otherCities: [],
      };
    }

    return {
      popularCities: matching.filter((c) => Boolean(c.is_popular)),
      otherCities: matching
        .filter((c) => !c.is_popular)
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    };
  }, [cities, citySearchQuery]);

  const isSearching = citySearchQuery.trim().length > 0;
  const shouldShowOtherCities = (showAllCities || isSearching) && otherCities.length > 0;

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  return (
    <>
      <header className="navbar">
        <div className="navbar-inner">
          <Link to="/" className="brand-badge">
            <div className="brand-circle">
              <Armchair size={20} />
            </div>
            <span>Grab <span style={{ color: '#e93578' }}>My Seat</span></span>
          </Link>

          <div className="nav-right">
            <button
              type="button"
              className="location-trigger"
              onClick={handleOpenLocationModal}
            >
              <span>{selectedCity?.name || 'Select City'}</span>
              <ChevronDown size={15} color="#6b7280" />
            </button>

            {isAdmin && (
              <Link to="/admin" className="btn btn-outline btn-sm">
                Admin Panel
              </Link>
            )}

            {user ? (
              <div ref={userMenuRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="user-trigger"
                  onClick={() => setMenuOpen((prev) => !prev)}
                >
                  <User size={15} color="#e93578" />
                  <span>Hi, {user.full_name || user.name}</span>
                  <ChevronDown size={14} />
                </button>

                {menuOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: '115%',
                      background: '#fff',
                      border: '1px solid #e5e7eb',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.08)',
                      minWidth: '185px',
                      padding: '0.4rem',
                      zIndex: 60,
                    }}
                  >
                    <Link
                      to="/bookings?tab=profile"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '7px',
                        fontSize: '0.86rem',
                      }}
                    >
                      <UserCircle size={15} /> My Profile
                    </Link>

                    <Link
                      to="/bookings"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '7px',
                        fontSize: '0.86rem',
                      }}
                    >
                      <Ticket size={15} /> My Bookings
                    </Link>

                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setMenuOpen(false)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '7px',
                          fontSize: '0.86rem',
                        }}
                      >
                        <ShieldCheck size={15} /> Admin Dashboard
                      </Link>
                    )}

                    <button
                      type="button"
                      onClick={handleLogout}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '7px',
                        fontSize: '0.86rem',
                        color: '#dc2626',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                    >
                      <LogOut size={15} /> Logout
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-pink btn-sm"
                onClick={() => setAuthOpen(true)}
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Select Location Modal (BookMyShow Style: Popular Cities + View All Cities) */}
      {locationOpen && (
        <div className="modal-backdrop" onClick={handleCloseLocationModal}>
          <div
            className="modal-card"
            style={{ maxWidth: '760px', width: '94%', maxHeight: '88vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="modal-close" onClick={handleCloseLocationModal}>
              <X size={20} />
            </button>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.85rem' }}>
              Select location
            </h3>

            {/* Search City Input */}
            <div style={{ position: 'relative', marginBottom: '1.1rem' }}>
              <Search
                size={16}
                color="#9ca3af"
                style={{
                  position: 'absolute',
                  left: '0.85rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="text"
                className="input"
                placeholder="Search for your city"
                value={citySearchQuery}
                onChange={(e) => setCitySearchQuery(e.target.value)}
                style={{
                  paddingLeft: '2.35rem',
                  paddingRight: citySearchQuery ? '2.2rem' : '0.85rem',
                  fontSize: '0.88rem',
                }}
              />
              {citySearchQuery && (
                <button
                  type="button"
                  onClick={() => setCitySearchQuery('')}
                  aria-label="Clear city search"
                  style={{
                    position: 'absolute',
                    right: '0.75rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#6b7280',
                    cursor: 'pointer',
                    fontSize: '1.05rem',
                    lineHeight: 1,
                  }}
                >
                  ×
                </button>
              )}
            </div>

            {popularCities.length === 0 && otherCities.length === 0 ? (
              <p style={{ textAlign: 'center', fontSize: '0.86rem', color: '#6b7280', padding: '1.5rem 0' }}>
                No cities found matching "{citySearchQuery.trim()}"
              </p>
            ) : (
              <>
                {popularCities.length > 0 && (
                  <>
                    <p
                      style={{
                        textAlign: 'center',
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        color: '#374151',
                        marginBottom: '0.9rem',
                      }}
                    >
                      Popular Cities
                    </p>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
                        gap: '0.8rem',
                      }}
                    >
                      {popularCities.map((city) => {
                        const isSelected = selectedCity?.id === city.id;
                        return (
                          <button
                            key={city.id}
                            type="button"
                            onClick={() => handleSelectCityAndClose(city)}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              gap: '0.45rem',
                              padding: '0.85rem 0.5rem',
                              borderRadius: '10px',
                              border: isSelected ? '1.5px solid #e93578' : '1px solid #e5e7eb',
                              backgroundColor: isSelected ? '#fdf2f8' : '#ffffff',
                              cursor: 'pointer',
                            }}
                          >
                            {city.icon_url ? (
                              <img
                                src={city.icon_url}
                                alt={city.name}
                                style={{ width: '30px', height: '30px', objectFit: 'contain' }}
                              />
                            ) : (
                              <Building2 size={28} color={isSelected ? '#e93578' : '#6b7280'} />
                            )}
                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111827' }}>
                              {city.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {shouldShowOtherCities && (
                  <div style={{ marginTop: popularCities.length > 0 ? '1.35rem' : 0 }}>
                    <p
                      style={{
                        textAlign: 'center',
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        color: '#374151',
                        marginBottom: '0.75rem',
                      }}
                    >
                      Other Cities
                    </p>

                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))',
                        gap: '0.45rem 0.85rem',
                        maxHeight: '220px',
                        overflowY: 'auto',
                        padding: '0.25rem 0.15rem',
                      }}
                    >
                      {otherCities.map((city) => {
                        const isSelected = selectedCity?.id === city.id;
                        return (
                          <button
                            key={city.id}
                            type="button"
                            onClick={() => handleSelectCityAndClose(city)}
                            style={{
                              background: 'none',
                              border: 'none',
                              padding: '0.3rem 0.25rem',
                              textAlign: 'left',
                              fontSize: '0.82rem',
                              fontWeight: isSelected ? 700 : 400,
                              color: isSelected ? '#e93578' : '#6b7280',
                              cursor: 'pointer',
                              borderRadius: '6px',
                            }}
                          >
                            {city.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!isSearching && otherCities.length > 0 && (
                  <div style={{ textAlign: 'center', marginTop: '1.15rem' }}>
                    <button
                      type="button"
                      onClick={() => setShowAllCities((prev) => !prev)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#e93578',
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {showAllCities ? 'Hide all cities' : 'View All Cities'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}