import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Search,
  Clock,
  DollarSign,
  TrendingUp,
  Globe,
  Briefcase,
  Layers,
  ArrowUpRight,
  RotateCw,
  Copy,
  Check,
  Filter,
  Sparkles,
  ExternalLink,
  ChevronDown,
  Newspaper
} from 'lucide-react';
import { AvatarLogo } from '../untitledui/AvatarLogo';
import { getMarketCalendarEvents } from '../../services/api';
import { formatCurrency, formatLargeNumber } from '../../utils/formatters';
import MarketNewsFeed from './MarketNewsFeed';

export function getUSEasternTime() {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = formatter.formatToParts(new Date());
    const val = {};
    parts.forEach((p) => {
      val[p.type] = p.value;
    });
    const hour = parseInt(val.hour, 10);
    const minute = parseInt(val.minute, 10);
    const second = parseInt(val.second, 10) || 0;
    const dateStr = `${val.year}-${val.month}-${val.day}`;
    return { hour, minute, second, dateStr };
  } catch (e) {
    // Robust fallback: UTC-4 for Washington, DC (EDT)
    const now = new Date();
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const dcDate = new Date(utcMs - 4 * 3600000);
    const year = dcDate.getFullYear();
    const month = String(dcDate.getMonth() + 1).padStart(2, '0');
    const day = String(dcDate.getDate()).padStart(2, '0');
    return {
      hour: dcDate.getHours(),
      minute: dcDate.getMinutes(),
      second: dcDate.getSeconds(),
      dateStr: `${year}-${month}-${day}`,
    };
  }
}

export function formatUSTimeLabel(hour, minute = 0) {
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const h = hour % 12 || 12;
  const m = String(minute).padStart(2, '0');
  return `${h}:${m} ${ampm}`;
}

const CATEGORIES = [
  { id: 'all', label: 'All Events', icon: Layers, color: '#3b82f6' },
  { id: 'earnings', label: 'Earnings', icon: TrendingUp, color: '#8b5cf6' },
  { id: 'dividend', label: 'Dividends', icon: DollarSign, color: '#10b981' },
  { id: 'economic', label: 'Economic', icon: Globe, color: '#f59e0b' },
  { id: 'ipo', label: 'IPOs', icon: Sparkles, color: '#0891b2' },
  { id: 'split', label: 'Stock Splits', icon: Briefcase, color: '#2563eb' },
];
export function getCleanEventTitle(ev) {
  if (!ev) return '';
  let title = (ev.title || '').trim();
  const ticker = (ev.ticker || '').trim();

  // Strip ticker prefix if present, e.g. "007110.KQ Stock Split: ..." -> "Stock Split: ..."
  if (ticker && title.toLowerCase().startsWith(ticker.toLowerCase())) {
    title = title.slice(ticker.length).replace(/^[\s:\-–—]+/, '').trim();
  }

  // Strip redundant ticker suffix, e.g. "Stock Split: XYZ (007110.KQ)" -> "Stock Split: XYZ"
  if (ticker && title.endsWith(`(${ticker})`)) {
    title = title.slice(0, -(`(${ticker})`.length)).trim();
  }

  if (!title) {
    if (ev.event_type === 'split') return 'Stock Split';
    if (ev.event_type === 'earnings') return 'Quarterly Earnings';
    if (ev.event_type === 'ipo') return 'Initial Public Offering';
    if (ev.event_type === 'dividend') return 'Dividend Payment';
    if (ev.event_type === 'economic') return 'Economic Release';
    return ev.company_name || 'Market Event';
  }
  return title;
}

