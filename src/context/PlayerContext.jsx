import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { DEFAULT_PLAYLIST, DEFAULT_PLAYLISTS } from '../data/playlistData';
import { parseMediaUrl } from '../utils/youtube';

const STORAGE_KEY = 'slow_club_playlist_v1';
const PLAYLISTS_STORAGE_KEY = 'slow_club_playlists_v1';
const MEDIA_MODE_KEY = 'slow_club_media_mode_v1';
const ADMIN_SESSION_KEY = 'slow_club_admin_pw';

const PlayerContext = createContext(null);

function loadLocalPlaylists() {
  try {
    const raw = localStorage.getItem(PLAYLISTS_STORAGE_KEY);
    if (!raw) return DEFAULT_PLAYLISTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  return DEFAULT_PLAYLISTS;
}

function loadLocalTracks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PLAYLIST;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  return DEFAULT_PLAYLIST;
}

function loadSavedMediaMode() {
  try {
    const val = localStorage.getItem(MEDIA_MODE_KEY);
    return val === 'song' ? 'song' : 'video';
  } catch {
    return 'video';
  }
}

function loadSavedPassword() {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) || '';
  } catch {
    return '';
  }
}

function parseOptionalMediaLocal(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: true, url: null, embedUrl: null };
  }
  const media = parseMediaUrl(rawUrl);
  if (!media || (media.type !== 'youtube' && media.type !== 'youtube-playlist')) {
    return { ok: false, error: '노래/동영상 별도 링크는 유효한 유튜브 URL만 입력할 수 있습니다.' };
  }
  return { ok: true, url: media.url, embedUrl: media.embedUrl };
}

