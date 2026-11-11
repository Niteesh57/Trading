/** Map an analyst grade string (e.g. "Outperform", "Sell") to a Badge variant. */
export function gradeVariant(grade = '') {
  const g = String(grade).toLowerCase();
  if (/(strong buy|buy|outperform|overweight|accumulate|positive|add)/.test(g)) return 'gain';
  if (/(sell|underperform|underweight|reduce|negative)/.test(g)) return 'loss';
  if (/(hold|neutral|equal|market perform|in-line|sector perform|peer perform)/.test(g)) return 'warn';
  return 'outline';
}

/** Map a technical verdict ("STRONG BUY", "SELL", …) to a Badge variant. */
export function verdictVariant(v = '') {
  const s = String(v).toUpperCase();
  if (s.includes('BUY')) return 'gain';
  if (s.includes('SELL')) return 'loss';
  return 'outline';
}
