import { useState, useEffect, useMemo } from 'react';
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
  Music,
  Film,
  ListMusic,
  Pencil,
  Search,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  fetchYouTubeMeta,
  getActiveEmbedUrl,
  getActiveExternalUrl,
  hasSeparateMediaSources,
  parseMediaUrl,
} from '../utils/youtube';

const inputStyle = {
  width: '100%',
  padding: '8px 11px',
  borderRadius: '8px',
  border: '1px solid rgba(124, 168, 255, 0.24)',
  background: 'rgba(3, 7, 22, 0.85)',
  color: '#eef4ff',
  fontSize: '12.5px',
};

function MediaSourceInputs({
  audioUrl,
  setAudioUrl,
  videoUrl,
  setVideoUrl,
  searchQueryBase,
  searchYouTubeAlt,
  youtubeApiConfigured,
}) {
  const [searchingKind, setSearchingKind] = useState(null);
  const [resultsByKind, setResultsByKind] = useState({ audio: [], video: [] });
  const [searchError, setSearchError] = useState(null);

  async function handleSearch(kind) {
    if (!searchQueryBase.trim()) {
      setSearchError('먼저 곡 제목 또는 아티스트를 입력하면 자동으로 검색해 드립니다.');
      return;
    }
    setSearchError(null);
    setSearchingKind(kind);
    const res = await searchYouTubeAlt(searchQueryBase, kind);
    setSearchingKind(null);
    if (!res.ok) {
      setSearchError(res.error || '검색에 실패했습니다.');
      return;
    }
    if (res.items.length === 0) {
      setSearchError('일치하는 유튜브 영상을 찾지 못했습니다.');
      return;
    }
    setResultsByKind((prev) => ({ ...prev, [kind]: res.items }));
  }

  function renderField(kind, label, placeholder, value, setValue) {
    const items = resultsByKind[kind] || [];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <label style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)' }}>
          {label}
        </label>
        <div style={{ display: 'flex', gap: '6px' }}>
          <input
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            style={{ ...inputStyle, flex: 1, minWidth: 0, width: 'auto' }}
          />
          {youtubeApiConfigured && (
            <button
              type="button"
              onClick={() => handleSearch(kind)}
              disabled={searchingKind === kind}
              title="곡 제목·아티스트로 유튜브 자동 검색"
              style={{
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid rgba(124, 168, 255, 0.28)',
                background: 'rgba(18, 42, 118, 0.45)',
                color: '#dce9ff',
                fontSize: '11px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <Search size={12} />
              <span>{searchingKind === kind ? '검색중' : '자동검색'}</span>
            </button>
          )}
        </div>

        {items.length > 0 && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
              padding: '6px',
              borderRadius: '8px',
              background: 'rgba(4, 9, 26, 0.9)',
              border: '1px solid rgba(124, 168, 255, 0.2)',
              maxHeight: '156px',
              overflowY: 'auto',
            }}
          >
            {items.map((item) => (
              <button
                key={item.videoId}
                type="button"
                onClick={() => {
                  setValue(item.url);
                  setResultsByKind((prev) => ({ ...prev, [kind]: [] }));
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '5px 6px',
                  borderRadius: '6px',
                  border: 'none',
                  background: 'rgba(20, 42, 112, 0.25)',
                  color: '#eef4ff',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <img
                  src={item.thumbnail}
                  alt={item.title}
                  style={{ width: '40px', height: '28px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '11.5px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {item.title}
                  </div>
                  <div style={{ fontSize: '10px', color: 'rgba(182, 204, 248, 0.65)' }}>
                    {item.channelTitle}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        padding: '10px 12px',
        borderRadius: '10px',
        border: '1px solid rgba(124, 168, 255, 0.16)',
        background: 'rgba(6, 13, 36, 0.55)',
      }}
    >
      {renderField(
        'audio',
        '노래(공식 음원) 링크 (선택)',
        '비워두면 기본 링크 재생 (앨범 커버 모드)',
        audioUrl,
        setAudioUrl
      )}
      {renderField(
        'video',
        '동영상(MV) 링크 (선택)',
        '비워두면 기본 링크 영상 재생',
        videoUrl,
        setVideoUrl
      )}
      {searchError && (
        <div style={{ fontSize: '11px', color: '#ffc4cf' }}>{searchError}</div>
      )}
    </div>
  );
}

export default function PlaylistPage() {
  const {
    playlists,
    tracks,
    filteredTracks,
    activePlaylistId,
    setActivePlaylistId,
    currentTrack,
    isPlaying,
    mediaMode,
    setMediaMode,
    storageMode,
    youtubeApiConfigured,
    isAdminUnlocked,
    unlockAdmin,
    lockAdmin,
    playTrack,
    stopPlayback,
    playNext,
    playPrev,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addTrack,
    updateTrack,
    removeTrack,
    moveTrack,
    importYouTubePlaylist,
    searchYouTubeAlt,
    exportTracksJson,
    importTracksJson,
    resetTracks,
  } = usePlayer();

  // Single track add form state
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [artistInput, setArtistInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [formCollectionId, setFormCollectionId] = useState('');
  const [audioUrlInput, setAudioUrlInput] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [showAltInputs, setShowAltInputs] = useState(false);
  const [fetchingMeta, setFetchingMeta] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formMsg, setFormMsg] = useState(null);

  // YouTube playlist batch import form state
  const [addModalTab, setAddModalTab] = useState('single'); // 'single' | 'yt-playlist'
  const [ytPlaylistUrl, setYtPlaylistUrl] = useState('');
  const [ytImportMode, setYtImportMode] = useState('new'); // 'new' | 'existing'
  const [ytNewPlaylistName, setYtNewPlaylistName] = useState('');
  const [ytTargetCollectionId, setYtTargetCollectionId] = useState('');
  const [importingYt, setImportingYt] = useState(false);

  // Auth & modal state
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const [authMsg, setAuthMsg] = useState(null);
  const [verifyingAuth, setVerifyingAuth] = useState(false);

  // Edit track modal state
  const [editingTrack, setEditingTrack] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editCollectionId, setEditCollectionId] = useState('');
  const [editAudioUrl, setEditAudioUrl] = useState('');
  const [editVideoUrl, setEditVideoUrl] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editMsg, setEditMsg] = useState(null);

  // Inline playlist tab creation / rename state
  const [showNewTabInput, setShowNewTabInput] = useState(false);
  const [newTabName, setNewTabName] = useState('');
  const [showRenameTabInput, setShowRenameTabInput] = useState(false);
  const [renameTabValue, setRenameTabValue] = useState('');
  const [tabActionBusy, setTabActionBusy] = useState(false);
  const [tabMsg, setTabMsg] = useState(null);

  // JSON backup toolbar state
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [copied, setCopied] = useState(false);

  const canEdit = storageMode === 'local' || isAdminUnlocked;
  const isCurrentYouTube =
    currentTrack && (currentTrack.type === 'youtube' || currentTrack.type === 'youtube-playlist');
  const activeEmbedUrl = getActiveEmbedUrl(currentTrack, mediaMode);
  const activeExternalUrl = getActiveExternalUrl(currentTrack, mediaMode);
  const dualSources = hasSeparateMediaSources(currentTrack);

  const activePlaylist = useMemo(
    () => playlists.find((pl) => pl.id === activePlaylistId) || null,
    [playlists, activePlaylistId]
  );

  const playlistNameMap = useMemo(() => {
    const map = {};
    playlists.forEach((pl) => {
      map[pl.id] = pl.name;
    });
    return map;
  }, [playlists]);

  const countsByCollection = useMemo(() => {
    const counts = {};
    tracks.forEach((t) => {
      if (t.collectionId) {
        counts[t.collectionId] = (counts[t.collectionId] || 0) + 1;
      }
    });
    return counts;
  }, [tracks]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        setShowAuthModal(false);
        setShowAddModal(false);
        setEditingTrack(null);
      }
    }
    if (showAuthModal || showAddModal || editingTrack) {
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
  }, [showAuthModal, showAddModal, editingTrack]);

  function openAddModal(initialTab = 'single') {
    setFormMsg(null);
    setAddModalTab(initialTab);
    const defaultCol = activePlaylistId !== 'all' ? activePlaylistId : '';
    setFormCollectionId(defaultCol);
    setYtTargetCollectionId(defaultCol || playlists[0]?.id || '');
    setYtImportMode(activePlaylistId !== 'all' ? 'existing' : 'new');
    setShowAddModal(true);
  }

  function openEditModal(track) {
    if (!track) return;
    setEditingTrack(track);
    setEditTitle(track.title || '');
    setEditArtist(track.artist || '');
    setEditNote(track.note || '');
    setEditUrl(track.url || '');
    setEditCollectionId(track.collectionId || '');
    setEditAudioUrl(track.audioUrl || '');
    setEditVideoUrl(track.videoUrl || '');
    setEditMsg(null);
  }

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
    setFormMsg(null);
    const res = await addTrack({
      url: urlInput,
      title: titleInput,
      artist: artistInput,
      note: noteInput,
      collectionId: formCollectionId || null,
      audioUrl: audioUrlInput,
      videoUrl: videoUrlInput,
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
    setAudioUrlInput('');
    setVideoUrlInput('');
    setFormMsg({ type: 'ok', text: `"${res.track.title}" 트랙을 플레이리스트에 추가했습니다.` });
  }

  async function handleYtImportSubmit(e) {
    e.preventDefault();
    setImportingYt(true);
    setFormMsg(null);
    const res = await importYouTubePlaylist({
      url: ytPlaylistUrl,
      createNewPlaylist: ytImportMode === 'new',
      newPlaylistName: ytNewPlaylistName,
      collectionId: ytImportMode === 'existing' ? ytTargetCollectionId || null : null,
    });
    setImportingYt(false);
    if (!res.ok) {
      setFormMsg({ type: 'error', text: res.error });
      return;
    }
    setYtPlaylistUrl('');
    setYtNewPlaylistName('');
    setFormMsg({
      type: 'ok',
      text: `"${res.playlistTitle}"에서 ${res.addedCount}곡을 가져왔습니다.${
        res.skippedCount > 0 ? ` (중복 ${res.skippedCount}곡 제외)` : ''
      }`,
    });
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    if (!editingTrack) return;
    setSavingEdit(true);
    setEditMsg(null);
    const res = await updateTrack(editingTrack.id, {
      title: editTitle,
      artist: editArtist,
      note: editNote,
      url: editUrl,
      collectionId: editCollectionId || null,
      audioUrl: editAudioUrl,
      videoUrl: editVideoUrl,
    });
    setSavingEdit(false);
    if (!res.ok) {
      setEditMsg({ type: 'error', text: res.error });
      return;
    }
    setEditingTrack(null);
  }

  async function handleCreateTabSubmit(e) {
    e.preventDefault();
    if (!newTabName.trim()) return;
    setTabActionBusy(true);
    setTabMsg(null);
    const res = await createPlaylist(newTabName);
    setTabActionBusy(false);
    if (!res.ok) {
      setTabMsg({ type: 'error', text: res.error });
      return;
    }
    setNewTabName('');
    setShowNewTabInput(false);
  }

  async function handleRenameTabSubmit(e) {
    e.preventDefault();
    if (!activePlaylist || !renameTabValue.trim()) return;
    setTabActionBusy(true);
    setTabMsg(null);
    const res = await renamePlaylist(activePlaylist.id, renameTabValue);
    setTabActionBusy(false);
    if (!res.ok) {
      setTabMsg({ type: 'error', text: res.error });
      return;
    }
    setShowRenameTabInput(false);
  }

  async function handleDeleteActiveTab() {
    if (!activePlaylist) return;
    const ok = window.confirm(
      `"${activePlaylist.name}" 플레이리스트 탭을 삭제할까요?\n(안에 있던 곡은 삭제되지 않고 '전체' 목록에 유지됩니다.)`
    );
    if (!ok) return;
    setTabActionBusy(true);
    setTabMsg(null);
    const res = await deletePlaylist(activePlaylist.id);
    setTabActionBusy(false);
    if (!res.ok) {
      setTabMsg({ type: 'error', text: res.error });
    }
  }

  async function handleRemove(id) {
    const res = await removeTrack(id);
    if (res && !res.ok && res.error) {
      setTabMsg({ type: 'error', text: res.error });
    }
  }

  async function handleMove(id, dir) {
    const res = await moveTrack(id, dir);
    if (res && !res.ok && res.error) {
      setTabMsg({ type: 'error', text: res.error });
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
                onClick={() => openAddModal('single')}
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
                  onClick={() => openAddModal('yt-playlist')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 14px',
                    borderRadius: '999px',
                    fontSize: '12px',
                    border: '1px solid rgba(132, 180, 255, 0.38)',
                    background: 'rgba(12, 28, 82, 0.65)',
                    color: '#e6efff',
                    cursor: 'pointer',
                  }}
                >
                  <ListMusic size={14} />
                  <span>재생목록 가져오기</span>
                </button>
              )}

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

      {/* Main 2-Column Layout: Left 16:9 Stage Video Player Viewer + Right Multi-Playlist Tracklist */}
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
          {/* 16:9 Cinema / Song Stage Screen */}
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
            {/* Keep iframe mounted cleanly across Song/Video view switches when playback is active */}
            {currentTrack && isPlaying && isCurrentYouTube && activeEmbedUrl && (
              <iframe
                key={`${currentTrack.id}::${activeEmbedUrl}`}
                src={activeEmbedUrl}
                title={currentTrack.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                style={
                  mediaMode === 'video'
                    ? {
                        position: 'absolute',
                        inset: 0,
                        width: '100%',
                        height: '100%',
                        border: 0,
                        display: 'block',
                      }
                    : {
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        width: '1px',
                        height: '1px',
                        opacity: 0.01,
                        pointerEvents: 'none',
                        border: 0,
                      }
                }
              />
            )}

            {/* Song Mode: YouTube Music-style Square Album Cover Stage */}
            {mediaMode === 'song' && currentTrack && (
              <div
                onClick={() => (isPlaying ? stopPlayback() : playTrack(currentTrack.id))}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isPlaying) stopPlayback();
                    else playTrack(currentTrack.id);
                  }
                }}
                style={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background:
                    'radial-gradient(circle at 50% 42%, rgba(28, 72, 204, 0.36), rgba(2, 5, 18, 0.96) 78%)',
                  overflow: 'hidden',
                }}
              >
                {currentTrack.thumbnail && (
                  <img
                    src={currentTrack.thumbnail}
                    alt=""
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      transform: 'scale(1.22)',
                      filter: 'blur(26px) brightness(0.42) saturate(1.2)',
                    }}
                  />
                )}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                      'linear-gradient(180deg, rgba(2, 5, 18, 0.25) 0%, rgba(2, 5, 18, 0.58) 100%)',
                  }}
                />

                {/* Top-right source indicator */}
                <span
                  style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    zIndex: 2,
                    padding: '4px 10px',
                    borderRadius: '999px',
                    fontSize: '10.5px',
                    background: 'rgba(4, 10, 32, 0.72)',
                    border: '1px solid rgba(132, 180, 255, 0.28)',
                    color: currentTrack.audioEmbedUrl ? '#9ec6ff' : 'rgba(205, 222, 255, 0.78)',
                    backdropFilter: 'blur(6px)',
                  }}
                >
                  {currentTrack.audioEmbedUrl ? '공식 음원 연결됨' : '오디오 모드'}
                </span>

                {/* Square Album Cover */}
                <div
                  style={{
                    position: 'relative',
                    zIndex: 2,
                    width: 'min(168px, 46%)',
                    aspectRatio: '1 / 1',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    border: '1px solid rgba(175, 210, 255, 0.42)',
                    boxShadow: isPlaying
                      ? '0 16px 40px rgba(0, 0, 0, 0.78), 0 0 32px rgba(64, 128, 255, 0.35)'
                      : '0 14px 36px rgba(0, 0, 0, 0.72)',
                    background: '#08133a',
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
                    <Disc3 size={52} color="rgba(140, 182, 255, 0.55)" />
                  )}

                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: isPlaying ? 'rgba(2, 5, 18, 0.14)' : 'rgba(2, 5, 18, 0.42)',
                    }}
                  >
                    {!isPlaying && (
                      <div
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '50%',
                          border: '1px solid rgba(190, 218, 255, 0.65)',
                          background: 'rgba(10, 24, 72, 0.75)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#ffffff',
                        }}
                      >
                        <Play size={20} fill="currentColor" style={{ marginLeft: '2px' }} />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Video Mode Idle Preview */}
            {mediaMode === 'video' && !(currentTrack && isPlaying && isCurrentYouTube && activeEmbedUrl) && (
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

          {/* YouTube Music-style Segmented [노래 | 동영상] Switch Bar */}
          {currentTrack && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '10px 20px',
                borderBottom: '1px solid rgba(124, 168, 255, 0.12)',
                background: 'rgba(4, 10, 30, 0.55)',
                flexWrap: 'wrap',
              }}
            >
              <div
                role="tablist"
                aria-label="재생 화면 모드 전환"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '3px',
                  borderRadius: '999px',
                  background: 'rgba(3, 7, 22, 0.9)',
                  border: '1px solid rgba(124, 168, 255, 0.24)',
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaMode === 'song'}
                  onClick={() => setMediaMode('song')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 14px',
                    borderRadius: '999px',
                    border: 'none',
                    background: mediaMode === 'song' ? 'rgba(38, 86, 228, 0.58)' : 'transparent',
                    color: mediaMode === 'song' ? '#ffffff' : 'rgba(182, 204, 248, 0.72)',
                    fontSize: '12px',
                    fontWeight: mediaMode === 'song' ? 600 : 400,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Music size={12} />
                  <span>노래</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={mediaMode === 'video'}
                  onClick={() => setMediaMode('video')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '5px 14px',
                    borderRadius: '999px',
                    border: 'none',
                    background: mediaMode === 'video' ? 'rgba(38, 86, 228, 0.58)' : 'transparent',
                    color: mediaMode === 'video' ? '#ffffff' : 'rgba(182, 204, 248, 0.72)',
                    fontSize: '12px',
                    fontWeight: mediaMode === 'video' ? 600 : 400,
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Film size={12} />
                  <span>동영상</span>
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {dualSources && (
                  <span
                    style={{
                      fontSize: '11px',
                      color: '#9ec6ff',
                      padding: '3px 8px',
                      borderRadius: '999px',
                      background: 'rgba(30, 74, 214, 0.24)',
                      border: '1px solid rgba(124, 168, 255, 0.28)',
                    }}
                  >
                    음원·MV 분리
                  </span>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => openEditModal(currentTrack)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 9px',
                      borderRadius: '999px',
                      border: '1px solid rgba(124, 168, 255, 0.26)',
                      background: 'rgba(10, 22, 60, 0.6)',
                      color: 'rgba(205, 222, 255, 0.85)',
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                  >
                    <Pencil size={11} />
                    <span>소스 편집</span>
                  </button>
                )}
              </div>
            </div>
          )}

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
                    <span>
                      {isPlaying
                        ? '정지'
                        : isCurrentYouTube
                          ? mediaMode === 'song'
                            ? '노래 재생'
                            : '영상 재생'
                          : '링크 열기'}
                    </span>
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
                  href={activeExternalUrl || currentTrack.url}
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

        {/* Right: Multi-Playlist Tabs + Editorial Tracklist */}
        <section style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
          {/* Playlist Tabs Bar (User's Red Box Region) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              padding: '2px 2px 4px',
            }}
          >
            <div
              role="tablist"
              aria-label="플레이리스트 선택"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                overflowX: 'auto',
                paddingBottom: '2px',
                flex: 1,
                minWidth: 0,
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activePlaylistId === 'all'}
                onClick={() => {
                  setActivePlaylistId('all');
                  setShowRenameTabInput(false);
                }}
                style={{
                  padding: '6px 13px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: activePlaylistId === 'all' ? 600 : 400,
                  border:
                    activePlaylistId === 'all'
                      ? '1px solid rgba(145, 190, 255, 0.58)'
                      : '1px solid rgba(124, 168, 255, 0.2)',
                  background:
                    activePlaylistId === 'all'
                      ? 'rgba(30, 74, 214, 0.45)'
                      : 'rgba(6, 13, 36, 0.68)',
                  color: activePlaylistId === 'all' ? '#ffffff' : 'rgba(196, 214, 252, 0.76)',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  flexShrink: 0,
                }}
              >
                전체 ({tracks.length})
              </button>

              {playlists.map((pl) => {
                const isSelected = activePlaylistId === pl.id;
                const count = countsByCollection[pl.id] || 0;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setActivePlaylistId(pl.id);
                      setShowRenameTabInput(false);
                      setTabMsg(null);
                    }}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: isSelected ? 600 : 400,
                      border: isSelected
                        ? '1px solid rgba(145, 190, 255, 0.58)'
                        : '1px solid rgba(124, 168, 255, 0.2)',
                      background: isSelected
                        ? 'rgba(30, 74, 214, 0.45)'
                        : 'rgba(6, 13, 36, 0.68)',
                      color: isSelected ? '#ffffff' : 'rgba(196, 214, 252, 0.76)',
                      whiteSpace: 'nowrap',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      flexShrink: 0,
                    }}
                  >
                    {pl.name} ({count})
                  </button>
                );
              })}

              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setShowNewTabInput((v) => !v);
                    setShowRenameTabInput(false);
                    setTabMsg(null);
                  }}
                  title="새 플레이리스트 탭 만들기"
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    border: '1px dashed rgba(132, 180, 255, 0.4)',
                    background: 'rgba(8, 18, 48, 0.65)',
                    color: '#cfe0ff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Plus size={13} />
                </button>
              )}
            </div>

            {/* Active Playlist Admin Controls */}
            {canEdit && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                {activePlaylist ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setRenameTabValue(activePlaylist.name);
                        setShowRenameTabInput((v) => !v);
                        setShowNewTabInput(false);
                        setTabMsg(null);
                      }}
                      title="플레이리스트 이름 변경"
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: '6px',
                        border: '1px solid rgba(124, 168, 255, 0.22)',
                        background: 'rgba(7, 14, 38, 0.72)',
                        color: 'rgba(205, 222, 255, 0.85)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteActiveTab}
                      disabled={tabActionBusy}
                      title="플레이리스트 탭 삭제"
                      style={{
                        width: '26px',
                        height: '26px',
                        borderRadius: '6px',
                        border: '1px solid rgba(255, 130, 150, 0.24)',
                        background: 'rgba(65, 16, 32, 0.45)',
                        color: 'rgba(255, 165, 180, 0.88)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </>
                ) : (
                  <span style={{ fontSize: '11px', color: 'rgba(155, 194, 255, 0.78)' }}>
                    편집 가능
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Inline Create New Playlist Tab Input */}
          {canEdit && showNewTabInput && (
            <form
              onSubmit={handleCreateTabSubmit}
              className="noir-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '10px',
              }}
            >
              <input
                type="text"
                autoFocus
                maxLength={40}
                value={newTabName}
                onChange={(e) => setNewTabName(e.target.value)}
                placeholder="새 플레이리스트 이름 (예: 재즈, 드림팝)"
                style={{ ...inputStyle, flex: 1, width: 'auto' }}
              />
              <button
                type="submit"
                disabled={tabActionBusy || !newTabName.trim()}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid rgba(145, 190, 255, 0.5)',
                  background: 'rgba(30, 74, 214, 0.45)',
                  color: '#ffffff',
                  fontSize: '12px',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                추가
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNewTabInput(false);
                  setNewTabName('');
                }}
                style={{
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid rgba(124, 168, 255, 0.22)',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  fontSize: '12px',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                취소
              </button>
            </form>
          )}

          {/* Inline Rename Active Playlist Tab Input */}
          {canEdit && showRenameTabInput && activePlaylist && (
            <form
              onSubmit={handleRenameTabSubmit}
              className="noir-card"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 10px',
                borderRadius: '10px',
              }}
            >
              <input
                type="text"
                autoFocus
                maxLength={40}
                value={renameTabValue}
                onChange={(e) => setRenameTabValue(e.target.value)}
                placeholder="변경할 플레이리스트 이름"
                style={{ ...inputStyle, flex: 1, width: 'auto' }}
              />
              <button
                type="submit"
                disabled={tabActionBusy || !renameTabValue.trim()}
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: '1px solid rgba(145, 190, 255, 0.5)',
                  background: 'rgba(30, 74, 214, 0.45)',
                  color: '#ffffff',
                  fontSize: '12px',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                저장
              </button>
              <button
                type="button"
                onClick={() => setShowRenameTabInput(false)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid rgba(124, 168, 255, 0.22)',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  fontSize: '12px',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                취소
              </button>
            </form>
          )}

          {tabMsg && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                fontSize: '12px',
                background: 'rgba(180, 45, 70, 0.2)',
                border: '1px solid rgba(255, 120, 140, 0.35)',
                color: '#ffc4cf',
              }}
            >
              {tabMsg.text}
            </div>
          )}

          {/* Tracklist Cards or Empty State */}
          {filteredTracks.length === 0 ? (
            <div
              className="noir-card"
              style={{
                borderRadius: '12px',
                padding: '28px 18px',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: '13px',
                lineHeight: 1.65,
              }}
            >
              <div>
                {activePlaylist
                  ? `"${activePlaylist.name}" 플레이리스트에 아직 담긴 곡이 없습니다.`
                  : '등록된 곡이 없습니다.'}
              </div>
              {canEdit && (
                <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => openAddModal('single')}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      border: '1px solid rgba(132, 180, 255, 0.38)',
                      background: 'rgba(30, 74, 214, 0.35)',
                      color: '#eef4ff',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    + 곡 추가하기
                  </button>
                  {storageMode === 'd1' && (
                    <button
                      type="button"
                      onClick={() => openAddModal('yt-playlist')}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '999px',
                        border: '1px solid rgba(132, 180, 255, 0.28)',
                        background: 'rgba(10, 24, 70, 0.55)',
                        color: '#cfe0ff',
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      유튜브 재생목록 가져오기
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            filteredTracks.map((track, index) => {
              const active = currentTrack?.id === track.id;
              const playingThis = active && isPlaying;
              const collectionLabel = track.collectionId ? playlistNameMap[track.collectionId] : null;
              const trackDual = hasSeparateMediaSources(track);
              const trackExternalUrl = getActiveExternalUrl(track, mediaMode);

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
                        {playingThis ? (
                          <Square size={12} fill="currentColor" />
                        ) : (
                          <Play size={14} fill="currentColor" />
                        )}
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
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontSize: '12px',
                          color: 'rgba(182, 204, 248, 0.68)',
                          minWidth: 0,
                        }}
                      >
                        <span
                          style={{
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {track.artist}
                        </span>
                        {activePlaylistId === 'all' && collectionLabel && (
                          <span
                            style={{
                              fontSize: '10px',
                              padding: '1px 6px',
                              borderRadius: '999px',
                              border: '1px solid rgba(124, 168, 255, 0.25)',
                              background: 'rgba(18, 42, 118, 0.38)',
                              color: '#b5d2ff',
                              flexShrink: 0,
                            }}
                          >
                            {collectionLabel}
                          </span>
                        )}
                        {trackDual && (
                          <span
                            style={{
                              fontSize: '10px',
                              padding: '1px 6px',
                              borderRadius: '999px',
                              border: '1px solid rgba(140, 200, 255, 0.28)',
                              background: 'rgba(22, 62, 148, 0.35)',
                              color: '#9ed2ff',
                              flexShrink: 0,
                            }}
                          >
                            노래+MV
                          </span>
                        )}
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flexShrink: 0 }}>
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
                          disabled={index === filteredTracks.length - 1}
                          title="아래로 이동"
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '6px',
                            border: 'none',
                            background: 'transparent',
                            color:
                              index === filteredTracks.length - 1
                                ? 'rgba(176, 198, 245, 0.2)'
                                : 'rgba(205, 222, 255, 0.72)',
                            cursor: index === filteredTracks.length - 1 ? 'default' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <ArrowDown size={13} />
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditModal(track)}
                          title="트랙 · 노래/MV 소스 편집"
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '6px',
                            border: 'none',
                            background: 'transparent',
                            color: 'rgba(205, 222, 255, 0.76)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Pencil size={12} />
                        </button>
                      </>
                    )}

                    <a
                      href={trackExternalUrl || track.url}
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
            })
          )}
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
              관리자 비밀번호를 입력하면 플레이리스트 탭 관리, 유튜브 재생목록 가져오기, 곡 편집 기능을 사용할 수 있습니다.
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

      {/* Add Track & YouTube Playlist Import Modal */}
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
              maxWidth: '470px',
              maxHeight: '90vh',
              overflowY: 'auto',
              borderRadius: '16px',
              padding: '22px',
              borderColor: 'rgba(132, 180, 255, 0.42)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3
                className="font-serif-display"
                style={{ margin: 0, fontSize: '1.3rem', fontWeight: 600, color: '#f2f6ff' }}
              >
                {addModalTab === 'single' ? '+ 링크 추가하기' : '유튜브 재생목록 가져오기'}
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

            {/* Modal Mode Tabs */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '6px',
                padding: '4px',
                borderRadius: '10px',
                background: 'rgba(3, 7, 22, 0.85)',
                border: '1px solid rgba(124, 168, 255, 0.2)',
                marginBottom: '14px',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setAddModalTab('single');
                  setFormMsg(null);
                }}
                style={{
                  padding: '7px 10px',
                  borderRadius: '7px',
                  border: 'none',
                  background: addModalTab === 'single' ? 'rgba(30, 74, 214, 0.5)' : 'transparent',
                  color: addModalTab === 'single' ? '#ffffff' : 'var(--text-muted)',
                  fontSize: '12px',
                  fontWeight: addModalTab === 'single' ? 600 : 400,
                  cursor: 'pointer',
                }}
              >
                단일 곡 추가
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddModalTab('yt-playlist');
                  setFormMsg(null);
                }}
                style={{
                  padding: '7px 10px',
                  borderRadius: '7px',
                  border: 'none',
                  background: addModalTab === 'yt-playlist' ? 'rgba(30, 74, 214, 0.5)' : 'transparent',
                  color: addModalTab === 'yt-playlist' ? '#ffffff' : 'var(--text-muted)',
                  fontSize: '12px',
                  fontWeight: addModalTab === 'yt-playlist' ? 600 : 400,
                  cursor: 'pointer',
                }}
              >
                유튜브 재생목록 가져오기
              </button>
            </div>

            {addModalTab === 'single' ? (
              <form onSubmit={handleAddSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                    플레이리스트 분류
                  </label>
                  <select
                    value={formCollectionId}
                    onChange={(e) => setFormCollectionId(e.target.value)}
                    style={inputStyle}
                  >
                    <option value="">전체 (분류 지정 안 함)</option>
                    {playlists.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name}
                      </option>
                    ))}
                  </select>
                </div>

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
                      placeholder="https://www.youtube.com/watch?v=... 또는 music.youtube.com/..."
                      style={{ ...inputStyle, flex: 1, minWidth: 0, width: 'auto' }}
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
                    style={inputStyle}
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
                    style={inputStyle}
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
                    style={inputStyle}
                  />
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowAltInputs((v) => !v)}
                    style={{
                      padding: 0,
                      border: 'none',
                      background: 'transparent',
                      color: '#9ec6ff',
                      fontSize: '11.5px',
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    {showAltInputs ? '▾ 노래 / 동영상 별도 연결 접기' : '▸ 노래(음원) · 동영상(MV) 별도 링크 연결 (선택)'}
                  </button>
                </div>

                {showAltInputs && (
                  <MediaSourceInputs
                    audioUrl={audioUrlInput}
                    setAudioUrl={setAudioUrlInput}
                    videoUrl={videoUrlInput}
                    setVideoUrl={setVideoUrlInput}
                    searchQueryBase={`${artistInput} ${titleInput}`.trim()}
                    searchYouTubeAlt={searchYouTubeAlt}
                    youtubeApiConfigured={youtubeApiConfigured}
                  />
                )}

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
            ) : (
              <form onSubmit={handleYtImportSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.55, color: 'var(--text-muted)' }}>
                  유튜브 및 유튜브 뮤직(music.youtube.com)의 <strong>공개</strong> 또는 <strong>일부공개</strong> 재생목록 링크를 넣으면
                  포함된 곡들을 한 번에 가져옵니다.
                </p>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                    유튜브 / 유튜브 뮤직 재생목록 링크 *
                  </label>
                  <input
                    type="text"
                    autoFocus
                    required
                    value={ytPlaylistUrl}
                    onChange={(e) => setYtPlaylistUrl(e.target.value)}
                    placeholder="https://music.youtube.com/playlist?list=..."
                    style={inputStyle}
                  />
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setYtImportMode('new')}
                    style={{
                      flex: 1,
                      padding: '7px 10px',
                      borderRadius: '8px',
                      border:
                        ytImportMode === 'new'
                          ? '1px solid rgba(145, 190, 255, 0.55)'
                          : '1px solid rgba(124, 168, 255, 0.2)',
                      background:
                        ytImportMode === 'new'
                          ? 'rgba(30, 74, 214, 0.36)'
                          : 'rgba(3, 7, 22, 0.72)',
                      color: '#eef4ff',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    새 탭으로 만들기
                  </button>
                  <button
                    type="button"
                    onClick={() => setYtImportMode('existing')}
                    style={{
                      flex: 1,
                      padding: '7px 10px',
                      borderRadius: '8px',
                      border:
                        ytImportMode === 'existing'
                          ? '1px solid rgba(145, 190, 255, 0.55)'
                          : '1px solid rgba(124, 168, 255, 0.2)',
                      background:
                        ytImportMode === 'existing'
                          ? 'rgba(30, 74, 214, 0.36)'
                          : 'rgba(3, 7, 22, 0.72)',
                      color: '#eef4ff',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    기존 탭에 담기
                  </button>
                </div>

                {ytImportMode === 'new' ? (
                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                      새 플레이리스트 탭 이름 (비워두면 유튜브 제목 사용)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={ytNewPlaylistName}
                      onChange={(e) => setYtNewPlaylistName(e.target.value)}
                      placeholder="예: 시티팝, 심야 락"
                      style={inputStyle}
                    />
                  </div>
                ) : (
                  <div>
                    <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                      대상 플레이리스트 선택
                    </label>
                    <select
                      value={ytTargetCollectionId}
                      onChange={(e) => setYtTargetCollectionId(e.target.value)}
                      style={inputStyle}
                    >
                      <option value="">전체 (분류 지정 안 함)</option>
                      {playlists.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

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
                  disabled={importingYt}
                  style={{
                    marginTop: '4px',
                    padding: '10px 16px',
                    borderRadius: '10px',
                    border: '1px solid rgba(145, 190, 255, 0.5)',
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
                  <ListMusic size={15} />
                  <span>{importingYt ? '재생목록 가져오는 중...' : '재생목록 곡 한 번에 가져오기'}</span>
                </button>
              </form>
            )}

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
                    placeholder='{"playlists": [...], "tracks": [...]} 또는 [{"title": "...", "url": "..."}]'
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

      {/* Edit Track & Audio/Video Dual-Source Modal */}
      {editingTrack && canEdit && (
        <div
          onClick={() => setEditingTrack(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 60,
            background: 'rgba(2, 5, 16, 0.78)',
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
              maxWidth: '470px',
              maxHeight: '90vh',
              overflowY: 'auto',
              borderRadius: '16px',
              padding: '22px',
              borderColor: 'rgba(132, 180, 255, 0.42)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3
                className="font-serif-display"
                style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600, color: '#f2f6ff' }}
              >
                트랙 · 노래/동영상 소스 편집
              </h3>
              <button
                type="button"
                onClick={() => setEditingTrack(null)}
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

            <form onSubmit={handleEditSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  플레이리스트 분류
                </label>
                <select
                  value={editCollectionId}
                  onChange={(e) => setEditCollectionId(e.target.value)}
                  style={inputStyle}
                >
                  <option value="">전체 (분류 지정 안 함)</option>
                  {playlists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  곡 제목
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  아티스트 / 채널명
                </label>
                <input
                  type="text"
                  required
                  value={editArtist}
                  onChange={(e) => setEditArtist(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  기본 링크 *
                </label>
                <input
                  type="text"
                  required
                  value={editUrl}
                  onChange={(e) => setEditUrl(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', color: 'var(--text-muted)', marginBottom: '5px' }}>
                  한 줄 메모
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <MediaSourceInputs
                audioUrl={editAudioUrl}
                setAudioUrl={setEditAudioUrl}
                videoUrl={editVideoUrl}
                setVideoUrl={setEditVideoUrl}
                searchQueryBase={`${editArtist} ${editTitle}`.trim()}
                searchYouTubeAlt={searchYouTubeAlt}
                youtubeApiConfigured={youtubeApiConfigured}
              />

              {editMsg && (
                <div
                  style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    background: 'rgba(180, 45, 70, 0.2)',
                    border: '1px solid rgba(255, 120, 140, 0.35)',
                    color: '#ffc4cf',
                  }}
                >
                  {editMsg.text}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => setEditingTrack(null)}
                  style={{
                    padding: '9px 14px',
                    borderRadius: '9px',
                    border: '1px solid rgba(124, 168, 255, 0.24)',
                    background: 'transparent',
                    color: 'var(--text-muted)',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                  }}
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '9px',
                    border: '1px solid rgba(145, 190, 255, 0.52)',
                    background: 'rgba(30, 74, 214, 0.45)',
                    color: '#ffffff',
                    fontSize: '12.5px',
                    fontWeight: 500,
                    cursor: 'pointer',
                  }}
                >
                  {savingEdit ? '저장 중...' : '변경사항 저장'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