export function PlayerProvider({ children }) {
  const [playlists, setPlaylists] = useState(loadLocalPlaylists);
  const [tracks, setTracks] = useState(loadLocalTracks);
  const [activePlaylistId, setActivePlaylistId] = useState('all');
  const [currentTrackId, setCurrentTrackId] = useState(() => loadLocalTracks()[0]?.id || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isVideoExpanded, setIsVideoExpanded] = useState(false);
  const [mediaMode, setMediaMode] = useState(loadSavedMediaMode); // 'video' | 'song'
  const [stageSlotEl, setStageSlotEl] = useState(null);

  const registerStageSlot = useCallback((el) => {
    setStageSlotEl(el);
  }, []);

  const [storageMode, setStorageMode] = useState('loading'); // 'loading' | 'd1' | 'local'
  const [youtubeApiConfigured, setYoutubeApiConfigured] = useState(false);
  const [adminPassword, setAdminPassword] = useState(loadSavedPassword);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [syncError, setSyncError] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(MEDIA_MODE_KEY, mediaMode);
    } catch {
      // ignore
    }
  }, [mediaMode]);

  // Sync local fallback list whenever in local mode
  useEffect(() => {
    if (storageMode !== 'local') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks));
      localStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists));
    } catch {
      // ignore storage quota errors
    }
  }, [tracks, playlists, storageMode]);

  // Initial load from Cloudflare Worker + D1 API (falls back to localStorage if static-only)
  useEffect(() => {
    let cancelled = false;

    async function initFromServer() {
      try {
        const res = await fetch('/api/playlist', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!data || !Array.isArray(data.tracks)) {
          throw new Error('Invalid playlist payload');
        }
        if (cancelled) return;

        if (Array.isArray(data.playlists)) {
          setPlaylists(data.playlists);
        }
        setTracks(data.tracks);
        setYoutubeApiConfigured(Boolean(data.youtubeApiConfigured));
        setCurrentTrackId((prev) =>
          data.tracks.some((t) => t.id === prev) ? prev : data.tracks[0]?.id || null
        );
        setStorageMode('d1');
        setSyncError(null);

        const savedPw = loadSavedPassword();
        if (savedPw) {
          const authRes = await fetch('/api/auth/verify', {
            method: 'POST',
            headers: { 'X-Admin-Password': savedPw },
          });
          if (!cancelled && authRes.ok) {
            setIsAdminUnlocked(true);
            setAdminPassword(savedPw);
          } else if (!cancelled) {
            try {
              sessionStorage.removeItem(ADMIN_SESSION_KEY);
            } catch {
              // ignore
            }
            setAdminPassword('');
            setIsAdminUnlocked(false);
          }
        }
      } catch {
        if (cancelled) return;
        const local = loadLocalTracks();
        setPlaylists(loadLocalPlaylists());
        setTracks(local);
        setCurrentTrackId((prev) =>
          local.some((t) => t.id === prev) ? prev : local[0]?.id || null
        );
        setStorageMode('local');
      }
    }

    initFromServer();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredTracks = useMemo(() => {
    if (activePlaylistId === 'all') return tracks;
    return tracks.filter((t) => t.collectionId === activePlaylistId);
  }, [tracks, activePlaylistId]);

  const currentTrack = tracks.find((t) => t.id === currentTrackId) || filteredTracks[0] || tracks[0] || null;

  const lockAdmin = useCallback(() => {
    setAdminPassword('');
    setIsAdminUnlocked(false);
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // ignore
    }
  }, []);

  const unlockAdmin = useCallback(async (password) => {
    const clean = (password || '').trim();
    if (!clean) {
      return { ok: false, error: '관리자 비밀번호를 입력해 주세요.' };
    }
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        headers: { 'X-Admin-Password': clean },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || '비밀번호가 일치하지 않습니다.' };
      }
      setAdminPassword(clean);
      setIsAdminUnlocked(true);
      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, clean);
      } catch {
        // ignore
      }
      return { ok: true };
    } catch {
      return { ok: false, error: '서버 인증 요청 중 연결 오류가 발생했습니다.' };
    }
  }, []);

  const playTrack = useCallback(
    (id) => {
      const target = tracks.find((t) => t.id === id);
      if (!target) return;
      if (target.type === 'external') {
        window.open(target.url, '_blank', 'noopener,noreferrer');
        setCurrentTrackId(target.id);
        setIsPlaying(false);
        return;
      }
      setCurrentTrackId(target.id);
      setIsPlaying(true);
    },
    [tracks]
  );

  const togglePlay = useCallback(() => {
    if (!currentTrack) return;
    if (currentTrack.type === 'external') {
      window.open(currentTrack.url, '_blank', 'noopener,noreferrer');
      return;
    }
    setCurrentTrackId(currentTrack.id);
    setIsPlaying((prev) => !prev);
  }, [currentTrack]);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const playNext = useCallback(() => {
    const activePlayable = filteredTracks.filter((t) => t.type !== 'external');
    const playable = activePlayable.length > 0 ? activePlayable : tracks.filter((t) => t.type !== 'external');
    if (playable.length === 0) return;
    const idx = playable.findIndex((t) => t.id === currentTrack?.id);
    const next = idx >= 0 ? playable[(idx + 1) % playable.length] : playable[0];
    setCurrentTrackId(next.id);
    setIsPlaying(true);
  }, [filteredTracks, tracks, currentTrack]);

  const playPrev = useCallback(() => {
    const activePlayable = filteredTracks.filter((t) => t.type !== 'external');
    const playable = activePlayable.length > 0 ? activePlayable : tracks.filter((t) => t.type !== 'external');
    if (playable.length === 0) return;
    const idx = playable.findIndex((t) => t.id === currentTrack?.id);
    const prev = idx >= 0 ? playable[(idx - 1 + playable.length) % playable.length] : playable[playable.length - 1];
    setCurrentTrackId(prev.id);
    setIsPlaying(true);
  }, [filteredTracks, tracks, currentTrack]);

  /* ─── Playlist Tabs CRUD ─── */
  const createPlaylist = useCallback(
    async (name) => {
      const cleanName = (name || '').trim();
      if (!cleanName || cleanName.length > 40) {
        return { ok: false, error: '플레이리스트 이름은 1~40자로 입력해 주세요.' };
      }

      if (storageMode === 'd1') {
        try {
          const res = await fetch('/api/playlists', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Password': adminPassword,
            },
            body: JSON.stringify({ name: cleanName }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockAdmin();
            return { ok: false, error: '관리자 인증이 만료되었거나 비밀번호가 다릅니다.' };
          }
          if (!res.ok || !data.playlist) {
            return { ok: false, error: data.error || '플레이리스트 생성에 실패했습니다.' };
          }
          if (Array.isArray(data.playlists)) setPlaylists(data.playlists);
          setActivePlaylistId(data.playlist.id);
          return { ok: true, playlist: data.playlist };
        } catch {
          return { ok: false, error: '네트워크 오류로 플레이리스트를 생성하지 못했습니다.' };
        }
      }

      const newPl = {
        id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        position: playlists.length,
      };
      setPlaylists((prev) => [...prev, newPl]);
      setActivePlaylistId(newPl.id);
      return { ok: true, playlist: newPl };
    },
    [storageMode, adminPassword, playlists.length, lockAdmin]
  );

  const renamePlaylist = useCallback(
    async (id, name) => {
      const cleanName = (name || '').trim();
      if (!cleanName || cleanName.length > 40) {
        return { ok: false, error: '플레이리스트 이름은 1~40자로 입력해 주세요.' };
      }

      if (storageMode === 'd1') {
        try {
          const res = await fetch(`/api/playlists/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Password': adminPassword,
            },
            body: JSON.stringify({ name: cleanName }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockAdmin();
            return { ok: false, error: '관리자 인증이 필요합니다.' };
          }
          if (!res.ok) {
            return { ok: false, error: data.error || '플레이리스트 이름 변경에 실패했습니다.' };
          }
          if (Array.isArray(data.playlists)) setPlaylists(data.playlists);
          return { ok: true, playlist: data.playlist };
        } catch {
          return { ok: false, error: '네트워크 오류로 이름을 변경하지 못했습니다.' };
        }
      }

      setPlaylists((prev) => prev.map((pl) => (pl.id === id ? { ...pl, name: cleanName } : pl)));
      return { ok: true };
    },
    [storageMode, adminPassword, lockAdmin]
  );

  const deletePlaylist = useCallback(
    async (id) => {
      if (storageMode === 'd1') {
        try {
          const res = await fetch(`/api/playlists/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { 'X-Admin-Password': adminPassword },
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockAdmin();
            return { ok: false, error: '관리자 인증이 필요합니다.' };
          }
          if (!res.ok) {
            return { ok: false, error: data.error || '플레이리스트 삭제에 실패했습니다.' };
          }
          if (Array.isArray(data.playlists)) setPlaylists(data.playlists);
          if (Array.isArray(data.tracks)) setTracks(data.tracks);
          if (activePlaylistId === id) setActivePlaylistId('all');
          return { ok: true };
        } catch {
          return { ok: false, error: '네트워크 오류로 플레이리스트를 삭제하지 못했습니다.' };
        }
      }

      setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
      setTracks((prev) => prev.map((t) => (t.collectionId === id ? { ...t, collectionId: null } : t)));
      if (activePlaylistId === id) setActivePlaylistId('all');
      return { ok: true };
    },
    [storageMode, adminPassword, activePlaylistId, lockAdmin]
  );

  /* ─── Track CRUD ─── */
  const addTrack = useCallback(
    async ({ url, title, artist, note, collectionId, audioUrl, videoUrl }) => {
      const media = parseMediaUrl(url);
      if (!media) {
        return { ok: false, error: '올바른 유튜브 또는 웹 URL을 입력해 주세요.' };
      }

      const audioParsed = parseOptionalMediaLocal(audioUrl);
      if (!audioParsed.ok) return { ok: false, error: audioParsed.error };
      const videoParsed = parseOptionalMediaLocal(videoUrl);
      if (!videoParsed.ok) return { ok: false, error: videoParsed.error };

      const targetCollectionId =
        collectionId && collectionId !== 'all' ? collectionId : null;

      if (storageMode === 'd1') {
        try {
          const res = await fetch('/api/playlist', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Password': adminPassword,
            },
            body: JSON.stringify({
              url,
              title,
              artist,
              note,
              collectionId: targetCollectionId,
              audioUrl,
              videoUrl,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockAdmin();
            return { ok: false, error: '관리자 인증이 만료되었거나 비밀번호가 다릅니다.' };
          }
          if (!res.ok || !data.track) {
            return { ok: false, error: data.error || '트랙 추가에 실패했습니다.' };
          }
          setTracks((prev) => [data.track, ...prev]);
          setCurrentTrackId(data.track.id);
          return { ok: true, track: data.track };
        } catch {
          return { ok: false, error: '네트워크 오류로 D1에 저장하지 못했습니다.' };
        }
      }

      const cleanTitle =
        (title || '').trim() ||
        (media.type === 'youtube-playlist' ? 'YouTube Playlist' : 'Untitled Track');
      const cleanArtist =
        (artist || '').trim() ||
        (media.type === 'external' ? 'External Link' : 'Slow Club Selection');
      const cleanNote = (note || '').trim();

      const newTrack = {
        id: `track-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        collectionId: targetCollectionId,
        title: cleanTitle,
        artist: cleanArtist,
        note: cleanNote,
        url: media.url,
        type: media.type,
        videoId: media.videoId,
        playlistId: media.playlistId,
        embedUrl: media.embedUrl,
        audioUrl: audioParsed.url,
        audioEmbedUrl: audioParsed.embedUrl,
        videoUrl: videoParsed.url,
        videoEmbedUrl: videoParsed.embedUrl,
        thumbnail: media.thumbnail,
      };

      setTracks((prev) => [newTrack, ...prev]);
      setCurrentTrackId(newTrack.id);
      return { ok: true, track: newTrack };
    },
    [storageMode, adminPassword, lockAdmin]
  );

  const updateTrack = useCallback(
    async (id, fields) => {
      if (storageMode === 'd1') {
        try {
          const res = await fetch(`/api/playlist/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Password': adminPassword,
            },
            body: JSON.stringify(fields),
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockAdmin();
            return { ok: false, error: '관리자 인증이 만료되었거나 비밀번호가 다릅니다.' };
          }
          if (!res.ok || !data.track) {
            return { ok: false, error: data.error || '트랙 수정에 실패했습니다.' };
          }
          setTracks((prev) => prev.map((t) => (t.id === id ? data.track : t)));
          return { ok: true, track: data.track };
        } catch {
          return { ok: false, error: '네트워크 오류로 트랙을 수정하지 못했습니다.' };
        }
      }

      let validationError = null;
      let updatedTrack = null;
      setTracks((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          const next = { ...t };
          if ('collectionId' in fields) {
            next.collectionId = fields.collectionId && fields.collectionId !== 'all' ? fields.collectionId : null;
          }
          if ('title' in fields && fields.title?.trim()) next.title = fields.title.trim();
          if ('artist' in fields && fields.artist?.trim()) next.artist = fields.artist.trim();
          if ('note' in fields && typeof fields.note === 'string') next.note = fields.note.trim();
          if ('url' in fields && fields.url?.trim()) {
            const media = parseMediaUrl(fields.url);
            if (!media) {
              validationError = '올바른 유튜브 또는 웹 URL을 입력해 주세요.';
              return t;
            }
            next.url = media.url;
            next.type = media.type;
            next.videoId = media.videoId;
            next.playlistId = media.playlistId;
            next.embedUrl = media.embedUrl;
            if (!next.thumbnail || next.thumbnail.includes('i.ytimg.com')) {
              next.thumbnail = media.thumbnail;
            }
          }
          if ('audioUrl' in fields) {
            const audioParsed = parseOptionalMediaLocal(fields.audioUrl);
            if (!audioParsed.ok) {
              validationError = audioParsed.error;
              return t;
            }
            next.audioUrl = audioParsed.url;
            next.audioEmbedUrl = audioParsed.embedUrl;
          }
          if ('videoUrl' in fields) {
            const videoParsed = parseOptionalMediaLocal(fields.videoUrl);
            if (!videoParsed.ok) {
              validationError = videoParsed.error;
              return t;
            }
            next.videoUrl = videoParsed.url;
            next.videoEmbedUrl = videoParsed.embedUrl;
          }
          updatedTrack = next;
          return next;
        })
      );

      if (validationError) return { ok: false, error: validationError };
      return { ok: true, track: updatedTrack };
    },
    [storageMode, adminPassword, lockAdmin]
  );

  const removeTrack = useCallback(
    async (id) => {
      if (storageMode === 'd1') {
        try {
          const res = await fetch(`/api/playlist/${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { 'X-Admin-Password': adminPassword },
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockAdmin();
            return { ok: false, error: '관리자 인증이 필요합니다.' };
          }
          if (!res.ok) {
            return { ok: false, error: data.error || '삭제에 실패했습니다.' };
          }
        } catch {
          return { ok: false, error: '네트워크 오류로 삭제하지 못했습니다.' };
        }
      }

      setTracks((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (currentTrackId === id) {
          setIsPlaying(false);
          setCurrentTrackId(next[0]?.id || null);
        }
        return next;
      });
      return { ok: true };
    },
    [storageMode, adminPassword, currentTrackId, lockAdmin]
  );

  const moveTrack = useCallback(
    async (id, direction) => {
      const visible = activePlaylistId === 'all'
        ? tracks
        : tracks.filter((t) => t.collectionId === activePlaylistId);
      const visIdx = visible.findIndex((t) => t.id === id);
      if (visIdx < 0) return { ok: false };
      const targetVisIdx = visIdx + direction;
      if (targetVisIdx < 0 || targetVisIdx >= visible.length) return { ok: false };

      const neighborId = visible[targetVisIdx].id;
      const idxA = tracks.findIndex((t) => t.id === id);
      const idxB = tracks.findIndex((t) => t.id === neighborId);
      if (idxA < 0 || idxB < 0) return { ok: false };

      const nextOrder = [...tracks];
      const temp = nextOrder[idxA];
      nextOrder[idxA] = nextOrder[idxB];
      nextOrder[idxB] = temp;
      setTracks(nextOrder);

      if (storageMode === 'd1') {
        try {
          const res = await fetch('/api/playlist/reorder', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Password': adminPassword,
            },
            body: JSON.stringify({ orderedIds: nextOrder.map((t) => t.id) }),
          });
          if (res.status === 401) {
            setTracks(tracks);
            lockAdmin();
            return { ok: false, error: '관리자 인증이 필요합니다.' };
          }
          if (!res.ok) {
            setTracks(tracks);
            return { ok: false, error: '순서 저장에 실패했습니다.' };
          }
        } catch {
          setTracks(tracks);
          return { ok: false, error: '네트워크 오류로 순서 저장에 실패했습니다.' };
        }
      }
      return { ok: true };
    },
    [tracks, activePlaylistId, storageMode, adminPassword, lockAdmin]
  );

  /* ─── YouTube Playlist Batch Import & Song/MV Search ─── */
  const importYouTubePlaylist = useCallback(
    async ({ url, collectionId, createNewPlaylist, newPlaylistName }) => {
      if (storageMode !== 'd1') {
        return {
          ok: false,
          error: '유튜브 재생목록 가져오기는 Cloudflare Workers 서버 모드에서만 사용할 수 있습니다.',
        };
      }
      try {
        const res = await fetch('/api/youtube/import-playlist', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Password': adminPassword,
          },
          body: JSON.stringify({
            url,
            collectionId: collectionId && collectionId !== 'all' ? collectionId : null,
            createNewPlaylist: Boolean(createNewPlaylist),
            newPlaylistName,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          lockAdmin();
          return { ok: false, error: '관리자 인증이 필요합니다.' };
        }
        if (!res.ok) {
          return { ok: false, error: data.error || '유튜브 재생목록 가져오기에 실패했습니다.' };
        }
        if (Array.isArray(data.playlists)) setPlaylists(data.playlists);
        if (Array.isArray(data.tracks)) setTracks(data.tracks);
        if (data.targetCollectionId) {
          setActivePlaylistId(data.targetCollectionId);
        }
        return {
          ok: true,
          addedCount: data.addedCount ?? 0,
          skippedCount: data.skippedCount ?? 0,
          playlistTitle: data.playlistTitle || '',
          targetCollectionId: data.targetCollectionId || null,
        };
      } catch {
        return { ok: false, error: '네트워크 오류로 재생목록을 가져오지 못했습니다.' };
      }
    },
    [storageMode, adminPassword, lockAdmin]
  );

  const searchYouTubeAlt = useCallback(
    async (query, kind = 'audio') => {
      const cleanQ = (query || '').trim();
      if (!cleanQ) {
        return { ok: false, error: '먼저 곡 제목이나 아티스트를 입력해 주세요.', items: [] };
      }
      if (storageMode !== 'd1') {
        return { ok: false, error: '유튜브 검색은 서버 연동 모드에서만 지원됩니다.', items: [] };
      }
      try {
        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(cleanQ)}&kind=${encodeURIComponent(kind)}`,
          {
            headers: { 'X-Admin-Password': adminPassword },
          }
        );
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          lockAdmin();
          return { ok: false, error: '관리자 인증이 필요합니다.', items: [] };
        }
        if (!res.ok) {
          return { ok: false, error: data.error || '유튜브 검색에 실패했습니다.', items: [] };
        }
        return { ok: true, items: Array.isArray(data.items) ? data.items : [] };
      } catch {
        return { ok: false, error: '유튜브 검색 중 네트워크 오류가 발생했습니다.', items: [] };
      }
    },
    [storageMode, adminPassword, lockAdmin]
  );

  const exportTracksJson = useCallback(() => {
    return JSON.stringify({ playlists, tracks }, null, 2);
  }, [playlists, tracks]);

  const importTracksJson = useCallback(
    async (jsonText) => {
      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch {
        return { ok: false, error: 'JSON 문법이 올바르지 않습니다.' };
      }

      const incomingPlaylists = Array.isArray(parsed?.playlists) ? parsed.playlists : null;
      const incomingTracks = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.tracks)
          ? parsed.tracks
          : null;

      if (!Array.isArray(incomingTracks) || incomingTracks.length === 0) {
        return { ok: false, error: '트랙 배열 형식의 유효한 JSON이 필요합니다.' };
      }

      if (storageMode === 'd1') {
        try {
          const res = await fetch('/api/playlist/import', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Password': adminPassword,
            },
            body: JSON.stringify({ playlists: incomingPlaylists, tracks: incomingTracks }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockAdmin();
            return { ok: false, error: '관리자 인증이 필요합니다.' };
          }
          if (!res.ok || !Array.isArray(data.tracks)) {
            return { ok: false, error: data.error || '가져오기에 실패했습니다.' };
          }
          if (Array.isArray(data.playlists)) setPlaylists(data.playlists);
          setTracks(data.tracks);
          setCurrentTrackId(data.tracks[0]?.id || null);
          setIsPlaying(false);
          return { ok: true, count: data.count || data.tracks.length };
        } catch {
          return { ok: false, error: '네트워크 오류로 가져오기에 실패했습니다.' };
        }
      }

      if (incomingPlaylists) {
        setPlaylists(incomingPlaylists);
      }

      const normalized = [];
      for (const item of incomingTracks) {
        if (!item || typeof item !== 'object' || !item.url) continue;
        const media = parseMediaUrl(item.url);
        if (!media) continue;
        const audioParsed = parseOptionalMediaLocal(item.audioUrl);
        const videoParsed = parseOptionalMediaLocal(item.videoUrl);
        normalized.push({
          id: item.id || `track-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          collectionId: item.collectionId || null,
          title: (item.title || '').trim() || 'Untitled Track',
          artist: (item.artist || '').trim() || 'Unknown Artist',
          note: (item.note || '').trim(),
          url: media.url,
          type: media.type,
          videoId: media.videoId,
          playlistId: media.playlistId,
          embedUrl: media.embedUrl,
          audioUrl: audioParsed.ok ? audioParsed.url : null,
          audioEmbedUrl: audioParsed.ok ? audioParsed.embedUrl : null,
          videoUrl: videoParsed.ok ? videoParsed.url : null,
          videoEmbedUrl: videoParsed.ok ? videoParsed.embedUrl : null,
          thumbnail: item.thumbnail || media.thumbnail,
        });
      }
      if (normalized.length === 0) {
        return { ok: false, error: '유효한 URL이 포함된 트랙을 찾지 못했습니다.' };
      }
      setTracks(normalized);
      setCurrentTrackId(normalized[0].id);
      setIsPlaying(false);
      return { ok: true, count: normalized.length };
    },
    [storageMode, adminPassword, lockAdmin]
  );

  const resetTracks = useCallback(async () => {
    if (storageMode === 'd1') {
      const res = await importTracksJson(
        JSON.stringify({ playlists: DEFAULT_PLAYLISTS, tracks: DEFAULT_PLAYLIST })
      );
      if (res?.ok) setActivePlaylistId('all');
      return res;
    }

    setPlaylists(DEFAULT_PLAYLISTS);
    setTracks(DEFAULT_PLAYLIST);
    setActivePlaylistId('all');
    setCurrentTrackId(DEFAULT_PLAYLIST[0]?.id || null);
    setIsPlaying(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(PLAYLISTS_STORAGE_KEY);
    } catch {
      // ignore
    }
    return { ok: true, count: DEFAULT_PLAYLIST.length };
  }, [storageMode, importTracksJson]);

  return (
    <PlayerContext.Provider
      value={{
        playlists,
        tracks,
        filteredTracks,
        activePlaylistId,
        setActivePlaylistId,
        currentTrack,
        isPlaying,
        isVideoExpanded,
        mediaMode,
        setMediaMode,
        stageSlotEl,
        registerStageSlot,
        storageMode,
        youtubeApiConfigured,
        isAdminUnlocked,
        syncError,
        setIsVideoExpanded,
        unlockAdmin,
        lockAdmin,
        playTrack,
        togglePlay,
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
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer must be used within PlayerProvider');
  }
  return ctx;
}
