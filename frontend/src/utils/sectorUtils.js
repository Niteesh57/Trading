import {
  Cpu,
  Landmark,
  HeartPulse,
  ShoppingBag,
  ShoppingCart,
  Factory,
  Zap,
  Layers,
  Home,
  Radio,
  Power,
  Compass
} from 'lucide-react';

/**
 * Standard GICS Industry Sectors configuration with professional Lucide icons and colors.
 */
export const GICS_SECTORS = [
  {
    id: 'Information Technology',
    name: 'Information Technology',
    shortName: 'Info Tech',
    icon: Cpu,
    color: '#2563eb',
    bgColor: 'rgba(37, 99, 235, 0.1)',
  },
  {
    id: 'Financials',
    name: 'Financials',
    shortName: 'Financials',
    icon: Landmark,
    color: '#059669',
    bgColor: 'rgba(5, 150, 105, 0.1)',
  },
  {
    id: 'Health Care',
    name: 'Health Care',
    shortName: 'Healthcare',
    icon: HeartPulse,
    color: '#e11d48',
    bgColor: 'rgba(225, 29, 72, 0.1)',
  },
  {
    id: 'Consumer Discretionary',
    name: 'Consumer Discretionary',
    shortName: 'Cons. Discretionary',
    icon: ShoppingBag,
    color: '#d97706',
    bgColor: 'rgba(217, 119, 6, 0.1)',
  },
  {
    id: 'Consumer Staples',
    name: 'Consumer Staples',
    shortName: 'Cons. Staples',
    icon: ShoppingCart,
    color: '#0891b2',
    bgColor: 'rgba(8, 145, 178, 0.1)',
  },
  {
    id: 'Industrials',
    name: 'Industrials',
    shortName: 'Industrials',
    icon: Factory,
    color: '#4f46e5',
    bgColor: 'rgba(79, 70, 229, 0.1)',
  },
  {
    id: 'Energy',
    name: 'Energy',
    shortName: 'Energy',
    icon: Zap,
    color: '#ea580c',
    bgColor: 'rgba(234, 88, 12, 0.1)',
  },
  {
    id: 'Materials',
    name: 'Materials',
    shortName: 'Materials',
    icon: Layers,
    color: '#8b5cf6',
    bgColor: 'rgba(139, 92, 246, 0.1)',
  },
  {
    id: 'Real Estate',
    name: 'Real Estate',
    shortName: 'Real Estate',
    icon: Home,
    color: '#0d9488',
    bgColor: 'rgba(13, 148, 136, 0.1)',
  },
  {
    id: 'Communication Services',
    name: 'Communication Services',
    shortName: 'Communication',
    icon: Radio,
    color: '#7c3aed',
    bgColor: 'rgba(124, 58, 237, 0.1)',
  },
  {
    id: 'Utilities',
    name: 'Utilities',
    shortName: 'Utilities',
    icon: Power,
    color: '#16a34a',
    bgColor: 'rgba(22, 163, 74, 0.1)',
  },
];

/**
 * Normalizes sector strings across different data providers and DB variants.
 */
export function normalizeSector(sector) {
  if (!sector) return '';
  const s = sector.trim().toLowerCase();
  if (s.includes('tech') || s.includes('information')) return 'technology';
  if (s.includes('financ') || s.includes('bank')) return 'financials';
  if (s.includes('health') || s.includes('pharma') || s.includes('biotech')) return 'healthcare';
  if (s.includes('discretionary') || s.includes('cyclical')) return 'consumer discretionary';
  if (s.includes('staple') || s.includes('defensive')) return 'consumer staples';
  if (s.includes('industr')) return 'industrials';
  if (s.includes('energ') || s.includes('oil') || s.includes('gas')) return 'energy';
  if (s.includes('material')) return 'materials';
  if (s.includes('estate') || s.includes('reit')) return 'real estate';
  if (s.includes('communicat') || s.includes('telecom')) return 'communication';
  if (s.includes('utilit')) return 'utilities';
  return s;
}

/**
 * Robust matching between a stock's sector and a filter sector.
 */
export function matchesSector(stockSector, filterSector) {
  if (!filterSector || filterSector === 'All') return true;
  if (!stockSector) return false;
  const normStock = normalizeSector(stockSector);
  const normFilter = normalizeSector(filterSector);
  if (normStock === normFilter) return true;
  const lowerStock = stockSector.toLowerCase();
  const lowerFilter = filterSector.toLowerCase();
  return lowerStock.includes(lowerFilter) || lowerFilter.includes(lowerStock);
}

/**
 * Computes counts of stocks per sector in a given stocks list.
 */
export function computeSectorCounts(stocks = []) {
  const counts = {};
  GICS_SECTORS.forEach((sec) => {
    counts[sec.name] = 0;
  });

  stocks.forEach((stock) => {
    if (!stock.sector) return;
    for (const sec of GICS_SECTORS) {
      if (matchesSector(stock.sector, sec.name)) {
        counts[sec.name] = (counts[sec.name] || 0) + 1;
        break;
      }
    }
  });

  return counts;
}
