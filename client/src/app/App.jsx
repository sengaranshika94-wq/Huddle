import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { SERVER_URL, setAuthToken } from '../services/api.js';
import Landing from '../features/landing/Landing.jsx';
import Auth from '../features/auth/Auth.jsx';
import Chat from '../features/chat/Chat.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [socket, setSocket] = useState(null);
  const [showAuth, setShowAuth] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('huddle-theme') || 'system');
  const [systemPrefersDark, setSystemPrefersDark] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const updateSystemTheme = (event) => setSystemPrefersDark(event.matches);
    media.addEventListener('change', updateSystemTheme);
    return () => media.removeEventListener('change', updateSystemTheme);
  }, []);

  const activeTheme = theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    if (user) document.title = 'Chat | Huddle';
    else if (!showAuth) document.title = 'Home | Huddle';
  }, [user, showAuth]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', activeTheme === 'dark');
  }, [activeTheme]);

  function toggleTheme(requestedTheme) {
    const nextTheme = requestedTheme ?? (activeTheme === 'dark' ? 'light' : 'dark');
    localStorage.setItem('huddle-theme', nextTheme);
    setTheme(nextTheme);
  }

  // Open one socket connection per logged-in session
  useEffect(() => {
    if (!user) return;
    if (!token) return logout();
    setAuthToken(token);
    const s = io(SERVER_URL, { auth: { token } });
    s.on('connect_error', (err) => {
      if (err.message === 'Unauthorized') logout();
    });
    setSocket(s);
    return () => s.disconnect();
  }, [user, token]);

  function login({ token, user }) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setAuthToken(token);
    setToken(token);
    setUser(user);
    setShowAuth(false);
  }

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setSocket(null);
    setShowAuth(false);
  }

  if (user && !socket) return <div className="splash">Connecting…</div>;
  if (user) return (
    <ErrorBoundary>
      <Chat user={user} socket={socket} onLogout={logout} theme={activeTheme} onToggleTheme={toggleTheme} />
    </ErrorBoundary>
  );
  if (showAuth) return <Auth onAuth={login} />;
  return <Landing onLogin={() => setShowAuth(true)} onSignup={() => setShowAuth(true)} />;
}
