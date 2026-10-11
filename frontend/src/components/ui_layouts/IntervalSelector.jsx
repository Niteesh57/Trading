import React, { useState, useRef, useEffect } from 'react';
import { Clock, Zap, ChevronDown, Check } from 'lucide-react';

export const INTERVAL_GROUPS = [
  {
    title: 'Seconds',
    requiresLive: true,
    items: [
      { id: '1s', label: '1s', sub: '1 Second' },
      { id: '2s', label: '2s', sub: '2 Seconds' },
      { id: '3s', label: '3s', sub: '3 Seconds' },
      { id: '5s', label: '5s', sub: '5 Seconds' },
      { id: '15s', label: '15s', sub: '15 Seconds' },
      { id: '30s', label: '30s', sub: '30 Seconds' },
    ],
  },
  {
    title: 'Minutes',
    requiresLive: false,
    items: [
      { id: '1m', label: '1m', sub: '1 Minute' },
      { id: '2m', label: '2m', sub: '2 Minutes' },
      { id: '3m', label: '3m', sub: '3 Minutes' },
      { id: '5m', label: '5m', sub: '5 Minutes' },
      { id: '15m', label: '15m', sub: '15 Minutes' },
      { id: '30m', label: '30m', sub: '30 Minutes' },
    ],
  },
  {
    title: 'Hours',
    requiresLive: false,
    items: [
      { id: '1h', label: '1H', sub: '1 Hour' },
      { id: '4h', label: '4H', sub: '4 Hours' },
    ],
  },
  {
    title: 'Days & Weeks',
    requiresLive: false,
    items: [
      { id: '1d', label: '1D', sub: '1 Day' },
      { id: '1wk', label: '1W', sub: '1 Week' },
      { id: '1mo', label: '1M', sub: '1 Month' },
    ],
  },
];

/**
 * Period-to-supported-intervals configuration adhering to provider limits:
 * - 1m granularity: only allowed up to 7-8 days (1d, 5d)
 * - 2m-30m granularity: only allowed up to 60 days (1d, 5d, 1mo)
 * - 1h-4h granularity: only allowed up to 730 days (~2y)
 * - >2y (5y, max): daily, weekly, monthly
 */
export const PERIOD_INTERVAL_RULES = {
  '1d': {
    pinned: ['1m', '5m', '15m', '30m', '1h'],
    defaultInterval: '5m',
    allowedIntervals: ['1s', '2s', '3s', '5s', '15s', '30s', '1m', '2m', '3m', '5m', '15m', '30m', '1h', '4h', '1d'],
    allowSeconds: true,
  },
  '5d': {
    pinned: ['5m', '15m', '30m', '1h', '1d'],
    defaultInterval: '15m',
    allowedIntervals: ['1m', '2m', '3m', '5m', '15m', '30m', '1h', '4h', '1d'],
    allowSeconds: false,
  },
  '1mo': {
    pinned: ['5m', '15m', '30m', '1h', '1d'],
    defaultInterval: '1h',
    allowedIntervals: ['2m', '3m', '5m', '15m', '30m', '1h', '4h', '1d'],
    allowSeconds: false,
  },
  '3mo': {
    pinned: ['1h', '4h', '1d', '1wk'],
    defaultInterval: '1d',
    allowedIntervals: ['1h', '4h', '1d', '1wk'],
    allowSeconds: false,
  },
  '6mo': {
    pinned: ['1h', '4h', '1d', '1wk'],
    defaultInterval: '1d',
    allowedIntervals: ['1h', '4h', '1d', '1wk'],
    allowSeconds: false,
  },
  '1y': {
    pinned: ['1h', '1d', '1wk', '1mo'],
    defaultInterval: '1d',
    allowedIntervals: ['1h', '4h', '1d', '1wk', '1mo'],
    allowSeconds: false,
  },
  '2y': {
    pinned: ['1d', '1wk', '1mo'],
    defaultInterval: '1d',
    allowedIntervals: ['1d', '1wk', '1mo'],
    allowSeconds: false,
  },
  '5y': {
    pinned: ['1d', '1wk', '1mo'],
    defaultInterval: '1wk',
    allowedIntervals: ['1d', '1wk', '1mo'],
    allowSeconds: false,
  },
  'max': {
    pinned: ['1d', '1wk', '1mo'],
    defaultInterval: '1mo',
    allowedIntervals: ['1d', '1wk', '1mo'],
    allowSeconds: false,
  },
};

