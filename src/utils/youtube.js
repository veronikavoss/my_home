/**
 * Parse YouTube (watch, youtu.be, shorts, embed, music, playlist) or generic external URLs.
 * Returns normalized metadata object or null if URL is invalid.
 */
export function parseMediaUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  let parsed;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const isYouTube =
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com';

  if (isYouTube) {
    let videoId = null;
    const playlistId = parsed.searchParams.get('list') || null;

    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0];
      if (seg) videoId = seg;
    } else {
      const vParam = parsed.searchParams.get('v');
      if (vParam) {
        videoId = vParam;
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live')) {
          videoId = parts[1];
        }
      }
    }

    if (videoId) {
      videoId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
      if (!videoId) videoId = null;
    }

    if (videoId) {
      const listQuery = playlistId ? `&list=${encodeURIComponent(playlistId)}` : '';
      return {
        type: 'youtube',
        videoId,
        playlistId,
        url: `https://www.youtube.com/watch?v=${videoId}${listQuery}`,
        embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0${listQuery}`,
        thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    }

    if (playlistId) {
      const cleanList = playlistId.replace(/[^a-zA-Z0-9_-]/g, '');
      if (cleanList) {
        return {
          type: 'youtube-playlist',
          videoId: null,
          playlistId: cleanList,
          url: `https://www.youtube.com/playlist?list=${cleanList}`,
          embedUrl: `https://www.youtube.com/embed/videoseries?list=${cleanList}&autoplay=1`,
          thumbnail: null,
        };
      }
    }
  }

  return {
    type: 'external',
    videoId: null,
    playlistId: null,
    url: parsed.toString(),
    embedUrl: null,
    thumbnail: null,
  };
}

/**
 * Fetch track title & channel name via Worker proxy first, then fall back to public oEmbed.
 */
export async function fetchYouTubeMeta(rawUrl) {
  const media = parseMediaUrl(rawUrl);
  if (!media || media.type === 'external') return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const proxyRes = await fetch(
      `/api/youtube/oembed?url=${encodeURIComponent(media.url)}`,
      { signal: controller.signal }
    );
    if (proxyRes.ok) {
      const data = await proxyRes.json();
      if (data && (data.title || data.artist)) {
        return {
          title: typeof data.title === 'string' ? data.title.trim() : '',
          artist: typeof data.artist === 'string' ? data.artist.trim() : '',
          thumbnail: data.thumbnail || media.thumbnail,
        };
      }
    }
  } catch {
    // fall through to direct oEmbed
  } finally {
    clearTimeout(timer);
  }

  const directController = new AbortController();
  const directTimer = setTimeout(() => directController.abort(), 4500);
  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(media.url)}&format=json`;
    const res = await fetch(endpoint, { signal: directController.signal });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: typeof data.title === 'string' ? data.title.trim() : '',
      artist: typeof data.author_name === 'string' ? data.author_name.trim() : '',
      thumbnail: typeof data.thumbnail_url === 'string' ? data.thumbnail_url : media.thumbnail,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(directTimer);
  }
}
