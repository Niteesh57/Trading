import React, { useState, useEffect, useRef } from 'react';
import { Sun, Moon, Sunrise, Sunset, RotateCcw, Sparkles } from 'lucide-react';
import { getHourlyGradient } from '../data/hourlyAppleGradients';
import { getUSEasternHour } from '../utils/usEasternTime';

/**
 * AppleHourIndicator
 *
 * Header pill displaying the live dynamic Apple hourly gradient status.
 * Synchronizes with US Eastern market time (not the local machine clock).
 * Provides a popover allowing users to preview all 24 hours of light gradients
 * and easily restore automatic live tracking.
 */
export default function AppleHourIndicator() {
  const [currentHour, setCurrentHour] = useState(() => getUSEasternHour());
  const [selectedHour, setSelectedHour] = useState(null); // null = live clock
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const isLive = selectedHour === null;
  const activeHour = isLive ? currentHour : selectedHour;
  const activePreset = getHourlyGradient(activeHour);

  // Sync with US Eastern clock
  useEffect(() => {
    const timer = setInterval(() => {
      const h = getUSEasternHour();
      setCurrentHour((prev) => (prev !== h ? h : prev));
    }, 15000);

    return () => clearInterval(timer);
  }, []);

  // Click outside to close
  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  const handleSelectHour = (h) => {
    setSelectedHour(h);
    window.dispatchEvent(new CustomEvent('set-apple-hour-preview', { detail: { hour: h } }));
  };

  const handleResetLive = () => {
    setSelectedHour(null);
    window.dispatchEvent(new CustomEvent('reset-apple-hour-live'));
  };

  // Render appropriate period icon
  const renderIcon = (period, size = 13) => {
    switch (period) {
      case 'Morning':
        return <Sun size={size} color="#0284c7" />;
      case 'Afternoon':
        return <Sun size={size} color="#0369a1" />;
      case 'Dawn':
        return <Sunrise size={size} color="#0ea5e9" />;
      case 'Evening':
        return <Sunset size={size} color="#6366f1" />;
      case 'Night':
      default:
        return <Moon size={size} color="#475569" />;
    }
  };

  // Featured sample hours for quick preview matching user reference images
  const sampleHours = [
    { hour: 6, time: '06:00', name: 'Mint' },
    { hour: 8, time: '08:00', name: 'Apple Sky' },
    { hour: 9, time: '09:00', name: 'Azure Sun' },
    { hour: 12, time: '12:00', name: 'Sunburst' },
    { hour: 14, time: '14:00', name: 'Sage Leaf' },
    { hour: 17, time: '17:00', name: 'Golden Glow' },
    { hour: 18, time: '18:00', name: 'Sunset Peach' },
    { hour: 19, time: '19:00', name: 'Periwinkle' },
  ];

  // A soft white scrim keeps the label legible on top of the light gradient
  const swatchBackground = (gradient) =>
    `linear-gradient(180deg, rgba(255, 255, 255, 0.62) 0%, rgba(255, 255, 255, 0.14) 62%), ${gradient}`;

  return (
    <div className="apple-hour-pill-container" ref={containerRef}>
      <button
        type="button"
        className="apple-hour-pill-btn"
        onClick={() => setIsOpen(!isOpen)}
        title="Apple Dynamic Hourly Gradient — follows US Eastern market time, changes automatically every hour"
      >
        <span className="apple-hour-pill-pulse" style={{ backgroundColor: isLive ? '#10b981' : '#3b82f6' }} />
        {renderIcon(activePreset.period, 12)}
        <span>{activePreset.timeLabel} ET</span>
        <span style={{ color: '#94a3b8' }}>•</span>
        <span style={{ color: 'var(--text-muted)' }}>{activePreset.name}</span>
      </button>

      {isOpen && (
        <div className="apple-hour-popover">
          <div className="apple-popover-header">
            <div className="apple-popover-title">
              <Sparkles size={14} color="#0284c7" />
              <span>Light Wallpaper</span>
            </div>
            <span className="apple-popover-live-tag">
              {isLive ? 'Live Auto' : 'Preview'}
            </span>
          </div>

          <div className="apple-popover-current-card" style={{ backgroundImage: swatchBackground(activePreset.gradient) }}>
            <div>
              <div className="apple-popover-current-name">{activePreset.name}</div>
              <div className="apple-popover-current-time">
                {activePreset.timeLabel} ET • {activePreset.period}
              </div>
            </div>
            {renderIcon(activePreset.period, 18)}
          </div>

          <div className="apple-popover-grid-title">Preview 24-Hour Cycle</div>
          <div className="apple-popover-hour-chips">
            {sampleHours.map((item) => {
              const preset = getHourlyGradient(item.hour);
              const isActive = activeHour === item.hour;
              return (
                <button
                  key={item.hour}
                  type="button"
                  className={`apple-popover-chip ${isActive ? 'active' : ''}`}
                  style={{ backgroundImage: swatchBackground(preset.gradient) }}
                  aria-pressed={isActive}
                  title={preset.name}
                  onClick={() => handleSelectHour(item.hour)}
                >
                  <span className="apple-popover-chip-time">{item.time}</span>
                  <span className="apple-popover-chip-name">{item.name}</span>
                </button>
              );
            })}
          </div>

          {!isLive && (
            <button
              type="button"
              className="apple-popover-sync-btn"
              onClick={handleResetLive}
            >
              <RotateCcw size={12} />
              <span>Reset to Live Clock ({currentHour}:00 ET)</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
