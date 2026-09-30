import React, { useState, useEffect, useRef } from 'react';
import { Sun, Moon, Sunrise, Sunset, RotateCcw, Sparkles } from 'lucide-react';
import { getHourlyGradient } from '../data/hourlyAppleGradients';

/**
 * AppleHourIndicator
 *
 * Header pill displaying the live dynamic Apple hourly gradient status.
 * Automatically synchronizes with the system clock every hour.
 * Provides a popover allowing users to preview all 24 hours of light gradients
 * and easily restore automatic live tracking.
 */
export default function AppleHourIndicator() {
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());
  const [selectedHour, setSelectedHour] = useState(null); // null = live clock
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const isLive = selectedHour === null;
  const activeHour = isLive ? currentHour : selectedHour;
  const activePreset = getHourlyGradient(activeHour);

  // Sync with clock
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const h = now.getHours();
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
    { hour: 6, label: '06:00 Mint' },
    { hour: 8, label: '08:00 Apple Sky' },
    { hour: 9, label: '09:00 Azure Sun' },
    { hour: 12, label: '12:00 Sunburst' },
    { hour: 14, label: '14:00 Sage Leaf' },
    { hour: 17, label: '17:00 Golden Glow' },
    { hour: 18, label: '18:00 Sunset Peach' },
    { hour: 19, label: '19:00 Periwinkle' },
  ];

  return (
    <div className="apple-hour-pill-container" ref={containerRef}>
      <button
        type="button"
        className="apple-hour-pill-btn"
        onClick={() => setIsOpen(!isOpen)}
        title="Apple Dynamic Hourly Gradient (Changes automatically every hour)"
      >
        <span className="apple-hour-pill-pulse" style={{ backgroundColor: isLive ? '#10b981' : '#3b82f6' }} />
        {renderIcon(activePreset.period, 12)}
        <span>{activePreset.timeLabel}</span>
        <span style={{ color: '#94a3b8' }}>•</span>
        <span style={{ color: '#475569' }}>{activePreset.name}</span>
      </button>

      {isOpen && (
        <div className="apple-hour-popover">
          <div className="apple-popover-header">
            <div className="apple-popover-title">
              <Sparkles size={14} color="#0284c7" />
              <span>Apple Light Wallpaper</span>
            </div>
            <span className="apple-popover-live-tag">
              {isLive ? 'Live Auto' : 'Preview'}
            </span>
          </div>

          <p className="apple-popover-desc">
            Soft Apple-style sky blue and pastel light gradients. Changes automatically every hour of the day.
          </p>

          <div className="apple-popover-current-card">
            <div>
              <div className="apple-popover-current-name">{activePreset.name}</div>
              <div className="apple-popover-current-time">
                {activePreset.timeLabel} • {activePreset.period}
              </div>
            </div>
            {renderIcon(activePreset.period, 18)}
          </div>

          <div className="apple-popover-grid-title">Preview 24-Hour Cycle</div>
          <div className="apple-popover-hour-chips">
            {sampleHours.map((item) => (
              <button
                key={item.hour}
                type="button"
                className={`apple-popover-chip ${activeHour === item.hour ? 'active' : ''}`}
                onClick={() => handleSelectHour(item.hour)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {!isLive && (
            <button
              type="button"
              className="apple-popover-sync-btn"
              onClick={handleResetLive}
            >
              <RotateCcw size={12} />
              <span>Reset to Live Clock ({currentHour}:00)</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
