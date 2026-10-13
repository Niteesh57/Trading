import React from 'react';
import { ExternalLink, Clock, Newspaper } from 'lucide-react';
import { formatTimeAgo } from '../../utils/formatters';
import { NewsCardSkeleton } from '../ui_layouts/GlassSkeleton';

export default function NewsTab({ newsData, loading }) {
  if (loading || !newsData) {
    return (
      <div className="tab-content-panel">
        <div className="news-cards-grid">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <NewsCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  const articles = newsData?.news || [];

  if (articles.length === 0) {
    return (
      <div className="tab-content-panel">
        <div className="stats-card" style={{ textAlign: 'center', padding: '3rem' }}>
          <Newspaper size={32} color="var(--text-muted)" style={{ margin: '0 auto 0.75rem' }} />
          <h3 style={{ fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '0.4rem' }}>
            No Recent News
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
            There are no recent news articles reported for this stock ticker.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="tab-content-panel">
      <div className="news-cards-grid">
        {articles.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="news-card-item"
          >
            <div>
              {item.thumbnail && (
                <div style={{ width: '100%', height: '160px', borderRadius: '8px', overflow: 'hidden', marginBottom: '0.75rem', backgroundColor: '#18181c' }}>
                  <img
                    src={item.thumbnail}
                    alt={item.title}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => { e.target.parentElement.style.display = 'none'; }}
                  />
                </div>
              )}

              <div className="news-card-header">
                <span className="news-publisher">{item.provider}</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <Clock size={12} />
                  {formatTimeAgo(item.published_at)}
                </span>
              </div>

              <h4 className="news-card-title">{item.title}</h4>

              {item.summary && (
                <p className="news-card-summary">{item.summary}</p>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', fontWeight: 600, color: 'var(--primary)', marginTop: '0.75rem' }}>
              <span>Read Full Article</span>
              <ExternalLink size={13} />
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
