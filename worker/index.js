import { extractYouTubePlaylistId, parseMediaUrl } from '../src/utils/youtube.js';

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

function decodeHtmlEntities(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function mapPlaylistRow(row) {
  return {
    id: row.id,
    name: row.name,
    position: Number(row.position ?? 0),
  };
}

function mapTrackRow(row) {
  return {
    id: row.id,
    collectionId: row.collection_id || null,
    title: row.title,
    artist: row.artist,
    note: row.note || '',
    url: row.url,
    type: row.type || 'youtube',
    videoId: row.video_id || null,
    playlistId: row.playlist_id || null,
    embedUrl: row.embed_url || null,
    audioUrl: row.audio_url || null,
    audioEmbedUrl: row.audio_embed_url || null,
    videoUrl: row.video_url || null,
    videoEmbedUrl: row.video_embed_url || null,
    thumbnail: row.thumbnail || null,
  };
}

function parseOptionalYouTubeUrl(rawUrl) {
  if (rawUrl === null || rawUrl === undefined) {
    return { ok: true, url: null, embedUrl: null };
  }
  if (typeof rawUrl !== 'string') {
    return { ok: false, error: '유효한 문자열 링크를 입력해 주세요.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: true, url: null, embedUrl: null };
  }
  const media = parseMediaUrl(trimmed);
  if (!media || (media.type !== 'youtube' && media.type !== 'youtube-playlist')) {
    return { ok: false, error: '노래/동영상 별도 링크는 유효한 유튜브 URL만 입력할 수 있습니다.' };
  }
  return { ok: true, url: media.url, embedUrl: media.embedUrl };
}

async function resolveCollectionId(db, rawCollectionId) {
  if (!rawCollectionId || typeof rawCollectionId !== 'string') return null;
  const clean = rawCollectionId.trim();
  if (!clean || clean === 'all') return null;
  const exists = await db.prepare('SELECT id FROM playlists WHERE id = ?').bind(clean).first();
  return exists ? exists.id : null;
}

async function verifyAdminPassword(provided, expected) {
  if (!expected || typeof expected !== 'string') {
    return { configured: false, valid: false };
  }
  if (!provided || typeof provided !== 'string') {
    return { configured: true, valid: false };
  }
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const valid = crypto.subtle.timingSafeEqual(providedHash, expectedHash);
  return { configured: true, valid };
}

async function requireAdmin(request, env) {
  const provided = request.headers.get('X-Admin-Password') || '';
  const { configured, valid } = await verifyAdminPassword(provided, env.ADMIN_PASSWORD);
  if (!configured) {
    return json(
      { error: '서버에 ADMIN_PASSWORD 시크릿이 설정되지 않았습니다.' },
      503
    );
  }
  if (!valid) {
    return json({ error: '관리자 비밀번호가 올바르지 않습니다.' }, 401);
  }
  return null;
}

async function fetchAllPlaylists(db) {
  const { results } = await db
    .prepare(
      `SELECT id, name, position
       FROM playlists
       ORDER BY position ASC, created_at ASC`
    )
    .all();
  return (results || []).map(mapPlaylistRow);
}

async function fetchAllTracks(db) {
  const { results } = await db
    .prepare(
      `SELECT id, collection_id, title, artist, note, url, type, video_id, playlist_id,
              embed_url, audio_url, audio_embed_url, video_url, video_embed_url, thumbnail, position
       FROM playlist_tracks
       ORDER BY position ASC, created_at DESC`
    )
    .all();
  return (results || []).map(mapTrackRow);
}

async function readJsonBody(request, maxBytes = 65536) {
  const contentLength = Number(request.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    return { ok: false, error: '요청 데이터가 너무 큽니다.', status: 413 };
  }
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object') {
      return { ok: false, error: '올바른 JSON 본문이 아닙니다.', status: 400 };
    }
    return { ok: true, body };
  } catch {
    return { ok: false, error: 'JSON 파싱에 실패했습니다.', status: 400 };
  }
}

