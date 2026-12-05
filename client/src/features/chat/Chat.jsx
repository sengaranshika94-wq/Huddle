import { useEffect, useRef, useState } from 'react';
import { ThemeToggler } from '@animate-ui/react/primitives/effects/theme-toggler';
import { api } from '../../services/api.js';

const timeOf = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// A message's sender can be a populated object, a bare id, or null (deleted account)
const senderIdOf = (m) => String(m?.sender?._id ?? m?.sender ?? '');

// Turn the /reads response into a userId -> lastReadMessage map
const readsToMap = (reads) => {
  const map = {};
  for (const r of reads) {
    if (r?.user?._id) map[String(r.user._id)] = r.lastReadMessage;
  }
  return map;
};

function PrivateRoomMark() {
  return <span className="lock-emoji" role="img" aria-label="Private room" title="Private room">🔒</span>;
}

function SidebarHeading({ icon, children }) {
  return (
    <h3>
      <img className="sidebar-section-icon" src={`/icons/3dicons/${icon}.png`} alt="" aria-hidden="true" />
      <span>{children}</span>
    </h3>
  );
}

export default function Chat({ user, socket, onLogout, theme, onToggleTheme }) {
  const [rooms, setRooms] = useState([]); // rooms I'm a member of
  const [unreadByRoom, setUnreadByRoom] = useState({}); // roomId -> unread count
  const [browse, setBrowse] = useState([]); // public rooms I can join
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [online, setOnline] = useState([]);
  const [typing, setTyping] = useState({}); // roomId -> [usernames]
  const [text, setText] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [newRoomPrivate, setNewRoomPrivate] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [invites, setInvites] = useState([]); // my pending invites
  const [inviteName, setInviteName] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [inviteNotice, setInviteNotice] = useState('');
  const [members, setMembers] = useState([]); // members of the active room
  const [membersOpen, setMembersOpen] = useState(false);
  const [readsByUser, setReadsByUser] = useState({}); // userId -> lastReadMessage (string or null)
  const [membersError, setMembersError] = useState('');
  const [memberActionError, setMemberActionError] = useState('');

  useEffect(() => {
    if (!inviteNotice) return undefined;
    const timeout = window.setTimeout(() => setInviteNotice(''), 2000);
    return () => window.clearTimeout(timeout);
  }, [inviteNotice]);

  useEffect(() => {
    if (!inviteError) return undefined;
    const timeout = window.setTimeout(() => setInviteError(''), 4000);
    return () => window.clearTimeout(timeout);
  }, [inviteError]);

  const activeRef = useRef(null);
  activeRef.current = active;
  const messagesRef = useRef([]);
  messagesRef.current = messages;
  const roomsRef = useRef([]);
  roomsRef.current = rooms;
  const markReadRef = useRef(() => {});
  const loadMembersRef = useRef(() => {});
  const openRoomRef = useRef(null);
  const messageLoadId = useRef(0);
  const listRef = useRef(null);
  const scrollMode = useRef('bottom'); // 'bottom' | 'keep'
  const prevHeight = useRef(0);
  const typingTimer = useRef(null);

  // Initial data + socket listeners
  useEffect(() => {
    api('/rooms')
      .then((list) => {
        setRooms(list);
        // Counts are computed server-side (Message.countDocuments), so a reload
        // shows the same numbers whatever this tab was doing before
        setUnreadByRoom(Object.fromEntries(list.map((r) => [r._id, r.unread || 0])));
      })
      .catch(() => {});
    api('/rooms/browse').then(setBrowse).catch(() => {});
    api('/invites').then(setInvites).catch(() => {});

    const onMessage = (msg) => {
      const isActive = msg.room === activeRef.current?._id;
      const visible = document.visibilityState === 'visible';
      const mine =
        senderIdOf(msg) === String(user.id) || msg.sender?.username === user.username;

      if (isActive) {
        scrollMode.current = 'bottom';
        setMessages((prev) => [...prev, msg]);
      }

      // Messages I sent myself never count as unread for me
      if (mine) return;

      if (isActive && visible) {
        // I'm looking at this room, so move the server-side read pointer
        markReadRef.current(msg.room, msg._id);
      } else if (!isActive) {
        // Message landed in a room I'm not viewing: bump its badge live
        setUnreadByRoom((prev) => ({ ...prev, [msg.room]: (prev[msg.room] || 0) + 1 }));
      }
    };
    // This tab, or another tab, moved the read pointer forward
    const onReadUpdated = ({ roomId } = {}) => {
      if (!roomId) return;
      setUnreadByRoom((prev) => (prev[roomId] ? { ...prev, [roomId]: 0 } : prev));
    };
    const onPresence = (list) => setOnline(list);
    const onRoomCreated = (room) => {
      // A DM is private to its two members: always add it to my rooms, never
      // to the browse list. Dedupe by _id so a race with the POST response or
      // a second tab cannot add it twice.
      if (room.type === 'dm') {
        setRooms((prev) => (prev.some((r) => r._id === room._id) ? prev : [...prev, room]));
        return;
      }
      // Only public rooms are broadcast by the server, and only the creator is
      // a member at creation time. createdBy is used purely to route the room
      // into the right list; it grants no access (the server decides that).
      const joined = String(room.createdBy) === String(user.id);
      const set = joined ? setRooms : setBrowse;
      set((prev) => (prev.some((r) => r._id === room._id) ? prev : [...prev, room]));
    };
    const onTyping = ({ roomId, username, isTyping }) => {
      if (username === user.username) return;
      setTyping((prev) => {
        const current = new Set(prev[roomId] || []);
        isTyping ? current.add(username) : current.delete(username);
        return { ...prev, [roomId]: [...current] };
      });
    };
    const onInvite = (invite) => {
      if (!invite?._id) return;
      setInvites((prev) => (prev.some((i) => i._id === invite._id) ? prev : [invite, ...prev]));
    };
    // I left, was removed, or the room was deleted: drop it everywhere. A room
    // that is not in my list must not keep a badge or stay on screen.
    const onRoomRemoved = ({ roomId } = {}) => {
      if (!roomId) return;
      setRooms((prev) => prev.filter((r) => r._id !== roomId));
      setUnreadByRoom((prev) => {
        if (!(roomId in prev)) return prev;
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
      if (activeRef.current?._id !== roomId) return;
      // The open room just vanished: move to the next one, or to the placeholder
      openRoomRef.current?.(roomsRef.current.find((r) => r._id !== roomId) || null);
    };
    // Someone joined, left or was removed: refresh the panel from the server
    const onMembersChanged = ({ roomId } = {}) => {
      if (!roomId || roomId !== activeRef.current?._id) return;
      loadMembersRef.current(roomId);
      // A member may have left, so reload reads so removed users disappear
      api(`/rooms/${roomId}/reads`)
        .then((reads) => setReadsByUser(readsToMap(reads)))
        .catch(() => {});
    };
    // A member moved their read pointer; update the local readsByUser for that user
    const onRoomRead = ({ roomId, userId, messageId } = {}) => {
      if (!roomId || !userId || roomId !== activeRef.current?._id) return;
      setReadsByUser((prev) => ({ ...prev, [String(userId)]: messageId }));
    };

    socket.on('message:new', onMessage);
    socket.on('presence', onPresence);
    socket.on('room:created', onRoomCreated);
    socket.on('typing', onTyping);
    socket.on('invite:received', onInvite);
    socket.on('read_updated', onReadUpdated);
    socket.on('room:removed', onRoomRemoved);
    socket.on('room:members_changed', onMembersChanged);
    socket.on('room:read', onRoomRead);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('presence', onPresence);
      socket.off('room:created', onRoomCreated);
      socket.off('typing', onTyping);
      socket.off('invite:received', onInvite);
      socket.off('read_updated', onReadUpdated);
      socket.off('room:removed', onRoomRemoved);
      socket.off('room:members_changed', onMembersChanged);
      socket.off('room:read', onRoomRead);
    };
  }, [socket, user.username, user.id]);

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
    if (scrollMode.current === 'bottom') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      const scrollBehavior = el.style.scrollBehavior;
      el.style.scrollBehavior = 'auto';
      el.scrollTop = el.scrollHeight - prevHeight.current;
      el.style.scrollBehavior = scrollBehavior;
    }
  }, [messages]);

  // Also keep the view at the bottom when the Seen label appears, so it is visible
  useEffect(() => {
    const el = listRef.current;
    if (el && scrollMode.current === 'bottom') el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [readsByUser]);

  // Clearing the badge is instant locally; the server pointer only moves while
  // this tab is visible, so a hidden tab never silently consumes messages.
  function markRead(roomId, messageId) {
    setUnreadByRoom((prev) => (prev[roomId] ? { ...prev, [roomId]: 0 } : prev));
    if (!messageId || document.visibilityState !== 'visible') return;
    socket.emit('mark_read', { roomId, messageId }, () => {});
  }
  markReadRef.current = markRead;

  // Coming back to a visible tab reads whatever is open in front of the user
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const room = activeRef.current;
      const last = messagesRef.current[messagesRef.current.length - 1];
      if (room && last) markReadRef.current(room._id, last._id);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  async function openRoom(room) {
    // No room to open: used when the open room disappears from under us
    if (!room) {
      messageLoadId.current += 1;
      setActive(null);
      setMessages([]);
      setMessagesLoading(false);
      setHasMore(false);
      return;
    }
    if (active?._id === room._id) return;
    const loadId = ++messageLoadId.current;
    // No room:leave here: the socket stays subscribed to every room I belong to,
    // which is how background rooms keep counting while I read this one.
    setActive(room);
    setMessages([]);
    setMessagesLoading(true);
    markRead(room._id, null); // opening a room clears its badge right away
    setRoomError('');
    setInviteError('');
    setInviteNotice('');
    setMemberActionError('');
    socket.emit('room:join', room._id, (res) => {
      if (res?.error) setRoomError(res.error);
    });
    try {
      const data = await api(`/rooms/${room._id}/messages`);
      if (loadId !== messageLoadId.current) return;
      scrollMode.current = 'bottom';
      setMessages(data.messages);
      setHasMore(data.hasMore);
      // Remember up to the newest message the server returned
      markRead(room._id, data.messages[data.messages.length - 1]?._id);
    } catch (err) {
      if (loadId !== messageLoadId.current) return;
      setRoomError(err.message);
      setHasMore(false);
    } finally {
      if (loadId === messageLoadId.current) setMessagesLoading(false);
    }
  }
  // Socket listeners are registered once, so they call the latest version
  openRoomRef.current = openRoom;

  async function loadMembers(roomId) {
    try {
      const list = await api(`/rooms/${roomId}/members`);
      setMembers(list);
      setMembersError('');
    } catch (err) {
      setMembers([]);
      setMembersError(err.message);
    }
  }
  loadMembersRef.current = loadMembers;

  // The member list and read pointers always come from the server
  useEffect(() => {
    setReadsByUser({});
    if (!active) {
      setMembers([]);
      setMembersError('');
      return;
    }
    loadMembersRef.current(active._id);
    // Load read pointers when the room opens so Seen labels can render
    api(`/rooms/${active._id}/reads`)
      .then((reads) => setReadsByUser(readsToMap(reads)))
      .catch(() => {});
  }, [active?._id]);

  async function leaveRoom() {
    if (!active) return;
    if (!confirm(`Leave #${active.name}?`)) return;
    setMemberActionError('');
    try {
      await api(`/rooms/${active._id}/leave`, { method: 'POST' });
      // The room:removed handler drops it from my list once the server emits
    } catch (err) {
      setMemberActionError(err.message);
    }
  }

  async function removeMember(member) {
    if (!active) return;
    if (!confirm(`Remove ${member.user.username} from #${active.name}?`)) return;
    setMemberActionError('');
    try {
      await api(`/rooms/${active._id}/members/${member.user._id}`, { method: 'DELETE' });
      // The server also broadcasts room:members_changed; refetching here keeps
      // the owner's panel correct even if the socket update is delayed.
      loadMembers(active._id);
    } catch (err) {
      setMemberActionError(err.message);
    }
  }

  async function deleteRoom() {
    if (!active) return;
    if (!confirm(`Delete #${active.name}? This deletes the room for everyone.`)) return;
    setMemberActionError('');
    try {
      await api(`/rooms/${active._id}`, { method: 'DELETE' });
      // The server emits room:removed to every member still in the channel
    } catch (err) {
      setMemberActionError(err.message);
    }
  }

  async function startDm(member) {
    if (!member?.user?._id) return;
    setMemberActionError('');
    try {
      const room = await api('/dms', { method: 'POST', body: { userId: member.user._id } });
      setRooms((prev) => (prev.some((r) => r._id === room._id) ? prev : [...prev, room]));
      setUnreadByRoom((prev) => (room._id in prev ? prev : { ...prev, [room._id]: room.unread || 0 }));
      openRoom(room);
    } catch (err) {
      setMemberActionError(err.message);
    }
  }

  async function joinRoom(room) {
    setRoomError('');
    try {
      const joined = await api(`/rooms/${room._id}/join`, { method: 'POST' });
      setBrowse((prev) => prev.filter((r) => r._id !== room._id));
      setRooms((prev) => (prev.some((r) => r._id === room._id) ? prev : [...prev, joined]));
      openRoom(joined);
    } catch (err) {
      setRoomError(err.message);
    }
  }

  async function acceptInvite(invite) {
    setRoomError('');
    try {
      const room = await api(`/invites/${invite._id}/accept`, { method: 'POST' });
      setInvites((prev) => prev.filter((i) => i._id !== invite._id));
      setRooms((prev) => (prev.some((r) => r._id === room._id) ? prev : [...prev, room]));
      openRoom(room);
    } catch (err) {
      setRoomError(err.message);
    }
  }

  async function declineInvite(invite) {
    setRoomError('');
    try {
      await api(`/invites/${invite._id}/decline`, { method: 'POST' });
      setInvites((prev) => prev.filter((i) => i._id !== invite._id));
    } catch (err) {
      setRoomError(err.message);
    }
  }

  async function inviteUser(e) {
    e.preventDefault();
    if (!active || !inviteName.trim()) return;
    setInviteError('');
    setInviteNotice('');
    const username = inviteName.trim();
    try {
      await api(`/rooms/${active._id}/invites`, {
        method: 'POST',
        body: { username },
      });
      setInviteName('');
      setInviteNotice(`Invite sent to ${username}.`);
    } catch (err) {
      setInviteError(err.message);
    }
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
      const room = await api('/rooms', {
        method: 'POST',
        body: { name: newRoom, isPrivate: newRoomPrivate },
      });
      setRooms((prev) => (prev.some((r) => r._id === room._id) ? prev : [...prev, room]));
      setNewRoom('');
      setNewRoomPrivate(false);
      openRoom(room);
    } catch (err) {
      setRoomError(err.message);
    }
  }

  const typers = (active && typing[active._id]) || [];
  const isDm = active?.type === 'dm';
  const otherName = active?.otherUser?.username || 'Deleted user';
  const roomList = rooms.filter((r) => r.type !== 'dm');
  const dmList = rooms.filter((r) => r.type === 'dm');

  // My most recent message in the open room: the Seen label is attached to it
  let myLatestMessage = null;
  if (active) {
    for (const m of messages) {
      if (senderIdOf(m) !== String(user.id)) continue;
      if (!myLatestMessage || String(m._id) > String(myLatestMessage._id)) myLatestMessage = m;
    }
  }

  // How many OTHER members have read at least up to my latest message
  let seenCount = 0;
  if (myLatestMessage) {
    const myId = String(user.id);
    for (const [uid, lastRead] of Object.entries(readsByUser)) {
      if (uid === myId || !lastRead) continue;
      if (String(lastRead) >= String(myLatestMessage._id)) seenCount += 1;
    }
  }

  const myMembership = members.find((m) => String(m.user._id) === String(user.id));
  const iAmOwner = myMembership
    ? myMembership.role === 'owner'
    : String(active?.createdBy) === String(user.id);
  const owner = members.find((m) => m.role === 'owner');
  const avatarColorByName = new Map();
  const colorForMemberIndex = (index) => `hsl(${Math.round(index * 137.508) % 360} 62% 46%)`;
  members.forEach((member, index) => {
    if (member.user?.username) avatarColorByName.set(member.user.username, colorForMemberIndex(index));
  });
  messages.forEach((message) => {
    const name = message.sender?.username || (senderIdOf(message) === String(user.id) ? user.username : 'Deleted user');
    if (!avatarColorByName.has(name)) avatarColorByName.set(name, colorForMemberIndex(avatarColorByName.size));
  });

  return (
    <div className="app" data-theme={theme}>
      <aside className="sidebar">
        <div className="me">
          <div className="sidebar-profile">
            <span className="sidebar-brand-mark" aria-hidden="true">
              <svg viewBox="0 0 44 44" fill="none">
                <path d="M22 5.5h11.5a5.5 5.5 0 0 1 5.5 5.5v6a5.5 5.5 0 0 1-5.5 5.5h-3.3l-5 4v-4h-3.2a5.5 5.5 0 0 1-5.5-5.5v-6A5.5 5.5 0 0 1 22 5.5Z" fill="#9CCBFF" />
                <path d="M9.5 14h13a5.5 5.5 0 0 1 5.5 5.5v7a5.5 5.5 0 0 1-5.5 5.5h-4l-5.5 4v-4h-3.5A5.5 5.5 0 0 1 4 26.5v-7A5.5 5.5 0 0 1 9.5 14Z" fill="white" />
                <circle cx="11.5" cy="23.5" r="1.5" fill="#3976D5" /><circle cx="16.5" cy="23.5" r="1.5" fill="#3976D5" /><circle cx="21.5" cy="23.5" r="1.5" fill="#3976D5" />
              </svg>
            </span>
            <span className="sidebar-profile-copy">
              <strong>Huddle</strong>
              <small><i className="dot on" />{user.username}</small>
            </span>
          </div>
          <ThemeToggler theme={theme} resolvedTheme={theme} setTheme={onToggleTheme} direction="ltr">
            {({ effective, toggleTheme }) => (
          <button
            type="button"
            className="theme-toggle"
            onClick={() => toggleTheme(effective === 'dark' ? 'light' : 'dark')}
            title={`Switch to ${effective === 'dark' ? 'light' : 'dark'} theme`}
            aria-label={`Switch to ${effective === 'dark' ? 'light' : 'dark'} theme`}
          >
            {effective === 'dark' ? (
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>
            ) : (
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.7 8.7 0 1 0 20.5 15.2Z"/></svg>
            )}
          </button>
            )}
          </ThemeToggler>
          <button className="link light" onClick={onLogout}>Log out</button>
        </div>

        <SidebarHeading icon="hash">Your rooms</SidebarHeading>
        <ul className="rooms">
          {roomList.map((r) => (
            <li key={r._id} className={active?._id === r._id ? 'active' : ''} onClick={() => openRoom(r)}>
              <span className="sidebar-row-label">
                <span className="sidebar-room-name"># {r.name}{r.isPrivate && <PrivateRoomMark />}</span>
              </span>
              {unreadByRoom[r._id] > 0 && (
                <span className="badge" title={`${unreadByRoom[r._id]} unread messages`}>
                  {unreadByRoom[r._id] > 99 ? '99+' : unreadByRoom[r._id]}
                </span>
              )}
            </li>
          ))}
          {!roomList.length && <li className="empty">No rooms yet. Create one below or browse public rooms.</li>}
        </ul>

        <SidebarHeading icon="chat">Direct messages</SidebarHeading>
        <ul className="rooms">
          {dmList.map((r) => (
            <li key={r._id} className={active?._id === r._id ? 'active' : ''} onClick={() => openRoom(r)}>
              <span className="sidebar-row-label">
                <span className="sidebar-room-name">{r.otherUser?.username || 'Deleted user'}</span>
              </span>
              {unreadByRoom[r._id] > 0 && (
                <span className="badge" title={`${unreadByRoom[r._id]} unread messages`}>
                  {unreadByRoom[r._id] > 99 ? '99+' : unreadByRoom[r._id]}
                </span>
              )}
            </li>
          ))}
          {!dmList.length && <li className="empty">No direct messages yet.</li>}
        </ul>

        <SidebarHeading icon="bell">Invites</SidebarHeading>
        <ul className="rooms invites">
          {invites.map((inv) => (
            <li key={inv._id}>
              <button type="button" className="invite-room-button" onClick={() => acceptInvite(inv)}>
                # {inv.room?.name || 'Room'}
                {inv.room?.isPrivate && <PrivateRoomMark />}
                {inv.invitedBy?.username && <span className="invite-by"> · by {inv.invitedBy.username}</span>}
              </button>
              <span className="invite-actions">
                <button className="link join" onClick={() => acceptInvite(inv)}>Accept</button>
                <button className="link" onClick={() => declineInvite(inv)}>Decline</button>
              </span>
            </li>
          ))}
          {!invites.length && <li className="empty">No pending invites.</li>}
        </ul>

        <SidebarHeading icon="hash">Browse rooms</SidebarHeading>
        <ul className="rooms browse">
          {browse.filter((r) => r.type !== 'dm').map((r) => (
            <li key={r._id}>
              <button type="button" className="room-browse-name" onClick={() => joinRoom(r)}># {r.name}</button>
              <button className="link join" onClick={() => joinRoom(r)}>Join</button>
            </li>
          ))}
          {!browse.length && <li className="empty">No public rooms to join.</li>}
        </ul>

        <form className="new-room" onSubmit={createRoom}>
          <input placeholder="New room name" value={newRoom} onChange={(e) => setNewRoom(e.target.value)} />
          <button>Add</button>
        </form>
        <label className="room-opt">
          <input
            type="checkbox"
            checked={newRoomPrivate}
            onChange={(e) => setNewRoomPrivate(e.target.checked)}
          />
          Private (invite only)
        </label>
        {roomError && <div className="error small">{roomError}</div>}

        <SidebarHeading icon="tick">Online ({online.length})</SidebarHeading>
        <ul className="online">
          {online.map((name) => (
            <li key={name}>
              <span className="online-avatar" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
              <span className="online-name">{name}</span>
              <span className="online-indicator" title="Online" aria-label="Online" />
            </li>
          ))}
        </ul>
      </aside>

      <main className="panel">
        {!active ? (
          <div className="empty-chat-state">
            <div className="empty-chat-art" aria-hidden="true">
              <span className="empty-chat-bubble empty-chat-bubble-one">•••</span>
              <span className="empty-chat-bubble empty-chat-bubble-two">•••</span>
              <span className="empty-chat-orbit">✦</span>
            </div>
            <h2>Find your people</h2>
            <p>Choose a room from the sidebar and pick up the conversation.</p>
          </div>
        ) : (
          <div className="room-view">
            <div className="chat-col">
              <header className="room-header">
                <span>
                  {isDm ? (
                    <span className="dm-room-heading">
                      <span className="dm-room-avatar" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none">
                          <circle cx="12" cy="8" r="3.5" />
                          <path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" />
                        </svg>
                      </span>
                      <span>{otherName}</span>
                    </span>
                  ) : (
                    <>
                      # {active.name}
                      {active.isPrivate && <PrivateRoomMark />}
                      {owner && <span className="owner-line"> · owned by {owner.user.username}</span>}
                    </>
                  )}
                </span>
                <span className="room-actions">
                  {!isDm && active.isPrivate && (
                    <form className="invite-form" onSubmit={inviteUser}>
                      <input
                        placeholder="Invite username"
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                      />
                      <button className="primary">Invite</button>
                    </form>
                  )}
                  {!isDm && (
                    <button
                      className={`members-toggle ${membersOpen ? 'on' : ''}`}
                      onClick={() => setMembersOpen((open) => !open)}
                    >
                      Members ({members.length})
                    </button>
                  )}
                </span>
              </header>
              {(inviteError || inviteNotice) && (
                <div className={`invite-feedback ${inviteError ? 'bad' : 'ok'}`} role={inviteError ? 'alert' : 'status'}>
                  {inviteError || inviteNotice}
                </div>
              )}
              <div className="messages" ref={listRef}>
                {hasMore && <button className="link center" onClick={loadOlder}>Load older messages</button>}
                {messagesLoading ? (
                  <div className="message-loading" role="status" aria-live="polite">
                    <span className="message-loading-spinner" aria-hidden="true" />
                    <span>Loading messages…</span>
                  </div>
                ) : !messages.length && (
                  <div className="empty-chat-state empty-chat-state-room">
                    <div className="empty-chat-art" aria-hidden="true">
                      <span className="empty-chat-bubble empty-chat-bubble-one">•••</span>
                      <span className="empty-chat-bubble empty-chat-bubble-two">•••</span>
                      <span className="empty-chat-orbit">✦</span>
                    </div>
                    <h2>Start the conversation</h2>
                    <p>{isDm ? <>Send the first message to <strong>{otherName}</strong>.</> : <>Send the first message in <strong>#{active.name}</strong>.</>}</p>
                  </div>
                )}
                {messages.map((m) => {
                  // sender can be null when the author's account was deleted
                  const mine = senderIdOf(m) === String(user.id);
                  const senderName = m.sender?.username || (mine ? user.username : 'Deleted user');
                  const showSeen =
                    mine && myLatestMessage && m._id === myLatestMessage._id && seenCount > 0;
                  return (
                    <div key={m._id} className={`msg ${mine ? 'mine' : ''}`}>
                      {!mine && (
                        <span className="msg-avatar" style={{ '--member-color': avatarColorByName.get(senderName) }} aria-hidden="true">
                          <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5" /><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0" /></svg>
                        </span>
                      )}
                      <div className="msg-content">
                        {!mine && <div className="who">{senderName}</div>}
                        <div className="bubble">{m.text}</div>
                        <div className="time">{timeOf(m.createdAt)}</div>
                        {showSeen && (
                          <div className="msg-seen">
                            {members.length === 2 ? 'Seen' : `Seen by ${seenCount}`}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="typing" aria-live="polite">
                {typers.length > 0 && (
                  <span className="typing-indicator" role="status">
                    <span>{typers.join(', ')} {typers.length > 1 ? 'are' : 'is'} typing</span>
                    <span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>
                  </span>
                )}
              </div>
              <form className="composer" onSubmit={send}>
                <input
                  placeholder={isDm ? `Message ${otherName}` : `Message #${active.name}`}
                  value={text}
                  onChange={onType}
                  maxLength={2000}
                />
                <button className="primary">Send</button>
              </form>
            </div>

            {membersOpen && !isDm && (
              <aside className="members-panel">
                <div className="members-head">
                  <span className="members-title"><strong>Members</strong><small>{members.length} in this room</small></span>
                  <button className="link" onClick={() => setMembersOpen(false)}>Close</button>
                </div>
                {membersError && <div className="error small">{membersError}</div>}
                {memberActionError && <div className="error small">{memberActionError}</div>}
                <ul className="member-list">
                  {members.map((m, index) => {
                    const mine = String(m.user._id) === String(user.id);
                    return (
                      <li key={m.user._id} className={`member-row ${m.role === 'owner' ? 'is-owner' : ''}`} style={{ '--member-hue': `${(index * 137.508) % 360}` }}>
                        <span className="member-name">
                          <span className="member-avatar" aria-hidden="true">{m.user.username.slice(0, 1).toUpperCase()}</span>
                          <span className="member-identity"><strong>{m.user.username}</strong>{mine && <small>you</small>}</span>
                          {m.role === 'owner' && <span className="owner-badge">Owner</span>}
                        </span>
                        {!mine && <span className="member-actions">
                          {!mine && (
                            <button className="link message" onClick={() => startDm(m)}>
                              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.5-.8L4 20l1.8-4.1a7.5 7.5 0 1 1 14.2-4.4Z" /></svg>
                              Message
                            </button>
                          )}
                          {iAmOwner && !mine && (
                            <button className="link remove" onClick={() => removeMember(m)}>
                              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                              Remove
                            </button>
                          )}
                        </span>}
                      </li>
                    );
                  })}
                  {!members.length && !membersError && <li className="member-empty">Loading…</li>}
                </ul>
                {iAmOwner ? (
                  <button className="danger-btn" onClick={deleteRoom}>Delete room</button>
                ) : myMembership ? (
                  <button className="leave-btn" onClick={leaveRoom}>Leave room</button>
                ) : null}
              </aside>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
