import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Newspaper,
  Radio,
  ExternalLink,
  Clock,
  RotateCw,
  Search,
  Filter,
  ArrowUpRight,
  ChevronDown
} from 'lucide-react';
import { getMarketNews } from '../../services/api';

const NEWS_CATEGORIES = [
  { id: 'general', label: 'Top Market News', badge: 'Macro' },
  { id: 'merger', label: 'M&A & Deals', badge: 'Mergers' },
  { id: 'crypto', label: 'Crypto & Web3', badge: 'Digital Assets' },
  { id: 'forex', label: 'Forex & FX', badge: 'Currencies' },
];

export default function MarketNewsFeed({ onSelectStock }) {
  const [activeCategory, setActiveCategory] = useState('general');
  const [articles, setArticles] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState(null);

  const observerRef = useRef(null);
  const loadMoreSentinelRef = useRef(null);

  // Fetch news from backend Finnhub proxy
  const fetchNews = useCallback(async (cat, pageNum, append = false, forceRefresh = false) => {
    if (pageNum === 1) {
      if (forceRefresh) setIsRefreshing(true);
      else setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);

    try {
      const data = await getMarketNews({
        category: cat,
        page: pageNum,
        limit: 12,
        refresh: forceRefresh,
      });

      const newItems = data.items || [];
      if (append) {
        setArticles((prev) => {
          const existingIds = new Set(prev.map((a) => a.id));
          const uniqueNew = newItems.filter((a) => !existingIds.has(a.id));
          return [...prev, ...uniqueNew];
        });
      } else {
        setArticles(newItems);
      }

      setPage(data.page || pageNum);
      setTotal(data.total || newItems.length);
      setHasMore(data.has_more ?? false);
    } catch (err) {
      console.error('Failed to load market news:', err);
      setError('Unable to load market news. Please check connection and try again.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setIsRefreshing(false);
    }
  }, []);

  // When category changes, reset to page 1
  useEffect(() => {
    fetchNews(activeCategory, 1, false, false);
  }, [activeCategory, fetchNews]);

  // Load next page
  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    fetchNews(activeCategory, page + 1, true, false);
  }, [activeCategory, page, loading, loadingMore, hasMore, fetchNews]);

  // Manual refresh
  const handleRefresh = () => {
    fetchNews(activeCategory, 1, false, true);
  };

  // Infinite scroll intersection observer
  useEffect(() => {
    if (!hasMore || loading || loadingMore) return;

    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          handleLoadMore();
        }
      },
      { rootMargin: '300px' }
    );

    observer.observe(sentinel);
    observerRef.current = observer;

    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, handleLoadMore]);

  // Filter articles by search query
  const filteredArticles = articles.filter((a) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      (a.headline || '').toLowerCase().includes(q) ||
      (a.summary || '').toLowerCase().includes(q) ||
      (a.source || '').toLowerCase().includes(q) ||
      (a.related_symbols || []).some((sym) => sym.toLowerCase().includes(q))
    );
  });

  return (
    <section className="market-news-section" id="market-news-feed">
      {/* 1. Header Card with Title, Search, Refresh, and Category Pills */}
      <div className="market-news-header-card">
        <div className="market-news-header-top">
          <div>
            <div className="market-news-badge-group">
              <span className="market-news-badge">
                <span className="pulse-dot"></span>
                Finnhub Live Wire
              </span>
              <span className="market-news-source-tag">
                {total > 0 ? `${total} Headlines Available` : 'Streaming Live Feed'}
              </span>
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700, margin: '0.4rem 0 0.2rem', color: 'var(--text-primary, #0f172a)' }}>
              Market News & Catalyst Feed
            </h2>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary, #64748b)' }}>
              Real-time breaking financial intelligence, macro developments, M&A filings, and crypto market catalysts
            </p>
          </div>

          <div className="market-news-actions">
            {/* Live Search */}
            <div className="market-news-search-bar">
              <Search size={14} color="#64748b" />
              <input
                type="text"
                placeholder="Search headlines, tickers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="market-news-search-input"
              />
              {searchQuery && (
                <button
                  className="market-news-search-clear"
                  onClick={() => setSearchQuery('')}
                >
                  ✕
                </button>
              )}
            </div>

            {/* Refresh Button */}
            <button
              className={`market-news-refresh-btn ${isRefreshing ? 'spinning' : ''}`}
              onClick={handleRefresh}
              title="Refresh latest news from Finnhub"
              disabled={isRefreshing}
            >
              <RotateCw size={14} />
            </button>
          </div>
        </div>

        {/* Category Pills Strip */}
        <div className="market-news-controls">
          <div className="market-news-category-pills">
            {NEWS_CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  className={`market-news-pill ${isActive ? 'active' : ''}`}
                  onClick={() => setActiveCategory(cat.id)}
                >
                  <span>{cat.label}</span>
                  <span className="market-news-pill-count">{cat.badge}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. News Articles Grid / Content */}
      {loading ? (
        <div className="market-news-loading-wrap">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="market-news-skeleton-card" />
          ))}
        </div>
      ) : error ? (
        <div className="market-news-empty">
          <p>{error}</p>
          <button onClick={handleRefresh} className="market-news-loadmore-btn">
            Retry Connection
          </button>
        </div>
      ) : filteredArticles.length === 0 ? (
        <div className="market-news-empty">
          <Newspaper size={36} color="#94a3b8" />
          <h4 style={{ margin: '0.5rem 0 0.25rem', color: '#0f172a' }}>No news articles match your filter</h4>
          <p style={{ margin: 0, fontSize: '0.85rem' }}>Try searching with another keyword or select a different category.</p>
        </div>
      ) : (
        <div className="market-news-grid">
          {filteredArticles.map((article, idx) => {
            const hasImage = Boolean(article.image && article.image.startsWith('http'));
            return (
              <article key={`${article.id || 'art'}-${idx}`} className="untitledui-news-card">
                <div className="news-card-inner">
                  {/* Thumbnail */}
                  <div className="news-card-thumb-wrap">
                    {hasImage ? (
                      <img
                        src={article.image}
                        alt={article.headline}
                        className="news-card-thumb"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="news-card-placeholder-thumb">
                        <Newspaper size={36} />
                      </div>
                    )}
                  </div>

                  {/* Body Content */}
                  <div className="news-card-body">
                    {/* Meta Strip */}
                    <div className="news-card-meta">
                      <span className="news-source-badge">{article.source}</span>
                      <span className="news-meta-divider">•</span>
                      <span className="news-time-badge">
                        <Clock size={11} style={{ display: 'inline', marginRight: '3px' }} />
                        {article.time_ago}
                      </span>
                      <span className="news-cat-chip">{article.category}</span>
                    </div>

                    {/* Headline */}
                    <h3 className="news-card-title">
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="news-title-link"
                        title={article.headline}
                      >
                        {article.headline}
                      </a>
                    </h3>

                    {/* Summary */}
                    {article.summary && (
                      <p className="news-card-summary">{article.summary}</p>
                    )}

                    {/* Footer Row */}
                    <div className="news-card-footer">
                      <div className="news-tickers-list">
                        {article.related_symbols && article.related_symbols.length > 0 ? (
                          article.related_symbols.map((sym, sIdx) => (
                            <button
                              key={`${sym}-${sIdx}`}
                              className="news-ticker-chip"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onSelectStock) onSelectStock(sym);
                              }}
                              title={`Inspect ${sym} in Stock Studio`}
                            >
                              ${sym}
                            </button>
                          ))
                        ) : (
                          <span className="news-cat-chip">Market-Wide</span>
                        )}
                      </div>

                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="news-external-link"
                        title="Read complete original article"
                      >
                        <span>Read Story</span>
                        <ArrowUpRight size={13} />
                      </a>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 3. Infinite Scroll Sentinel */}
      <div ref={loadMoreSentinelRef} style={{ height: '20px', margin: '10px 0' }} />

      {loadingMore && (
        <div style={{ textAlign: 'center', padding: '1rem', color: '#64748b', fontSize: '0.85rem' }}>
          Loading more catalysts...
        </div>
      )}

      {/* 4. Manual Load More Button */}
      {!loading && !loadingMore && hasMore && articles.length > 0 && (
        <div className="market-news-loadmore-wrap">
          <button className="market-news-loadmore-btn" onClick={handleLoadMore}>
            <span>Load More Headlines ({articles.length} of {total} shown)</span>
            <ChevronDown size={14} />
          </button>
        </div>
      )}

      {!hasMore && articles.length > 0 && (
        <div className="market-news-end-notice">
          You have reached the end of latest {activeCategory} market news.
        </div>
      )}
    </section>
  );
}
