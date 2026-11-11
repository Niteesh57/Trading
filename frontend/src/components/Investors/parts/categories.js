/** Short filter labels for backend investor categories. Unknown categories fall back to their raw name. */
export const FRIENDLY_CATEGORY_LABELS = {
  All: 'All categories',
  'Trump Administration': 'Trump admin',
  'Trump Family': 'Trump family',
  'Trump-Linked Company': 'Trump-linked cos',
  'Trump Inner Circle': 'Trump circle',
  'Federal Reserve': 'Federal Reserve',
  'Institutional Investor': 'Institutions',
  'US Politician': 'Congress',
  Politician: 'Congress',
  'S&P 500 Executive': 'S&P 500 execs',
  'Corporate Insider': 'Insiders',
  'White House': 'White House',
  'Tech Titan': 'Tech founders',
  Superinvestor: 'Superinvestors',
  'Wall Street Leader': 'Wall Street',
  'Financial Analyst': 'Analysts',
  Executive: 'Executives',
};

export const categoryLabel = (id) => FRIENDLY_CATEGORY_LABELS[id] || id;

/** Used until the live category counts load. */
export const INITIAL_CATEGORIES = [
  'All',
  'Trump Administration',
  'Trump Family',
  'Federal Reserve',
  'Institutional Investor',
  'Trump-Linked Company',
  'Politician',
  'S&P 500 Executive',
  'Corporate Insider',
  'White House',
  'Tech Titan',
  'Superinvestor',
  'Wall Street Leader',
].map((id) => ({ id, label: categoryLabel(id) }));

export const PAGE_SIZES = [12, 24, 48];

export const TYPE_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'INDIVIDUAL', label: 'Individuals' },
  { value: 'INSTITUTIONAL', label: 'Institutions' },
];

/** Keyboard activation for role="button" containers (Enter / Space on the container itself). */
export function onKeyActivate(handler) {
  return (e) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handler();
    }
  };
}
