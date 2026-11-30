import { parseMediaUrl } from '../src/utils/youtube.js';

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}

function mapTrackRow(row) {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    note: row.note || '',
    url: row.url,
    type: row.type || 'youtube',
    videoId: row.video_id || null,
    playlistId: row.playlist_id || null,
    embedUrl: row.embed_url || null,
    thumbnail: row.thumbnail || null,
  };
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

async function fetchAllTracks(db) {
  const { results } = await db
    .prepare(
      `SELECT id, title, artist, note, url, type, video_id, playlist_id, embed_url, thumbnail, position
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

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4500);
        try {
          const oembedRes = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(media.url)}&format=json`,
            { signal: controller.signal }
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
        } finally {
          clearTimeout(timer);
        }
      }

      if (!env.DB) {
        return json({ error: 'D1 데이터베이스 바인딩(DB)이 연결되지 않았습니다.' }, 500);
      }

      if (pathname === '/api/playlist' && request.method === 'GET') {
        const tracks = await fetchAllTracks(env.DB);
        return json({ tracks, mode: 'd1' });
      }

      if (pathname === '/api/playlist' && request.method === 'POST') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const parsedBody = await readJsonBody(request);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);

        const { url: rawUrl, title, artist, note } = parsedBody.body;
        const media = parseMediaUrl(rawUrl);
        if (!media) {
          return json({ error: '올바른 유튜브 또는 웹 URL을 입력해 주세요.' }, 400);
        }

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
            id, title, artist, note, url, type, video_id, playlist_id, embed_url, thumbnail, position
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            id,
            cleanTitle,
            cleanArtist,
            cleanNote,
            media.url,
            media.type,
            media.videoId,
            media.playlistId,
            media.embedUrl,
            media.thumbnail,
            nextPos
          )
          .run();

        const track = {
          id,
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
          await env.DB.batch(stmts);
        }
        const tracks = await fetchAllTracks(env.DB);
        return json({ ok: true, tracks });
      }

      if (pathname === '/api/playlist/import' && request.method === 'POST') {
        const authErr = await requireAdmin(request, env);
        if (authErr) return authErr;

        const parsedBody = await readJsonBody(request, 262144);
        if (!parsedBody.ok) return json({ error: parsedBody.error }, parsedBody.status);

        const { tracks: rawList } = parsedBody.body;
        if (!Array.isArray(rawList) || rawList.length === 0) {
          return json({ error: '트랙 배열이 비어 있습니다.' }, 400);
        }

        const normalized = [];
        for (const item of rawList) {
          if (!item || typeof item !== 'object' || !item.url) continue;
          const media = parseMediaUrl(item.url);
          if (!media) continue;
          normalized.push({
            id:
              typeof item.id === 'string' && item.id.trim()
                ? item.id.trim()
                : `track-${crypto.randomUUID()}`,
            title: (typeof item.title === 'string' ? item.title.trim() : '') || 'Untitled Track',
            artist: (typeof item.artist === 'string' ? item.artist.trim() : '') || 'Unknown Artist',
            note: typeof item.note === 'string' ? item.note.trim() : '',
            url: media.url,
            type: media.type,
            videoId: media.videoId,
            playlistId: media.playlistId,
            embedUrl: media.embedUrl,
            thumbnail: (typeof item.thumbnail === 'string' && item.thumbnail) || media.thumbnail,
          });
        }

        if (normalized.length === 0) {
          return json({ error: '유효한 URL이 포함된 트랙이 없습니다.' }, 400);
        }

        const stmts = [
          env.DB.prepare('DELETE FROM playlist_tracks'),
          ...normalized.map((t, idx) =>
            env.DB.prepare(
              `INSERT INTO playlist_tracks (
                id, title, artist, note, url, type, video_id, playlist_id, embed_url, thumbnail, position
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).bind(
              t.id,
              t.title,
              t.artist,
              t.note,
              t.url,
              t.type,
              t.videoId,
              t.playlistId,
              t.embedUrl,
              t.thumbnail,
              idx
            )
          ),
        ];

        await env.DB.batch(stmts);
        return json({ ok: true, count: normalized.length, tracks: normalized });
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
