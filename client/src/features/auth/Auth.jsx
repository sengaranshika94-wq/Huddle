import { useEffect, useState } from 'react';
import { api } from '../../services/api.js';
import Gradient from '../../lib/gradient/Gradient.jsx';
import authIllustration from './auth-illustration.svg';

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = `${mode === 'login' ? 'Login' : 'Create account'} | Huddle`;
  }, [mode]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api(`/auth/${mode}`, { method: 'POST', body: { username, password } });
      onAuth(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Gradient
      variant="mesh"
      colors={["#071d43", "#0d3165", "#123e7e", "#184d90", "#245eaa"]}
      speed={0.3}
      dither={0.62}
      className="auth-wrap auth-gradient"
    >
      <div className="auth-layout">
        <section className="auth-promo" aria-label="About Huddle">
          <div className="auth-promo-copy">
            <span className="auth-promo-kicker">GOOD CONVERSATIONS START HERE</span>
            <h2>A little closer,<br />wherever you are.</h2>
            <p>Keep your people in the loop with a calmer space to chat, share, and catch up.</p>
          </div>
          <img className="auth-illustration" src={authIllustration} alt="Two teammates sharing a conversation in Huddle" />
          <div className="auth-promo-foot"><i aria-hidden="true" /> Made for your crew</div>
        </section>

        <form className="auth-form" onSubmit={submit}>
          <div className="auth-brand">
            <span className="auth-brand-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" fill="none">
                <path d="M17 5h8a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-2l-4 3v-3h-2a4 4 0 0 1-4-4V9a4 4 0 0 1 4-4Z" fill="#9CC8FF" />
                <path d="M7 11h9a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4h-3l-4 3v-3H7a4 4 0 0 1-4-4v-5a4 4 0 0 1 4-4Z" fill="white" />
                <circle cx="9" cy="18" r="1" fill="#2466C4" /><circle cx="12" cy="18" r="1" fill="#2466C4" /><circle cx="15" cy="18" r="1" fill="#2466C4" />
              </svg>
            </span>
            <span>Huddle</span>
          </div>
          <div className="auth-heading">
            <span className="auth-kicker">YOUR SPACE, IN SYNC</span>
            <h1>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
            <p className="muted">{mode === 'login' ? 'Sign in to pick up where your conversations left off.' : 'Create an account and bring your people together.'}</p>
          </div>

          <div className="auth-field">
            <label htmlFor="auth-username">Username</label>
            <input id="auth-username" name="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus required />
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>
            <div className="auth-password-control">
              <input id="auth-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3 21 21M10.6 10.7a2 2 0 0 0 2.7 2.7"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.2 0 8.8 4.4 9.8 6.5a1.2 1.2 0 0 1 0 1c-.4.9-1.3 2.1-2.5 3.2M6.2 6.2c-2 1.3-3.4 3.1-4 4.8a1.2 1.2 0 0 0 0 1c.9 2.1 4.6 6.5 9.8 6.5 1 0 2-.2 2.8-.5"/></svg>
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.2 12s3.6-6.5 9.8-6.5 9.8 6.5 9.8 6.5-3.6 6.5-9.8 6.5S2.2 12 2.2 12Z"/><circle cx="12" cy="12" r="2.7"/></svg>
                )}
              </button>
            </div>
          </div>

          {error && <div className="error auth-error" role="alert">{error}</div>}

          <button className="primary" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}
            <span aria-hidden="true">↗</span>
          </button>

          <button type="button" className="link auth-switch" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
            {mode === 'login' ? <>New to Huddle? <strong>Create an account</strong></> : <>Already have an account? <strong>Log in</strong></>}
          </button>
        </form>
      </div>
    </Gradient>
  );
}
