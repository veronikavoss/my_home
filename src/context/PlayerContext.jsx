import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DEFAULT_PLAYLIST } from '../data/playlistData';
import { parseMediaUrl } from '../utils/youtube';

const STORAGE_KEY = 'slow_club_playlist_v1';
const ADMIN_SESSION_KEY = 'slow_club_admin_pw';

const PlayerContext = createContext(null);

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

function loadSavedPassword() {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) || '';
  } catch {
    return '';
  }
}

export function PlayerProvider({ children }) {
  const [tracks, setTracks] = useState(loadLocalTracks);
  const [currentTrackId, setCurrentTrackId] = useState(() => loadLocalTracks()[0]?.id || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isVideoExpanded, setIsVideoExpanded] = useState(false);

  const [storageMode, setStorageMode] = useState('loading'); // 'loading' | 'd1' | 'local'
  const [adminPassword, setAdminPassword] = useState(loadSavedPassword);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [syncError, setSyncError] = useState(null);

  // Sync local fallback list whenever in local mode
  useEffect(() => {
    if (storageMode !== 'local') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tracks));
    } catch {
      // ignore storage quota errors
    }
  }, [tracks, storageMode]);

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

        setTracks(data.tracks);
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

  const currentTrack = tracks.find((t) => t.id === currentTrackId) || tracks[0] || null;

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
    const playable = tracks.filter((t) => t.type !== 'external');
    if (playable.length === 0) return;
    const idx = playable.findIndex((t) => t.id === currentTrack?.id);
    const next = playable[(idx + 1 + playable.length) % playable.length];
    setCurrentTrackId(next.id);
    setIsPlaying(true);
  }, [tracks, currentTrack]);

  const playPrev = useCallback(() => {
    const playable = tracks.filter((t) => t.type !== 'external');
    if (playable.length === 0) return;
    const idx = playable.findIndex((t) => t.id === currentTrack?.id);
    const prev = playable[(idx - 1 + playable.length) % playable.length];
    setCurrentTrackId(prev.id);
    setIsPlaying(true);
  }, [tracks, currentTrack]);

  const addTrack = useCallback(
    async ({ url, title, artist, note }) => {
      const media = parseMediaUrl(url);
      if (!media) {
        return { ok: false, error: '올바른 유튜브 또는 웹 URL을 입력해 주세요.' };
      }

      if (storageMode === 'd1') {
        try {
          const res = await fetch('/api/playlist', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Admin-Password': adminPassword,
            },
            body: JSON.stringify({ url, title, artist, note }),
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
        title: cleanTitle,
        artist: cleanArtist,
        note: cleanNote,
        url: media.url,
        type: media.type,
        videoId: media.videoId,
        playlistId: media.playlistId,
        embedUrl: media.embedUrl,
        thumbnail: media.thumbnail,
      };

      setTracks((prev) => [newTrack, ...prev]);
      setCurrentTrackId(newTrack.id);
      return { ok: true, track: newTrack };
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
      const idx = tracks.findIndex((t) => t.id === id);
      if (idx < 0) return { ok: false };
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= tracks.length) return { ok: false };

      const nextOrder = [...tracks];
      const [item] = nextOrder.splice(idx, 1);
      nextOrder.splice(targetIdx, 0, item);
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
    [tracks, storageMode, adminPassword, lockAdmin]
  );

  const exportTracksJson = useCallback(() => {
    return JSON.stringify(tracks, null, 2);
  }, [tracks]);

  const importTracksJson = useCallback(
    async (jsonText) => {
      let parsed;
      try {
        parsed = JSON.parse(jsonText);
      } catch {
        return { ok: false, error: 'JSON 문법이 올바르지 않습니다.' };
      }

      if (!Array.isArray(parsed) || parsed.length === 0) {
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
            body: JSON.stringify({ tracks: parsed }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.status === 401) {
            lockAdmin();
            return { ok: false, error: '관리자 인증이 필요합니다.' };
          }
          if (!res.ok || !Array.isArray(data.tracks)) {
            return { ok: false, error: data.error || '가져오기에 실패했습니다.' };
          }
          setTracks(data.tracks);
          setCurrentTrackId(data.tracks[0]?.id || null);
          setIsPlaying(false);
          return { ok: true, count: data.count || data.tracks.length };
        } catch {
          return { ok: false, error: '네트워크 오류로 가져오기에 실패했습니다.' };
        }
      }

      const normalized = [];
      for (const item of parsed) {
        if (!item || typeof item !== 'object' || !item.url) continue;
        const media = parseMediaUrl(item.url);
        if (!media) continue;
        normalized.push({
          id: item.id || `track-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: (item.title || '').trim() || 'Untitled Track',
          artist: (item.artist || '').trim() || 'Unknown Artist',
          note: (item.note || '').trim(),
          url: media.url,
          type: media.type,
          videoId: media.videoId,
          playlistId: media.playlistId,
          embedUrl: media.embedUrl,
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
      const res = await importTracksJson(JSON.stringify(DEFAULT_PLAYLIST));
      return res;
    }

    setTracks(DEFAULT_PLAYLIST);
    setCurrentTrackId(DEFAULT_PLAYLIST[0]?.id || null);
    setIsPlaying(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    return { ok: true, count: DEFAULT_PLAYLIST.length };
  }, [storageMode, importTracksJson]);

  return (
    <PlayerContext.Provider
      value={{
        tracks,
        currentTrack,
        isPlaying,
        isVideoExpanded,
        storageMode,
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
        addTrack,
        removeTrack,
        moveTrack,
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