export const getDisplayLabel = (id) => {
  const norm = String(id || '').toLowerCase();
  if (norm === '1wk') return '1W';
  if (norm === '1mo') return '1M';
  if (norm.endsWith('d')) return norm.toUpperCase();
  if (norm.endsWith('h')) return norm.toUpperCase();
  if (norm.endsWith('s')) return norm;
  if (norm.endsWith('m')) return norm;
  return id;
};

export function IntervalSelector({
  value = '1d',
  onChange,
  isLiveConnected = false,
  currentPeriod = '6mo',
  size = 'sm',
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const normalizedValue = String(value || '').toLowerCase();

  // Determine active rule for the currently selected timeframe range
  const periodKey = String(currentPeriod || '').toLowerCase();
  const activeRule = PERIOD_INTERVAL_RULES[periodKey] || PERIOD_INTERVAL_RULES['6mo'];
  const currentPinned = activeRule.pinned;
  const allowedSet = new Set(activeRule.allowedIntervals.map((i) => i.toLowerCase()));

  // Filter groups and items to ONLY those valid for the current timeframe range
  const filteredGroups = INTERVAL_GROUPS.map((group) => {
    if (group.requiresLive && !activeRule.allowSeconds) {
      return null;
    }
    const filteredItems = group.items.filter((it) => allowedSet.has(it.id.toLowerCase()));
    if (filteredItems.length === 0) {
      return null;
    }
    return {
      ...group,
      items: filteredItems,
    };
  }).filter(Boolean);

  // Active display label
  let activeDisplay = getDisplayLabel(normalizedValue);
  for (const group of INTERVAL_GROUPS) {
    const found = group.items.find((it) => it.id.toLowerCase() === normalizedValue);
    if (found) {
      activeDisplay = found.label;
      break;
    }
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleSelect = (id, requiresLive) => {
    if (requiresLive && !isLiveConnected) {
      return; // Disabled when offline
    }
    if (onChange) {
      onChange(id);
    }
    setIsOpen(false);
  };

  const isPinnedSelected = currentPinned.map((p) => p.toLowerCase()).includes(normalizedValue);

  return (
    <div
      ref={containerRef}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        position: 'relative',
        zIndex: isOpen ? 60 : 'auto',
      }}
    >
      {/* Quick Pinned Buttons Dynamically Adapted for Current Period */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '2px',
          background: 'rgba(255, 255, 255, 0.7)',
          backdropFilter: 'blur(8px)',
          padding: '2px',
          borderRadius: '8px',
          border: '1px solid rgba(226, 232, 240, 0.8)',
        }}
      >
        {currentPinned.map((pin) => {
          const isSelected = normalizedValue === pin.toLowerCase();
          const displayLabel = getDisplayLabel(pin);
          return (
            <button
              key={pin}
              type="button"
              onClick={() => handleSelect(pin, false)}
              style={{
                background: isSelected ? '#2563eb' : 'transparent',
                color: isSelected ? '#ffffff' : '#64748b',
                border: 'none',
                borderRadius: '6px',
                padding: '4px 7px',
                fontSize: '0.74rem',
                fontWeight: isSelected ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              {displayLabel}
            </button>
          );
        })}

        {/* Dropdown for All Provider-Supported Resolutions */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          title="More supported resolutions"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '3px',
            background: isPinnedSelected
              ? 'transparent'
              : 'rgba(37, 99, 235, 0.12)',
            color: isPinnedSelected
              ? '#64748b'
              : '#1d4ed8',
            border: 'none',
            borderRadius: '6px',
            padding: '4px 6px',
            fontSize: '0.74rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          {!isPinnedSelected && (
            <span>{activeDisplay}</span>
          )}
          <ChevronDown
            size={11}
            style={{
              transform: isOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.2s',
            }}
          />
        </button>
      </div>

      {/* Popover Menu with Only Supported Resolutions for This Period */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            width: '240px',
            maxHeight: '340px',
            overflowY: 'auto',
            backgroundColor: 'rgba(255, 255, 255, 0.98)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(226, 232, 240, 0.95)',
            borderRadius: '10px',
            padding: '6px',
            boxShadow: '0 16px 36px -6px rgba(15, 23, 42, 0.22), 0 10px 14px -6px rgba(15, 23, 42, 0.12)',
            zIndex: 1000,
          }}
        >
          {filteredGroups.map((group) => {
            const isSecondsGroup = group.requiresLive;
            const isSecondsDisabled = isSecondsGroup && !isLiveConnected;

            return (
              <div key={group.title} style={{ marginBottom: '8px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '4px 8px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                    color: isSecondsGroup ? (isLiveConnected ? '#059669' : '#94a3b8') : '#64748b',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    {isSecondsGroup ? (
                      <Zap size={10} color={isLiveConnected ? '#10b981' : '#94a3b8'} />
                    ) : (
                      <Clock size={10} color="#94a3b8" />
                    )}
                    <span>{group.title}</span>
                  </div>
                  {isSecondsGroup && (
                    <span
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 600,
                        padding: '1px 6px',
                        borderRadius: '4px',
                        backgroundColor: isLiveConnected ? 'rgba(16, 185, 129, 0.12)' : 'rgba(148, 163, 184, 0.15)',
                        color: isLiveConnected ? '#059669' : '#64748b',
                      }}
                    >
                      {isLiveConnected ? 'LIVE' : 'OFFLINE'}
                    </span>
                  )}
                </div>

                {/* If seconds group is offline: display clean note */}
                {isSecondsDisabled ? (
                  <div
                    style={{
                      padding: '8px 10px',
                      margin: '2px 4px 6px 4px',
                      borderRadius: '8px',
                      backgroundColor: 'rgba(241, 245, 249, 0.65)',
                      border: '1px dashed rgba(203, 213, 225, 0.9)',
                      color: '#64748b',
                      fontSize: '0.72rem',
                      lineHeight: 1.4,
                      textAlign: 'center',
                    }}
                  >
                    Enabled when market is open
                  </div>
                ) : (
                  /* Items Grid */
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '4px',
                    }}
                  >
                    {group.items.map((item) => {
                      const isSelected = normalizedValue === item.id.toLowerCase();
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelect(item.id, isSecondsGroup)}
                          title={`${item.sub} candle resolution`}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '6px 4px',
                            borderRadius: '6px',
                            border: isSelected ? '1px solid #2563eb' : '1px solid transparent',
                            backgroundColor: isSelected
                              ? 'rgba(37, 99, 235, 0.1)'
                              : 'rgba(248, 250, 252, 0.8)',
                            color: isSelected
                              ? '#1d4ed8'
                              : '#1e293b',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                          onMouseEnter={(e) => {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = '#f1f5f9';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isSelected) {
                              e.currentTarget.style.backgroundColor = 'rgba(248, 250, 252, 0.8)';
                            }
                          }}
                        >
                          <span style={{ fontSize: '0.78rem', fontWeight: isSelected ? 700 : 600 }}>
                            {item.label}
                          </span>
                          <span style={{ fontSize: '0.62rem', color: isSelected ? '#3b82f6' : '#94a3b8' }}>
                            {item.sub.split(' ')[1] || item.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
