import { useState } from 'react';
import { ExternalLink, Github, Code2, Sparkles } from 'lucide-react';
import { APPS_DATA } from '../data/appsData';

const CATEGORIES = ['All', 'Data', 'Web', 'Game', 'UI/UX'];

export default function AppsPage() {
  const [activeCategory, setActiveCategory] = useState('All');

  const filtered =
    activeCategory === 'All'
      ? APPS_DATA
      : APPS_DATA.filter((app) => app.category === activeCategory);

  return (
    <div className="scene-enter" style={{ maxWidth: '1040px', margin: '0 auto' }}>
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
            Scene I · Works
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
            App Collection
          </h1>
          <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-muted)' }}>
            직접 설계하고 구현한 웹 애플리케이션과 인터랙티브 작업물 모음입니다.
          </p>
        </div>

        {/* Category Filter Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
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
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 360px), 1fr))',
          gap: '18px',
        }}
      >
        {filtered.map((app) => (
          <article
            key={app.id}
            className="noir-card"
            style={{
              borderRadius: '14px',
              padding: '22px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '18px',
            }}
          >
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '12px',
                }}
              >
                <span
                  className="font-serif-display"
                  style={{
                    fontSize: '12px',
                    letterSpacing: '0.22em',
                    textTransform: 'uppercase',
                    color: 'rgba(150, 188, 255, 0.78)',
                  }}
                >
                  {app.scene} / {app.category}
                </span>
                <span
                  className="font-mono-code"
                  style={{
                    fontSize: '11px',
                    color: 'rgba(176, 198, 245, 0.52)',
                  }}
                >
                  {app.year}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
                <div
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '10px',
                    background: 'rgba(26, 62, 175, 0.28)',
                    border: '1px solid rgba(124, 168, 255, 0.26)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#9fc2ff',
                  }}
                >
                  {app.liveLink ? <Sparkles size={16} /> : <Code2 size={16} />}
                </div>
                <h2
                  className="font-serif-display"
                  style={{
                    margin: 0,
                    fontSize: '1.45rem',
                    fontWeight: 600,
                    letterSpacing: '0.02em',
                    color: '#f4f8ff',
                  }}
                >
                  {app.title}
                </h2>
              </div>

              <p
                style={{
                  margin: 0,
                  fontSize: '13.5px',
                  lineHeight: 1.65,
                  color: 'var(--text-soft)',
                }}
              >
                {app.description}
              </p>
            </div>

            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
                {app.tags.map((tag) => (
                  <span
                    key={tag}
                    style={{
                      fontSize: '11px',
                      padding: '3px 9px',
                      borderRadius: '6px',
                      background: 'rgba(110, 155, 255, 0.1)',
                      border: '1px solid rgba(110, 155, 255, 0.18)',
                      color: 'rgba(205, 222, 255, 0.8)',
                    }}
                  >
                    {tag}
                  </span>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  paddingTop: '12px',
                  borderTop: '1px solid rgba(124, 168, 255, 0.12)',
                }}
              >
                {app.liveLink && (
                  <a
                    href={app.liveLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 14px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 500,
                      background: 'rgba(30, 74, 214, 0.4)',
                      border: '1px solid rgba(132, 180, 255, 0.5)',
                      color: '#ffffff',
                    }}
                  >
                    <ExternalLink size={13} />
                    <span>Live Open</span>
                  </a>
                )}

                {app.repoLink && (
                  <a
                    href={app.repoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 13px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      background: 'rgba(8, 16, 44, 0.72)',
                      border: '1px solid rgba(124, 168, 255, 0.22)',
                      color: 'rgba(215, 230, 255, 0.86)',
                    }}
                  >
                    <Github size={13} />
                    <span>Source</span>
                  </a>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
