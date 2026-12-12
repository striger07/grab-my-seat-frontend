import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Armchair, ChevronDown, User, Building2, X, Ticket, ShieldCheck, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCity } from '../context/CityContext';
import AuthModal from './AuthModal';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { cities, selectedCity, selectCity } = useCity();
  const navigate = useNavigate();

  const [locationOpen, setLocationOpen] = useState(false);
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
              onClick={() => setLocationOpen(true)}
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

      {/* Select Location Modal */}
      {locationOpen && (
        <div className="modal-backdrop" onClick={() => setLocationOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setLocationOpen(false)}>
              <X size={20} />
            </button>

            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1rem' }}>
              Select location
            </h3>

            <p style={{ textAlign: 'center', fontSize: '0.82rem', color: '#6b7280', marginBottom: '1rem' }}>
              Popular Cities
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: '0.85rem' }}>
              {cities.map((city) => {
                const isSelected = selectedCity?.id === city.id;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => {
                      selectCity(city);
                      setLocationOpen(false);
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.45rem',
                      padding: '0.9rem 0.5rem',
                      borderRadius: '10px',
                      border: isSelected ? '1.5px solid #e93578' : '1px solid #e5e7eb',
                      backgroundColor: isSelected ? '#fdf2f8' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    {city.icon_url ? (
                      <img src={city.icon_url} alt={city.name} style={{ width: '28px', height: '28px', objectFit: 'contain' }} />
                    ) : (
                      <Building2 size={26} color={isSelected ? '#e93578' : '#6b7280'} />
                    )}
                    <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#111827' }}>
                      {city.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}