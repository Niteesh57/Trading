import React, { useState, useEffect, useRef } from 'react';
import { getHourlyGradient } from '../data/hourlyAppleGradients';
import { getUSEasternHour } from '../utils/usEasternTime';

/**
 * DynamicAppleBackground
 *
 * Implements Apple-style light dynamic wallpaper gradients that:
 * 1. Change automatically every hour of the day (0-23).
 * 2. Uses soft, airy light pastel tones (sky blue, morning pearl, dawn blush, sea-glass).
 * 3. Never uses vibrant or harsh colors that could overwrite text or reduce UI contrast.
 * 4. Provides buttery smooth 2-second crossfade transitions on hour changes.
 * 5. Supports previewing any hour via window custom event 'set-apple-hour-preview'
 *    or syncing with live clock via 'reset-apple-hour-live'.
 */
export default function DynamicAppleBackground() {
  const [currentHour, setCurrentHour] = useState(() => getUSEasternHour());
  const [isManualOverride, setIsManualOverride] = useState(false);
  const [manualHour, setManualHour] = useState(null);

  // Active displayed hour
  const displayHour = isManualOverride && manualHour !== null ? manualHour : currentHour;
  const activePreset = getHourlyGradient(displayHour);

  // Dual-layer state for seamless crossfading
  const [layers, setLayers] = useState(() => ({
    layerA: { preset: activePreset, opacity: 1 },
    layerB: { preset: activePreset, opacity: 0 },
    activeLayer: 'A',
  }));

  const prevHourRef = useRef(displayHour);

  // Listen for custom preview events (from Header or test controls)
  useEffect(() => {
    const handleSetPreview = (e) => {
      const h = e.detail?.hour;
      if (typeof h === 'number' && h >= 0 && h <= 23) {
        setIsManualOverride(true);
        setManualHour(h);
      }
    };

    const handleResetLive = () => {
      setIsManualOverride(false);
      setManualHour(null);
      setCurrentHour(getUSEasternHour());
    };

    window.addEventListener('set-apple-hour-preview', handleSetPreview);
    window.addEventListener('reset-apple-hour-live', handleResetLive);

    return () => {
      window.removeEventListener('set-apple-hour-preview', handleSetPreview);
      window.removeEventListener('reset-apple-hour-live', handleResetLive);
    };
  }, []);

  // Automatic hourly check: syncs with live clock every 30 seconds
  useEffect(() => {
    const checkClock = () => {
      const currentH = getUSEasternHour();
      setCurrentHour((prev) => (prev !== currentH ? currentH : prev));
    };

    // Initial check
    checkClock();

    // Check periodically so the background updates right when the hour turns
    const interval = setInterval(checkClock, 30000);
    return () => clearInterval(interval);
  }, []);

  const [isTransitioning, setIsTransitioning] = useState(false);

  // Whenever displayHour changes, smoothly crossfade between Layer A and Layer B
  useEffect(() => {
    if (prevHourRef.current === displayHour) {
      // First mount: apply CSS custom variables
      applyCssVariables(activePreset);
      return;
    }

    prevHourRef.current = displayHour;
    applyCssVariables(activePreset);
    setIsTransitioning(true);

    setLayers((prev) => {
      if (prev.activeLayer === 'A') {
        // Transition to Layer B
        return {
          layerA: { ...prev.layerA, opacity: 0 },
          layerB: { preset: activePreset, opacity: 1 },
          activeLayer: 'B',
        };
      } else {
        // Transition to Layer A
        return {
          layerA: { preset: activePreset, opacity: 1 },
          layerB: { ...prev.layerB, opacity: 0 },
          activeLayer: 'A',
        };
      }
    });

    const timer = setTimeout(() => {
      setIsTransitioning(false);
    }, 2600);

    return () => clearTimeout(timer);
  }, [displayHour, activePreset]);

  return (
    <div className="dynamic-apple-background-canvas" aria-hidden="true">
      {/* Layer A - Pure CSS Gradient (No heavy blurred orbs/canvases) */}
      <div
        className="dynamic-apple-layer"
        style={{
          background: layers.layerA.preset.gradient,
          opacity: layers.layerA.opacity,
          willChange: isTransitioning ? 'opacity' : 'auto',
        }}
      />

      {/* Layer B - Pure CSS Gradient */}
      <div
        className="dynamic-apple-layer"
        style={{
          background: layers.layerB.preset.gradient,
          opacity: layers.layerB.opacity,
          willChange: isTransitioning ? 'opacity' : 'auto',
        }}
      />

      {/* Subtle Apple-style tactile noise/sheen overlay */}
      <div className="dynamic-apple-sheen" />
    </div>
  );
}

function AmbientOrbs({ orbs = [] }) {
  return (
    <div className="dynamic-apple-orbs-container">
      {orbs.map((orb, i) => (
        <div
          key={i}
          className={`dynamic-apple-orb orb-${i + 1}`}
          style={{
            background: `radial-gradient(circle, ${orb.color} 0%, transparent 70%)`,
            left: orb.x,
            top: orb.y,
            width: orb.size,
            height: orb.size,
          }}
        />
      ))}
    </div>
  );
}

function applyCssVariables(preset) {
  try {
    const root = document.documentElement;
    root.style.setProperty('--hourly-bg-base', preset.base);
    root.style.setProperty('--hourly-bg-gradient', preset.gradient);
    root.style.setProperty('--hourly-active-name', `"${preset.name}"`);
  } catch (e) {
    // ignore
  }
}
