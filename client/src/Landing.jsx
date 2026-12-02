import "./Landing.css";
import Silk from './Silk';

const ICONS = {
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  lock: (
    <>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  seen: (
    <>
      <path d="M18 6 7 17l-5-5" />
      <path d="m22 10-7.5 7.5L13 16" />
    </>
  ),
  bell: (
    <>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </>
  ),
  zap: <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />,
};

function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="22"
      height="22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

const FEATURES = [
  {
    icon: "zap",
    title: "Real-time messaging",
    text: "Messages arrive instantly over WebSockets, with typing indicators and live online presence.",
  },
  {
    icon: "users",
    title: "Public and private rooms",
    text: "Open a room for everyone or keep it invite-only. Membership is checked on the server, not just the UI.",
  },
  {
    icon: "chat",
    title: "Direct messages",
    text: "Take a conversation one-on-one whenever a room is not the right place.",
  },
  {
    icon: "bell",
    title: "Unread badges",
    text: "See which rooms have new messages at a glance and pick up right where you left off.",
  },
  {
    icon: "seen",
    title: "Read receipts",
    text: "Know when your message has been seen, from a single reader to the whole room.",
  },
  {
    icon: "lock",
    title: "Room ownership",
    text: "Owners manage members, remove people and delete rooms. Everyone else can leave anytime.",
  },
];

const STEPS = [
  { n: "1", title: "Create an account", text: "Sign up with a username and password. It takes a few seconds." },
  { n: "2", title: "Join or create a room", text: "Browse public rooms, or start your own and keep it private." },
  { n: "3", title: "Start talking", text: "Chat live, send direct messages and see who has read what." },
];

function ChatMock() {
  return (
    <div className="hd-mock" aria-hidden="true">
      <aside className="hd-mock-side">
        <div className="hd-mock-label">Your rooms</div>
        <div className="hd-mock-room is-active"># general</div>
        <div className="hd-mock-room">
          # design <span className="hd-pill">3</span>
        </div>
        <div className="hd-mock-room"># study-group</div>
        <div className="hd-mock-label">Direct messages</div>
        <div className="hd-mock-room">
          <span className="hd-dot" /> Meera
        </div>
        <div className="hd-mock-room">
          <span className="hd-dot hd-dot-off" /> Rohan
        </div>
      </aside>

      <div className="hd-mock-main">
        <div className="hd-mock-head">
          <strong># general</strong>
          <span>4 members</span>
        </div>

        <div className="hd-mock-msgs">
          <div className="hd-row">
            <div className="hd-avatar" style={{ background: "#6d83f2" }}>M</div>
            <div>
              <div className="hd-name">Meera</div>
              <div className="hd-bubble">Standup in five minutes</div>
            </div>
          </div>

          <div className="hd-row">
            <div className="hd-avatar" style={{ background: "#2fb37a" }}>R</div>
            <div>
              <div className="hd-name">Rohan</div>
              <div className="hd-bubble">On my way, grabbing coffee first</div>
            </div>
          </div>

          <div className="hd-row is-me">
            <div>
              <div className="hd-bubble is-me">Sounds good, see you both there</div>
              <div className="hd-seen">Seen by 2</div>
            </div>
          </div>

          <div className="hd-row">
            <div className="hd-avatar" style={{ background: "#6d83f2" }}>M</div>
            <div className="hd-bubble hd-typing">
              <span /> <span /> <span />
            </div>
          </div>
        </div>

        <div className="hd-mock-input">Message #general</div>
      </div>
    </div>
  );
}

function Landing({ onLogin, onSignup }) {
  return (
    <div className="hd">
      <Silk
        color="#1e2f5f"
        sheenColor="#7eb8ff"
        speed={3}
        scale={1.2}
        rotation={0.3}
        noiseIntensity={1.5}
        sheen={0.6}
        depth={0.55}
        glow={0.4}
        ripple={1}
        wave={1}
        mouseInteraction={false}
        intro
      />
      <header className="hd-nav">
        <a href="/" className="hd-logo">
          <span className="hd-logo-mark">H</span>
          Huddle
        </a>
        <nav className="hd-nav-links">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#" className="hd-btn hd-btn-ghost" onClick={e => { e.preventDefault(); onLogin(); }}>
            Log in
          </a>
          <a href="#" className="hd-btn hd-btn-primary" onClick={e => { e.preventDefault(); onSignup(); }}>
            Sign up
          </a>
        </nav>
      </header>

      <section className="hd-hero">
        <div className="hd-hero-copy">
          <h1>Rooms and direct messages, in real time.</h1>
          <p>
            Huddle is a chat app for small teams and friend groups. Create
            public or private rooms, talk instantly and always know what you
            have missed.
          </p>
          <div className="hd-cta">
            <a href="#" className="hd-btn hd-btn-primary hd-btn-lg" onClick={e => { e.preventDefault(); onSignup(); }}>
              Get started
            </a>
            <a href="#" className="hd-btn hd-btn-outline hd-btn-lg" onClick={e => { e.preventDefault(); onLogin(); }}>
              Log in
            </a>
          </div>
        </div>
        <ChatMock />
      </section>

      <section id="features" className="hd-section hd-section-waves">
        <h2>Everything you need to stay in the loop</h2>
        <p className="hd-sub">Simple, fast and built around conversations.</p>
        <div className="hd-grid">
          {FEATURES.map((f) => (
            <article key={f.title} className="hd-card">
              <div className="hd-card-icon">
                <Icon name={f.icon} />
              </div>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="how" className="hd-section hd-section-dark">
        <h2>Up and running in three steps</h2>
        <div className="hd-steps">
          {STEPS.map((s) => (
            <div key={s.n} className="hd-step">
              <div className="hd-step-n">{s.n}</div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="hd-final">
        <h2>Ready to start a huddle?</h2>
        <p>Create your account and open your first room in under a minute.</p>
        <a href="#" className="hd-btn hd-btn-light hd-btn-lg" onClick={e => { e.preventDefault(); onSignup(); }}>
          Create an account
        </a>
      </section>

      <footer className="hd-footer">
        <span>Huddle</span>
        <span>Built with React, Node.js, MongoDB and Socket.IO</span>
        <a href="https://github.com/your-username/huddle" target="_blank" rel="noopener">GitHub</a>
      </footer>
    </div>
  );
}

export default Landing;