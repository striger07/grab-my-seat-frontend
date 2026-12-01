import { Link } from 'react-router-dom';
import { Armchair } from 'lucide-react';

export default function Footer() {
  return (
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
          <Link to="/">Terms and Conditions</Link>
          <Link to="/">Privacy Policy</Link>
          <Link to="/">Contact us</Link>
          <Link to="/admin">List your events</Link>
        </div>
      </div>
    </footer>
  );
}