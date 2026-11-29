import { memo, useState } from 'react';
import { ExternalLink, Newspaper } from 'lucide-react';
import { formatTimeAgo } from '@/utils/formatters';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/misc';
import { EmptyState } from '@/components/shared';

function Thumb({ src }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="hidden h-16 w-24 shrink-0 rounded-lg border bg-muted object-cover sm:block"
    />
  );
}

const NewsRow = memo(function NewsRow({ item }) {
  const meta = [item.provider, formatTimeAgo(item.published_at)].filter(Boolean).join(' · ');
  return (
    <li>
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-start gap-4 px-5 py-3.5 transition-colors outline-none hover:bg-accent focus-visible:bg-accent"
      >
        <Thumb src={item.thumbnail} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[11px] text-muted-foreground">{meta}</span>
          <span className="line-clamp-2 text-[14px] leading-snug font-medium">{item.title}</span>
          {item.summary && <p className="line-clamp-2 text-[13px] text-muted-foreground">{item.summary}</p>}
        </div>
        <ExternalLink
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
        />
      </a>
    </li>
  );
});

export default function NewsTab({ newsData, loading }) {
  if (loading) {
    return (
      <Card role="status" aria-label="Loading market news" aria-busy="true" className="divide-y">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex gap-4 px-5 py-3.5">
            <Skeleton className="hidden h-16 w-24 rounded-lg sm:block" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-3.5 w-3/4" />
            </div>
          </div>
        ))}
      </Card>
    );
  }

  if (!newsData) {
    return <Card><EmptyState icon={Newspaper} title="News unavailable" description="Articles could not be loaded. Reopen this tab to try again." /></Card>;
  }

  const articles = newsData?.news || [];

  if (articles.length === 0) {
    return (
      <Card>
        <EmptyState icon={Newspaper} title="No recent news" description="No articles have been reported for this symbol recently." />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <ul className="divide-y">
        {articles.map((item, i) => (
          <NewsRow key={item.id ?? item.url ?? i} item={item} />
        ))}
      </ul>
    </Card>
  );
}