async function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    try {
      if (pathname === '/api/health' && request.method === 'GET') {
        return json({
          ok: true,
          dbReady: Boolean(env.DB),
          adminConfigured: Boolean(env.ADMIN_PASSWORD),
          youtubeApiConfigured: Boolean(env.YOUTUBE_API_KEY),
        });
      }

      if (pathname === '/api/auth/verify' && request.method === 'POST') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;
        return json({ ok: true });
      }

      if (pathname === '/api/youtube/oembed' && request.method === 'GET') {
        const rawTarget = url.searchParams.get('url') || '';
        const media = parseMediaUrl(rawTarget);
        if (!media || media.type === 'external') {
          return json({ error: '유효한 유튜브 링크가 아닙니다.' }, 400);
        }

        const oembedRes = await fetchWithTimeout(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(media.url)}&format=json`,
          4500
        );
        if (!oembedRes.ok) {
          return json({ error: '유튜브 메타데이터를 가져오지 못했습니다.' }, 502);
        }
        const meta = await oembedRes.json();
        return json({
          title: typeof meta.title === 'string' ? meta.title.trim() : '',
          artist: typeof meta.author_name === 'string' ? meta.author_name.trim() : '',
          thumbnail: typeof meta.thumbnail_url === 'string' ? meta.thumbnail_url : media.thumbnail,
        });
      }

      if (pathname === '/api/youtube/search' && request.method === 'GET') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        if (!env.YOUTUBE_API_KEY) {
          return json({ error: '서버에 YOUTUBE_API_KEY 시크릿이 설정되지 않았습니다.' }, 503);
        }

        const q = (url.searchParams.get('q') || '').trim();
        const kind = url.searchParams.get('kind') === 'video' ? 'video' : 'audio';
        if (!q) {
          return json({ error: '검색어(곡 제목/아티스트)를 입력해 주세요.' }, 400);
        }

        let searchQuery = q;
        if (kind === 'audio' && !/audio|음원|가사/i.test(searchQuery)) {
          searchQuery += ' official audio';
        } else if (kind === 'video' && !/\bmv\b|music\s*video|뮤직비디오/i.test(searchQuery)) {
          searchQuery += ' official music video';
        }

        const apiUrl =
          `https://www.googleapis.com/youtube/v3/search` +
          `?part=snippet&type=video&videoEmbeddable=true&maxResults=5` +
          `&q=${encodeURIComponent(searchQuery)}&key=${encodeURIComponent(env.YOUTUBE_API_KEY)}`;

        const ytRes = await fetchWithTimeout(apiUrl, 8000);
        const ytData = await ytRes.json().catch(() => ({}));
        if (!ytRes.ok) {
          const reason = ytData?.error?.message || `HTTP ${ytRes.status}`;
          return json({ error: `유튜브 검색 오류: ${reason}` }, ytRes.status >= 500 ? 502 : ytRes.status);
        }

        const items = (ytData.items || [])
          .filter((it) => it?.id?.videoId)
          .map((it) => {
            const videoId = it.id.videoId;
            return {
              videoId,
              title: decodeHtmlEntities(it.snippet?.title || ''),
              channelTitle: decodeHtmlEntities((it.snippet?.channelTitle || '').replace(/\s*-\s*Topic$/i, '')),
              url: `https://www.youtube.com/watch?v=${videoId}`,
              thumbnail:
                it.snippet?.thumbnails?.medium?.url ||
                it.snippet?.thumbnails?.default?.url ||
                `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            };
          });

        return json({ items });
      }

      if (!env.DB) {
        return json({ error: 'D1 데이터베이스 바인딩(DB)이 연결되지 않았습니다.' }, 500);
      }

      /* ─── Multi-Playlist Tabs CRUD ─── */
      if (pathname === '/api/playlists' && request.method === 'POST') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const parsedBody = await readJsonBody(request);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);

        const cleanName = typeof parsedBody.body.name === 'string' ? parsedBody.body.name.trim() : '';
        if (!cleanName || cleanName.length > 40) {
          return json({ error: '플레이리스트 이름은 1~40자로 입력해 주세요.' }, 400);
        }

        const maxRow = await env.DB.prepare(
          'SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlists'
        ).first();
        const nextPos = Number(maxRow?.max_pos ?? -1) + 1;
        const id = `pl-${crypto.randomUUID().slice(0, 8)}`;

        await env.DB.prepare(
          'INSERT INTO playlists (id, name, position) VALUES (?, ?, ?)'
        )
          .bind(id, cleanName, nextPos)
          .run();

        const playlists = await fetchAllPlaylists(env.DB);
        return json({ playlist: { id, name: cleanName, position: nextPos }, playlists }, 201);
      }

      if (pathname.startsWith('/api/playlists/') && request.method === 'PATCH') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const id = decodeURIComponent(pathname.slice('/api/playlists/'.length));
        if (!id || id.includes('/')) {
          return json({ error: '잘못된 플레이리스트 ID입니다.' }, 400);
        }

        const parsedBody = await readJsonBody(request);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);

        const cleanName = typeof parsedBody.body.name === 'string' ? parsedBody.body.name.trim() : '';
        if (!cleanName || cleanName.length > 40) {
          return json({ error: '플레이리스트 이름은 1~40자로 입력해 주세요.' }, 400);
        }

        const existing = await env.DB.prepare('SELECT id, position FROM playlists WHERE id = ?').bind(id).first();
        if (!existing) {
          return json({ error: '플레이리스트를 찾을 수 없습니다.' }, 404);
        }

        await env.DB.prepare('UPDATE playlists SET name = ? WHERE id = ?').bind(cleanName, id).run();
        const playlists = await fetchAllPlaylists(env.DB);
        return json({
          playlist: { id, name: cleanName, position: Number(existing.position ?? 0) },
          playlists,
        });
      }

      if (pathname.startsWith('/api/playlists/') && request.method === 'DELETE') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const id = decodeURIComponent(pathname.slice('/api/playlists/'.length));
        if (!id || id.includes('/')) {
          return json({ error: '잘못된 플레이리스트 ID입니다.' }, 400);
        }

        await env.DB.batch([
          env.DB.prepare('UPDATE playlist_tracks SET collection_id = NULL WHERE collection_id = ?').bind(id),
          env.DB.prepare('DELETE FROM playlists WHERE id = ?').bind(id),
        ]);

        const [playlists, tracks] = await Promise.all([
          fetchAllPlaylists(env.DB),
          fetchAllTracks(env.DB),
        ]);
        return json({ ok: true, id, playlists, tracks });
      }

      /* ─── YouTube / YouTube Music Playlist Batch Import ─── */
      if (pathname === '/api/youtube/import-playlist' && request.method === 'POST') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        if (!env.YOUTUBE_API_KEY) {
          return json({ error: '서버에 YOUTUBE_API_KEY 시크릿이 설정되지 않았습니다.' }, 503);
        }

        const parsedBody = await readJsonBody(request);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);

        const { url: rawUrl, collectionId, createNewPlaylist, newPlaylistName, limit } = parsedBody.body;
        const listId = extractYouTubePlaylistId(rawUrl);
        if (!listId) {
          return json({ error: '유효한 유튜브 또는 유튜브 뮤직 재생목록 링크(list=...)를 입력해 주세요.' }, 400);
        }

        const metaUrl =
          `https://www.googleapis.com/youtube/v3/playlists` +
          `?part=snippet&id=${encodeURIComponent(listId)}&key=${encodeURIComponent(env.YOUTUBE_API_KEY)}`;
        const metaRes = await fetchWithTimeout(metaUrl, 8000);
        const metaData = await metaRes.json().catch(() => ({}));
        if (!metaRes.ok) {
          const reason = metaData?.error?.message || `HTTP ${metaRes.status}`;
          return json({ error: `유튜브 API 오류: ${reason}` }, metaRes.status >= 500 ? 502 : metaRes.status);
        }

        const playlistMeta = metaData.items?.[0];
        if (!playlistMeta) {
          return json(
            {
              error:
                '재생목록을 찾을 수 없습니다. 비공개(Private) 또는 좋아요 표시한 재생목록은 유튜브에서 "일부공개" 또는 "공개"로 변경한 뒤 가져와 주세요.',
            },
            404
          );
        }

        const playlistMetaTitle = (playlistMeta.snippet?.title || 'YouTube Playlist').trim();
        const maxItems = Math.min(Math.max(Number(limit) || 100, 1), 200);
        const collected = [];
        let pageToken = '';

        while (collected.length < maxItems) {
          const pageSize = Math.min(50, maxItems - collected.length);
          const itemsUrl =
            `https://www.googleapis.com/youtube/v3/playlistItems` +
            `?part=snippet,contentDetails&playlistId=${encodeURIComponent(listId)}` +
            `&maxResults=${pageSize}` +
            (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '') +
            `&key=${encodeURIComponent(env.YOUTUBE_API_KEY)}`;

          const itemsRes = await fetchWithTimeout(itemsUrl, 8000);
          const itemsData = await itemsRes.json().catch(() => ({}));
          if (!itemsRes.ok) {
            const reason = itemsData?.error?.message || `HTTP ${itemsRes.status}`;
            return json({ error: `재생목록 곡 조회 실패: ${reason}` }, itemsRes.status >= 500 ? 502 : itemsRes.status);
          }

          for (const item of itemsData.items || []) {
            const snippet = item.snippet || {};
            const videoId =
              item.contentDetails?.videoId ||
              snippet.resourceId?.videoId ||
              null;
            const title = (snippet.title || '').trim();
            if (!videoId || title === 'Deleted video' || title === 'Private video') {
              continue;
            }
            const cleanArtist = (
              snippet.videoOwnerChannelTitle ||
              snippet.channelTitle ||
              'YouTube Music'
            )
              .replace(/\s*-\s*Topic$/i, '')
              .trim();

            const thumbnail =
              snippet.thumbnails?.high?.url ||
              snippet.thumbnails?.medium?.url ||
              snippet.thumbnails?.default?.url ||
              `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

            collected.push({
              videoId,
              title: title || 'Untitled Track',
              artist: cleanArtist || 'YouTube Music',
              thumbnail,
              url: `https://www.youtube.com/watch?v=${videoId}`,
              embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`,
            });
          }

          pageToken = itemsData.nextPageToken || '';
          if (!pageToken) break;
        }

        if (collected.length === 0) {
          return json({ error: '가져올 수 있는 재생 가능한 곡이 없습니다.' }, 400);
        }

        let targetCollectionId = null;
        if (createNewPlaylist) {
          const tabName = (
            (typeof newPlaylistName === 'string' ? newPlaylistName.trim() : '') ||
            playlistMetaTitle ||
            'YouTube Playlist'
          ).slice(0, 40);
          const maxPlRow = await env.DB.prepare(
            'SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlists'
          ).first();
          const nextPlPos = Number(maxPlRow?.max_pos ?? -1) + 1;
          targetCollectionId = `pl-${crypto.randomUUID().slice(0, 8)}`;
          await env.DB.prepare('INSERT INTO playlists (id, name, position) VALUES (?, ?, ?)')
            .bind(targetCollectionId, tabName, nextPlPos)
            .run();
        } else {
          targetCollectionId = await resolveCollectionId(env.DB, collectionId);
        }

        const { results: existingRows } = await env.DB.prepare(
          'SELECT video_id FROM playlist_tracks WHERE collection_id IS ?'
        )
          .bind(targetCollectionId)
          .all();
        const existingIds = new Set((existingRows || []).map((r) => r.video_id).filter(Boolean));

        const toInsert = collected.filter((c) => !existingIds.has(c.videoId));
        const skippedCount = collected.length - toInsert.length;

        if (toInsert.length > 0) {
          const maxTrackRow = await env.DB.prepare(
            'SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlist_tracks'
          ).first();
          let nextPos = Number(maxTrackRow?.max_pos ?? -1) + 1;

          const stmts = toInsert.map((item) => {
            const id = `track-${crypto.randomUUID()}`;
            const pos = nextPos++;
            return env.DB.prepare(
              `INSERT INTO playlist_tracks (
                id, collection_id, title, artist, note, url, type, video_id, playlist_id,
                embed_url, audio_url, audio_embed_url, video_url, video_embed_url, thumbnail, position
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              id,
              targetCollectionId,
              item.title,
              item.artist,
              '',
              item.url,
              'youtube',
              item.videoId,
              listId,
              item.embedUrl,
              null,
              null,
              null,
              null,
              item.thumbnail,
              pos
            );
          });

          for (let i = 0; i < stmts.length; i += 45) {
            await env.DB.batch(stmts.slice(i, i + 45));
          }
        }

        const [playlists, tracks] = await Promise.all([
          fetchAllPlaylists(env.DB),
          fetchAllTracks(env.DB),
        ]);

        return json({
          ok: true,
          addedCount: toInsert.length,
          skippedCount,
          targetCollectionId,
          playlistTitle: playlistMetaTitle,
          playlists,
          tracks,
        });
      }

      /* ─── Playlist & Tracks Read / Write ─── */
      if (pathname === '/api/playlist' && request.method === 'GET') {
        const [playlists, tracks] = await Promise.all([
          fetchAllPlaylists(env.DB),
          fetchAllTracks(env.DB),
        ]);
        return json({
          playlists,
          tracks,
          mode: 'd1',
          youtubeApiConfigured: Boolean(env.YOUTUBE_API_KEY),
        });
      }

      if (pathname === '/api/playlist' && request.method === 'POST') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const parsedBody = await readJsonBody(request);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);

        const { url: rawUrl, title, artist, note, collectionId, audioUrl, videoUrl } = parsedBody.body;
        const media = parseMediaUrl(rawUrl);
        if (!media) {
          return json({ error: '올바른 유튜브 또는 웹 URL을 입력해 주세요.' }, 400);
        }

        const audioParsed = parseOptionalYouTubeUrl(audioUrl);
        if (!audioParsed.ok) return json({ error: audioParsed.error }, 400);
        const videoParsed = parseOptionalYouTubeUrl(videoUrl);
        if (!videoParsed.ok) return json({ error: videoParsed.error }, 400);

        const resolvedCollectionId = await resolveCollectionId(env.DB, collectionId);

        const cleanTitle =
          (typeof title === 'string' ? title.trim() : '') ||
          (media.type === 'youtube-playlist' ? 'YouTube Playlist' : 'Untitled Track');
        const cleanArtist =
          (typeof artist === 'string' ? artist.trim() : '') ||
          (media.type === 'external' ? 'External Link' : 'Slow Club Selection');
        const cleanNote = typeof note === 'string' ? note.trim() : '';

        const minRow = await env.DB.prepare(
          'SELECT COALESCE(MIN(position), 0) AS min_pos FROM playlist_tracks'
        ).first();
        const nextPos = Number(minRow?.min_pos ?? 0) - 1;
        const id = `track-${crypto.randomUUID()}`;

        await env.DB.prepare(
          `INSERT INTO playlist_tracks (
            id, collection_id, title, artist, note, url, type, video_id, playlist_id,
            embed_url, audio_url, audio_embed_url, video_url, video_embed_url, thumbnail, position
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            id,
            resolvedCollectionId,
            cleanTitle,
            cleanArtist,
            cleanNote,
            media.url,
            media.type,
            media.videoId,
            media.playlistId,
            media.embedUrl,
            audioParsed.url,
            audioParsed.embedUrl,
            videoParsed.url,
            videoParsed.embedUrl,
            media.thumbnail,
            nextPos
          )
          .run();

        const track = {
          id,
          collectionId: resolvedCollectionId,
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
        return json({ track }, 201);
      }

      if (pathname === '/api/playlist/reorder' && request.method === 'PATCH') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const parsedBody = await readJsonBody(request);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);

        const { orderedIds } = parsedBody.body;
        if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
          return json({ error: '정렬할 트랙 ID 목록이 필요합니다.' }, 400);
        }

        const stmts = orderedIds
          .filter((id) => typeof id === 'string' && id.trim().length > 0)
          .map((id, idx) =>
            env.DB.prepare('UPDATE playlist_tracks SET position = ? WHERE id = ?').bind(idx, id)
          );

        if (stmts.length > 0) {
          for (let i = 0; i < stmts.length; i += 45) {
            await env.DB.batch(stmts.slice(i, i + 45));
          }
        }
        const tracks = await fetchAllTracks(env.DB);
        return json({ ok: true, tracks });
      }

      if (pathname === '/api/playlist/import' && request.method === 'POST') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const parsedBody = await readJsonBody(request, 524288);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);

        const { tracks: rawList, playlists: rawPlaylists } = parsedBody.body;
        if (!Array.isArray(rawList) || rawList.length === 0) {
          return json({ error: '트랙 배열이 비어 있습니다.' }, 400);
        }

        const validPlaylistIds = new Set();
        const normalizedPlaylists = [];
        if (Array.isArray(rawPlaylists) && rawPlaylists.length > 0) {
          rawPlaylists.forEach((pl, idx) => {
            if (!pl || typeof pl !== 'object' || typeof pl.name !== 'string') return;
            const name = pl.name.trim().slice(0, 40);
            if (!name) return;
            const id =
              typeof pl.id === 'string' && pl.id.trim()
                ? pl.id.trim()
                : `pl-${crypto.randomUUID().slice(0, 8)}`;
            if (validPlaylistIds.has(id)) return;
            validPlaylistIds.add(id);
            normalizedPlaylists.push({ id, name, position: idx });
          });
        } else {
          const existingPlaylists = await fetchAllPlaylists(env.DB);
          existingPlaylists.forEach((pl) => validPlaylistIds.add(pl.id));
        }

        const normalized = [];
        for (const item of rawList) {
          if (!item || typeof item !== 'object' || !item.url) continue;
          const media = parseMediaUrl(item.url);
          if (!media) continue;
          const audioParsed = parseOptionalYouTubeUrl(item.audioUrl);
          const videoParsed = parseOptionalYouTubeUrl(item.videoUrl);
          const colId =
            typeof item.collectionId === 'string' && validPlaylistIds.has(item.collectionId.trim())
              ? item.collectionId.trim()
              : null;
          normalized.push({
            id:
              typeof item.id === 'string' && item.id.trim()
                ? item.id.trim()
                : `track-${crypto.randomUUID()}`,
            collectionId: colId,
            title: (typeof item.title === 'string' ? item.title.trim() : '') || 'Untitled Track',
            artist: (typeof item.artist === 'string' ? item.artist.trim() : '') || 'Unknown Artist',
            note: typeof item.note === 'string' ? item.note.trim() : '',
            url: media.url,
            type: media.type,
            videoId: media.videoId,
            playlistId: media.playlistId,
            embedUrl: media.embedUrl,
            audioUrl: audioParsed.ok ? audioParsed.url : null,
            audioEmbedUrl: audioParsed.ok ? audioParsed.embedUrl : null,
            videoUrl: videoParsed.ok ? videoParsed.url : null,
            videoEmbedUrl: videoParsed.ok ? videoParsed.embedUrl : null,
            thumbnail: (typeof item.thumbnail === 'string' && item.thumbnail) || media.thumbnail,
          });
        }

        if (normalized.length === 0) {
          return json({ error: '유효한 URL이 포함된 트랙이 없습니다.' }, 400);
        }

        const stmts = [];
        if (normalizedPlaylists.length > 0) {
          stmts.push(env.DB.prepare('DELETE FROM playlists'));
          normalizedPlaylists.forEach((pl) => {
            stmts.push(
              env.DB.prepare('INSERT INTO playlists (id, name, position) VALUES (?, ?, ?)').bind(
                pl.id,
                pl.name,
                pl.position
              )
            );
          });
        }
        stmts.push(env.DB.prepare('DELETE FROM playlist_tracks'));
        normalized.forEach((t, idx) => {
          stmts.push(
            env.DB.prepare(
              `INSERT INTO playlist_tracks (
                id, collection_id, title, artist, note, url, type, video_id, playlist_id,
                embed_url, audio_url, audio_embed_url, video_url, video_embed_url, thumbnail, position
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              t.id,
              t.collectionId,
              t.title,
              t.artist,
              t.note,
              t.url,
              t.type,
              t.videoId,
              t.playlistId,
              t.embedUrl,
              t.audioUrl,
              t.audioEmbedUrl,
              t.videoUrl,
              t.videoEmbedUrl,
              t.thumbnail,
              idx
            )
          );
        });

        for (let i = 0; i < stmts.length; i += 45) {
          await env.DB.batch(stmts.slice(i, i + 45));
        }

        const playlists = await fetchAllPlaylists(env.DB);
        return json({ ok: true, count: normalized.length, playlists, tracks: normalized });
      }

      if (pathname.startsWith('/api/playlist/') && request.method === 'PATCH') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const id = decodeURIComponent(pathname.slice('/api/playlist/'.length));
        if (!id || id.includes('/')) {
          return json({ error: '잘못된 트랙 ID입니다.' }, 400);
        }

        const existing = await env.DB.prepare('SELECT * FROM playlist_tracks WHERE id = ?')
          .bind(id)
          .first();
        if (!existing) {
          return json({ error: '트랙을 찾을 수 없습니다.' }, 404);
        }

        const parsedBody = await readJsonBody(request);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);
        const body = parsedBody.body;

        let nextUrl = existing.url;
        let nextType = existing.type;
        let nextVideoId = existing.video_id;
        let nextPlaylistId = existing.playlist_id;
        let nextEmbedUrl = existing.embed_url;
        let nextThumbnail = existing.thumbnail;

        if ('url' in body && typeof body.url === 'string' && body.url.trim()) {
          const media = parseMediaUrl(body.url);
          if (!media) {
            return json({ error: '올바른 유튜브 또는 웹 URL을 입력해 주세요.' }, 400);
          }
          nextUrl = media.url;
          nextType = media.type;
          nextVideoId = media.videoId;
          nextPlaylistId = media.playlistId;
          nextEmbedUrl = media.embedUrl;
          if (!nextThumbnail || nextThumbnail.includes('i.ytimg.com')) {
            nextThumbnail = media.thumbnail;
          }
        }

        let nextAudioUrl = existing.audio_url;
        let nextAudioEmbedUrl = existing.audio_embed_url;
        if ('audioUrl' in body) {
          const audioParsed = parseOptionalYouTubeUrl(body.audioUrl);
          if (!audioParsed.ok) return json({ error: audioParsed.error }, 400);
          nextAudioUrl = audioParsed.url;
          nextAudioEmbedUrl = audioParsed.embedUrl;
        }

        let nextVideoUrl = existing.video_url;
        let nextVideoEmbedUrl = existing.video_embed_url;
        if ('videoUrl' in body) {
          const videoParsed = parseOptionalYouTubeUrl(body.videoUrl);
          if (!videoParsed.ok) return json({ error: videoParsed.error }, 400);
          nextVideoUrl = videoParsed.url;
          nextVideoEmbedUrl = videoParsed.embedUrl;
        }

        let nextCollectionId = existing.collection_id;
        if ('collectionId' in body) {
          nextCollectionId = await resolveCollectionId(env.DB, body.collectionId);
        }

        const nextTitle =
          'title' in body && typeof body.title === 'string' && body.title.trim()
            ? body.title.trim()
            : existing.title;
        const nextArtist =
          'artist' in body && typeof body.artist === 'string' && body.artist.trim()
            ? body.artist.trim()
            : existing.artist;
        const nextNote =
          'note' in body && typeof body.note === 'string'
            ? body.note.trim()
            : existing.note;

        await env.DB.prepare(
          `UPDATE playlist_tracks
           SET collection_id = ?, title = ?, artist = ?, note = ?,
               url = ?, type = ?, video_id = ?, playlist_id = ?, embed_url = ?,
               audio_url = ?, audio_embed_url = ?, video_url = ?, video_embed_url = ?, thumbnail = ?
           WHERE id = ?`
        )
          .bind(
            nextCollectionId,
            nextTitle,
            nextArtist,
            nextNote,
            nextUrl,
            nextType,
            nextVideoId,
            nextPlaylistId,
            nextEmbedUrl,
            nextAudioUrl,
            nextAudioEmbedUrl,
            nextVideoUrl,
            nextVideoEmbedUrl,
            nextThumbnail,
            id
          )
          .run();

        const updatedRow = await env.DB.prepare('SELECT * FROM playlist_tracks WHERE id = ?')
          .bind(id)
          .first();
        return json({ track: mapTrackRow(updatedRow) });
      }

      if (pathname.startsWith('/api/playlist/') && request.method === 'DELETE') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const id = decodeURIComponent(pathname.slice('/api/playlist/'.length));
        if (!id || id.includes('/')) {
          return json({ error: '잘못된 트랙 ID입니다.' }, 400);
        }

        await env.DB.prepare('DELETE FROM playlist_tracks WHERE id = ?').bind(id).run();
        return json({ ok: true, id });
      }

      return json({ error: 'Not found' }, 404);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error(JSON.stringify({ message: 'worker api error', path: pathname, error: message }));
      return json({ error: '서버 처리 중 오류가 발생했습니다.' }, 500);
    }
  },
};
