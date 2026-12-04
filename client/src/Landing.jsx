import { useEffect, useRef } from "react";
import StarBorder from "./StarBorder.jsx";
import { RippleButton, RippleButtonRipples } from "@animate-ui/react/primitives/buttons/ripple";
import { RotatingText, RotatingTextContainer } from "@animate-ui/react/primitives/texts/rotating";
import { ShimmeringText } from "@animate-ui/react/primitives/texts/shimmering";
import { TypingText, TypingTextCursor } from "@animate-ui/react/primitives/texts/typing";
import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import "./Landing.css";
import Gradient, { GRADIENT_COLORS } from "./Gradient.jsx";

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

const D3 = {
  flash: "/icons/3dicons/flash.png",
  bell: "/icons/3dicons/bell.png",
  hash: "/icons/3dicons/hash.png",
  lock: "/icons/3dicons/lock.png",
  tick: "/icons/3dicons/tick.png",
  chat: "/icons/3dicons/chat.png",
};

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
      <div className="hd-mock-toolbar">
        <div className="hd-window-dots"><i /><i /><i /></div>
        <div className="hd-mock-workspace-name"><span>H</span> huddle <small>workspace</small></div>
        <div className="hd-mock-search"><span>⌕</span> Search conversations <kbd>⌘ K</kbd></div>
        <div className="hd-toolbar-avatar">A</div>
      </div>
      <div className="hd-mock-workspace">
        <aside className="hd-mock-side">
          <div className="hd-mock-label">Your rooms <span>＋</span></div>
          <div className="hd-mock-room is-active"><b>#</b> general</div>
          <div className="hd-mock-room"><b>#</b> design <span className="hd-pill">3</span></div>
          <div className="hd-mock-room"><b>#</b> study-group</div>
          <div className="hd-mock-label hd-dm-label">Direct messages <span>＋</span></div>
          <div className="hd-mock-room"><span className="hd-person-avatar meera">M</span> Meera <span className="hd-dot" /></div>
          <div className="hd-mock-room"><span className="hd-person-avatar rohan">R</span> Rohan <span className="hd-dot hd-dot-off" /></div>
          <div className="hd-side-user"><span className="hd-person-avatar you">A</span><span><b>Alex Morgan</b><small>Available</small></span><span className="hd-side-more">···</span></div>
        </aside>
        <div className="hd-mock-main">
          <div className="hd-mock-head">
            <div><strong><span>#</span> general</strong><small>A place for everyday team chat</small></div>
            <div className="hd-members"><span className="hd-member-stack"><i>M</i><i>R</i><i>A</i></span><span>12 members</span><b>⋯</b></div>
          </div>
          <div className="hd-date-divider"><span>Today</span></div>
          <div className="hd-mock-msgs">
            <div className="hd-row">
              <div className="hd-avatar" style={{ background: "#8a78e8" }}>M</div>
              <div><div className="hd-message-meta"><b>Meera Shah</b><time>10:24 AM</time></div><div className="hd-bubble">Morning! I shared the new onboarding flow in <a># design</a> ✨</div></div>
            </div>
            <div className="hd-row">
              <div className="hd-avatar" style={{ background: "#31a987" }}>R</div>
              <div><div className="hd-message-meta"><b>Rohan Patel</b><time>10:26 AM</time></div><div className="hd-bubble">Just took a look — the simpler invite step feels so much better.</div><div className="hd-reaction">🙌 <b>4</b></div></div>
            </div>
            <div className="hd-row is-me">
              <div><div className="hd-message-meta"><time>10:28 AM</time><b>You</b></div><div className="hd-bubble is-me">Love it. Let’s ship this version today!</div><div className="hd-seen"><span>✓✓</span> Seen by Meera, Rohan + 2</div></div>
              <div className="hd-avatar" style={{ background: "#6277ed" }}>A</div>
            </div>
            <div className="hd-row hd-typing-row">
              <div className="hd-avatar" style={{ background: "#8a78e8" }}>M</div>
              <div><div className="hd-message-meta"><b>Meera Shah</b><span>is typing</span></div><div className="hd-bubble hd-typing"><i /><i /><i /></div></div>
            </div>
          </div>
          <div className="hd-mock-input"><span>＋</span> Message <b># general</b><div className="hd-input-tools"><span>☺</span><span>↗</span><button aria-label="Send message">↑</button></div></div>
        </div>
      </div>
    </div>
  );
}

