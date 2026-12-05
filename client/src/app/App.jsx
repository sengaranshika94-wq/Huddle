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
      <Chat user={user} socket={socket} onLogout={logout} />
    </ErrorBoundary>
  );
  if (showAuth) return <Auth onAuth={login} />;
  return <Landing onLogin={() => setShowAuth(true)} onSignup={() => setShowAuth(true)} />;
}
