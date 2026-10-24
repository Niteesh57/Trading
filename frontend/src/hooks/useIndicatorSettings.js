import { useState, useCallback } from 'react';

// Master alias dictionary mapping canonical registry IDs to shorthand/legacy keys
export const INDICATOR_ALIASES = {
  Simple_Moving_Average: ['Simple_Moving_Average', 'sma20', 'sma50', 'sma200', 'sma'],
  Relative_Strength_Index: ['Relative_Strength_Index', 'rsi', 'RSI'],
  Volume: ['Volume', 'volume', 'volume_sma20'],
  MACD: ['MACD', 'macd'],
  Bollinger_Bands: ['Bollinger_Bands', 'bollinger'],
  EMA: ['EMA', 'ema', 'ema9', 'ema20', 'ema21', 'ema50'],
  Supertrend: ['Supertrend', 'supertrend'],
  Average_True_Range: ['Average_True_Range', 'atr', 'ATR'],
  Average_Directional_Index: ['Average_Directional_Index', 'adx', 'ADX'],
  VWAP: ['VWAP', 'vwap'],
  Keltner_Channels: ['Keltner_Channels', 'keltner'],
  Donchian_Channels: ['Donchian_Channels', 'donchian'],
  Stochastic: ['Stochastic', 'stoch'],
  Stochastic_RSI: ['Stochastic_RSI', 'stoch_rsi'],
  On_Balance_Volume: ['On_Balance_Volume', 'obv'],
  Money_Flow_Index: ['Money_Flow_Index', 'mfi'],
  Commodity_Channel_Index: ['Commodity_Channel_Index', 'cci'],
  Williams_R: ['Williams_R', 'williams_r'],
  Ichimoku_Cloud: ['Ichimoku_Cloud', 'ichimoku'],
  Parabolic_SAR: ['Parabolic_SAR', 'parabolic_sar', 'sar'],
};

// Reverse map: alias -> canonical registry ID
export const ALIAS_TO_CANONICAL = {};
Object.entries(INDICATOR_ALIASES).forEach(([canonical, aliases]) => {
  aliases.forEach((alias) => {
    ALIAS_TO_CANONICAL[alias] = canonical;
  });
});

/**
 * Check if an indicator is active by ID or any of its known aliases
 */
export function isIndicatorActive(id, activeIndicators = {}) {
  if (!activeIndicators || typeof activeIndicators !== 'object') return false;
  if (activeIndicators[id]) return true;

  // Direct canonical check with its aliases
  const aliases = INDICATOR_ALIASES[id];
  if (aliases) {
    return aliases.some((a) => !!activeIndicators[a]);
  }

  // If passed an alias, check canonical and sibling aliases
  const canonical = ALIAS_TO_CANONICAL[id];
  if (canonical) {
    if (activeIndicators[canonical]) return true;
    const siblingAliases = INDICATOR_ALIASES[canonical];
    if (siblingAliases) {
      return siblingAliases.some((a) => !!activeIndicators[a]);
    }
  }

  return false;
}

/**
 * Accurately count unique active indicators without double-counting legacy aliases
 */
export function getActiveCount(activeIndicators = {}) {
  if (!activeIndicators || typeof activeIndicators !== 'object') return 0;
  const counted = new Set();
  Object.entries(activeIndicators).forEach(([key, val]) => {
    if (!val) return;
    const canonical = ALIAS_TO_CANONICAL[key] || key;
    counted.add(canonical);
  });
  return counted.size;
}

// By default: clean state with 0 auto-applied indicators
const DEFAULT_INDICATORS = {};

// Helper: detect if stored object is the obsolete 5-indicator auto-applied legacy default
function isLegacyDefault(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const legacyKeys = ['sma20', 'sma50', 'sma200', 'ema20', 'bollinger', 'rsi', 'macd', 'volume_sma20'];
  const keys = Object.keys(obj);
  const onlyLegacy = keys.length > 0 && keys.every((k) => legacyKeys.includes(k));
  const activeCount = Object.values(obj).filter(Boolean).length;
  return onlyLegacy && activeCount === 5 && !!obj.sma20 && !!obj.sma50 && !!obj.sma200 && !!obj.rsi && !!obj.volume_sma20;
}

export function useIndicatorSettings() {
  const [activeIndicators, setActiveIndicators] = useState(() => {
    try {
      const stored = localStorage.getItem('quantpulse_indicators');
      if (stored) {
        const parsed = JSON.parse(stored);
        // If legacy default detected, clear it immediately
        if (isLegacyDefault(parsed)) {
          localStorage.setItem('quantpulse_indicators', JSON.stringify(DEFAULT_INDICATORS));
          return DEFAULT_INDICATORS;
        }
        return parsed;
      }
      return DEFAULT_INDICATORS;
    } catch {
      return DEFAULT_INDICATORS;
    }
  });

  const [isIndicatorModalOpen, setIsIndicatorModalOpen] = useState(false);

  const toggleIndicator = useCallback((key) => {
    setActiveIndicators((prev) => {
      const currentlyActive = isIndicatorActive(key, prev);
      const updated = { ...prev };
      const canonical = ALIAS_TO_CANONICAL[key] || key;
      const allAliases = INDICATOR_ALIASES[canonical] || [key];

      if (currentlyActive) {
        // Turn off indicator and all related aliases
        allAliases.forEach((a) => {
          delete updated[a];
        });
        delete updated[key];
        delete updated[canonical];
      } else {
        // Turn on indicator using canonical ID (or original key if not in alias map)
        updated[canonical || key] = true;
      }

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
        presetConfig = { Simple_Moving_Average: true, Relative_Strength_Index: true, Volume: true };
      } else if (preset === 'volatility') {
        presetConfig = { Bollinger_Bands: true, Average_True_Range: true, Volume: true };
      } else if (preset === 'momentum') {
        presetConfig = { Relative_Strength_Index: true, MACD: true, Stochastic: true, Volume: true };
      } else if (preset === 'trend') {
        presetConfig = { Supertrend: true, EMA: true, Simple_Moving_Average: true, Volume: true };
      }
    } else if (Array.isArray(preset)) {
      preset.forEach((item) => {
        const id = typeof item === 'string' ? item : (item?.id || item?.key);
        if (id) {
          const canonical = ALIAS_TO_CANONICAL[id] || id;
          presetConfig[canonical] = true;
          presetConfig[id] = true;
        }
      });
    } else if (typeof preset === 'object') {
      if (preset.config) {
        presetConfig = typeof preset.config === 'string' ? JSON.parse(preset.config) : preset.config;
      } else if (Array.isArray(preset.indicators)) {
        preset.indicators.forEach((item) => {
          const id = typeof item === 'string' ? item : (item?.id || item?.key);
          if (id) {
            const canonical = ALIAS_TO_CANONICAL[id] || id;
            presetConfig[canonical] = true;
            presetConfig[id] = true;
          }
        });
      } else {
        // Map any aliases to canonical in the provided object
        Object.entries(preset).forEach(([key, val]) => {
          if (val) {
            const canonical = ALIAS_TO_CANONICAL[key] || key;
            presetConfig[canonical] = true;
            presetConfig[key] = true;
          }
        });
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