function Landing({ onLogin, onSignup }) {
  const heroRef = useRef(null);
  const featuresRef = useRef(null);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => el.classList.add("is-shown"))
    );
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const section = featuresRef.current;
    if (!section) return;
    const reveal = () => section.classList.add("is-entered");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
      reveal();
      return;
    }

    section.classList.add("is-pending");
    let revealTimer;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      revealTimer = window.setTimeout(() => {
        section.classList.remove("is-pending");
        reveal();
      }, 280);
    }, { threshold: 0.16, rootMargin: "0px 0px -8% 0px" });
    observer.observe(section);
    return () => {
      observer.disconnect();
      if (revealTimer) window.clearTimeout(revealTimer);
    };
  }, []);

  return (
    <div className="hd">
      <ReactLenis
        root
        options={{
          autoRaf: true,
          anchors: true,
          smoothWheel: true,
          lerp: 0.1,
          respectReducedMotion: true,
        }}
      />
      <Gradient
        variant="silk"
        colors={[GRADIENT_COLORS.blue[0], GRADIENT_COLORS.blue[1]]}
        dither={0}
        className="hd-gradient-bg"
      >
      <header className="hd-nav">
        <a href="/" className="hd-logo">
          <span className="hd-logo-mark" aria-hidden="true">
            <svg viewBox="0 0 44 44" fill="none">
              <path d="M22 5.5h11.5a5.5 5.5 0 0 1 5.5 5.5v6a5.5 5.5 0 0 1-5.5 5.5h-3.3l-5 4v-4h-3.2a5.5 5.5 0 0 1-5.5-5.5v-6A5.5 5.5 0 0 1 22 5.5Z" fill="#8FC1FF" />
              <path d="M9.5 14h13a5.5 5.5 0 0 1 5.5 5.5v7a5.5 5.5 0 0 1-5.5 5.5h-4l-5.5 4v-4h-3.5A5.5 5.5 0 0 1 4 26.5v-7A5.5 5.5 0 0 1 9.5 14Z" fill="white" />
              <circle cx="11.5" cy="23.5" r="1.5" fill="#3976D5" />
              <circle cx="16.5" cy="23.5" r="1.5" fill="#3976D5" />
              <circle cx="21.5" cy="23.5" r="1.5" fill="#3976D5" />
            </svg>
          </span>
          Huddle
        </a>
        <nav className="hd-nav-links">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
        </nav>
        <div className="hd-nav-actions">
          <StarBorder
            className="hd-nav-login"
            color="#ffffff"
            trailColor="#65b5ff"
            duration={3.2}
            direction="clockwise"
            stars={1}
            trailLength={0.3}
            thickness={1}
            radius={999}
            glow={0.82}
            backgroundColor="rgba(255,255,255,.04)"
            borderColor="rgba(210,226,255,.22)"
            hover="lap"
            sparkle={false}
            clickPulse
            textColor="#f5f5f5"
            onClick={onLogin}
          >
            Log in
          </StarBorder>
          <RippleButton
            type="button"
            className="hd-btn hd-btn-primary hd-nav-signup"
            style={{ "--ripple-button-ripple-color": "rgba(255,255,255,.46)" }}
            onClick={onSignup}
          >
            Sign up
            <RippleButtonRipples />
          </RippleButton>
        </div>
      </header>

      <section className="hd-hero t-stagger" ref={heroRef}>
        <div className="hd-hero-copy">
          <span className="hd-eyebrow t-stagger-line t-stagger-line--1">
            <img src={D3.flash} alt="" width="22" height="22" />
            Real-time chat for small teams
          </span>
          <h1 className="hd-typing-heading">
            <span className="hd-typing-measure" aria-hidden="true">Rooms and direct messages, in real time.</span>
            <TypingText
              className="hd-typing-text"
              text="Rooms and direct messages, in real time."
              delay={420}
              duration={42}
              loop={false}
              holdDelay={500}
            >
              <TypingTextCursor className="hd-typing-cursor" />
            </TypingText>
          </h1>
          <div className="hd-hero-description t-stagger-line t-stagger-line--4">
            <div className="hd-description-lead">
              <span>A calmer space for</span>
              <RotatingTextContainer
                className="hd-rotating-container"
                text={["small teams", "friend groups"]}
                delay={1800}
                duration={2400}
                y={18}
                align="start"
              >
                <RotatingText className="hd-rotating-word" />
              </RotatingTextContainer>
            </div>
            <p className="hd-description-detail">
              Create rooms, chat live, and catch up in seconds.
            </p>
          </div>
          <div className="hd-cta t-stagger-line t-stagger-line--5">
            <RippleButton
              type="button"
              className="hd-btn hd-btn-primary hd-btn-lg"
              style={{ "--ripple-button-ripple-color": "rgba(255,255,255,.46)" }}
              onClick={onSignup}
            >
              Get started
              <RippleButtonRipples />
            </RippleButton>
            <StarBorder
              className="hd-hero-login"
              color="#ffffff"
              trailColor="#65b5ff"
              duration={3.2}
              direction="clockwise"
              stars={1}
              trailLength={0.3}
              thickness={1}
              radius={999}
              glow={0.82}
              backgroundColor="rgba(255,255,255,.04)"
              borderColor="rgba(210,226,255,.22)"
              hover="lap"
              sparkle={false}
              clickPulse
              textColor="#f5f5f5"
              onClick={onLogin}
            >
              Log in
            </StarBorder>
          </div>
          <ul className="hd-hero-perks t-stagger-line t-stagger-line--6">
            <li>
              <img src={D3.chat} alt="" width="30" height="30" />
              Real-time messaging
            </li>
            <li>
              <img src={D3.lock} alt="" width="30" height="30" />
              Private rooms
            </li>
            <li>
              <img src={D3.tick} alt="" width="30" height="30" />
              Read receipts
            </li>
          </ul>
        </div>
        <div className="hd-hero-stage">
          <ChatMock />
          <div className="hd-hero-satellite">
            <img src={D3.bell} alt="" width="36" height="36" />
            <div className="hd-sat-text">
              <strong>New in #design</strong>
              <span>3 unread messages</span>
            </div>
            <span className="hd-sat-badge">3</span>
          </div>
          <img className="hd-float hd-float-chat" src={D3.chat} alt="" />
          <img className="hd-float hd-float-hash" src={D3.hash} alt="" />
        </div>
      </section>
      </Gradient>

      <Gradient
        variant="mesh"
        colors={[GRADIENT_COLORS.blue[0], GRADIENT_COLORS.blue[1], GRADIENT_COLORS.blue[2], "#174d9a", "#6ea8f2"]}
        speed={0.5}
        dither={0}
        interactive
        className="hd-features-gradient"
      >
      <section ref={featuresRef} id="features" className="hd-section hd-section-waves hd-feature-section">
        <div className="hd-section-title" role="heading" aria-level="2" aria-label="Everything you need to stay in the loop">
          <span>Everything you need to stay in the</span>
          <RotatingTextContainer
            className="hd-feature-rotator"
            text={["loop.", "loop\u2060"]}
            delay={1400}
            duration={2400}
            y={22}
            align="start"
            inView
            inViewOnce={false}
            aria-hidden="true"
          >
            <RotatingText />
          </RotatingTextContainer>
        </div>
        <ShimmeringText
          className="hd-sub hd-features-subtitle"
          text="Simple, fast and built around conversations."
          duration={2.4}
          color="#c1c8dd"
          shimmeringColor="#ffffff"
        />
        <div className="hd-grid" role="region" aria-label="Features">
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
      </Gradient>

      <Gradient
        variant="mesh"
        colors={["#050a1b", "#0b1b3a", "#173b70", "#214d88", "#3769a8"]}
        speed={0.38}
        dither={0.72}
        interactive
        className="hd-how-gradient"
      >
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
      </Gradient>

      <footer className="hd-footer">
        <div className="hd-footer-main">
          <div className="hd-footer-brand">
            <a href="/" className="hd-footer-logo" aria-label="Huddle home">
              <span className="hd-footer-logo-mark" aria-hidden="true">
                <svg viewBox="0 0 44 44" fill="none">
                  <path d="M22 5.5h11.5a5.5 5.5 0 0 1 5.5 5.5v6a5.5 5.5 0 0 1-5.5 5.5h-3.3l-5 4v-4h-3.2a5.5 5.5 0 0 1-5.5-5.5v-6A5.5 5.5 0 0 1 22 5.5Z" fill="#8FC1FF" />
                  <path d="M9.5 14h13a5.5 5.5 0 0 1 5.5 5.5v7a5.5 5.5 0 0 1-5.5 5.5h-4l-5.5 4v-4h-3.5A5.5 5.5 0 0 1 4 26.5v-7A5.5 5.5 0 0 1 9.5 14Z" fill="white" />
                  <circle cx="11.5" cy="23.5" r="1.5" fill="#3976D5" />
                  <circle cx="16.5" cy="23.5" r="1.5" fill="#3976D5" />
                  <circle cx="21.5" cy="23.5" r="1.5" fill="#3976D5" />
                </svg>
              </span>
              <span>Huddle</span>
            </a>
            <p className="hd-footer-tagline">Good conversations make great teams.</p>
            <span className="hd-footer-note"><i aria-hidden="true" /> A calmer space for your crew</span>
          </div>

          <div className="hd-footer-columns">
            <nav className="hd-footer-column" aria-label="Explore Huddle">
              <h2>Explore</h2>
              <a href="#features">Features</a>
              <a href="#how">How it works</a>
            </nav>
            <div className="hd-footer-column hd-footer-account">
              <h2>Your Huddle</h2>
              <button type="button" className="hd-footer-start" onClick={onSignup}>Create your space <span aria-hidden="true">↗</span></button>
              <button type="button" className="hd-footer-login" onClick={onLogin}>Log in to your account</button>
            </div>
          </div>
        </div>
        <div className="hd-footer-bottom">
          <span>© {new Date().getFullYear()} Huddle</span>
          <span>Built with <span className="hd-footer-heart" role="img" aria-label="love">♥</span> for small teams and friend groups</span>
        </div>
      </footer>
    </div>
  );
}

export default Landing;
