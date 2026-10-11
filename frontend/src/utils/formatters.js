export function formatCurrency(val, decimals = 2) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function formatLargeNumber(val) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1e12) return `$${(val / 1e12).toFixed(2)} T`;
  if (abs >= 1e9) return `$${(val / 1e9).toFixed(2)} B`;
  if (abs >= 1e6) return `$${(val / 1e6).toFixed(2)} M`;
  if (abs >= 1e3) return `$${(val / 1e3).toFixed(1)} K`;
  return `$${val.toFixed(2)}`;
}

export function formatVolume(val) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1e9) return `${(val / 1e9).toFixed(2)} B`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(2)} M`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(1)} K`;
  return val.toLocaleString();
}

export function formatPercent(val, showSign = true) {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const sign = showSign && val > 0 ? '+' : '';
  return `${sign}${Number(val).toFixed(2)}%`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return dateStr;
  }
}

export function formatTimeAgo(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now - d) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  } catch (e) {
    return '';
  }
}

/**
 * Format timestamp or date for chart crosshair / OHLCV legend
 * Handles Unix epoch numbers (in seconds), 'YYYY-MM-DD', or { year, month, day } objects
 */
export function formatLegendDate(timeVal) {
  if (timeVal === null || timeVal === undefined) return '—';
  try {
    if (typeof timeVal === 'number') {
      const d = new Date(timeVal * 1000);
      if (isNaN(d.getTime())) return String(timeVal);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
    }
    if (typeof timeVal === 'object' && timeVal.year) {
      const d = new Date(timeVal.year, timeVal.month - 1, timeVal.day);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    if (typeof timeVal === 'string') {
      const num = Number(timeVal);
      if (!isNaN(num) && num > 100000000) {
        return formatLegendDate(num);
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(timeVal)) {
        const [y, m, d] = timeVal.split('-').map(Number);
        const dateObj = new Date(y, m - 1, d);
        return dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
      const d = new Date(timeVal);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
      return timeVal;
    }
    return String(timeVal);
  } catch (e) {
    return String(timeVal);
  }
}
