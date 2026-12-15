import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Armchair, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Footer() {
  const { user } = useAuth();
  const [infoModal, setInfoModal] = useState(null);
  const isAdmin = String(user?.role || '').toLowerCase() === 'admin';

  const modalContent = {
    terms: {
      title: 'Terms and Conditions',
      body: 'Grab My Seat is a full-stack movie ticket booking portfolio project. All showtimes, seat reservations, and checkout flows operate in sandbox/demo mode and do not process real financial transactions.',
    },
    privacy: {
      title: 'Privacy Policy',
      body: 'Account details (name and email) are used solely to demonstrate authentication, seat locking, and booking history within this application. Do not submit real payment card numbers or sensitive personal data.',
    },
    contact: {
      title: 'Contact & Project Info',
      body: 'Built with React, Vite, Go (Gin), PostgreSQL, and Redis. For project feedback or technical inquiries, reach out via the developer GitHub repository.',
    },
  };

  return (
    <>
      <footer className="footer">
        <div className="footer-inner">
          <Link to="/" className="brand-badge">
            <div className="brand-circle" style={{ width: '48px', height: '48px' }}>
              <Armchair size={24} />
            </div>
            <div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                Grab <span style={{ color: '#e93578' }}>My Seat</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: '#6b7280', fontWeight: 400 }}>
                Reserve your seats in seconds
              </div>
            </div>
          </Link>

          <div className="footer-links">
            <button
              type="button"
              onClick={() => setInfoModal('terms')}
              style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer' }}
            >
              Terms and Conditions
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer' }}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('contact')}
              style={{ background: 'none', border: 'none', color: 'inherit', font: 'inherit', cursor: 'pointer' }}
            >
              Contact us
            </button>
            {isAdmin && <Link to="/admin">Admin Panel</Link>}
          </div>
        </div>
      </footer>

      {infoModal && modalContent[infoModal] && (
        <div className="modal-backdrop" onClick={() => setInfoModal(null)}>
          <div className="modal-card" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setInfoModal(null)}>
              <X size={20} />
            </button>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.6rem' }}>
              {modalContent[infoModal].title}
            </h3>
            <p style={{ fontSize: '0.86rem', color: '#4b5563', lineHeight: 1.6 }}>
              {modalContent[infoModal].body}
            </p>
          </div>
        </div>
      )}
    </>
  );
}