export default function MarketCalendar({ onSelectStock }) {
  // Always anchor to Washington, DC / US Eastern date
  const [usTime, setUsTime] = useState(() => getUSEasternTime());
  const [selectedDate, setSelectedDate] = useState(() => {
    return getUSEasternTime().dateStr || '2026-09-30';
  });
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('day'); // 'day', 'week', '15day'
  const [isViewDropdownOpen, setIsViewDropdownOpen] = useState(false);

  // US Eastern Time & Schedule Container Refs
  const scheduleContainerRef = useRef(null);
  const hasAutoScrolledRef = useRef(false);

  // Keep live US Eastern time updated every 10 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setUsTime(getUSEasternTime());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const isToday = useMemo(() => {
    return selectedDate === usTime.dateStr;
  }, [selectedDate, usTime.dateStr]);

  // Mini Calendar Month Navigation (Year and Month index 0-11)
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const initDateStr = getUSEasternTime().dateStr || '2026-09-30';
    const d = new Date(`${initDateStr}T12:00:00`);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Data from backend
  const [calendarData, setCalendarData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [copied, setCopied] = useState(false);

  // Smooth scroll schedule container to current US time
  const scrollToCurrentUSTime = useCallback((smooth = true) => {
    const container = scheduleContainerRef.current;
    if (!container) return;

    const { hour } = getUSEasternTime();
    // Clamp to timeline hours: 8 AM to 5 PM (17).
    // If before 8 AM, scroll to 8 AM (Pre-Market session)
    // If during market hours 8-17, scroll directly to current hour row
    // If after 5 PM, scroll to 4 PM (16:00, After-Hours session)
    const targetHour = Math.max(8, Math.min(17, hour));
    const targetRow = document.getElementById(`hourly-row-${targetHour}`);

    if (targetRow) {
      const bannerOffset = 70;
      const topOffset = targetRow.offsetTop - bannerOffset;
      container.scrollTo({
        top: Math.max(0, topOffset),
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  }, []);

  // Auto-scroll on initial page load when data is ready
  useEffect(() => {
    if (!loading && viewMode === 'day' && !hasAutoScrolledRef.current) {
      const timer = setTimeout(() => {
        scrollToCurrentUSTime(true);
        hasAutoScrolledRef.current = true;
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [loading, viewMode, scrollToCurrentUSTime]);

  // Load calendar events (cached for 6 hours by backend)
  const loadEvents = async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true);
    else setLoading(true);
    try {
      const dcDate = getUSEasternTime().dateStr || '2026-09-30';
      const data = await getMarketCalendarEvents({
        days: 15,
        startDate: dcDate,
        refresh: forceRefresh,
      });
      setCalendarData(data);
      if (data?.days && Object.keys(data.days).length > 0) {
        // ALWAYS prioritize Washington, DC current date if present in dataset
        if (data.days[dcDate]) {
          setSelectedDate(dcDate);
          const d = new Date(`${dcDate}T12:00:00`);
          setCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1));
        } else if (!data.days[selectedDate]) {
          const firstDate = Object.keys(data.days)[0];
          setSelectedDate(firstDate);
          const d = new Date(`${firstDate}T12:00:00`);
          setCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1));
        }
      }
    } catch (err) {
      console.error('Failed to load market calendar:', err);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  // Format date helper
  const parsedDate = useMemo(() => {
    try {
      return new Date(`${selectedDate}T12:00:00`);
    } catch (e) {
      return new Date();
    }
  }, [selectedDate]);

  const monthName = parsedDate.toLocaleDateString('en-US', { month: 'long' });
  const monthAbbr = parsedDate.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const dayNumber = parsedDate.getDate();
  const yearNumber = parsedDate.getFullYear();
  const dayName = parsedDate.toLocaleDateString('en-US', { weekday: 'long' });

  // Calculate week of the month (Week 1 - 5)
  const weekNumber = useMemo(() => {
    const firstDay = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), 1);
    const dayOfWeek = firstDay.getDay();
    return Math.ceil((parsedDate.getDate() + dayOfWeek) / 7);
  }, [parsedDate]);

  // Events on active selected date
  const dayEvents = useMemo(() => {
    if (!calendarData?.days) return [];
    let list = calendarData.days[selectedDate] || [];

    // Filter by Category
    if (activeCategory !== 'all') {
      list = list.filter((ev) => ev.event_type === activeCategory);
    }

    // Filter by Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (ev) =>
          ev.ticker?.toLowerCase().includes(q) ||
          ev.company_name?.toLowerCase().includes(q) ||
          ev.title?.toLowerCase().includes(q) ||
          ev.description?.toLowerCase().includes(q)
      );
    }

    return list;
  }, [calendarData, selectedDate, activeCategory, searchQuery]);

  // Raw events for active view / selected date (unfiltered by category or search)
  const activeDateEvents = useMemo(() => {
    if (!calendarData?.days) return [];
    if (viewMode === '15day') {
      return calendarData.all_events || [];
    }
    return calendarData.days[selectedDate] || [];
  }, [calendarData, selectedDate, viewMode]);

  // Category counts strictly for the selected date
  const categoryCounts = useMemo(() => {
    const counts = {
      all: activeDateEvents.length,
      earnings: 0,
      dividend: 0,
      economic: 0,
      ipo: 0,
      split: 0,
    };
    activeDateEvents.forEach((ev) => {
      const type = ev.event_type;
      if (counts[type] !== undefined) {
        counts[type] += 1;
      }
    });
    return counts;
  }, [activeDateEvents]);

  // Distinct stocks reporting/having events today (for the avatar stack)
  const stocksToday = useMemo(() => {
    if (!calendarData?.stocks_by_date) return [];
    return calendarData.stocks_by_date[selectedDate] || [];
  }, [calendarData, selectedDate]);

  // Active selected event object for inspector panel
  const selectedEvent = useMemo(() => {
    if (!dayEvents.length) return null;
    if (selectedEventId) {
      const found = dayEvents.find((e) => e.event_id === selectedEventId);
      if (found) return found;
    }
    return dayEvents[0];
  }, [dayEvents, selectedEventId]);

  // Set first event as selected when date or events change
  useEffect(() => {
    if (dayEvents.length > 0) {
      if (!selectedEventId || !dayEvents.some((e) => e.event_id === selectedEventId)) {
        setSelectedEventId(dayEvents[0].event_id);
      }
    } else {
      setSelectedEventId(null);
    }
  }, [dayEvents]);

  // Day Navigation handlers
  const handlePrevDay = () => {
    const d = new Date(`${selectedDate}T12:00:00`);
    d.setDate(d.getDate() - 1);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const handleNextDay = () => {
    const d = new Date(`${selectedDate}T12:00:00`);
    d.setDate(d.getDate() + 1);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  const handleToday = () => {
    const { dateStr } = getUSEasternTime();
    const targetDate = calendarData?.days?.[dateStr] ? dateStr : '2026-09-30';
    setSelectedDate(targetDate);
    const d = new Date(`${targetDate}T12:00:00`);
    setCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1));
    setTimeout(() => {
      scrollToCurrentUSTime(true);
    }, 150);
  };

  // Mini Calendar Calculations
  const miniCalendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const prevMonthTotalDays = new Date(year, month, 0).getDate();

    const days = [];

    // Previous month filler days
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const dayNum = prevMonthTotalDays - i;
      const prevMonth = month === 0 ? 11 : month - 1;
      const prevYear = month === 0 ? year - 1 : year;
      const dateStr = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      days.push({
        dayNum,
        dateStr,
        isCurrentMonth: false,
        hasEvents: Boolean(calendarData?.days?.[dateStr]?.length),
      });
    }

    // Current month days
    for (let i = 1; i <= totalDays; i++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      days.push({
        dayNum: i,
        dateStr,
        isCurrentMonth: true,
        hasEvents: Boolean(calendarData?.days?.[dateStr]?.length),
      });
    }

    // Next month filler days to complete 35 or 42 grid cells
    const remaining = 35 - days.length > 0 ? 35 - days.length : (42 - days.length);
    for (let i = 1; i <= remaining; i++) {
      const nextMonth = month === 11 ? 0 : month + 1;
      const nextYear = month === 11 ? year + 1 : year;
      const dateStr = `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      days.push({
        dayNum: i,
        dateStr,
        isCurrentMonth: false,
        hasEvents: Boolean(calendarData?.days?.[dateStr]?.length),
      });
    }

    return days;
  }, [calendarMonth, calendarData]);

  // Handle mini calendar month navigation
  const handlePrevMonth = () => {
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1));
  };

  // Group day events by hour for the hourly timeline
  const eventsByHour = useMemo(() => {
    const map = {};
    for (let h = 8; h <= 17; h++) {
      map[h] = [];
    }
    dayEvents.forEach((ev) => {
      const h = ev.hour || 12;
      const clamped = Math.max(8, Math.min(17, h));
      if (!map[clamped]) map[clamped] = [];
      map[clamped].push(ev);
    });
    return map;
  }, [dayEvents]);

  // Copy event details
  const handleCopyEvent = () => {
    if (!selectedEvent) return;
    const text = `${selectedEvent.title}\nDate: ${selectedEvent.event_date} (${selectedEvent.event_time})\n${selectedEvent.description}\nSource: Yahoo Finance`;
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="untitledui-calendar-page">
      {/* ================= 1. TOP HEADER (UNTITLED UI DAY VIEW) ================= */}
      <header className="calendar-top-header">
        <div className="calendar-header-left">
          {/* Calendar Day Badge (Matching UntitledUI screenshot: SEP 30) */}
          <div className="calendar-date-badge">
            <span className="badge-month">{monthAbbr}</span>
            <span className="badge-day">{dayNumber}</span>
          </div>

          <div className="calendar-title-group">
            <div className="calendar-title-row">
              <h1 className="calendar-month-title">
                {monthName} {yearNumber}
              </h1>
              <span className="calendar-week-pill">Week {weekNumber}</span>
            </div>
            <div className="calendar-day-subtitle">{dayName}</div>
          </div>
        </div>

        <div className="calendar-header-right">
          {/* Live Search Input */}
          <div className="calendar-search-wrap">
            <Search size={15} className="calendar-search-icon" />
            <input
              type="text"
              placeholder="Search ticker, event, company..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="calendar-search-input"
            />
            {searchQuery && (
              <button
                className="calendar-search-clear"
                onClick={() => setSearchQuery('')}
              >
                ✕
              </button>
            )}
          </div>

          {/* Navigation Controls (< Today >) */}
          <div className="calendar-nav-controls">
            <button
              className="calendar-nav-btn"
              onClick={handlePrevDay}
              title="Previous Day"
            >
              <ChevronLeft size={16} />
            </button>
            <button className="calendar-today-btn" onClick={handleToday}>
              Today
            </button>
            <button
              className="calendar-nav-btn"
              onClick={handleNextDay}
              title="Next Day"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {/* View Dropdown (Day view / Week view / 15-day view) */}
          <div className="calendar-view-dropdown-wrap">
            <button
              className="calendar-view-selector-btn"
              onClick={() => setIsViewDropdownOpen(!isViewDropdownOpen)}
            >
              <span>{viewMode === 'day' ? 'Day view' : viewMode === 'week' ? 'Week view' : '15-Day view'}</span>
              <ChevronDown size={14} />
            </button>

            {isViewDropdownOpen && (
              <div className="calendar-view-dropdown-menu">
                <button
                  className={`calendar-view-option ${viewMode === 'day' ? 'active' : ''}`}
                  onClick={() => {
                    setViewMode('day');
                    setIsViewDropdownOpen(false);
                  }}
                >
                  Day view
                </button>
                <button
                  className={`calendar-view-option ${viewMode === 'week' ? 'active' : ''}`}
                  onClick={() => {
                    setViewMode('week');
                    setIsViewDropdownOpen(false);
                  }}
                >
                  Week view
                </button>
                <button
                  className={`calendar-view-option ${viewMode === '15day' ? 'active' : ''}`}
                  onClick={() => {
                    setViewMode('15day');
                    setIsViewDropdownOpen(false);
                  }}
                >
                  15-Day Overview
                </button>
              </div>
            )}
          </div>

          {/* Jump to Live Market News Button */}
          <button
            className="calendar-news-jump-btn"
            onClick={() => {
              const el = document.getElementById('market-news-feed');
              if (el) el.scrollIntoView({ behavior: 'smooth' });
            }}
            title="Jump to Finnhub Live Market News Wire"
          >
            <Newspaper size={14} />
            <span>Live News</span>
          </button>

          {/* Cache Status & Manual Refresh Button */}
          <button
            className={`calendar-refresh-btn ${isRefreshing ? 'spinning' : ''}`}
            onClick={() => loadEvents(true)}
            title="Refreshes live data from Yahoo Finance Calendars (Cached for 6 hours)"
            disabled={isRefreshing}
          >
            <RotateCw size={14} />
            <span>{isRefreshing ? 'Refreshing...' : '6h Cache'}</span>
          </button>
        </div>
      </header>

      {/* ================= 2. CATEGORY FILTER CHIPS ================= */}
      <div className="calendar-category-strip">
        <div className="calendar-category-pills">
          {CATEGORIES.map((cat) => {
            const count = categoryCounts[cat.id] ?? 0;
            const IconComp = cat.icon;
            const isActive = activeCategory === cat.id;

            return (
              <button
                key={cat.id}
                className={`category-pill-btn ${isActive ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                <IconComp size={13} style={{ color: isActive ? '#fff' : cat.color }} />
                <span>{cat.label}</span>
                <span className="cat-count-pill">{count}</span>
              </button>
            );
          })}
        </div>

        <div className="calendar-time-zone-tag">
          <Clock size={12} />
          <span>
            US Eastern Time ({formatUSTimeLabel(usTime.hour, usTime.minute)} EDT) · Market Hours 9:30 AM - 4:00 PM
          </span>
        </div>
      </div>

      {/* ================= 3. TWO-COLUMN WORKSPACE ================= */}
      <div className="calendar-main-grid">
        {/* LEFT COLUMN: Hourly Schedule Grid / Day Timeline */}
        <div className="calendar-schedule-container" ref={scheduleContainerRef}>
          {loading ? (
            <div className="calendar-loading-state">
              <RotateCw size={28} className="spin-slow" color="var(--primary)" />
              <p>Fetching 15-day market events from Yahoo Finance...</p>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-subtle)' }}>
                Earnings · Dividends · Macro Releases · IPOs · Splits (6h TTL)
              </span>
            </div>
          ) : viewMode === '15day' ? (
            /* 15-Day Overview Mode */
            <div className="calendar-15day-overview">
              <div className="fifteen-day-header">
                <h3>Upcoming Market Events (Next 15 Days)</h3>
                <span className="fifteen-day-sub">
                  Total {calendarData?.total_events || 0} scheduled events across US markets
                </span>
              </div>

              <div className="fifteen-day-grid">
                {Object.entries(calendarData?.days || {}).map(([dStr, evs]) => {
                  const dObj = new Date(`${dStr}T12:00:00`);
                  const isCurrent = dStr === selectedDate;
                  const dayStocks = calendarData?.stocks_by_date?.[dStr] || [];

                  return (
                    <div
                      key={dStr}
                      className={`fifteen-day-card ${isCurrent ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedDate(dStr);
                        setViewMode('day');
                      }}
                    >
                      <div className="fifteen-card-top">
                        <div className="fifteen-card-date">
                          <span className="fifteen-card-day">
                            {dObj.toLocaleDateString('en-US', { weekday: 'short' })}
                          </span>
                          <span className="fifteen-card-num">{dObj.getDate()}</span>
                          <span className="fifteen-card-mon">
                            {dObj.toLocaleDateString('en-US', { month: 'short' })}
                          </span>
                        </div>
                        <span className="fifteen-card-badge">
                          {evs.length} events
                        </span>
                      </div>

                      {/* Stock Avatars for this day */}
                      {dayStocks.length > 0 && (
                        <div className="fifteen-card-avatars">
                          {dayStocks.slice(0, 5).map((stk, sIdx) => (
                            <AvatarLogo
                              key={`${stk.symbol}-${sIdx}`}
                              src={stk.logo_url}
                              symbol={stk.symbol}
                              size={22}
                              borderRadius={6}
                            />
                          ))}
                          {dayStocks.length > 5 && (
                            <span className="avatar-overflow-pill">
                              +{dayStocks.length - 5}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Event highlights */}
                      <div className="fifteen-card-events-list">
                        {evs.slice(0, 3).map((ev, evIdx) => (
                          <div key={`${ev.event_id || 'ev'}-${evIdx}`} className="fifteen-event-item">
                            <span
                              className="fifteen-dot"
                              style={{
                                backgroundColor:
                                  ev.event_type === 'earnings'
                                    ? '#8b5cf6'
                                    : ev.event_type === 'dividend'
                                    ? '#10b981'
                                    : ev.event_type === 'economic'
                                    ? '#f59e0b'
                                    : ev.event_type === 'ipo'
                                    ? '#0891b2'
                                    : '#3b82f6',
                              }}
                            />
                            <span className="fifteen-ev-sym">{ev.ticker}</span>
                            <span className="fifteen-ev-title">{getCleanEventTitle(ev)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Day View (Untitled UI Hourly Layout matching screenshot) */
            <div className="calendar-day-timeline">
              {/* Session Markers Header */}
              <div className="market-sessions-banner">
                <div className="session-item pre-market">
                  <span className="session-dot pre" />
                  <div className="session-body">
                    <div className="session-head">
                      <span className="session-title">Pre-Market</span>
                      <span className="session-time">8:00 – 9:30 AM</span>
                    </div>
                    <span className="session-desc">Earnings BMO · Economic Data</span>
                  </div>
                </div>
                <div className="session-item regular-market">
                  <span className="session-dot reg" />
                  <div className="session-body">
                    <div className="session-head">
                      <span className="session-title">Market Hours</span>
                      <span className="session-time">9:30 AM – 4:00 PM</span>
                    </div>
                    <span className="session-desc">Live Trading · IPOs · Splits</span>
                  </div>
                </div>
                <div className="session-item post-market">
                  <span className="session-dot post" />
                  <div className="session-body">
                    <div className="session-head">
                      <span className="session-title">After-Hours</span>
                      <span className="session-time">4:00 – 8:00 PM</span>
                    </div>
                    <span className="session-desc">Earnings AMC · Conf Calls</span>
                  </div>
                </div>
              </div>

              {/* Hourly Rows Grid */}
              <div className="hourly-grid-container">
                {[8, 9, 10, 11, 12, 13, 14, 15, 16, 17].map((hour) => {
                  const hourLabel =
                    hour < 12
                      ? `${hour} AM`
                      : hour === 12
                      ? '12 PM'
                      : `${hour - 12} PM`;
                  const eventsInHour = eventsByHour[hour] || [];

                  return (
                    <div key={hour} id={`hourly-row-${hour}`} className="hourly-grid-row">
                      {/* Hour Label Column */}
                      <div className="hourly-time-col">
                        <span className="hourly-time-text">{hourLabel}</span>
                      </div>

                      {/* Content Column */}
                      <div className="hourly-events-col">
                        {/* Live Current US Time Indicator Line */}
                        {isToday && hour === usTime.hour && (
                          <div
                            className="live-current-time-line"
                            style={{ top: `${Math.round((usTime.minute / 60) * 100)}%` }}
                            title={`Current US Time: ${formatUSTimeLabel(usTime.hour, usTime.minute)} EDT`}
                          >
                            <div className="current-time-pill">
                              <span className="current-time-pulse" />
                              <span>{formatUSTimeLabel(usTime.hour, usTime.minute)} EDT</span>
                            </div>
                            <div className="current-time-bar" />
                          </div>
                        )}

                        <div className="hourly-divider-line" />

                        {eventsInHour.length > 0 ? (
                          <div className="hourly-events-wrap">
                            {eventsInHour.map((ev, evIdx) => {
                              const isSelected = selectedEvent?.event_id === ev.event_id;
                              const isEarnings = ev.event_type === 'earnings';
                              const isDividend = ev.event_type === 'dividend';
                              const isEconomic = ev.event_type === 'economic';
                              const isIpo = ev.event_type === 'ipo';

                              const accentColor = isEarnings
                                ? '#7c3aed'
                                : isDividend
                                ? '#10b981'
                                : isEconomic
                                ? '#d97706'
                                : isIpo
                                ? '#0891b2'
                                : '#2563eb';

                              const cleanTitle = getCleanEventTitle(ev);

                              return (
                                <div
                                  key={`${ev.event_id || 'ev'}-${evIdx}`}
                                  className={`untitledui-event-card ${isSelected ? 'selected' : ''}`}
                                  style={{
                                    borderLeftColor: accentColor,
                                    borderLeftWidth: '4px',
                                  }}
                                  onClick={() => setSelectedEventId(ev.event_id)}
                                >
                                  <div className="card-event-top">
                                    <div className="card-company-info">
                                      {!isEconomic ? (
                                        <AvatarLogo
                                          src={ev.logo_url}
                                          symbol={ev.ticker}
                                          size={32}
                                          borderRadius={8}
                                        />
                                      ) : (
                                        <div className="event-economic-icon-box">
                                          <Globe size={18} />
                                        </div>
                                      )}

                                      <div className="card-names-wrap">
                                        <div className="card-sym-title-row">
                                          <span className="card-ticker-pill">
                                            {ev.ticker}
                                          </span>
                                          <span className="card-event-title" title={cleanTitle}>
                                            {cleanTitle}
                                          </span>
                                        </div>
                                        <span className="card-co-name" title={ev.company_name}>
                                          {ev.company_name}
                                        </span>
                                      </div>
                                    </div>

                                    {/* Timing & Type Badge */}
                                    <div className="card-timing-pills">
                                      <span
                                        className="timing-badge"
                                        style={{
                                          color: accentColor,
                                          backgroundColor: `${accentColor}12`,
                                        }}
                                      >
                                        {ev.details?.timing || ev.event_time}
                                      </span>
                                    </div>
                                  </div>

                                  {/* Quick Metrics Strip */}
                                  <div className="card-metrics-strip">
                                    {isEarnings && (
                                      <>
                                        {ev.details?.eps_estimate !== null && ev.details?.eps_estimate !== undefined && (
                                          <span className="card-metric-tag">
                                            Est EPS: <b>${ev.details.eps_estimate}</b>
                                          </span>
                                        )}
                                        {ev.details?.market_cap && (
                                          <span className="card-metric-tag">
                                            Cap: <b>{formatLargeNumber(ev.details.market_cap)}</b>
                                          </span>
                                        )}
                                      </>
                                    )}

                                    {isDividend && (
                                      <>
                                        <span className="card-metric-tag dividend">
                                          Dividend Date: <b>{ev.event_date}</b>
                                        </span>
                                        {ev.details?.ex_dividend_date && (
                                          <span className="card-metric-tag">
                                            Ex-Date: <b>{ev.details.ex_dividend_date}</b>
                                          </span>
                                        )}
                                      </>
                                    )}

                                    {isEconomic && (
                                      <>
                                        {ev.details?.expected !== null && (
                                          <span className="card-metric-tag">
                                            Expected: <b>{ev.details.expected}</b>
                                          </span>
                                        )}
                                        {ev.details?.last !== null && (
                                          <span className="card-metric-tag">
                                            Last: <b>{ev.details.last}</b>
                                          </span>
                                        )}
                                      </>
                                    )}

                                    {isIpo && (
                                      <span className="card-metric-tag ipo">
                                        Action: <b>{ev.details?.action || 'Expected'}</b>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {dayEvents.length === 0 && (
                <div className="no-events-banner">
                  <CalendarIcon size={24} color="var(--text-subtle)" />
                  <h4>No {activeCategory !== 'all' ? activeCategory : ''} events scheduled for {selectedDate}</h4>
                  <p>Check the mini calendar on the right for days with scheduled events (marked with purple dots).</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Sidebar (Mini Calendar + Selected Event Details) */}
        <aside className="calendar-side-panel">
          {/* ================= 3A. MINI MONTH CALENDAR (Matching UntitledUI Screenshot) ================= */}
          <div className="mini-calendar-widget">
            <div className="mini-cal-header">
              <span className="mini-cal-title">
                {calendarMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </span>
              <div className="mini-cal-arrows">
                <button
                  className="mini-arrow-btn"
                  onClick={handlePrevMonth}
                  title="Previous Month"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  className="mini-arrow-btn"
                  onClick={handleNextMonth}
                  title="Next Month"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            {/* Weekday Labels (Su Mo Tu We Th Fr Sa) */}
            <div className="mini-cal-weekdays">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
                <span key={w} className="mini-weekday-lbl">
                  {w}
                </span>
              ))}
            </div>

            {/* Days Grid */}
            <div className="mini-cal-days-grid">
              {miniCalendarDays.map((item, idx) => {
                const isSelected = item.dateStr === selectedDate;
                const isToday = item.dateStr === usTime.dateStr;

                return (
                  <button
                    key={idx}
                    className={`mini-day-cell ${
                      !item.isCurrentMonth ? 'other-month' : ''
                    } ${isSelected ? 'selected' : ''} ${isToday ? 'today' : ''}`}
                    onClick={() => setSelectedDate(item.dateStr)}
                  >
                    <span className="mini-day-number">{item.dayNum}</span>
                    {item.hasEvents && (
                      <span className="mini-event-dot" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ================= 3B. SELECTED EVENT INSPECTOR & STOCK AVATARS ================= */}
          <div className="calendar-inspector-widget">
            {selectedEvent ? (
              <>
                <div className="inspector-header">
                  <div>
                    <h3 className="inspector-event-title">
                      {selectedEvent.company_name}
                    </h3>
                    <span className="inspector-sym-tag">
                      {selectedEvent.ticker} · {selectedEvent.event_type?.toUpperCase()}
                    </span>
                  </div>

                  <div className="inspector-header-actions">
                    <button
                      className="inspector-action-btn"
                      onClick={handleCopyEvent}
                      title="Copy Event Information"
                    >
                      {copied ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                    </button>

                    {onSelectStock && selectedEvent.ticker && selectedEvent.ticker.length <= 5 && selectedEvent.event_type !== 'economic' && (
                      <button
                        className="inspector-action-btn primary"
                        onClick={() => onSelectStock(selectedEvent.ticker)}
                        title="Open in Stock Studio"
                      >
                        <ArrowUpRight size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Timing Row */}
                <div className="inspector-time-row">
                  <Clock size={14} color="var(--primary)" />
                  <span>
                    {parsedDate.toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}{' '}
                    · {selectedEvent.event_time}
                  </span>
                </div>

                {/* ================= STOCK AVATARS / PHOTOS =================
                    User Audio instruction: "In place of that faces whatever the faces,
                    you add whichever the stock has the events today, those photos you add there" */}
                <div className="inspector-avatars-section">
                  <div className="avatars-section-header">
                    <span className="avatars-count-label">
                      {stocksToday.length} {stocksToday.length === 1 ? 'Company' : 'Companies'} with events on {parsedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                  </div>

                  {stocksToday.length > 0 ? (
                    <div className="avatars-stack-row">
                      <div className="stock-photos-strip">
                        {stocksToday.map((stk, sIdx) => {
                          const isCurrentStock = selectedEvent?.ticker === stk.symbol;
                          return (
                            <button
                              key={`${stk.symbol}-${sIdx}`}
                              className={`stock-avatar-btn ${isCurrentStock ? 'active-avatar' : ''}`}
                              onClick={() => {
                                // Find event for this stock
                                const ev = dayEvents.find((e) => e.ticker === stk.symbol);
                                if (ev) setSelectedEventId(ev.event_id);
                              }}
                              title={`${stk.name} (${stk.symbol}) - Click to inspect`}
                            >
                              <AvatarLogo
                                src={stk.logo_url}
                                symbol={stk.symbol}
                                size={34}
                                borderRadius={10}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      No corporate filings today
                    </div>
                  )}
                </div>

                {/* About This Event Card */}
                <div className="inspector-about-card">
                  <h4 className="about-card-title">About this event</h4>
                  <p className="about-card-desc">{selectedEvent.description}</p>

                  <div className="about-stats-grid">
                    <div className="about-stat-item">
                      <span className="about-stat-label">Category</span>
                      <span className="about-stat-val text-capitalize">
                        {selectedEvent.event_type}
                      </span>
                    </div>

                    <div className="about-stat-item">
                      <span className="about-stat-label">Timing</span>
                      <span className="about-stat-val">
                        {selectedEvent.details?.timing || selectedEvent.event_time}
                      </span>
                    </div>

                    {selectedEvent.details?.market_cap && (
                      <div className="about-stat-item">
                        <span className="about-stat-label">Market Cap</span>
                        <span className="about-stat-val">
                          {formatLargeNumber(selectedEvent.details.market_cap)}
                        </span>
                      </div>
                    )}

                    {selectedEvent.details?.eps_estimate !== null && selectedEvent.details?.eps_estimate !== undefined && (
                      <div className="about-stat-item">
                        <span className="about-stat-label">EPS Estimate</span>
                        <span className="about-stat-val">
                          ${selectedEvent.details.eps_estimate}
                        </span>
                      </div>
                    )}

                    {selectedEvent.details?.reported_eps !== null && selectedEvent.details?.reported_eps !== undefined && (
                      <div className="about-stat-item">
                        <span className="about-stat-label">Reported EPS</span>
                        <span className="about-stat-val">
                          ${selectedEvent.details.reported_eps}
                        </span>
                      </div>
                    )}

                    {selectedEvent.details?.expected !== null && selectedEvent.details?.expected !== undefined && (
                      <div className="about-stat-item">
                        <span className="about-stat-label">Forecast</span>
                        <span className="about-stat-val">
                          {selectedEvent.details.expected}
                        </span>
                      </div>
                    )}

                    {selectedEvent.details?.last !== null && selectedEvent.details?.last !== undefined && (
                      <div className="about-stat-item">
                        <span className="about-stat-label">Prior Value</span>
                        <span className="about-stat-val">
                          {selectedEvent.details.last}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Open in Stock Studio CTA */}
                {onSelectStock && selectedEvent.ticker && selectedEvent.ticker.length <= 5 && selectedEvent.event_type !== 'economic' && (
                  <button
                    className="open-stock-studio-btn"
                    onClick={() => onSelectStock(selectedEvent.ticker)}
                  >
                    <span>Open {selectedEvent.ticker} in Stock Studio</span>
                    <ArrowUpRight size={16} />
                  </button>
                )}
              </>
            ) : (
              <div className="inspector-empty-state">
                <CalendarIcon size={32} color="var(--text-subtle)" />
                <p>Select any event from the timeline to view detailed financial intelligence</p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* ================= 4. LIVE MARKET NEWS WIRE (FINNHUB) ================= */}
      <MarketNewsFeed onSelectStock={onSelectStock} />
    </div>
  );
}
