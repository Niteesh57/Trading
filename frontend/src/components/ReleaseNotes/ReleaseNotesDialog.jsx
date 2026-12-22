import { useState } from 'react';
import { CalendarDays, Check, ChevronRight, Copy, MessageSquareText, Plug, Rocket, Sparkles, Wrench } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Hint } from '@/components/shared/Hint';
import { cn } from '@/lib/utils';
import { CONNECTORS, RELEASE, TEST_QUERIES } from '@/releases/currentRelease';
import { ConnectorIcon } from './ConnectorIcons';

const SECTION_META = {
  new: { label: 'New', variant: 'gain', icon: Rocket },
  improved: { label: 'Improved', variant: 'info', icon: Sparkles },
  fixed: { label: 'Fixed', variant: 'warn', icon: Wrench },
};

function ReleaseSection({ type, items }) {
  const meta = SECTION_META[type] ?? SECTION_META.new;
  const Icon = meta.icon;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2">
        <Badge variant={meta.variant}>
          <Icon />
          {meta.label}
        </Badge>
      </h3>
      <ul className="flex flex-col gap-3 border-l pl-4">
        {items.map((item) => (
          <li key={item.title} className="relative flex flex-col gap-0.5">
            <span aria-hidden="true" className="absolute top-[7px] -left-[21px] size-1.5 rounded-full bg-border ring-4 ring-popover" />
            <span className="text-[13px] font-medium">{item.title}</span>
            <span className="text-[13px] leading-relaxed text-muted-foreground">{item.description}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ConnectorCard({ connector }) {
  return (
    <Hint label={`Connect to ${connector.name}`} body={connector.hint} side="top" asChild>
      <div
        tabIndex={0}
        className="flex cursor-default items-center gap-3 rounded-xl border bg-card/60 p-3 transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <ConnectorIcon name={connector.icon} />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-[13px] font-medium">{connector.name}</span>
          <Badge variant="outline" className="w-fit">
            Coming soon
          </Badge>
        </div>
      </div>
    </Hint>
  );
}

function QueryButton({ query }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(query);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked */ }
  };
  const Icon = copied ? Check : Copy;
  return (
    <li>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy: ${query}`}
        className="group flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="min-w-0 flex-1">{query}</span>
        <Icon className={cn('size-3.5 shrink-0 text-muted-foreground transition-opacity', !copied && 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')} />
        {copied && <span className="text-[11px] text-muted-foreground">Copied</span>}
      </button>
    </li>
  );
}

function TestQueries() {
  return (
    <section className="flex flex-col gap-3 border-t pt-5">
      <div className="flex flex-col gap-1">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <MessageSquareText className="size-4 text-muted-foreground" />
          {TEST_QUERIES.title}
        </h3>
        <p className="text-[13px] text-muted-foreground">{TEST_QUERIES.description}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        {TEST_QUERIES.groups.map((group, i) => (
          <details key={group.title} open={i === 0} className="group/q rounded-xl border bg-card/60">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3.5 text-muted-foreground transition-transform group-open/q:rotate-90" />
              <span className="text-[13px] font-medium">{group.title}</span>
              <span className="text-[11px] text-muted-foreground">{group.queries.length}</span>
            </summary>
            <div className="flex flex-col gap-1 px-2 pb-2">
              {group.hint && <p className="px-2 text-[11px] text-muted-foreground">{group.hint}</p>}
              <ul className="flex flex-col">
                {group.queries.map((q) => <QueryButton key={q} query={q} />)}
              </ul>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

/** GitHub-releases style dialog. All copy comes from releases/currentRelease.js. */
export default function ReleaseNotesDialog({ open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl gap-0 p-0">
        <div className="flex flex-col gap-1 border-b px-5 py-4 pr-12 sm:px-6">
          <DialogTitle className="flex items-center gap-2 text-lg">
            Release notes
          </DialogTitle>
          <DialogDescription>What&apos;s new in Advanced Formula.</DialogDescription>
        </div>

        <div className={cn('grid gap-6 px-5 py-5 sm:px-6', 'sm:grid-cols-[9rem_minmax(0,1fr)]')}>
          <aside className="flex flex-row flex-wrap items-center gap-2 sm:flex-col sm:items-start sm:gap-1.5">
            <span className="font-mono text-2xl leading-none font-semibold tracking-tight">v{RELEASE.version}</span>
            <Badge variant="gain">Latest</Badge>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground sm:mt-1">
              <CalendarDays className="size-3.5" />
              {RELEASE.date}
            </span>
          </aside>

          <div className="flex min-w-0 flex-col gap-6">
            <div className="flex flex-col gap-1.5">
              <h2 className="text-base font-semibold">{RELEASE.title}</h2>
              <p className="text-[13px] leading-relaxed text-muted-foreground">{RELEASE.summary}</p>
            </div>

            {RELEASE.sections.map((section) => (
              <ReleaseSection key={section.type} {...section} />
            ))}

            <TestQueries />

            <section className="flex flex-col gap-3 border-t pt-5">
              <div className="flex flex-col gap-1">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <Plug className="size-4 text-muted-foreground" />
                  {CONNECTORS.title}
                </h3>
                <p className="text-[13px] text-muted-foreground">{CONNECTORS.description}</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {CONNECTORS.items.map((c) => (
                  <ConnectorCard key={c.id} connector={c} />
                ))}
              </div>
            </section>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
