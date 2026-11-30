import { useState } from 'react';
import { Star, Film } from 'lucide-react';
import { WATCHLIST_DATA } from '../data/watchlistData';

function FilmPoster({ movie }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!movie.image || imgFailed) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          padding: '20px 16px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background:
            'radial-gradient(circle at 50% 35%, rgba(28, 68, 190, 0.45), rgba(4, 9, 28, 0.96) 72%)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '10px',
            letterSpacing: '0.2em',
            color: 'rgba(186, 208, 255, 0.65)',
          }}
        >
          <span>{movie.year}</span>
          <Film size={13} />
        </div>

        <div style={{ textAlign: 'center', margin: 'auto 0' }}>
          <p
            className="font-serif-display"
            style={{
              margin: '0 0 6px',
              fontSize: '10px',
              letterSpacing: '0.25em',
              textTransform: 'uppercase',
              color: 'rgba(170, 198, 255, 0.72)',
            }}
          >
            {movie.director}
          </p>
          <p
            className="font-serif-display"
            style={{
              margin: 0,
              fontSize: '1.45rem',
              fontStyle: 'italic',
              lineHeight: 1.2,
              color: '#f2f6ff',
            }}
          >
            {movie.originalTitle || movie.title}
          </p>
        </div>

        <div
          style={{
            borderTop: '1px solid rgba(124, 168, 255, 0.2)',
            paddingTop: '8px',
            fontSize: '10px',
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            textAlign: 'center',
            color: 'rgba(176, 198, 245, 0.58)',
          }}
        >
          Slow Club Cinema
        </div>
      </div>
    );
  }

  return (
    <img
      src={movie.image}
      alt={movie.title}
      loading="lazy"
      onError={() => setImgFailed(true)}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        display: 'block',
        filter: 'contrast(1.04) saturate(0.92)',
      }}
    />
  );
}

export default function WatchlistPage() {
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered =
    statusFilter === 'all'
      ? WATCHLIST_DATA
      : WATCHLIST_DATA.filter((m) => m.status === statusFilter);

  return (
    <div className="scene-enter" style={{ maxWidth: '1080px', margin: '0 auto' }}>
      {/* Scene Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '16px',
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
            Scene II · Cinema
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
            Movie Watchlist
          </h1>
          <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-muted)' }}>
            좋아하는 영화와 다시 꺼내 보고 싶은 시네마 아카이브입니다.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {[
            { id: 'all', label: `전체 (${WATCHLIST_DATA.length})` },
            { id: 'watched', label: '감상 완료' },
            { id: 'to-watch', label: '보고 싶은 영화' },
          ].map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  border: active
                    ? '1px solid rgba(132, 180, 255, 0.72)'
                    : '1px solid rgba(124, 168, 255, 0.2)',
                  background: active ? 'rgba(30, 74, 214, 0.36)' : 'rgba(7, 14, 38, 0.65)',
                  color: active ? '#ffffff' : 'var(--text-muted)',
                  cursor: 'pointer',
                  transition: 'all 0.25s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Poster Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))',
          gap: '18px',
        }}
      >
        {filtered.map((movie) => (
          <article
            key={movie.id}
            className="noir-card"
            style={{
              borderRadius: '14px',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ position: 'relative', aspectRatio: '2 / 3', overflow: 'hidden' }}>
              <FilmPoster movie={movie} />

              <div
                style={{
                  position: 'absolute',
                  top: '10px',
                  right: '10px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px 9px',
                  borderRadius: '999px',
                  background: 'rgba(3, 8, 26, 0.82)',
                  border: '1px solid rgba(130, 178, 255, 0.35)',
                  fontSize: '11px',
                  color: '#eef4ff',
                  backdropFilter: 'blur(4px)',
                }}
              >
                <Star size={11} fill="#89b6ff" color="#89b6ff" />
                <span>{movie.rating}</span>
              </div>

              <div
                style={{
                  position: 'absolute',
                  left: '10px',
                  bottom: '10px',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background:
                    movie.status === 'to-watch'
                      ? 'rgba(30, 74, 214, 0.78)'
                      : 'rgba(4, 9, 28, 0.8)',
                  border: '1px solid rgba(130, 178, 255, 0.32)',
                  fontSize: '10px',
                  letterSpacing: '0.06em',
                  color: '#eef4ff',
                }}
              >
                {movie.status === 'to-watch' ? 'To Watch' : 'Watched'}
              </div>
            </div>

            <div style={{ padding: '14px 15px 16px', flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ fontSize: '11px', color: 'rgba(155, 190, 255, 0.72)' }}>
                {movie.year} · {movie.genre}
              </div>
              <h2
                style={{
                  margin: 0,
                  fontSize: '15px',
                  fontWeight: 500,
                  color: '#f2f6ff',
                  lineHeight: 1.35,
                }}
              >
                {movie.title}
              </h2>
              <div style={{ fontSize: '11.5px', color: 'rgba(182, 204, 248, 0.62)' }}>
                Dir. {movie.director}
              </div>
              {movie.note && (
                <p
                  style={{
                    margin: '6px 0 0',
                    paddingTop: '8px',
                    borderTop: '1px solid rgba(124, 168, 255, 0.12)',
                    fontSize: '12px',
                    lineHeight: 1.55,
                    color: 'var(--text-muted)',
                  }}
                >
                  {movie.note}
                </p>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
