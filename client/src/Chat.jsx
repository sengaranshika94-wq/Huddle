import { useEffect, useRef, useState } from 'react';
import { api } from './api';

const timeOf = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function Chat({ user, socket, onLogout }) {
  const [rooms, setRooms] = useState([]);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [online, setOnline] = useState([]);
  const [typing, setTyping] = useState({}); // roomId -> [usernames]
  const [text, setText] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [roomError, setRoomError] = useState('');

  const activeRef = useRef(null);
  activeRef.current = active;
  const listRef = useRef(null);
  const scrollMode = useRef('bottom'); // 'bottom' | 'keep'
  const prevHeight = useRef(0);
  const typingTimer = useRef(null);

  // Initial data + socket listeners
  useEffect(() => {
    api('/rooms').then(setRooms).catch(() => {});

    const onMessage = (msg) => {
      if (msg.room === activeRef.current?._id) {
        scrollMode.current = 'bottom';
        setMessages((prev) => [...prev, msg]);
      }
    };
    const onPresence = (list) => setOnline(list);
    const onRoomCreated = (room) => setRooms((prev) => (prev.some((r) => r._id === room._id) ? prev : [...prev, room]));
    const onTyping = ({ roomId, username, isTyping }) => {
      if (username === user.username) return;
      setTyping((prev) => {
        const current = new Set(prev[roomId] || []);
        isTyping ? current.add(username) : current.delete(username);
        return { ...prev, [roomId]: [...current] };
      });
    };

    socket.on('message:new', onMessage);
    socket.on('presence', onPresence);
    socket.on('room:created', onRoomCreated);
    socket.on('typing', onTyping);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('presence', onPresence);
      socket.off('room:created', onRoomCreated);
      socket.off('typing', onTyping);
    };
  }, [socket, user.username]);

  // Re-join the active room after a reconnect
  useEffect(() => {
    const rejoin = () => activeRef.current && socket.emit('room:join', activeRef.current._id);
    socket.on('connect', rejoin);
    return () => socket.off('connect', rejoin);
  }, [socket]);

  // Scroll handling: stick to bottom for new messages, keep position when loading older ones
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (scrollMode.current === 'bottom') el.scrollTop = el.scrollHeight;
    else el.scrollTop = el.scrollHeight - prevHeight.current;
  }, [messages]);

  async function openRoom(room) {
    if (active?._id === room._id) return;
    if (active) socket.emit('room:leave', active._id);
    setActive(room);
    setMessages([]);
    socket.emit('room:join', room._id);
    const data = await api(`/rooms/${room._id}/messages`);
    scrollMode.current = 'bottom';
    setMessages(data.messages);
    setHasMore(data.hasMore);
  }

  async function loadOlder() {
    if (!messages.length) return;
    prevHeight.current = listRef.current.scrollHeight;
    scrollMode.current = 'keep';
    const data = await api(`/rooms/${active._id}/messages?before=${messages[0].createdAt}`);
    setMessages((prev) => [...data.messages, ...prev]);
    setHasMore(data.hasMore);
  }

  function send(e) {
    e.preventDefault();
    if (!text.trim() || !active) return;
    socket.emit('message:send', { roomId: active._id, text }, (res) => {
      if (res?.error) alert(res.error);
    });
    setText('');
    clearTimeout(typingTimer.current);
    socket.emit('typing', { roomId: active._id, isTyping: false });
  }

  function onType(e) {
    setText(e.target.value);
    if (!active) return;
    socket.emit('typing', { roomId: active._id, isTyping: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket.emit('typing', { roomId: active._id, isTyping: false }), 1500);
  }

  async function createRoom(e) {
    e.preventDefault();
    setRoomError('');
    try {
      const room = await api('/rooms', { method: 'POST', body: { name: newRoom } });
      setRooms((prev) => (prev.some((r) => r._id === room._id) ? prev : [...prev, room]));
      setNewRoom('');
      openRoom(room);
    } catch (err) {
      setRoomError(err.message);
    }
  }

  const typers = (active && typing[active._id]) || [];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="me">
          <div>
            <strong>{user.username}</strong>
            <span className="dot on" />
          </div>
          <button className="link light" onClick={onLogout}>Log out</button>
        </div>

        <h3>Rooms</h3>
        <ul className="rooms">
          {rooms.map((r) => (
            <li key={r._id} className={active?._id === r._id ? 'active' : ''} onClick={() => openRoom(r)}>
              # {r.name}
            </li>
          ))}
          {!rooms.length && <li className="empty">No rooms yet. Create the first one below.</li>}
        </ul>

        <form className="new-room" onSubmit={createRoom}>
          <input placeholder="New room name" value={newRoom} onChange={(e) => setNewRoom(e.target.value)} />
          <button>Add</button>
        </form>
        {roomError && <div className="error small">{roomError}</div>}

        <h3>Online ({online.length})</h3>
        <ul className="online">
          {online.map((name) => (
            <li key={name}><span className="dot on" /> {name}</li>
          ))}
        </ul>
      </aside>

      <main className="panel">
        {!active ? (
          <div className="placeholder">Pick a room on the left to start chatting.</div>
        ) : (
          <>
            <header># {active.name}</header>
            <div className="messages" ref={listRef}>
              {hasMore && <button className="link center" onClick={loadOlder}>Load older messages</button>}
              {!messages.length && <div className="placeholder small">No messages yet. Say hello.</div>}
              {messages.map((m) => {
                const mine = m.sender._id === user.id || m.sender.username === user.username;
                return (
                  <div key={m._id} className={`msg ${mine ? 'mine' : ''}`}>
                    {!mine && <div className="who">{m.sender.username}</div>}
                    <div className="bubble">{m.text}</div>
                    <div className="time">{timeOf(m.createdAt)}</div>
                  </div>
                );
              })}
            </div>
            <div className="typing">{typers.length ? `${typers.join(', ')} ${typers.length > 1 ? 'are' : 'is'} typing…` : ''}</div>
            <form className="composer" onSubmit={send}>
              <input placeholder={`Message #${active.name}`} value={text} onChange={onType} maxLength={2000} />
              <button className="primary">Send</button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
