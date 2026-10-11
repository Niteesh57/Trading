/**
 * Modular Indicators Hub
 * Master entry point for all mathematical, quantitative, and technical analysis indicators.
 */

// Mathematical primitives & normalizers
export * from './math/basic';
export * from './math/normalizers';

// Quantitative & Academic models
export * from './modules/quant/valeyreOptimalTrend';

// Master Registry
export * from './registry';

// Main engine calculations (re-exported from core engine)
export { calculateIndicator, getIndicatorChartSeries } from '../utils/indicatorsEngine';
