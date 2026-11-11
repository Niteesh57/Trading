import { memo, useMemo } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Hint } from '@/components/shared';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const pad = (n) => String(n).padStart(2, '0');

function buildDays(calendarMonth, days) {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const firstDayIndex = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const prevMonthTotalDays = new Date(year, month, 0).getDate();
  const has = (dateStr) => Boolean(days?.[dateStr]?.length);
  const out = [];

  for (let i = firstDayIndex - 1; i >= 0; i--) {
    const dayNum = prevMonthTotalDays - i;
    const pm = month === 0 ? 11 : month - 1;
    const py = month === 0 ? year - 1 : year;
    const dateStr = `${py}-${pad(pm + 1)}-${pad(dayNum)}`;
    out.push({ dayNum, dateStr, isCurrentMonth: false, hasEvents: has(dateStr) });
  }
  for (let i = 1; i <= totalDays; i++) {
    const dateStr = `${year}-${pad(month + 1)}-${pad(i)}`;
    out.push({ dayNum: i, dateStr, isCurrentMonth: true, hasEvents: has(dateStr) });
  }
  const remaining = 35 - out.length > 0 ? 35 - out.length : 42 - out.length;
  for (let i = 1; i <= remaining; i++) {
    const nm = month === 11 ? 0 : month + 1;
    const ny = month === 11 ? year + 1 : year;
    const dateStr = `${ny}-${pad(nm + 1)}-${pad(i)}`;
    out.push({ dayNum: i, dateStr, isCurrentMonth: false, hasEvents: has(dateStr) });
  }
  return out;
}

export const MiniCalendar = memo(function MiniCalendar({
  calendarMonth,
  days,
  selectedDate,
  todayStr,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
}) {
  const cells = useMemo(() => buildDays(calendarMonth, days), [calendarMonth, days]);

  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[13px] font-semibold">
          {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </span>
        <div className="flex items-center gap-0.5">
          <Hint label="Previous month">
            <Button variant="ghost" size="icon-xs" onClick={onPrevMonth} aria-label="Previous month">
              <ChevronLeft />
            </Button>
          </Hint>
          <Hint label="Next month">
            <Button variant="ghost" size="icon-xs" onClick={onNextMonth} aria-label="Next month">
              <ChevronRight />
            </Button>
          </Hint>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((w) => (
          <span key={w} className="pb-1 text-[11px] text-muted-foreground">
            {w}
          </span>
        ))}
        {cells.map((c) => {
          const isSelected = c.dateStr === selectedDate;
          const isToday = c.dateStr === todayStr;
          return (
            <button
              key={c.dateStr}
              type="button"
              onClick={() => onSelectDate(c.dateStr)}
              aria-label={`${c.dateStr}${c.hasEvents ? ', has events' : ''}`}
              aria-current={isSelected ? 'date' : undefined}
              className={cn(
                'relative flex h-8 cursor-pointer items-center justify-center rounded-md font-mono text-xs tabular-nums transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50',
                !c.isCurrentMonth && 'text-muted-foreground/50',
                isToday && !isSelected && 'font-semibold ring-1 ring-border',
                isSelected && 'bg-foreground text-background hover:bg-foreground'
              )}
            >
              {c.dayNum}
              {c.hasEvents && (
                <span
                  className={cn(
                    'absolute bottom-1 size-1 rounded-full',
                    isSelected ? 'bg-background' : 'bg-foreground/50'
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
});
