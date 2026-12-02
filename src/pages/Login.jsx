import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  Compass,
  Eye,
  EyeOff,
  LogIn,
  MapPin,
  ShieldAlert,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';
import './Login.css';

const loadGoogleScript = () =>
  new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve(window.google);
      return;
    }
    const existing = document.getElementById('google-gsi-script');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-gsi-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = reject;
    document.head.appendChild(script);
  });

export default function Login() {
  const { user, loginWithCredentials, registerAccount, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || '/profile';

  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [identifier, setIdentifier] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [googleClientId, setGoogleClientId] = useState(
    (process.env.REACT_APP_GOOGLE_CLIENT_ID || '').trim()
  );
  const [googleReady, setGoogleReady] = useState(false);
  const [googleConfigChecked, setGoogleConfigChecked] = useState(false);
  const googleBtnRef = useRef(null);

  // Fetch public auth config from backend (so server-configured GOOGLE_CLIENT_ID works automatically)
  useEffect(() => {
    let active = true;
    apiRequest('/auth/config')
      .then((res) => {
        if (!active) return;
        const serverClientId = res?.data?.googleClientId || '';
        if (serverClientId) {
          setGoogleClientId(serverClientId);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setGoogleConfigChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Initialize Google Identity Services button when Client ID is present
  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return undefined;

    let cancelled = false;
    loadGoogleScript()
      .then((google) => {
        if (cancelled || !google?.accounts?.id || !googleBtnRef.current) return;

        google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async (response) => {
            if (!response?.credential) {
              setErrorMsg('Google sign-in did not return a valid token.');
              return;
            }
            setErrorMsg('');
            setSubmitting(true);
            try {
              await loginWithGoogle(response.credential);
              navigate(redirectTo, { replace: true });
            } catch (err) {
              setErrorMsg(err.message || 'Google sign-in failed. Please try again.');
            } finally {
              setSubmitting(false);
            }
          },
        });

        googleBtnRef.current.innerHTML = '';
        google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: mode === 'signup' ? 'signup_with' : 'continue_with',
          width: Math.min(360, googleBtnRef.current.offsetWidth || 340),
        });
        setGoogleReady(true);
      })
      .catch(() => {
        if (!cancelled) setGoogleReady(false);
      });

    return () => {
      cancelled = true;
    };
  }, [googleClientId, mode, loginWithGoogle, navigate, redirectTo]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (mode === 'signin') {
      if (!identifier.trim() || !password) {
        setErrorMsg('Please enter your email or username and password.');
        return;
      }
      setSubmitting(true);
      try {
        await loginWithCredentials(identifier.trim(), password);
        navigate(redirectTo, { replace: true });
      } catch (err) {
        setErrorMsg(err.message || 'Sign in failed. Please check your credentials.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Sign up validation
    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      await registerAccount({
        fullName: fullName.trim(),
        username: username.trim() || undefined,
        email: email.trim(),
        password,
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setErrorMsg(err.message || 'Could not create account. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="vp-login-page">
      <svg className="vp-login-contours" viewBox="0 0 800 600" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5, 6].map((ring) => (
          <ellipse
            key={ring}
            cx="280"
            cy="300"
            rx={110 + ring * 64}
            ry={68 + ring * 40}
            transform="rotate(-24 280 300)"
            fill="none"
            stroke="rgba(194, 214, 123, 0.25)"
            strokeWidth="1"
          />
        ))}
      </svg>

      <div className="vp-login-shell">
        <div className="vp-login-aside">
          <div>
            <span className="vp-eyebrow">
              <span className="vp-eyebrow-dot" /> Explorer Access
            </span>
            <h1>{mode === 'signin' ? 'Sign in to ViewPoint' : 'Join ViewPoint'}</h1>
            <p>
              Sign in with Google or your explorer credentials to save trail discoveries, bookmark coordinates, write field reviews, and sync terrain preferences across devices.
            </p>
          </div>

          <ul className="vp-login-points">
            <li><MapPin size={16} aria-hidden="true" /> Pin unmapped Bangalore hills, forts, and ruins</li>
            <li><Compass size={16} aria-hidden="true" /> Log real-time trail conditions &amp; community ratings</li>
            <li><Award size={16} aria-hidden="true" /> Pathfinders verify community submissions</li>
          </ul>
        </div>

        <div className="vp-login-form-pane">
          {user && (
            <div className="vp-alert vp-alert--ok">
              <UserCheck size={17} aria-hidden="true" />
              <span>
                Signed in as <strong>@{user.username}</strong> ({user.role}).{' '}
                <Link to="/profile" style={{ textDecoration: 'underline', fontWeight: 700 }}>
                  Open Profile
                </Link>
              </span>
            </div>
          )}

          <div className="vp-auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`vp-auth-tab${mode === 'signin' ? ' is-active' : ''}`}
              onClick={() => {
                setMode('signin');
                setErrorMsg('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`vp-auth-tab${mode === 'signup' ? ' is-active' : ''}`}
              onClick={() => {
                setMode('signup');
                setErrorMsg('');
              }}
            >
              Create Account
            </button>
          </div>

          {/* Google OAuth Section */}
          <div className="vp-google-wrap">
            {googleClientId ? (
              <div
                ref={googleBtnRef}
                className="vp-google-btn-slot"
                aria-label="Continue with Google"
              />
            ) : (
              googleConfigChecked && (
                <>
                  <button
                    type="button"
                    className="vp-google-fallback-btn"
                    disabled
                    aria-disabled="true"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>Continue with Google (Configure Client ID)</span>
                  </button>
                  <p className="vp-google-hint">
                    Add <code>GOOGLE_CLIENT_ID</code> to <code>backend/.env</code> to activate Google Sign-In.
                  </p>
                </>
              )
            )}
            {googleClientId && !googleReady && (
              <p className="vp-google-hint" style={{ textAlign: 'center' }}>
                Loading Google Sign-In...
              </p>
            )}
          </div>

          <div className="vp-login-divider">Or with Email &amp; Password</div>

          <form className="vp-login-form" onSubmit={handleSubmit} noValidate>
            {mode === 'signin' ? (
              <div className="vp-field">
                <label htmlFor="login-identifier" className="vp-label">
                  Email or Username
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  className="vp-input"
                  placeholder="you@example.com or explorer_handle"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  disabled={submitting}
                />
              </div>
            ) : (
              <>
                <div className="vp-login-row-2">
                  <div className="vp-field">
                    <label htmlFor="signup-fullname" className="vp-label">
                      Full Name
                    </label>
                    <input
                      id="signup-fullname"
                      type="text"
                      autoComplete="name"
                      className="vp-input"
                      placeholder="Aarav Nair"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                  <div className="vp-field">
                    <label htmlFor="signup-username" className="vp-label">
                      Username (Optional)
                    </label>
                    <input
                      id="signup-username"
                      type="text"
                      autoComplete="username"
                      className="vp-input"
                      placeholder="aarav_trails"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      disabled={submitting}
                    />
                  </div>
                </div>
                <div className="vp-field">
                  <label htmlFor="signup-email" className="vp-label">
                    Email Address
                  </label>
                  <input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    className="vp-input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </>
            )}

            <div className="vp-field">
              <label htmlFor="auth-password" className="vp-label">
                Password {mode === 'signup' ? '(Min. 8 characters)' : ''}
              </label>
              <div className="vp-password-wrap">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  className="vp-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                />
                <button
                  type="button"
                  className="vp-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="vp-alert vp-alert--danger" role="alert">
                <ShieldAlert size={16} aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button type="submit" className="vp-btn-dark" disabled={submitting}>
              {mode === 'signin' ? (
                <>
                  <LogIn size={16} aria-hidden="true" />
                  <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                </>
              ) : (
                <>
                  <UserPlus size={16} aria-hidden="true" />
                  <span>{submitting ? 'Creating account...' : 'Create Explorer Account'}</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
