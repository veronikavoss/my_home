import { useState, useCallback, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Wind,
  PanelLeftClose,
  Sparkles,
  Code2,
  Film,
  Disc3,
  SlidersHorizontal,
  Copy,
  Check,
  RotateCcw,
  X,
} from 'lucide-react';
import VelvetCurtain from './VelvetCurtain';

const DEFAULT_VELVET_PARAMS = {
  folds: 12,
  textureDepth: 0.48,
  flutter: 0.38,
  trail: 0.18,
};

export default function StageShell({ children }) {
  const location = useLocation();
  const navigate = useNavigate();

  const isHome = location.pathname === '/';
  const isCurtainOpen = !isHome;

  const [breezeSignal, setBreezeSignal] = useState(0);
  const [heroVisible, setHeroVisible] = useState(isHome);
  const [curtainProgress, setCurtainProgress] = useState(isCurtainOpen ? 1 : 0);
  const [lastSection, setLastSection] = useState('/apps');

  const [velvetParams, setVelvetParams] = useState(DEFAULT_VELVET_PARAMS);
  const [showTuner, setShowTuner] = useState(
    () => new URLSearchParams(location.search).get('tune') === '1'
  );
  const [tunerMinimized, setTunerMinimized] = useState(false);
  const [copiedParams, setCopiedParams] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(location.search).get('tune') === '1') {
      setShowTuner(true);
    }
  }, [location.search]);

  useEffect(() => {
    function onKeyDown(e) {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'T' || e.key === 't')) {
        setShowTuner((v) => !v);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCopyParams = async () => {
    const text = `${velvetParams.folds} ${velvetParams.textureDepth.toFixed(2)} ${velvetParams.flutter.toFixed(2)} ${velvetParams.trail.toFixed(2)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedParams(true);
      setTimeout(() => setCopiedParams(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  useEffect(() => {
    if (!isHome) {
      setLastSection(location.pathname);
    }
  }, [isHome, location.pathname]);

  const handleHeroReady = useCallback((visible) => {
    setHeroVisible(visible);
  }, []);

  const handleProgress = useCallback((avg) => {
    setCurtainProgress(avg);
  }, []);

  const triggerBreeze = () => setBreezeSignal((n) => n + 1);

  return (
    <div style={{ position: 'relative', minHeight: '100vh', background: '#020512' }}>
      {/* Interior Stage (behind the parting blue velvet curtains) */}
      <div
        className="stage-interior"
        style={{
          transform: `scale(${(0.97 + 0.03 * curtainProgress).toFixed(4)})`,
          filter: `brightness(${(0.55 + 0.45 * curtainProgress).toFixed(3)})`,
          pointerEvents: isCurtainOpen ? 'auto' : 'none',
        }}
      >
        {/* Sticky Open Stage Header */}
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '20px 0 16px',
            borderBottom: '1px solid rgba(124, 168, 255, 0.16)',
            background: 'linear-gradient(180deg, rgba(4, 8, 24, 0.94) 65%, rgba(4, 8, 24, 0))',
            backdropFilter: 'blur(8px)',
          }}
        >
          <Link
            to="/"
            style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '10px',
            }}
            title="커튼 닫고 첫 화면으로"
          >
            <span className="font-script" style={{ fontSize: '2rem', lineHeight: 1, color: '#eef4ff' }}>
              Slow Club
            </span>
            <span
              className="font-serif-display"
              style={{
                fontSize: '11px',
                letterSpacing: '0.24em',
                textTransform: 'uppercase',
                color: 'rgba(176, 198, 245, 0.68)',
              }}
            >
              Archive
            </span>
          </Link>

          <nav style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {[
              { to: '/apps', label: '01 Works', Icon: Code2 },
              { to: '/watchlist', label: '02 Watchlist', Icon: Film },
              { to: '/playlist', label: '03 Playlist', Icon: Disc3 },
            ].map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                style={({ isActive }) => ({
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  fontFamily: "'Cormorant Garamond', Georgia, serif",
                  fontWeight: 600,
                  border: isActive
                    ? '1px solid rgba(130, 178, 255, 0.7)'
                    : '1px solid rgba(124, 168, 255, 0.18)',
                  background: isActive ? 'rgba(30, 74, 214, 0.34)' : 'rgba(6, 12, 34, 0.55)',
                  color: isActive ? '#ffffff' : 'rgba(205, 222, 255, 0.75)',
                  transition: 'all 0.25s ease',
                })}
              >
                <Icon size={13} />
                <span>{label}</span>
              </NavLink>
            ))}

            <button
              type="button"
              onClick={triggerBreeze}
              title="벨벳 커튼에 바람 불기"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 11px',
                borderRadius: '999px',
                fontSize: '11px',
                border: '1px solid rgba(124, 168, 255, 0.22)',
                background: 'rgba(6, 12, 34, 0.55)',
                color: 'rgba(205, 222, 255, 0.8)',
                cursor: 'pointer',
              }}
            >
              <Wind size={13} />
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 13px',
                borderRadius: '999px',
                fontSize: '12px',
                border: '1px solid rgba(165, 200, 255, 0.32)',
                background: 'rgba(10, 20, 56, 0.72)',
                color: '#e6efff',
                cursor: 'pointer',
              }}
            >
              <PanelLeftClose size={13} />
              <span>커튼 닫기</span>
            </button>
          </nav>
        </header>

        {/* Active Page Content */}
        <main style={{ padding: '28px 0 112px', minHeight: 'calc(100vh - 82px)' }}>
          {children}
        </main>
      </div>

      {/* Real-time WebGL Blue Velvet Curtains */}
      <VelvetCurtain
        isOpen={isCurtainOpen}
        breezeSignal={breezeSignal}
        folds={velvetParams.folds}
        textureDepth={velvetParams.textureDepth}
        flutter={velvetParams.flutter}
        trail={velvetParams.trail}
        onProgress={handleProgress}
        onHeroReady={handleHeroReady}
      />

      {/* Criterion Left Spine (visible when curtains are closed) */}
      <aside
        className="criterion-spine"
        style={{
          opacity: heroVisible ? 1 : 0,
        }}
      >
        <span className="spine-text">VERONIKA VOSS</span>
        <div
          style={{
            width: '14px',
            height: '14px',
            borderRadius: '50%',
            border: '1.5px solid rgba(220, 232, 255, 0.52)',
            borderRightColor: 'transparent',
            transform: 'rotate(45deg)',
          }}
        />
        <span className="spine-text">SLOW CLUB · EST. 2026</span>
      </aside>

      {/* Closed Curtain Hero Layer */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 40,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '24px 36px 28px 64px',
          pointerEvents: 'none',
          opacity: heroVisible ? 1 : 0,
          visibility: heroVisible ? 'visible' : 'hidden',
          transform: heroVisible ? 'scale(1)' : 'scale(0.97)',
          transition: 'opacity 0.4s ease, transform 0.45s ease, visibility 0.4s ease',
        }}
      >
        {/* Hero Top Nav */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <Link
            to="/"
            onClick={triggerBreeze}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              pointerEvents: heroVisible ? 'auto' : 'none',
            }}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: '#9bc2ff',
                boxShadow: '0 0 10px rgba(155, 194, 255, 0.9)',
              }}
            />
            <span
              className="font-serif-display velvet-glow"
              style={{
                fontSize: '13px',
                letterSpacing: '0.28em',
                textTransform: 'uppercase',
                color: 'rgba(232, 240, 255, 0.9)',
              }}
            >
              HOME
            </span>
          </Link>

          <nav
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '22px',
              pointerEvents: heroVisible ? 'auto' : 'none',
            }}
          >
            {[
              { to: '/apps', label: 'Works' },
              { to: '/watchlist', label: 'Watchlist' },
              { to: '/playlist', label: 'Playlist' },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="font-serif-display velvet-glow"
                style={{
                  fontSize: '13px',
                  letterSpacing: '0.24em',
                  textTransform: 'uppercase',
                  color: 'rgba(232, 242, 255, 0.84)',
                  transition: 'color 0.25s ease',
                }}
              >
                {item.label}
              </Link>
            ))}

            <button
              type="button"
              onClick={triggerBreeze}
              title="벨벳 커튼 흔들기"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 11px',
                borderRadius: '999px',
                border: '1px solid rgba(185, 212, 255, 0.34)',
                background: 'rgba(5, 12, 38, 0.45)',
                color: 'rgba(225, 236, 255, 0.88)',
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              <Wind size={12} />
              <span>Breeze</span>
            </button>
          </nav>
        </div>

        {/* Center 3-Tier Movie Title Lockup */}
        <div
          style={{
            margin: 'auto 0',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
          }}
        >
          <p
            className="font-serif-display velvet-glow"
            style={{
              margin: '0 0 6px',
              fontSize: 'clamp(12px, 1.4vw, 15px)',
              letterSpacing: '0.42em',
              textTransform: 'uppercase',
              color: 'rgba(226, 238, 255, 0.9)',
            }}
          >
            VERONIKA VOSS’S
          </p>

          {/* Script Title + Criterion Blue Velvet Flourish */}
          <div style={{ position: 'relative', display: 'inline-block', padding: '0 18px' }}>
            <h1
              className="font-script velvet-glow"
              style={{
                margin: 0,
                fontWeight: 400,
                fontSize: 'clamp(4.4rem, 11vw, 7.6rem)',
                lineHeight: 0.96,
                letterSpacing: '0.01em',
                background: 'linear-gradient(180deg, #ffffff 10%, #e4eeff 65%, #b5ceff 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                filter: 'drop-shadow(0 6px 26px rgba(2, 6, 24, 0.92))',
              }}
            >
              Slow Club
            </h1>

            <svg
              viewBox="0 0 420 42"
              style={{
                width: 'min(92vw, 390px)',
                height: 'auto',
                display: 'block',
                margin: '-10px auto 0',
                overflow: 'visible',
                filter: 'drop-shadow(0 2px 10px rgba(90, 145, 255, 0.4))',
              }}
              aria-hidden="true"
            >
              <path
                d="M 18 28 C 125 7, 275 11, 374 22 C 401 25, 412 16, 399 8"
                fill="none"
                stroke="#e8f1ff"
                strokeWidth="2.1"
                strokeLinecap="round"
                opacity="0.94"
              />
            </svg>
          </div>

          <p
            className="font-serif-display velvet-glow"
            style={{
              margin: '12px 0 28px',
              fontSize: 'clamp(13px, 1.45vw, 16px)',
              fontStyle: 'normal',
              letterSpacing: '0.16em',
              color: 'rgba(218, 232, 255, 0.84)',
            }}
          >
            유한한 인생에 남기는 작은 흔적들...
          </p>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '16px',
              pointerEvents: heroVisible ? 'auto' : 'none',
            }}
          >
            <button
              type="button"
              onClick={() => navigate(lastSection || '/apps')}
              className="font-serif-display"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                padding: '11px 28px',
                borderRadius: '999px',
                border: '1px solid rgba(208, 226, 255, 0.5)',
                background: 'rgba(6, 16, 52, 0.52)',
                backdropFilter: 'blur(4px)',
                color: '#f2f6ff',
                fontSize: '13px',
                letterSpacing: '0.28em',
                textTransform: 'uppercase',
                cursor: 'pointer',
                boxShadow: '0 8px 28px rgba(0, 0, 0, 0.5), 0 0 24px rgba(80, 138, 255, 0.25)',
                transition: 'all 0.3s ease',
              }}
            >
              <Sparkles size={13} />
              <span>Open The Curtain</span>
            </button>

            <div
              className="font-serif-display"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                fontSize: '12px',
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: 'rgba(204, 222, 255, 0.72)',
              }}
            >
              <Link to="/apps">01 Works</Link>
              <span style={{ opacity: 0.4 }}>·</span>
              <Link to="/watchlist">02 Watchlist</Link>
              <span style={{ opacity: 0.4 }}>·</span>
              <Link to="/playlist">03 Playlist</Link>
            </div>
          </div>
        </div>

        {/* Hero Footer Hint */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '11px',
            letterSpacing: '0.12em',
            color: 'rgba(196, 214, 252, 0.6)',
          }}
        >
          <span>마우스를 움직이면 푸른 벨벳 커튼이 결을 따라 반응합니다</span>
          <span className="font-serif-display" style={{ fontStyle: 'italic', letterSpacing: '0.14em' }}>
            "She wore blue velvet..."
          </span>
        </div>
      </div>

      {/* Hidden Full-Screen Live Velvet Tuner (?tune=1 or Shift+T) */}
      {showTuner && (
        <div
          className="noir-card"
          style={{
            position: 'fixed',
            left: '48px',
            bottom: '18px',
            zIndex: 55,
            width: '300px',
            maxWidth: 'calc(100vw - 64px)',
            borderRadius: '14px',
            padding: '14px 16px',
            backdropFilter: 'blur(12px)',
            borderColor: 'rgba(132, 180, 255, 0.4)',
            pointerEvents: 'auto',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingBottom: tunerMinimized ? 0 : '10px',
              borderBottom: tunerMinimized ? 'none' : '1px solid rgba(124, 168, 255, 0.16)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
              <SlidersHorizontal size={13} color="#9bc2ff" />
              <span
                className="font-serif-display"
                style={{ fontSize: '13px', fontWeight: 600, letterSpacing: '0.14em', color: '#eef4ff' }}
              >
                Velvet Tuner
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setTunerMinimized((v) => !v)}
                style={{
                  padding: '2px 8px',
                  borderRadius: '6px',
                  border: '1px solid rgba(124, 168, 255, 0.25)',
                  background: 'rgba(7, 14, 38, 0.72)',
                  color: '#dce9ff',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                {tunerMinimized ? '열기' : '접기'}
              </button>
              <button
                type="button"
                onClick={() => setShowTuner(false)}
                aria-label="튜너 닫기"
                style={{
                  width: '22px',
                  height: '22px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(124, 168, 255, 0.14)',
                  color: '#dce9ff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={12} />
              </button>
            </div>
          </div>

          {!tunerMinimized && (
            <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '9px', fontSize: '12px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '56px', color: 'var(--text-muted)', flexShrink: 0 }}>주름 수</span>
                <input
                  type="range"
                  min="6"
                  max="24"
                  step="1"
                  value={velvetParams.folds}
                  onChange={(e) =>
                    setVelvetParams((p) => ({ ...p, folds: parseInt(e.target.value, 10) }))
                  }
                  style={{ flex: 1, minWidth: 0, accentColor: '#6e9bff', cursor: 'pointer' }}
                />
                <span className="font-mono-code" style={{ width: '34px', textAlign: 'right', color: '#eef4ff' }}>
                  {velvetParams.folds}
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '56px', color: 'var(--text-muted)', flexShrink: 0 }}>질감 깊이</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={velvetParams.textureDepth}
                  onChange={(e) =>
                    setVelvetParams((p) => ({ ...p, textureDepth: parseFloat(e.target.value) }))
                  }
                  style={{ flex: 1, minWidth: 0, accentColor: '#6e9bff', cursor: 'pointer' }}
                />
                <span className="font-mono-code" style={{ width: '34px', textAlign: 'right', color: '#eef4ff' }}>
                  {velvetParams.textureDepth.toFixed(2)}
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '56px', color: 'var(--text-muted)', flexShrink: 0 }}>찰랑임</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={velvetParams.flutter}
                  onChange={(e) =>
                    setVelvetParams((p) => ({ ...p, flutter: parseFloat(e.target.value) }))
                  }
                  style={{ flex: 1, minWidth: 0, accentColor: '#6e9bff', cursor: 'pointer' }}
                />
                <span className="font-mono-code" style={{ width: '34px', textAlign: 'right', color: '#eef4ff' }}>
                  {velvetParams.flutter.toFixed(2)}
                </span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ width: '56px', color: 'var(--text-muted)', flexShrink: 0 }}>잔상 길이</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.02"
                  value={velvetParams.trail}
                  onChange={(e) =>
                    setVelvetParams((p) => ({ ...p, trail: parseFloat(e.target.value) }))
                  }
                  style={{ flex: 1, minWidth: 0, accentColor: '#6e9bff', cursor: 'pointer' }}
                />
                <span className="font-mono-code" style={{ width: '34px', textAlign: 'right', color: '#eef4ff' }}>
                  {velvetParams.trail.toFixed(2)}
                </span>
              </label>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  paddingTop: '10px',
                  marginTop: '2px',
                  borderTop: '1px solid rgba(124, 168, 255, 0.14)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setVelvetParams(DEFAULT_VELVET_PARAMS)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '5px 10px',
                    borderRadius: '7px',
                    border: '1px solid rgba(124, 168, 255, 0.24)',
                    background: 'rgba(6, 12, 34, 0.72)',
                    color: '#cfe0ff',
                    fontSize: '11.5px',
                    cursor: 'pointer',
                  }}
                >
                  <RotateCcw size={11} />
                  <span>기본값</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyParams}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '6px 12px',
                    borderRadius: '7px',
                    border: '1px solid rgba(145, 190, 255, 0.55)',
                    background: 'rgba(30, 74, 214, 0.45)',
                    color: '#ffffff',
                    fontSize: '11.5px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  {copiedParams ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedParams ? '복사됨!' : '설정값 복사'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
