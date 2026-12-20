import { Activity, Briefcase, CalendarDays, Flame, LayoutGrid, Sparkles, Users } from 'lucide-react';

/** Top-level views, shared by the header nav (desktop) and the bottom tab bar (phones/tablets). */
export const NAV_VIEWS = [
  { value: 'indices', label: 'Indices', icon: Activity, hint: 'nav_indices' },
  { value: 'scanner', label: 'Scanner', icon: Flame, hint: 'nav_scanner' },
  { value: 'assistant', label: 'Super Formula', icon: Sparkles, hint: 'nav_assistant' },
  { value: 'calendar', label: 'Events', icon: CalendarDays, hint: 'nav_calendar' },
  { value: 'universe', label: 'Universe', icon: LayoutGrid, hint: 'nav_universe' },
  { value: 'investors', label: 'Profiles', icon: Users, hint: 'nav_investors' },
  { value: 'portfolio', label: 'Portfolio', icon: Briefcase, hint: 'nav_portfolio' },
];

export const TOP_LEVEL_VIEWS = NAV_VIEWS.map((v) => v.value);

const byValue = Object.fromEntries(NAV_VIEWS.map((v) => [v.value, v]));

/** The header shows the pages in these groups, with a divider between them. */
export const NAV_GROUPS = [
  { label: 'Markets', views: ['indices', 'scanner', 'calendar', 'universe'].map((v) => byValue[v]) },
  { label: 'Research', views: ['assistant', 'investors'].map((v) => byValue[v]) },
  { label: 'My money', views: ['portfolio'].map((v) => byValue[v]) },
];
