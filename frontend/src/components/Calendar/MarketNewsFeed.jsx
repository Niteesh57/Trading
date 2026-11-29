import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Newspaper, RotateCw, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getMarketNews } from '@/services/api';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { newsPage } from '@/components/Assistant/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Spinner } from '@/components/ui/misc';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { EmptyState, ErrorState, Hint, SkeletonRows } from '@/components/shared';

const NEWS_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'merger', label: 'M&A' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'forex', label: 'Forex' },
];

function NewsThumb({ src, alt }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="hidden size-16 shrink-0 rounded-lg border bg-muted object-cover sm:block"
    />
  );
}

const NewsItem = memo(function NewsItem({ article, onSelectStock }) {
  const hasImage = Boolean(article.image && article.image.startsWith('http'));
  const symbols = article.related_symbols || [];
  return (
    <li className="flex gap-4 py-3.5">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground">{article.source}</span>
          {article.time_ago && (
            <>
              <span aria-hidden="true">·</span>
              <span>{article.time_ago}</span>
            </>
          )}
          {article.category && (
            <Badge variant="outline" className="capitalize">
              {article.category}
            </Badge>
          )}
        </div>

        <a
          href={article.url}
          data-assistant-headline
          target="_blank"
          rel="noopener noreferrer"
          className="line-clamp-2 rounded-sm text-[14px] leading-snug font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {article.headline}
        </a>

        {article.summary && <p className="line-clamp-2 text-[13px] text-muted-foreground">{article.summary}</p>}

        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {symbols.map((sym, i) =>
            onSelectStock ? (
              <Badge key={`${sym}-${i}`} variant="outline" asChild>
                <button
                  type="button"
                  onClick={() => onSelectStock(sym)}
                  className="cursor-pointer font-mono text-foreground hover:bg-accent"
                >
                  {sym}
                </button>
              </Badge>
            ) : (
              <Badge key={`${sym}-${i}`} variant="outline" className="font-mono">
                {sym}
              </Badge>
            )
          )}
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-0.5 rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            Read
            <ArrowUpRight className="size-3.5" />
          </a>
        </div>
      </div>
      {hasImage && <NewsThumb src={article.image} alt="" />}
    </li>
  );
});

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
  const [loadedCategory, setLoadedCategory] = useState(null);
  const requestNumber = useRef(0);

  const loadMoreSentinelRef = useRef(null);

  const fetchNews = useCallback(async (cat, pageNum, append = false, forceRefresh = false) => {
    const number = ++requestNumber.current;
    if (pageNum === 1) {
      if (forceRefresh) setIsRefreshing(true);
      else setLoading(true);
    } else {
      setLoadingMore(true);
    }
    setError(null);

    try {
      const data = await getMarketNews({ category: cat, page: pageNum, limit: 12, refresh: forceRefresh });
      if (number !== requestNumber.current) return;
      const newItems = data.items || [];
      if (append) {
        setArticles((prev) => {
          const existingIds = new Set(prev.map((a) => a.id));
          return [...prev, ...newItems.filter((a) => !existingIds.has(a.id))];
        });
      } else {
        setArticles(newItems);
      }
      setPage(data.page || pageNum);
      setTotal(data.total || newItems.length);
      setHasMore(data.has_more ?? false);
      setLoadedCategory(cat);
    } catch (err) {
      if (number !== requestNumber.current) return;
      console.error('Failed to load market news:', err);
      setError('Check your connection and try again.');
    } finally {
      if (number === requestNumber.current) {
        setLoading(false);
        setLoadingMore(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchNews(activeCategory, 1, false, false);
    return () => { requestNumber.current += 1; };
  }, [activeCategory, fetchNews]);

  const handleLoadMore = useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    fetchNews(activeCategory, page + 1, true, false);
  }, [activeCategory, page, loading, loadingMore, hasMore, fetchNews]);

  const handleRefresh = useCallback(() => fetchNews(activeCategory, 1, false, true), [activeCategory, fetchNews]);

  // Infinite scroll
  useEffect(() => {
    if (!hasMore || loading || loadingMore) return;
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) handleLoadMore();
      },
      { rootMargin: '300px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, handleLoadMore]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        (a.headline || '').toLowerCase().includes(q) ||
        (a.summary || '').toLowerCase().includes(q) ||
        (a.source || '').toLowerCase().includes(q) ||
        (a.related_symbols || []).some((sym) => sym.toLowerCase().includes(q))
    );
  }, [articles, searchQuery]);

  useAssistantSurface('calendar.news', {
    controls: {
      category: field(activeCategory, NEWS_CATEGORIES.map(c => c.id), setActiveCategory),
      search: field(searchQuery, null, setSearchQuery),
    },
    pageData: () => ({ news: !loading && !error && loadedCategory === activeCategory ? newsPage(filteredArticles, hasMore) : null }),
    read: () => error ? 'Market headlines are unavailable.' : loading || loadedCategory !== activeCategory ? 'Market headlines are loading.' :
      'Market news (' + activeCategory + '). ' + (filteredArticles.slice(0, 3).map(a => [a.source, a.headline].join(' · ')).join('. ') || 'No matching headlines.'),
  });

  return (
    <Card data-assistant-target="market_news" aria-busy={loading || loadedCategory !== activeCategory && !error} id="market-news-feed" className="scroll-mt-4">
      <CardHeader className="flex-wrap">
        <div>
          <CardTitle>Market news</CardTitle>
          <CardDescription>{total > 0 ? `${total} headlines` : 'Latest headlines'}</CardDescription>
        </div>
        <CardAction className="flex-wrap">
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search headlines, tickers"
              aria-label="Search news"
              className="h-8 pr-8 pl-8 text-[13px]"
            />
            {searchQuery && (
              <Hint label="Clear search">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="absolute top-1/2 right-0.5 size-7 -translate-y-1/2"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                >
                  <X />
                </Button>
              </Hint>
            )}
          </div>
          <Hint label="Refresh news">
            <Button variant="ghost" size="icon-sm" onClick={handleRefresh} disabled={isRefreshing} aria-label="Refresh news">
              <RotateCw className={cn(isRefreshing && 'animate-spin')} />
            </Button>
          </Hint>
        </CardAction>
      </CardHeader>

      <CardContent>
        <ToggleGroup
          type="single"
          value={activeCategory}
          onValueChange={setActiveCategory}
          aria-label="News category"
          className="mb-2"
        >
          {NEWS_CATEGORIES.map((cat) => (
            <ToggleGroupItem key={cat.id} value={cat.id}>
              {cat.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        {loading ? (
          <SkeletonRows rows={6} className="py-3 [&>*]:h-16" />
        ) : error ? (
          <ErrorState title="Could not load news" description={error} onRetry={handleRefresh} />
        ) : filteredArticles.length === 0 ? (
          <EmptyState
            icon={Newspaper}
            title="No matching news"
            description="Try another keyword or category."
          />
        ) : (
          <ul className="divide-y">
            {filteredArticles.map((article, idx) => (
              <NewsItem key={`${article.id || 'art'}-${idx}`} article={article} onSelectStock={onSelectStock} />
            ))}
          </ul>
        )}

        <div ref={loadMoreSentinelRef} aria-hidden="true" className="h-5" />

        {loadingMore && (
          <div className="flex justify-center py-3">
            <Spinner />
          </div>
        )}

        {!loading && !loadingMore && hasMore && articles.length > 0 && (
          <div className="flex justify-center pt-2">
            <Button variant="outline" size="sm" onClick={handleLoadMore}>
              Load more
              <span className="font-mono text-muted-foreground tabular-nums">
                {articles.length}/{total}
              </span>
            </Button>
          </div>
        )}

        {!hasMore && articles.length > 0 && (
          <p className="pt-2 text-center text-xs text-muted-foreground">End of {activeCategory} news</p>
        )}
      </CardContent>
    </Card>
  );
}
