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
