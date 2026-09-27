/**
 * Financial Metrics Semantic Analysis Utilities
 * 
 * Classifies financial statement line items (Income Statement, Balance Sheet, Cash Flow)
 * into "higher is better" vs "lower is better" (risky when increased, favorable when decreased).
 */

/**
 * Checks if a metric is an expense, liability, debt, or risk-associated item where
 * an increase represents higher risk / cost, and a decrease is favorable for the company.
 * 
 * @param {string} metricName - Line item name from the statement
 * @param {string} statementType - 'income_statement', 'balance_sheet', or 'cash_flow'
 * @returns {boolean} True if lower value is better (higher is risky/adverse)
 */
export function isRiskOrExpenseMetric(metricName = '', statementType = '') {
  if (!metricName) return false;
  const name = metricName.toLowerCase().trim();

  // 1. Explicit Whitelist: Positive / Equity / Asset / Inflow items that may contain "debt", "tax", or "expense"
  if (
    name.includes('stockholder') ||
    name.includes('shareholder') ||
    name.includes('equity') ||
    name.includes('working capital') ||
    name.includes('net interest income') ||
    name.includes('interest income') ||
    name.includes('tax benefit') ||
    name.includes('tax credit') ||
    name.includes('repayment of debt') ||
    name.includes('reduction of debt') ||
    name.includes('debt repayment')
  ) {
    return false;
  }

  // 2. Risk / Expense / Debt / Liability keywords (Lower is better, Higher is risky)
  const riskKeywords = [
    // Debt & Borrowings
    'debt',
    'borrowing',
    'commercial paper',
    'capital lease obligation',
    'credit facility',
    'credit line',
    'notes payable',
    'loans payable',

    // Liabilities & Payables
    'liability',
    'liabilities',
    'payable',
    'payables',
    'deferred liability',
    'accrued expenses',
    'other current liabilities',

    // Costs & Operating Expenses
    'cost of revenue',
    'reconciled cost of revenue',
    'cost of goods',
    'operating expense',
    'operating expenses',
    'total expenses',
    'selling general',
    'sg&a',
    'sga',
    'research and development',
    'r&d',
    'overhead',
    'administrative expense',

    // Financing Costs & Taxes
    'interest expense',
    'non operating interest expense',
    'tax provision',
    'tax effect',
    'income tax expense',
    'tax rate',

    // Charges, Write-offs & Losses
    'impairment',
    'write-off',
    'write off',
    'restructuring',
    'unusual items',
    'total unusual items',
    'special charges',
    'amortization',
    'reconciled depreciation',
    'depreciation',
  ];

  return riskKeywords.some((keyword) => name.includes(keyword));
}

/**
 * Computes trend, directional arrow, and financial sentiment for a metric compared to prior period.
 * 
 * Rules:
 * - Improvement / Favorable:
 *   - Normal metric went UP: Green Up Arrow (↑)
 *   - Risk/Debt/Expense went DOWN: Green Down Arrow (↓)
 * - Risky / Adverse:
 *   - Risk/Debt/Expense went UP: Red Up Arrow (↑)
 *   - Normal metric went DOWN: Red Down Arrow (↓)
 * - If no previous period or invalid data: returns null
 * 
 * @param {string} metricName - Name of the metric
 * @param {number|string} currentVal - Current period value
 * @param {number|string} prevVal - Previous period value
 * @param {string} statementType - Statement category
 * @returns {object|null} Trend details or null if no comparison available
 */
export function getFinancialMetricTrend(metricName, currentVal, prevVal, statementType = '') {
  if (
    currentVal === null ||
    currentVal === undefined ||
    prevVal === null ||
    prevVal === undefined ||
    currentVal === '' ||
    prevVal === ''
  ) {
    return null;
  }

  const cur = Number(currentVal);
  const prev = Number(prevVal);

  if (isNaN(cur) || isNaN(prev)) {
    return null;
  }

  const delta = cur - prev;
  // If no change or difference is practically 0
  if (Math.abs(delta) < 0.00001) {
    return null;
  }

  const isLowerBetter = isRiskOrExpenseMetric(metricName, statementType);
  const isUp = delta > 0;
  const pctChange = prev !== 0 ? (delta / Math.abs(prev)) * 100 : null;

  if (isUp) {
    if (isLowerBetter) {
      // UP + RISKY/EXPENSE -> RED UP ARROW
      return {
        direction: 'up',
        sentiment: 'risky',
        color: '#ef4444',
        bgColor: 'rgba(239, 68, 68, 0.1)',
        borderColor: 'rgba(239, 68, 68, 0.3)',
        label: 'Increased (Risky / Elevated Cost or Debt)',
        badgeClass: 'financial-trend-risky-up',
        delta,
        pctChange,
        isLowerBetter: true,
      };
    } else {
      // UP + BENEFICIAL/GROWTH -> GREEN UP ARROW
      return {
        direction: 'up',
        sentiment: 'beneficial',
        color: '#10b981',
        bgColor: 'rgba(16, 185, 129, 0.1)',
        borderColor: 'rgba(16, 185, 129, 0.3)',
        label: 'Increased (Improved / Growth)',
        badgeClass: 'financial-trend-growth-up',
        delta,
        pctChange,
        isLowerBetter: false,
      };
    }
  } else {
    // Value decreased (delta < 0)
    if (isLowerBetter) {
      // DOWN + FAVORABLE (Cost/Debt cut) -> GREEN DOWN ARROW
      return {
        direction: 'down',
        sentiment: 'beneficial',
        color: '#10b981',
        bgColor: 'rgba(16, 185, 129, 0.1)',
        borderColor: 'rgba(16, 185, 129, 0.3)',
        label: 'Decreased (Favorable / Cost or Debt Trimmed)',
        badgeClass: 'financial-trend-trim-down',
        delta,
        pctChange,
        isLowerBetter: true,
      };
    } else {
      // DOWN + ADVERSE (Revenue/Income declined) -> RED DOWN ARROW
      return {
        direction: 'down',
        sentiment: 'adverse',
        color: '#ef4444',
        bgColor: 'rgba(239, 68, 68, 0.1)',
        borderColor: 'rgba(239, 68, 68, 0.3)',
        label: 'Decreased (Decline / Adverse)',
        badgeClass: 'financial-trend-decline-down',
        delta,
        pctChange,
        isLowerBetter: false,
      };
    }
  }
}
