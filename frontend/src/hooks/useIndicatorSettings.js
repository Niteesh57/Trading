import { useState, useCallback } from 'react';

const DEFAULT_INDICATORS = {
  sma20: true,
  sma50: true,
  sma200: true,
  ema20: false,
  bollinger: false,
  rsi: true,
  macd: false,
  volume_sma20: true,
};

export function useIndicatorSettings() {
  const [activeIndicators, setActiveIndicators] = useState(() => {
    try {
      const stored = localStorage.getItem('quantpulse_indicators');
      return stored ? JSON.parse(stored) : DEFAULT_INDICATORS;
    } catch {
      return DEFAULT_INDICATORS;
    }
  });

  const [isIndicatorModalOpen, setIsIndicatorModalOpen] = useState(false);

  const toggleIndicator = useCallback((key) => {
    setActiveIndicators((prev) => {
      const updated = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('quantpulse_indicators', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  }, []);

  const resetIndicators = useCallback(() => {
    setActiveIndicators(DEFAULT_INDICATORS);
    try {
      localStorage.setItem('quantpulse_indicators', JSON.stringify(DEFAULT_INDICATORS));
    } catch {
      // ignore
    }
  }, []);

  const applyPreset = useCallback((preset) => {
    let presetConfig = {};
    if (!preset) return;

    if (typeof preset === 'string') {
      if (preset === 'classic') {
        presetConfig = { sma20: true, sma50: true, sma200: true, rsi: true, volume_sma20: true };
      } else if (preset === 'volatility') {
        presetConfig = { bollinger: true, atr: true, volume_sma20: true };
      } else if (preset === 'momentum') {
        presetConfig = { rsi: true, macd: true, stochastic: true, volume_sma20: true };
      } else if (preset === 'trend') {
        presetConfig = { supertrend: true, ema20: true, sma50: true, sma200: true, volume_sma20: true };
      }
    } else if (typeof preset === 'object') {
      if (preset.config) {
        presetConfig = typeof preset.config === 'string' ? JSON.parse(preset.config) : preset.config;
      } else {
        presetConfig = preset;
      }
    }

    setActiveIndicators(presetConfig);
    try {
      localStorage.setItem('quantpulse_indicators', JSON.stringify(presetConfig));
    } catch {
      // ignore
    }
  }, []);

  return {
    activeIndicators,
    isIndicatorModalOpen,
    setIsIndicatorModalOpen,
    toggleIndicator,
    resetIndicators,
    applyPreset,
  };
}
