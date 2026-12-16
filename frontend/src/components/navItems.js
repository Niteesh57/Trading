import { Activity, Briefcase, CalendarDays, Flame, LayoutGrid, Sparkles, Users } from 'lucide-react';

/** Top-level views, shared by the header nav (desktop) and the bottom tab bar (phones/tablets). */
export const NAV_VIEWS = [
  { value: 'assistant', label: 'Assistant', icon: Sparkles, hint: 'nav_assistant' },
  { value: 'indices', label: 'Indices', icon: Activity, hint: 'nav_indices' },
  { value: 'scanner', label: 'Scanner', icon: Flame, hint: 'nav_scanner' },
  { value: 'calendar', label: 'Events', icon: CalendarDays, hint: 'nav_calendar' },
  { value: 'universe', label: 'Universe', icon: LayoutGrid, hint: 'nav_universe' },
  { value: 'investors', label: 'Profiles', icon: Users, hint: 'nav_investors' },
  { value: 'portfolio', label: 'Portfolio', icon: Briefcase, hint: 'nav_portfolio' },
];

export const TOP_LEVEL_VIEWS = NAV_VIEWS.map((v) => v.value);
