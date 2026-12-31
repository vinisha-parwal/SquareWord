/**
 * Shared editorial streak milestones ("Reader's Proofs").
 * Designed to feel like quiet newspaper subscriber citations rather than loud trophies.
 */

export interface MilestoneDefinition {
  days: number;
  title: string;
  roman: string;
  note: string;
}

export const STREAK_MILESTONES: MilestoneDefinition[] = [
  {
    days: 3,
    title: 'Regular Reader',
    roman: 'III',
    note: 'Three consecutive mornings at the desk.',
  },
  {
    days: 7,
    title: 'Weekly Fold',
    roman: 'VII',
    note: 'A full week of daily editions, kept unbroken.',
  },
  {
    days: 14,
    title: 'Fortnightly',
    roman: 'XIV',
    note: 'Two steady weeks of ink and patience.',
  },
  {
    days: 30,
    title: 'Subscriber',
    roman: 'XXX',
    note: 'Thirty mornings counted on the masthead.',
  },
  {
    days: 50,
    title: 'Columnist',
    roman: 'L',
    note: 'Half a hundred editions filed in sequence.',
  },
  {
    days: 100,
    title: "Editor's Desk",
    roman: 'C',
    note: 'One hundred days in quiet company.',
  },
  {
    days: 365,
    title: 'Archivist',
    roman: 'CCCLXV',
    note: 'A complete volume of the paper.',
  },
];

export interface EarnedKeepsake {
  gameId: string;
  gameTitle: string;
  days: number;
  title: string;
  roman: string;
  earnedDateId: string;
  editionNumber: number;
}

export function getExactMilestone(days: number): MilestoneDefinition | undefined {
  return STREAK_MILESTONES.find((m) => m.days === days);
}

export function getHighestUnlockedMilestone(
  streak: number,
): MilestoneDefinition | undefined {
  let found: MilestoneDefinition | undefined;
  for (const m of STREAK_MILESTONES) {
    if (streak >= m.days) found = m;
  }
  return found;
}

export function getNextMilestone(streak: number): MilestoneDefinition | undefined {
  return STREAK_MILESTONES.find((m) => m.days > streak);
}
