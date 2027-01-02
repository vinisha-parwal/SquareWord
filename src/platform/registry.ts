import type { EarnedKeepsake } from './milestones';
import type { PlatformPrefs } from './storage';

export interface GameSummary {
  gameId: string;
  title: string;
  sectionLabel: string;
  todayStatus: 'not_started' | 'in_progress' | 'won' | 'lost';
  todayResultLabel: string;
  currentStreak: number;
  maxStreak: number;
  played: number;
  won: number;
  keepsakes: EarnedKeepsake[];
  /** Optional quick visual callback for keepsake certificates. */
  renderMilestoneCard?: (days: number, title: string, roman: string, earnedDateId: string, editionNo: number) => void;
}

export interface PlatformContext {
  getTodayId: () => string;
  getPrefs: () => PlatformPrefs;
  onStateUpdated: () => void;
  openKeepsakes: () => void;
  openHelp: () => void;
  showNotice: (message: string) => void;
}

export interface MountedGame {
  /** Called when the local date turns over while the tab stays open. */
  onDateChange: (newDateId: string, prevDateId: string) => void;
  /** Called when another tab updates localStorage for this game. */
  onExternalStorageChange: () => void;
  /** Called when high-contrast / penName / sound prefs change. */
  onPrefsChange: (prefs: PlatformPrefs) => void;
  /** Clean up keyboard listeners, timers, and DOM references. */
  destroy: () => void;
}

export interface GameDefinition {
  id: string;
  title: string;
  sectionLabel: string;
  tagline: string;
  description: string;
  mount: (container: HTMLElement, ctx: PlatformContext) => MountedGame;
  getSummary: (todayId: string) => GameSummary;
}

export interface UpcomingColumn {
  title: string;
  sectionLabel: string;
  description: string;
}

/**
 * Planned columns shown subtly on the Editions Index so readers know
 * the paper can grow without cluttering the daily game screen.
 */
export const UPCOMING_COLUMNS: UpcomingColumn[] = [
  {
    title: 'Mental Math',
    sectionLabel: 'Number Press',
    description: 'Quick daily arithmetic sprints — sharpen your head without a calculator.',
  },
  {
    title: 'Margin',
    sectionLabel: 'Word Ladder',
    description: 'Step from one headline word to another, one letter at a time.',
  },
];
