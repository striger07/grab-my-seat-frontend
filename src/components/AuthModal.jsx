import { useState, useEffect, useRef } from 'react';
import { X, Mail } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthModal({ isOpen, onClose }) {
  const { login, register, googleLogin } = useAuth();
  const googleBtnRef = useRef(null);

  const [step, setStep] = useState('choice'); // 'choice' | 'email'
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const resetAndClose = () => {
    setStep('choice');
    setError('');
    onClose();
  };

  useEffect(() => {
    if (!isOpen || step !== 'choice') return;
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || !window.google?.accounts?.id || !googleBtnRef.current) return;

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        setError('');
        setSubmitting(true);
        try {
          await googleLogin(response.credential);
          resetAndClose();
        } catch (err) {
          setError(err.response?.data?.error || 'Google sign-in failed');
        } finally {
          setSubmitting(false);
        }
      },
    });

    googleBtnRef.current.innerHTML = '';
    window.google.accounts.id.renderButton(googleBtnRef.current, {
      theme: 'outline',
      size: 'large',
      width: 380,
      text: 'continue_with',
    });
  }, [isOpen, step]);

  if (!isOpen) return null;

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'register') {
        await register(name, email, password);
      } else {
        await login(email, password);
      }
      resetAndClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={resetAndClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={resetAndClose}>
          <X size={20} />
        </button>

        <div
          style={{
            backgroundColor: '#fef3c7',
            border: '1px solid #f59e0b',
            color: '#92400e',
            borderRadius: '8px',
            padding: '0.55rem 0.75rem',
            fontSize: '0.78rem',
            fontWeight: 600,
            marginBottom: '1rem',
            marginTop: '0.5rem',
            textAlign: 'center',
          }}
        >
          Portfolio / Student Demo Project — Do not enter real passwords or payment details.
        </div>

        <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Welcome 👋</h2>
          <p style={{ color: '#6b7280', fontSize: '0.85rem', marginTop: '0.25rem' }}>
            {step === 'choice'
              ? 'Sign in or create an account to book tickets'
              : mode === 'login'
              ? 'Sign in with your email and password'
              : 'Create your Grab My Seat account'}
          </p>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {step === 'choice' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div ref={googleBtnRef} style={{ display: 'flex', justifyContent: 'center' }} />

            {!import.meta.env.VITE_GOOGLE_CLIENT_ID && (
              <button
                type="button"
                className="btn btn-outline"
                style={{ width: '100%', padding: '0.7rem' }}
                onClick={() =>
                  setError('Add VITE_GOOGLE_CLIENT_ID to your frontend .env to enable Google Sign-In.')
                }
              >
                <span style={{ fontWeight: 700, color: '#4285F4' }}>G</span>
                Continue with Google
              </button>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#9ca3af', fontSize: '0.78rem' }}>
              <span style={{ flex: 1, height: '1px', background: '#e5e7eb' }} />
              <span>OR</span>
              <span style={{ flex: 1, height: '1px', background: '#e5e7eb' }} />
            </div>

            <button
              type="button"
              className="btn btn-outline"
              style={{ width: '100%', padding: '0.7rem' }}
              onClick={() => {
                setMode('login');
                setStep('email');
              }}
            >
              <Mail size={17} color="#e93578" />
              Continue with Email
            </button>
          </div>
        ) : (
          <form onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {mode === 'register' && (
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 500, marginBottom: '0.3rem' }}>
                  Full Name
                </label>
                <input
                  type="text"
                  className="input"
                  placeholder="David Sharma"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 500, marginBottom: '0.3rem' }}>
                Email Address
              </label>
              <input
                type="email"
                className="input"
                placeholder="you@example.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 500, marginBottom: '0.3rem' }}>
                Password
              </label>
              <input
                type="password"
                className="input"
                placeholder="Minimum 6 characters"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-pink"
              style={{ width: '100%', padding: '0.7rem', marginTop: '0.25rem' }}
              disabled={submitting}
            >
              {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>

            <div style={{ textAlign: 'center', fontSize: '0.82rem', color: '#6b7280' }}>
              {mode === 'login' ? (
                <>
                  Don&apos;t have an account?{' '}
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: '#e93578', fontWeight: 600, cursor: 'pointer' }}
                    onClick={() => { setMode('register'); setError(''); }}
                  >
                    Create one
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: '#e93578', fontWeight: 600, cursor: 'pointer' }}
                    onClick={() => { setMode('login'); setError(''); }}
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </form>
        )}

        <p style={{ marginTop: '1.5rem', textAlign: 'center', fontSize: '0.72rem', color: '#9ca3af' }}>
          I agree to our <span style={{ textDecoration: 'underline' }}>Terms &amp; Conditions</span> &amp;{' '}
          <span style={{ textDecoration: 'underline' }}>Privacy Policy</span>.
        </p>
      </div>
    </div>
  );
}