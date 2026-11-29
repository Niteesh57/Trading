import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { field, useAssistantSurface } from '@/components/Assistant/surfaces';
import { calendarDay } from '@/components/Assistant/page';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, Newspaper, RotateCw, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getMarketCalendarEvents } from '@/services/api';
import { getUSEasternTime } from '@/utils/usEasternTime';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/misc';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { EmptyState, ErrorState, Hint, PageHeader, SkeletonRows } from '@/components/shared';
import MarketNewsFeed from './MarketNewsFeed';
import { CATEGORIES, SESSION_META, TIMELINE_HOURS, formatHourLabel } from './parts/eventUtils';
import { useEasternDate } from './parts/easternClock';
import { EasternClockLabel, NowLine } from './parts/LiveClock';
import { EventCard } from './parts/EventCard';
import { MiniCalendar } from './parts/MiniCalendar';
import { EventInspector } from './parts/EventInspector';
import { GroupedView } from './parts/GroupedView';

// eslint-disable-next-line react-refresh/only-export-components
export { formatUSTimeLabel, getEventSession, getCleanEventTitle } from './parts/eventUtils';

const FALLBACK_DATE = '2026-09-30';
const monthStart = (dateStr) => {
  const d = new Date(`${dateStr}T12:00:00`);
  return new Date(d.getFullYear(), d.getMonth(), 1);
};
const shortDate = (dateStr) =>
  new Date(`${dateStr}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export default function MarketCalendar({ onSelectStock }) {
  // Re-renders only when the US Eastern date changes; the minute clock lives in NowLine / EasternClockLabel.
  const todayStr = useEasternDate();
  const [selectedDate, setSelectedDate] = useState(() => getUSEasternTime().dateStr || FALLBACK_DATE);
  const [activeCategories, setActiveCategories] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('day'); // 'day' | '15day' (labelled "Group")
  const [calendarMonth, setCalendarMonth] = useState(() => monthStart(getUSEasternTime().dateStr || FALLBACK_DATE));

  const [calendarData, setCalendarData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [selectedEventId, setSelectedEventId] = useState(null);

  const scheduleContainerRef = useRef(null);
  const hasAutoScrolledRef = useRef(false);
  const selectedDateRef = useRef(selectedDate);
  useEffect(() => {
    selectedDateRef.current = selectedDate;
  }, [selectedDate]);

  const isToday = selectedDate === todayStr;

  const scrollToCurrentUSTime = useCallback((smooth = true) => {
    const container = scheduleContainerRef.current;
    if (!container) return;
    const { hour } = getUSEasternTime();
    const targetHour = Math.max(8, Math.min(17, hour));
    const row = document.getElementById(`hourly-row-${hour}`) || document.getElementById(`hourly-row-${targetHour}`);
    if (row) {
      container.scrollTo({ top: Math.max(0, row.offsetTop - 8), behavior: smooth ? 'smooth' : 'auto' });
    }
  }, []);

  useEffect(() => {
    if (!loading && viewMode === 'day' && !hasAutoScrolledRef.current) {
      const t = setTimeout(() => {
        if (hasAutoScrolledRef.current) return;
        scrollToCurrentUSTime(true);
        hasAutoScrolledRef.current = true;
      }, 300);
      return () => clearTimeout(t);
    }
  }, [loading, viewMode, scrollToCurrentUSTime]);

  // Calendar events (cached for 6 hours by the backend)
  const loadEvents = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true);
    else setLoading(true);
    setLoadError(null);
    try {
      const dcDate = getUSEasternTime().dateStr || FALLBACK_DATE;
      const data = await getMarketCalendarEvents({ days: 15, startDate: dcDate, refresh: forceRefresh });
      setCalendarData(data);
      if (data?.days && Object.keys(data.days).length > 0) {
        // Prefer the current US Eastern date when it is in the dataset
        if (data.days[dcDate]) {
          setSelectedDate(dcDate);
          setCalendarMonth(monthStart(dcDate));
        } else if (!data.days[selectedDateRef.current]) {
          const firstDate = Object.keys(data.days)[0];
          setSelectedDate(firstDate);
          setCalendarMonth(monthStart(firstDate));
        }
      }
    } catch (err) {
      console.error('Failed to load market calendar:', err);
      setLoadError(err?.message || 'Could not load calendar events.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const parsedDate = useMemo(() => new Date(`${selectedDate}T12:00:00`), [selectedDate]);

  const weekNumber = useMemo(() => {
    const firstDay = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), 1);
    return Math.ceil((parsedDate.getDate() + firstDay.getDay()) / 7);
  }, [parsedDate]);

  const applyFilters = useCallback(
    (list) => {
      let out = list;
      if (activeCategories.length > 0) out = out.filter((ev) => activeCategories.includes(ev.event_type));
      const q = searchQuery.toLowerCase().trim();
      if (q) {
        out = out.filter(
          (ev) =>
            ev.ticker?.toLowerCase().includes(q) ||
            ev.company_name?.toLowerCase().includes(q) ||
            ev.title?.toLowerCase().includes(q) ||
            ev.description?.toLowerCase().includes(q)
        );
      }
      return out;
    },
    [activeCategories, searchQuery]
  );

  const dayEvents = useMemo(() => {
    if (!calendarData?.days) return [];
    return applyFilters(calendarData.days[selectedDate] || []);
  }, [calendarData, selectedDate, applyFilters]);

  // Unfiltered events for the active view, used for category counts
  const activeDateEvents = useMemo(() => {
    if (!calendarData?.days) return [];
    if (viewMode === '15day') return calendarData.all_events || [];
    return calendarData.days[selectedDate] || [];
  }, [calendarData, selectedDate, viewMode]);

  const categoryCounts = useMemo(() => {
    const counts = { all: activeDateEvents.length, earnings: 0, dividend: 0, economic: 0, ipo: 0, split: 0 };
    activeDateEvents.forEach((ev) => {
      if (counts[ev.event_type] !== undefined) counts[ev.event_type] += 1;
    });
    return counts;
  }, [activeDateEvents]);

  const stocksToday = useMemo(() => calendarData?.stocks_by_date?.[selectedDate] || [], [calendarData, selectedDate]);
  useAssistantSurface('calendar', {
    controls: {
      date: field(selectedDate, Object.keys(calendarData?.days || {}), d => { setSelectedDate(d); setCalendarMonth(monthStart(d)); }),
      layout: field(viewMode, ['day', '15day'], setViewMode),
      search: field(searchQuery, null, setSearchQuery),
      category: field(activeCategories.join(',') || 'all', Object.keys(categoryCounts), c => setActiveCategories(c === 'all' ? [] : [c])),
    },
    pageData: (guided = false) => {
      if (guided) {
        // A narrated event owns the timeline position, including while its initial clock scroll is pending.
        hasAutoScrolledRef.current = true;
        const timeline = scheduleContainerRef.current;
        timeline?.scrollTo({ top: timeline.scrollTop, behavior: 'instant' });
      }
      return { calendar: !loading && !loadError && calendarData?.days?.[selectedDate]
        ? calendarDay(selectedDate, dayEvents, guided, calendarData) : null };
    },
    read: () => {
      if (loading || loadError) return 'Calendar events are currently unavailable.';
      const events = viewMode === 'day' ? dayEvents : applyFilters(calendarData?.all_events || []);
      return `Market calendar · ${viewMode === 'day' ? selectedDate : '15 days'} · ${events.length} matching events. ` +
        events.slice(0, 8).map(e => [e.event_date, e.ticker, e.title || e.event_type, e.event_time].filter(Boolean).join(' ')).join('. ');
    },
  });

  // Falls back to the first event of the day when the stored id is not in the current list.
  const selectedEvent = useMemo(() => {
    if (!dayEvents.length) return null;
    return dayEvents.find((e) => e.event_id === selectedEventId) || dayEvents[0];
  }, [dayEvents, selectedEventId]);

  const eventsByHour = useMemo(() => {
    const map = new Map(TIMELINE_HOURS.map(hour => [hour, []]));
    dayEvents.forEach((ev) => {
      const hour = ev.hour ?? 12;
      if (!map.has(hour)) map.set(hour, []);
      map.get(hour).push(ev);
    });
    return [...map].sort(([a], [b]) => a - b);
  }, [dayEvents]);

  const shiftDay = (delta) => {
    const d = new Date(`${selectedDate}T12:00:00`);
    d.setDate(d.getDate() + delta);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const handleToday = () => {
    const { dateStr } = getUSEasternTime();
    const target = calendarData?.days?.[dateStr] ? dateStr : FALLBACK_DATE;
    setSelectedDate(target);
    setCalendarMonth(monthStart(target));
    setTimeout(() => scrollToCurrentUSTime(true), 150);
  };

  const handlePrevMonth = useCallback(
    () => setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1)),
    []
  );
  const handleNextMonth = useCallback(
    () => setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1)),
    []
  );

  const openDay = useCallback((dStr) => {
    setSelectedDate(dStr);
    setViewMode('day');
  }, []);

  const handleCategories = (next) => {
    // "all" is shown selected when no category is active; picking it clears the filter.
    if (activeCategories.length > 0 && next.includes('all')) setActiveCategories([]);
    else setActiveCategories(next.filter((c) => c !== 'all'));
  };

  const dateKeys = Object.keys(calendarData?.days || {});
  const headerLabel =
    viewMode === '15day' && dateKeys.length
      ? `${shortDate(dateKeys[0])} – ${shortDate(dateKeys[dateKeys.length - 1])}, ${new Date(`${dateKeys[dateKeys.length - 1]}T12:00:00`).getFullYear()} · ${calendarData?.total_events || 0} events`
      : `${parsedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} · Week ${weekNumber}`;

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <PageHeader
        title="Events & news"
        description={headerLabel}
        actions={
          <>
            <div className="flex items-center gap-1">
              <Hint label="Previous day">
                <Button variant="outline" size="icon-sm" onClick={() => shiftDay(-1)} aria-label="Previous day">
                  <ChevronLeft />
                </Button>
              </Hint>
              <Button variant="outline" size="sm" onClick={handleToday}>
                Today
              </Button>
              <Hint label="Next day">
                <Button variant="outline" size="icon-sm" onClick={() => shiftDay(1)} aria-label="Next day">
                  <ChevronRight />
                </Button>
              </Hint>
            </div>
            <ToggleGroup type="single" size="md" value={viewMode} onValueChange={setViewMode} aria-label="Calendar view">
              <ToggleGroupItem value="day">Day</ToggleGroupItem>
              <ToggleGroupItem value="15day">Group</ToggleGroupItem>
            </ToggleGroup>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => document.getElementById('market-news-feed')?.scrollIntoView({ behavior: 'smooth' })}
            >
              <Newspaper />
              News
            </Button>
            <Hint id="calendar_cache">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => loadEvents(true)}
                disabled={isRefreshing}
                aria-label="Refresh calendar"
              >
                <RotateCw className={cn(isRefreshing && 'animate-spin')} />
              </Button>
            </Hint>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ticker, company, event"
              aria-label="Search events"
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
          <ToggleGroup
            type="multiple"
            value={activeCategories.length ? activeCategories : ['all']}
            onValueChange={handleCategories}
            aria-label="Event categories"
            className="flex-wrap"
          >
            <ToggleGroupItem value="all">
              All <span className="font-mono text-muted-foreground tabular-nums">{categoryCounts.all}</span>
            </ToggleGroupItem>
            {CATEGORIES.map((cat) => (
              <ToggleGroupItem key={cat.id} value={cat.id}>
                {cat.label}{' '}
                <span className="font-mono text-muted-foreground tabular-nums">{categoryCounts[cat.id] ?? 0}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <EasternClockLabel />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card data-assistant-target="events" aria-busy={loading} className="min-w-0 overflow-hidden">
          {loading ? (
            <SkeletonRows rows={8} className="p-5" />
          ) : loadError && !calendarData ? (
            <ErrorState title="Could not load the calendar" description={loadError} onRetry={() => loadEvents()} />
          ) : viewMode === '15day' ? (
            <div className="max-h-[calc(100vh-240px)] min-h-96 overflow-y-auto p-4">
              <GroupedView
                days={calendarData?.days}
                stocksByDate={calendarData?.stocks_by_date}
                selectedDate={selectedDate}
                onOpenDay={openDay}
              />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b px-4 py-2.5">
                {Object.entries(SESSION_META).map(([key, s]) => (
                  <span key={key} className="inline-flex items-center gap-1.5 text-xs">
                    <span className={cn('size-1.5 rounded-full', s.dot)} />
                    <Hint id="trading_session">{s.label}</Hint>
                    <span className="font-mono text-[11px] text-muted-foreground">{s.time}</span>
                  </span>
                ))}
              </div>

              <div ref={scheduleContainerRef} className="relative max-h-[calc(100vh-280px)] overflow-y-auto">
                {eventsByHour.map(([hour, evs]) => {
                  return (
                    <div
                      key={hour}
                      id={`hourly-row-${hour}`}
                      className="grid min-h-14 grid-cols-[64px_minmax(0,1fr)] border-b last:border-b-0"
                    >
                      <span className="px-4 pt-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                        {formatHourLabel(hour)}
                      </span>
                      <div className="relative flex flex-col gap-2 py-2 pr-4">
                        {isToday && <NowLine hour={hour} />}
                        {evs.map((ev, i) => (
                          <EventCard
                            key={`${ev.event_id || 'ev'}-${i}`}
                            ev={ev}
                            selected={selectedEvent?.event_id === ev.event_id}
                            onSelect={setSelectedEventId}
                            onSelectStock={onSelectStock}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}

                {dayEvents.length === 0 && (
                  <EmptyState
                    icon={CalendarIcon}
                    title={`No ${activeCategories.length ? `${activeCategories.join(', ')} ` : ''}events on ${shortDate(selectedDate)}`}
                    description="Days with events are marked in the calendar."
                    className="py-10"
                  />
                )}
              </div>
            </>
          )}
        </Card>

        <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4">
          <MiniCalendar
            calendarMonth={calendarMonth}
            days={calendarData?.days}
            selectedDate={selectedDate}
            todayStr={todayStr}
            onSelectDate={setSelectedDate}
            onPrevMonth={handlePrevMonth}
            onNextMonth={handleNextMonth}
          />
          <EventInspector
            event={selectedEvent}
            parsedDate={parsedDate}
            stocksToday={stocksToday}
            dayEvents={dayEvents}
            onSelectEvent={setSelectedEventId}
            onSelectStock={onSelectStock}
          />
        </aside>
      </div>

      <MarketNewsFeed onSelectStock={onSelectStock} />
    </div>
  );
}
