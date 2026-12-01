import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { SERVER_URL } from './api';
import Auth from './Auth.jsx';
import Chat from './Chat.jsx';

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'));
  const [socket, setSocket] = useState(null);

  // Open one socket connection per logged-in session
  useEffect(() => {
    if (!user) return;
    const s = io(SERVER_URL, { auth: { token: localStorage.getItem('token') } });
    s.on('connect_error', (err) => {
      if (err.message === 'Unauthorized') logout();
    });
    setSocket(s);
    return () => s.disconnect();
  }, [user]);

  function login({ token, user }) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  }

  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setSocket(null);
  }

  if (!user) return <Auth onAuth={login} />;
  if (!socket) return <div className="splash">Connecting…</div>;
  return <Chat user={user} socket={socket} onLogout={logout} />;
}
