import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Play, Square, SkipBack, SkipForward, Tv, ExternalLink, Disc3 } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { getActiveEmbedUrl, getActiveExternalUrl } from '../utils/youtube';

export default function MiniPlayer() {
  const location = useLocation();
  const {
    tracks,
    currentTrack,
    isPlaying,
    isVideoExpanded,
    mediaMode,
    stageSlotEl,
    setIsVideoExpanded,
    togglePlay,
    stopPlayback,
    playNext,
    playPrev,
  } = usePlayer();

  const [slotRect, setSlotRect] = useState(null);

  const isOnPlaylistPage = location.pathname === '/playlist';
  const isYouTube =
    currentTrack && (currentTrack.type === 'youtube' || currentTrack.type === 'youtube-playlist');
  const activeEmbedUrl = getActiveEmbedUrl(currentTrack, mediaMode);
  const activeExternalUrl = getActiveExternalUrl(currentTrack, mediaMode);

  const shouldDockToStage = Boolean(
    isOnPlaylistPage && mediaMode === 'video' && isPlaying && isYouTube && activeEmbedUrl && stageSlotEl
  );

  useEffect(() => {
    if (!shouldDockToStage || !stageSlotEl) {
      setSlotRect(null);
      return;
    }

    const measure = () => {
      const r = stageSlotEl.getBoundingClientRect();
      setSlotRect((prev) => {
        if (
          prev &&
          Math.abs(prev.top - r.top) < 0.5 &&
          Math.abs(prev.left - r.left) < 0.5 &&
          Math.abs(prev.width - r.width) < 0.5 &&
          Math.abs(prev.height - r.height) < 0.5 &&
          Math.abs(prev.bottom - r.bottom) < 0.5
        ) {
          return prev;
        }
        return {
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
          bottom: r.bottom,
        };
      });
    };

    measure();
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(stageSlotEl);
    }

    // Track .stage-interior's ~900ms curtain scale transition when entering /playlist
    let rafId = 0;
    const startMs = performance.now();
    const tick = (now) => {
      measure();
      if (now - startMs < 1050) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      if (ro) ro.disconnect();
    };
  }, [shouldDockToStage, stageSlotEl]);

  if (!currentTrack || tracks.length === 0) return null;

  const isDockedVisible = Boolean(
    shouldDockToStage &&
      slotRect &&
      slotRect.width > 10 &&
      slotRect.bottom > 78 &&
      slotRect.top < (typeof window !== 'undefined' ? window.innerHeight : 9999)
  );
  const isFloatingExpanded = !isOnPlaylistPage && isVideoExpanded;

  let playerWrapperStyle;
  if (isDockedVisible) {
    playerWrapperStyle = {
      position: 'fixed',
      top: `${slotRect.top}px`,
      left: `${slotRect.left}px`,
      width: `${slotRect.width}px`,
      height: `${slotRect.height}px`,
      zIndex: 25,
      overflow: 'hidden',
      borderRadius: '16px 16px 0 0',
      background: '#020512',
      clipPath: slotRect.top < 78 ? `inset(${Math.ceil(78 - slotRect.top)}px 0 0 0)` : 'none',
    };
  } else if (isFloatingExpanded) {
    playerWrapperStyle = {
      position: 'fixed',
      right: 'clamp(14px, 3vw, 28px)',
      bottom: '74px',
      width: '300px',
      height: '169px',
      zIndex: 51,
      overflow: 'hidden',
      borderRadius: '12px',
      border: '1px solid rgba(130, 178, 255, 0.35)',
      boxShadow: '0 18px 42px rgba(0, 0, 0, 0.78)',
      background: '#020512',
    };
  } else {
    playerWrapperStyle = {
      position: 'fixed',
      right: '16px',
      bottom: '16px',
      width: '1px',
      height: '1px',
      zIndex: 1,
      overflow: 'hidden',
      opacity: 0.01,
      pointerEvents: 'none',
      background: '#020512',
    };
  }

  return (
    <>
      {/* Single persistent YouTube iframe across all routes so playback never restarts */}
      {isPlaying && isYouTube && activeEmbedUrl && (
        <div style={playerWrapperStyle}>
          <iframe
            key={`${currentTrack.id}::${activeEmbedUrl}`}
            width="100%"
            height="100%"
            src={activeEmbedUrl}
            title={currentTrack.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            style={{ border: 0, display: 'block', width: '100%', height: '100%' }}
          />
        </div>
      )}

      {/* Floating Midnight Glass Bar */}
      <div
        style={{
          position: 'fixed',
          right: 'clamp(14px, 3vw, 28px)',
          bottom: '16px',
          zIndex: 50,
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: '8px 14px',
          borderRadius: '999px',
          border: '1px solid rgba(130, 178, 255, 0.3)',
          background: 'rgba(5, 11, 32, 0.88)',
          backdropFilter: 'blur(12px)',
          boxShadow: '0 12px 34px rgba(0, 0, 0, 0.72), 0 0 24px rgba(30, 74, 214, 0.24)',
          maxWidth: 'calc(100vw - 28px)',
        }}
      >
        {/* Thumbnail / Disc */}
        <Link
          to="/playlist"
          title="플레이리스트 열기"
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            overflow: 'hidden',
            flexShrink: 0,
            border: '1px solid rgba(130, 178, 255, 0.4)',
            background: '#0a1640',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {currentTrack.thumbnail ? (
            <img
              src={currentTrack.thumbnail}
              alt={currentTrack.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <Disc3 size={16} color="#8db6ff" />
          )}
        </Link>

        {/* Track Meta */}
        <Link
          to="/playlist"
          style={{
            minWidth: 0,
            maxWidth: '170px',
            display: 'flex',
            flexDirection: 'column',
            gap: '1px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {isPlaying && (
              <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: '2px', height: '12px' }}>
                <span className="eq-bar" />
                <span className="eq-bar" />
                <span className="eq-bar" />
              </span>
            )}
            <span
              style={{
                fontSize: '12px',
                fontWeight: 500,
                color: '#eef4ff',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {currentTrack.title}
            </span>
          </div>
          <span
            style={{
              fontSize: '10px',
              color: 'rgba(182, 204, 248, 0.68)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {currentTrack.artist}
          </span>
        </Link>

        {/* Playback Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          <button
            type="button"
            onClick={playPrev}
            title="이전 곡"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              border: 'none',
              background: 'transparent',
              color: 'rgba(210, 226, 255, 0.78)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <SkipBack size={14} />
          </button>

          <button
            type="button"
            onClick={isPlaying ? stopPlayback : togglePlay}
            title={isPlaying ? '정지' : '재생'}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              border: '1px solid rgba(145, 190, 255, 0.45)',
              background: isPlaying ? 'rgba(30, 74, 214, 0.55)' : 'rgba(18, 42, 118, 0.5)',
              color: '#ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            {isPlaying ? <Square size={12} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
          </button>

          <button
            type="button"
            onClick={playNext}
            title="다음 곡"
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              border: 'none',
              background: 'transparent',
              color: 'rgba(210, 226, 255, 0.78)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <SkipForward size={14} />
          </button>

          {isYouTube ? (
            !isOnPlaylistPage && (
              <button
                type="button"
                onClick={() => setIsVideoExpanded((v) => !v)}
                title={isVideoExpanded ? '영상 창 접기' : '유튜브 영상 창 보기'}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  border: 'none',
                  background: isVideoExpanded ? 'rgba(110, 155, 255, 0.25)' : 'transparent',
                  color: isVideoExpanded ? '#ffffff' : 'rgba(185, 208, 252, 0.72)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Tv size={14} />
              </button>
            )
          ) : (
            <a
              href={activeExternalUrl || currentTrack.url}
              target="_blank"
              rel="noopener noreferrer"
              title="외부 링크 열기"
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                color: 'rgba(185, 208, 252, 0.78)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ExternalLink size={14} />
            </a>
          )}
        </div>
      </div>
    </>
  );
}
