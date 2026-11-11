import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Hint } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PAGE_SIZES } from './categories';

function NavButton({ label, icon: Icon, page, disabled, onPageChange }) {
  return (
    <Hint label={label}>
      <Button variant="ghost" size="icon-xs" aria-label={label} disabled={disabled} onClick={() => onPageChange(page)}>
        <Icon />
      </Button>
    </Hint>
  );
}

export default function Pagination({ currentPage, totalPages, totalCount, pageSize, onPageChange, onPageSizeChange }) {
  const from = Math.min((currentPage - 1) * pageSize + 1, totalCount);
  const to = Math.min(currentPage * pageSize, totalCount);

  const start = Math.max(1, currentPage - 2);
  const end = Math.min(totalPages, start + 4);
  const pages = [];
  for (let p = start; p <= end; p++) pages.push(p);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
      <p className="text-xs text-muted-foreground">
        <span className="font-mono text-foreground tabular-nums">
          {from}–{to}
        </span>{' '}
        of <span className="font-mono text-foreground tabular-nums">{totalCount}</span>
      </p>

      <div className="flex items-center gap-0.5">
        <NavButton label="First page" icon={ChevronsLeft} page={1} disabled={currentPage === 1} onPageChange={onPageChange} />
        <NavButton
          label="Previous page"
          icon={ChevronLeft}
          page={Math.max(1, currentPage - 1)}
          disabled={currentPage === 1}
          onPageChange={onPageChange}
        />
        {pages.map((p) => (
          <Button
            key={p}
            variant="ghost"
            size="icon-xs"
            aria-label={`Page ${p}`}
            aria-current={p === currentPage ? 'page' : undefined}
            onClick={() => onPageChange(p)}
            className={cn('font-mono text-xs', p === currentPage && 'bg-foreground text-background hover:bg-foreground hover:text-background')}
          >
            {p}
          </Button>
        ))}
        <NavButton
          label="Next page"
          icon={ChevronRight}
          page={Math.min(totalPages, currentPage + 1)}
          disabled={currentPage >= totalPages}
          onPageChange={onPageChange}
        />
        <NavButton
          label="Last page"
          icon={ChevronsRight}
          page={totalPages}
          disabled={currentPage >= totalPages}
          onPageChange={onPageChange}
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Per page</span>
        <ToggleGroup type="single" size="xs" value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
          {PAGE_SIZES.map((sz) => (
            <ToggleGroupItem key={sz} value={String(sz)} className="font-mono">
              {sz}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  );
}
