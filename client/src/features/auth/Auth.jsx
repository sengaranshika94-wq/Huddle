import { useState } from 'react';
import { api } from '../../services/api.js';
import Gradient from '../../lib/gradient/Gradient.jsx';

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
      <form className="auth-card" onSubmit={submit}>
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
          <input id="auth-password" name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required />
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
    </Gradient>
  );
}
