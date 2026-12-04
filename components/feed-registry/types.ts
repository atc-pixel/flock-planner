import type { DayPhase, FeedField } from './feedModel';

/** Stored shape of a feed_logs document (one per flock per day). */
export type FeedLog = {
  id?: string;
  flockId: string; // The flock the feed belongs to
  coopId: string; // Building the flock was in on that day (derived from the planner)
  date: Date;
  producedFeed: number; // Produced feed (kg)
  currentFeed: number | null; // Feed in stock (kg); null = not entered
};

/** One flock's three cells (Yapılan / Mevcut / Ortalama) on one day, ready to render. */
export type RowCell = {
  slotId: string; // building column
  flockId: string; // '' when the building is empty
  phase: DayPhase;
  transferDay: boolean;
  coopId: string;
  producedFeed: number | null;
  currentFeed: number | null;
  consumption: number | null;
  negative: boolean;
  dirty: FeedField[];
};
