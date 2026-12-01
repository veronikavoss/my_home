import { useState, useEffect } from 'react';
import {
  Play,
  Square,
  SkipBack,
  SkipForward,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  Sparkles,
  Copy,
  Download,
  Upload,
  RotateCcw,
  Disc3,
  Check,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { fetchYouTubeMeta, parseMediaUrl } from '../utils/youtube';

export default function PlaylistPage() {
  const {
    tracks,
    currentTrack,
    isPlaying,
    storageMode,
    isAdminUnlocked,
    unlockAdmin,
    lockAdmin,
    playTrack,
    stopPlayback,
    playNext,
    playPrev,
    addTrack,
    removeTrack,
    moveTrack,
    exportTracksJson,
    importTracksJson,
    resetTracks,
  } = usePlayer();

  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [artistInput, setArtistInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState(null);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const [authMsg, setAuthMsg] = useState(null);
  const [verifyingAuth, setVerifyingAuth] = useState(false);

  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [copied, setCopied] = useState(false);

  const canEdit = storageMode === 'local' || isAdminUnlocked;
  const isCurrentYouTube =
    currentTrack && (currentTrack.type === 'youtube' || currentTrack.type === 'youtube-playlist');

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setShowAuthModal(false);
        setShowAddModal(false);
      }
    }
    if (showAuthModal || showAddModal) {
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
  }, [showAuthModal, showAddModal]);

  async function handleUnlockSubmit(e) {
    e.preventDefault();
    setVerifyingAuth(true);
    setAuthMsg(null);
    const res = await unlockAdmin(pwInput);
    setVerifyingAuth(false);
    if (!res.ok) {
      setAuthMsg({ type: 'error', text: res.error });
      return;
    }
    setPwInput('');
    setAuthMsg(null);
    setShowAuthModal(false);
  }

  async function handleFetchMeta(targetUrl = urlInput) {
    const parsed = parseMediaUrl(targetUrl);
    if (!parsed || parsed.type === 'external') return;
    setFetchingMeta(true);
    const meta = await fetchYouTubeMeta(targetUrl);
    setFetchingMeta(false);
    if (meta) {
      if (meta.title && !titleInput.trim()) setTitleInput(meta.title);
      if (meta.artist && !artistInput.trim()) setArtistInput(meta.artist);
      setFormMsg({ type: 'info', text: '유튜브 곡 정보를 자동으로 불러왔습니다.' });
    }
  }

  async function handleUrlPaste(e) {
    const pasted = e.clipboardData?.getData('text');
    if (!pasted) return;
    setTimeout(() => {
      handleFetchMeta(pasted);
    }, 30);
  }

  async function handleAddSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    const res = await addTrack({
      url: urlInput,
      title: titleInput,
      artist: artistInput,
      note: noteInput,
    });
    setSubmitting(false);
    if (!res.ok) {
      setFormMsg({ type: 'error', text: res.error });
      return;
    }
    setUrlInput('');
    setTitleInput('');
    setArtistInput('');
    setNoteInput('');
    setFormMsg({ type: 'ok', text: `"${res.track.title}" 트랙을 플레이리스트에 추가했습니다.` });
  }

  async function handleRemove(id) {
    const res = await removeTrack(id);
    if (res && !res.ok && res.error) {
      setFormMsg({ type: 'error', text: res.error });
    }
  }

  async function handleMove(id, dir) {
    const res = await moveTrack(id, dir);
    if (res && !res.ok && res.error) {
      setFormMsg({ type: 'error', text: res.error });
    }
  }

  async function handleCopyJson() {
    try {
      await navigator.clipboard.writeText(exportTracksJson());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFormMsg({ type: 'error', text: '클립보드 복사에 실패했습니다. 저장 버튼을 이용해 주세요.' });
    }
  }

  function handleDownloadJson() {
    const blob = new Blob([exportTracksJson()], { type: 'application/json;charset=utf-8' });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = 'slow-club-playlist.json';
    a.click();
    URL.revokeObjectURL(href);
  }

  async function handleImportSubmit() {
    const res = await importTracksJson(importText);
    if (!res.ok) {
      setFormMsg({ type: 'error', text: res.error });
      return;
    }
    setShowImport(false);
    setImportText('');
    setFormMsg({ type: 'ok', text: `${res.count}개의 트랙을 성공적으로 불러왔습니다.` });
  }

  async function handleReset() {
    const res = await resetTracks();
    if (res && !res.ok && res.error) {
      setFormMsg({ type: 'error', text: res.error });
      return;
    }
    setFormMsg({ type: 'ok', text: '기본 Slow Club 추천곡 목록으로 복원했습니다.' });
  }

  return (
    <div className="scene-enter" style={{ maxWidth: '1080px', margin: '0 auto' }}>
      {/* Scene Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '14px',
          marginBottom: '26px',
        }}
      >
        <div>
          <p
            className="font-serif-display"
            style={{
              margin: '0 0 6px',
              fontSize: '12px',
              letterSpacing: '0.28em',
              textTransform: 'uppercase',
              color: 'rgba(148, 186, 255, 0.78)',
            }}
          >
            Scene III · Sound
          </p>
          <h1
            className="font-serif-display"
            style={{
              margin: '0 0 6px',
              fontSize: 'clamp(1.9rem, 3.6vw, 2.6rem)',
              fontWeight: 500,
              letterSpacing: '0.04em',
              color: '#f2f6ff',
            }}
          >
            Slow Club Jukebox
          </h1>
          <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-muted)' }}>
            유튜브 영상과 음악을 감상하는 공간입니다. 재생한 음악은 다른 메뉴로 이동해도 계속 흐릅니다.
          </p>
        </div>

        {/* Interactive Admin Lock / Add Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {!canEdit ? (
            <button
              type="button"
              onClick={() => {
                setAuthMsg(null);
                setShowAuthModal(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '7px 15px',
                borderRadius: '999px',
                fontSize: '12px',
                border: '1px solid rgba(132, 180, 255, 0.36)',
                background: 'rgba(12, 26, 74, 0.65)',
                color: '#e6efff',
                cursor: 'pointer',
                transition: 'all 0.25s ease',
              }}
            >
              <Lock size={13} />
              <span>관리자 잠금 해제</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setFormMsg(null);
                  setShowAddModal(true);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 15px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: 500,
                  border: '1px solid rgba(145, 190, 255, 0.55)',
                  background: 'rgba(30, 74, 214, 0.42)',
                  color: '#ffffff',
                  cursor: 'pointer',
                }}
              >
                <Plus size={14} />
                <span>링크 추가</span>
              </button>

              {storageMode === 'd1' && (
                <button
                  type="button"
                  onClick={lockAdmin}
                  title="편집 모드 잠그기"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 13px',
                    borderRadius: '999px',
                    fontSize: '12px',
                    border: '1px solid rgba(124, 168, 255, 0.28)',
                    background: 'rgba(7, 14, 38, 0.72)',
                    color: '#cfe0ff',
                    cursor: 'pointer',
                  }}
                >
                  <Unlock size={13} />
                  <span>잠그기</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Main 2-Column Layout: Left 16:9 Stage Video Player Viewer + Right Tracklist */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: '22px',
          alignItems: 'start',
        }}
      >
        {/* Left: 16:9 Stage Video Player Viewer */}
        <section
          className="noir-card"
          style={{
            borderRadius: '16px',
            overflow: 'hidden',
            position: 'sticky',
            top: '90px',
          }}
        >
          {/* 16:9 Cinema Screen */}
          <div
            style={{
              position: 'relative',
              width: '100%',
              aspectRatio: '16 / 9',
              background: '#020512',
              borderBottom: '1px solid rgba(124, 168, 255, 0.16)',
              overflow: 'hidden',
            }}
          >
            {currentTrack && isPlaying && isCurrentYouTube && currentTrack.embedUrl ? (
              <iframe
                key={currentTrack.id}
                src={currentTrack.embedUrl}
                title={currentTrack.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                style={{
                  width: '100%',
                  height: '100%',
                  border: 0,
                  display: 'block',
                }}
              />
            ) : (
              <div
                onClick={() => currentTrack && playTrack(currentTrack.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && currentTrack) {
                    e.preventDefault();
                    playTrack(currentTrack.id);
                  }
                }}
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  cursor: currentTrack ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background:
                    'radial-gradient(circle at 50% 40%, rgba(24, 65, 194, 0.35), rgba(2, 5, 18, 0.96) 76%)',
                }}
              >
                {currentTrack?.thumbnail ? (
                  <img
                    src={currentTrack.thumbnail}
                    alt={currentTrack.title}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      opacity: 0.68,
                      filter: 'contrast(1.06) saturate(0.95)',
                    }}
                  />
                ) : (
                  <Disc3 size={52} color="rgba(140, 182, 255, 0.42)" />
                )}

                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'linear-gradient(180deg, rgba(2, 5, 18, 0.18) 0%, rgba(2, 5, 18, 0.62) 100%)',
                  }}
                />

                {currentTrack && (
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 2,
                      width: '62px',
                      height: '62px',
                      borderRadius: '50%',
                      border: '1px solid rgba(190, 218, 255, 0.65)',
                      background: 'rgba(10, 24, 72, 0.72)',
                      backdropFilter: 'blur(6px)',
                      boxShadow: '0 8px 30px rgba(0, 0, 0, 0.6), 0 0 28px rgba(72, 130, 255, 0.38)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ffffff',
                    }}
                  >
                    {isCurrentYouTube ? (
                      <Play size={24} fill="currentColor" style={{ marginLeft: '3px' }} />
                    ) : (
                      <ExternalLink size={22} />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Player Info & Transport Bar */}
          {currentTrack && (
            <div style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                {isPlaying && (
                  <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: '2px', height: '12px' }}>
                    <span className="eq-bar" />
                    <span className="eq-bar" />
                    <span className="eq-bar" />
                  </span>
                )}
                <span
                  className="font-serif-display"
                  style={{
                    fontSize: '11px',
                    letterSpacing: '0.24em',
                    textTransform: 'uppercase',
                    color: isPlaying ? '#96beff' : 'var(--text-muted)',
                  }}
                >
                  {isPlaying ? 'Now Playing on Stage' : 'Ready on Stage'}
                </span>
              </div>

              <h2
                style={{
                  margin: '0 0 4px',
                  fontSize: '1.2rem',
                  fontWeight: 500,
                  color: '#f4f8ff',
                  lineHeight: 1.35,
                }}
              >
                {currentTrack.title}
              </h2>
              <div style={{ fontSize: '13px', color: 'rgba(186, 208, 255, 0.76)' }}>
                {currentTrack.artist}
              </div>

              {currentTrack.note && (
                <p
                  style={{
                    margin: '10px 0 0',
                    paddingTop: '10px',
                    borderTop: '1px solid rgba(124, 168, 255, 0.12)',
                    fontSize: '12.5px',
                    lineHeight: 1.55,
                    color: 'var(--text-muted)',
                  }}
                >
                  {currentTrack.note}
                </p>
              )}

              {/* Controls */}
              <div
                style={{
                  marginTop: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={playPrev}
                    title="이전 곡"
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '50%',
                      border: '1px solid rgba(124, 168, 255, 0.24)',
                      background: 'rgba(7, 14, 38, 0.72)',
                      color: '#dce9ff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <SkipBack size={15} />
                  </button>

                  <button
                    type="button"
                    onClick={() => (isPlaying ? stopPlayback() : playTrack(currentTrack.id))}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '7px',
                      padding: '8px 18px',
                      borderRadius: '999px',
                      border: '1px solid rgba(145, 190, 255, 0.55)',
                      background: 'rgba(30, 74, 214, 0.45)',
                      color: '#ffffff',
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}
                  >
                    {isPlaying ? <Square size={12} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                    <span>{isPlaying ? '정지' : isCurrentYouTube ? '영상 재생' : '링크 열기'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={playNext}
                    title="다음 곡"
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '50%',
                      border: '1px solid rgba(124, 168, 255, 0.24)',
                      background: 'rgba(7, 14, 38, 0.72)',
                      color: '#dce9ff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <SkipForward size={15} />
                  </button>
                </div>

                <a
                  href={currentTrack.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="원본 페이지에서 열기"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '12px',
                    color: 'rgba(182, 204, 248, 0.72)',
                  }}
                >
                  <ExternalLink size={13} />
                  <span>원본</span>
                </a>
              </div>
            </div>
          )}
        </section>

        {/* Right: Editorial Tracklist */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
            <span
              className="font-serif-display"
              style={{ fontSize: '13px', letterSpacing: '0.18em', textTransform: 'uppercase', color: 'var(--text-muted)' }}
            >
              Tracklist ({tracks.length})
            </span>
            {canEdit && (
              <span style={{ fontSize: '11px', color: 'rgba(155, 194, 255, 0.78)' }}>
                편집 가능
              </span>
            )}
          </div>

          {tracks.map((track, index) => {
            const active = currentTrack?.id === track.id;
            const playingThis = active && isPlaying;
            return (
              <article
                key={track.id}
                className="noir-card"
                style={{
                  borderRadius: '12px',
                  padding: '12px 14px',
                  borderColor: active ? 'rgba(132, 180, 255, 0.62)' : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div
                  onClick={() => (playingThis ? stopPlayback() : playTrack(track.id))}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    minWidth: 0,
                    flex: 1,
                    cursor: 'pointer',
                  }}
                >
                  <span
                    className="font-mono-code"
                    style={{
                      fontSize: '11px',
                      width: '20px',
                      color: active ? '#96beff' : 'rgba(176, 198, 245, 0.48)',
                      flexShrink: 0,
                    }}
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>

                  <div
                    style={{
                      position: 'relative',
                      width: '50px',
                      height: '50px',
                      borderRadius: '9px',
                      overflow: 'hidden',
                      flexShrink: 0,
                      border: '1px solid rgba(124, 168, 255, 0.28)',
                      background: '#081236',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {track.thumbnail ? (
                      <img
                        src={track.thumbnail}
                        alt={track.title}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          opacity: playingThis ? 0.5 : 0.88,
                        }}
                      />
                    ) : (
                      <Disc3 size={18} color="#8ab5ff" />
                    )}
                    <span
                      style={{
                        position: 'absolute',
                        inset: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        background: 'rgba(2, 5, 18, 0.32)',
                        color: '#ffffff',
                      }}
                    >
                      {playingThis ? <Square size={12} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                    </span>
                  </div>

                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 500,
                        color: active ? '#ffffff' : '#e8f0ff',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {track.title}
                    </div>
                    <div
                      style={{
                        fontSize: '12px',
                        color: 'rgba(182, 204, 248, 0.68)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {track.artist}
                    </div>
                    {track.note && (
                      <div
                        style={{
                          fontSize: '11px',
                          color: 'rgba(176, 198, 245, 0.5)',
                          marginTop: '2px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {track.note}
                      </div>
                    )}
                  </div>
                </div>

                {/* Track Actions */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleMove(track.id, -1)}
                        disabled={index === 0}
                        title="위로 이동"
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '6px',
                          border: 'none',
                          background: 'transparent',
                          color: index === 0 ? 'rgba(176, 198, 245, 0.2)' : 'rgba(205, 222, 255, 0.72)',
                          cursor: index === 0 ? 'default' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <ArrowUp size={13} />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMove(track.id, 1)}
                        disabled={index === tracks.length - 1}
                        title="아래로 이동"
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '6px',
                          border: 'none',
                          background: 'transparent',
                          color:
                            index === tracks.length - 1
                              ? 'rgba(176, 198, 245, 0.2)'
                              : 'rgba(205, 222, 255, 0.72)',
                          cursor: index === tracks.length - 1 ? 'default' : 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <ArrowDown size={13} />
                      </button>
                    </>
                  )}

                  <a
                    href={track.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="원본 링크 열기"
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '6px',
                      color: 'rgba(205, 222, 255, 0.72)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <ExternalLink size={13} />
                  </a>

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleRemove(track.id)}
                      title="목록에서 삭제"
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: '6px',
                        border: 'none',
                        background: 'transparent',
                        color: 'rgba(255, 148, 168, 0.75)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      </div>

      {/* Admin Unlock Modal */}
      {showAuthModal && (
        <div
          onClick={() => setShowAuthModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(2, 5, 16, 0.76)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="noir-card"
            style={{
              width: '100%',
              maxWidth: '380px',
              borderRadius: '16px',
              padding: '22px',
              borderColor: 'rgba(132, 180, 255, 0.42)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Lock size={16} color="#9bc2ff" />
                <h3
                  className="font-serif-display"
                  style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600, color: '#f2f6ff' }}
                >
                  관리자 잠금 해제
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                aria-label="닫기"
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(124, 168, 255, 0.12)',
                  color: '#dce9ff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            </div>

            <p style={{ margin: '0 0 14px', fontSize: '12.5px', lineHeight: 1.6, color: 'var(--text-muted)' }}>
              관리자 비밀번호를 입력하면 트랙 추가, 순서 변경, 삭제 기능을 사용할 수 있습니다.
            </p>

            <form onSubmit={handleUnlockSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <input
                type="password"
                autoFocus
                required
                value={pwInput}
                onChange={(e) => setPwInput(e.target.value)}
                placeholder="ADMIN_PASSWORD 입력"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '9px',
                  border: '1px solid rgba(124, 168, 255, 0.3)',
                  background: 'rgba(3, 7, 22, 0.9)',
                  color: '#eef4ff',
                  fontSize: '13px',
                }}
              />

              {authMsg && (
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    background: 'rgba(180, 45, 70, 0.22)',
                    border: '1px solid rgba(255, 120, 140, 0.36)',
                    color: '#ffc4cf',
                  }}
                >
                  {authMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={verifyingAuth}
                style={{
                  marginTop: '4px',
                  padding: '10px 16px',
                  borderRadius: '10px',
                  border: '1px solid rgba(145, 190, 255, 0.52)',
                  background: 'rgba(30, 74, 214, 0.45)',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 500,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                }}
              >
                <Unlock size={14} />
                <span>{verifyingAuth ? '확인 중...' : '잠금 해제'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Track & JSON Management Modal (Unlocked Mode) */}
      {showAddModal && canEdit && (
        <div
          onClick={() => setShowAddModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(2, 5, 16, 0.76)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            overflowY: 'auto',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="noir-card"
            style={{
              width: '100%',
              maxWidth: '440px',
              borderRadius: '16px',
              padding: '22px',
              borderColor: 'rgba(132, 180, 255, 0.42)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3
                className="font-serif-display"
                style={{ margin: 0, fontSize: '1.3rem', fontWeight: 600, color: '#f2f6ff' }}
              >
                + 링크 추가하기
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="닫기"
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  border: 'none',
                  background: 'rgba(124, 168, 255, 0.12)',
                  color: '#dce9ff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={14} />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  유튜브 또는 음악 링크 *
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    autoFocus
                    required
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onPaste={handleUrlPaste}
                    placeholder="https://www.youtube.com/watch?v=..."
                    style={{
                      flex: 1,
                      minWidth: 0,
                      padding: '8px 11px',
                      borderRadius: '8px',
                      border: '1px solid rgba(124, 168, 255, 0.25)',
                      background: 'rgba(3, 7, 22, 0.85)',
                      color: '#eef4ff',
                      fontSize: '12.5px',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleFetchMeta()}
                    disabled={fetchingMeta || !urlInput.trim()}
                    title="유튜브에서 제목/채널 자동 가져오기"
                    style={{
                      padding: '8px 11px',
                      borderRadius: '8px',
                      border: '1px solid rgba(124, 168, 255, 0.28)',
                      background: 'rgba(18, 42, 118, 0.45)',
                      color: '#dce9ff',
                      fontSize: '11.5px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    <Sparkles size={13} />
                    <span>{fetchingMeta ? '조회중' : '자동입력'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  곡 제목 (비워두면 자동 또는 기본명)
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="예: Mysteries of Love"
                  style={{
                    width: '100%',
                    padding: '8px 11px',
                    borderRadius: '8px',
                    border: '1px solid rgba(124, 168, 255, 0.22)',
                    background: 'rgba(3, 7, 22, 0.85)',
                    color: '#eef4ff',
                    fontSize: '12.5px',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  아티스트 / 채널명
                </label>
                <input
                  type="text"
                  value={artistInput}
                  onChange={(e) => setArtistInput(e.target.value)}
                  placeholder="예: Julee Cruise"
                  style={{
                    width: '100%',
                    padding: '8px 11px',
                    borderRadius: '8px',
                    border: '1px solid rgba(124, 168, 255, 0.22)',
                    background: 'rgba(3, 7, 22, 0.85)',
                    color: '#eef4ff',
                    fontSize: '12.5px',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  한 줄 메모 (선택)
                </label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="이 곡을 고른 이유나 어울리는 분위기"
                  style={{
                    width: '100%',
                    padding: '8px 11px',
                    borderRadius: '8px',
                    border: '1px solid rgba(124, 168, 255, 0.22)',
                    background: 'rgba(3, 7, 22, 0.85)',
                    color: '#eef4ff',
                    fontSize: '12.5px',
                  }}
                />
              </div>

              {formMsg && (
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    background:
                      formMsg.type === 'error'
                        ? 'rgba(180, 45, 70, 0.2)'
                        : 'rgba(30, 74, 214, 0.22)',
                    border:
                      formMsg.type === 'error'
                        ? '1px solid rgba(255, 120, 140, 0.35)'
                        : '1px solid rgba(124, 168, 255, 0.3)',
                    color: formMsg.type === 'error' ? '#ffc4cf' : '#dce9ff',
                  }}
                >
                  {formMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                style={{
                  marginTop: '4px',
                  padding: '10px 16px',
                  borderRadius: '10px',
                  border: '1px solid rgba(145, 190, 255, 0.5)',
                  background: 'rgba(30, 74, 214, 0.42)',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: 500,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                }}
              >
                <Plus size={15} />
                <span>{submitting ? '저장 중...' : '플레이리스트에 추가'}</span>
              </button>
            </form>

            {/* Backup & Sync Toolbar */}
            <div
              style={{
                marginTop: '18px',
                paddingTop: '14px',
                borderTop: '1px solid rgba(124, 168, 255, 0.14)',
              }}
            >
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                목록 백업 및 JSON 일괄 관리
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '7px',
                    border: '1px solid rgba(124, 168, 255, 0.22)',
                    background: 'rgba(6, 12, 34, 0.72)',
                    color: '#dce9ff',
                    fontSize: '11.5px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer',
                  }}
                >
                  {copied ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copied ? '복사됨' : 'JSON 복사'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadJson}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '7px',
                    border: '1px solid rgba(124, 168, 255, 0.22)',
                    background: 'rgba(6, 12, 34, 0.72)',
                    color: '#dce9ff',
                    fontSize: '11.5px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer',
                  }}
                >
                  <Download size={12} />
                  <span>저장</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowImport((v) => !v)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '7px',
                    border: '1px solid rgba(124, 168, 255, 0.22)',
                    background: 'rgba(6, 12, 34, 0.72)',
                    color: '#dce9ff',
                    fontSize: '11.5px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer',
                  }}
                >
                  <Upload size={12} />
                  <span>불러오기</span>
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  title="기본 Slow Club 추천곡으로 초기화"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '7px',
                    border: '1px solid rgba(124, 168, 255, 0.22)',
                    background: 'rgba(6, 12, 34, 0.72)',
                    color: 'rgba(196, 214, 252, 0.75)',
                    fontSize: '11.5px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    cursor: 'pointer',
                  }}
                >
                  <RotateCcw size={12} />
                  <span>초기화</span>
                </button>
              </div>

              {showImport && (
                <div style={{ marginTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <textarea
                    rows={4}
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder='[{"title": "...", "artist": "...", "url": "https://..."}]'
                    className="font-mono-code"
                    style={{
                      width: '100%',
                      padding: '8px',
                      borderRadius: '8px',
                      border: '1px solid rgba(124, 168, 255, 0.25)',
                      background: 'rgba(2, 5, 18, 0.9)',
                      color: '#dce9ff',
                      fontSize: '11px',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleImportSubmit}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '7px',
                      border: '1px solid rgba(132, 180, 255, 0.45)',
                      background: 'rgba(30, 74, 214, 0.4)',
                      color: '#ffffff',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    JSON 목록 적용
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
