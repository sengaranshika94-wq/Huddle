import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { SERVER_URL, setAuthToken } from './api';
import Auth from './Auth.jsx';
import Chat from './Chat.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  // Keep this tab's token in state so the socket and REST calls always use the
  // same identity, even if another tab logs into a different account.
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [socket, setSocket] = useState(null);

  // Open one socket connection per logged-in session
  useEffect(() => {
    if (!user) return;
    // A saved user without a token means the session was cleared elsewhere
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
  }

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setSocket(null);
  }

  if (!user) return <Auth onAuth={login} />;
  if (!socket) return <div className="splash">Connecting…</div>;
  return (
    <ErrorBoundary>
      <Chat user={user} socket={socket} onLogout={logout} />
    </ErrorBoundary>
  );
}
