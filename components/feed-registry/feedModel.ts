// Pure logic for the flock-based feed registry. No Firestore here.
import { addDays, format, startOfDay } from 'date-fns';
import { Flock, INITIAL_COOPS } from '@/lib/utils';

export const VIEW_PAST_DAYS = 70;
export const VIEW_FUTURE_DAYS = 7;
/** Preparation feed can be entered this many days before the flock's hatch date. */
export const PREP_DAYS = 10;

export const dayKey = (d: Date) => format(startOfDay(d), 'yyyy-MM-dd');

export type FeedField = 'producedFeed' | 'currentFeed';

export type FeedCell = {
  logId?: string;
  producedFeed: number;
  currentFeed: number | null;
  dirty: FeedField[];
};

export type DayPhase = 'none' | 'prep' | 'chick' | 'hen';

export type FlockColumn = {
  flock: Flock;
  firstDay: Date; // hatch - PREP_DAYS
  lastDay?: Date; // closedDate
};

/** Building (coop) the flock is in on a given day, from the planner's transfer date. */
export function flockCoopOn(flock: Flock, date: Date): string {
  const inChick = flock.transferDate && startOfDay(date) < startOfDay(flock.transferDate);
  return (inChick ? flock.chickCoopId : undefined) || flock.coopId;
}

export function phaseOn(col: FlockColumn, date: Date): DayPhase {
  const d = startOfDay(date);
  if (d < col.firstDay || (col.lastDay && d > col.lastDay)) return 'none';
  if (d < startOfDay(col.flock.hatchDate)) return 'prep';
  const t = col.flock.transferDate;
  if (t && d < startOfDay(t)) return col.flock.chickCoopId ? 'chick' : 'hen';
  return 'hen';
}

export const isTransferDay = (flock: Flock, date: Date) =>
  !!flock.transferDate && dayKey(flock.transferDate) === dayKey(date);

/** One fixed column per building: T1..T6, C1, C2. */
export type CoopSlot = { coopId: string; coopName: string; col?: FlockColumn };

/**
 * Active (not closed) flocks placed in the building they are in today, per the planner.
 * A flock's whole feed history follows it: after transfer it shows under the hen building.
 * Closed flocks are not shown here (their feed history will live on the production card).
 */
export function buildSlots(flocks: Flock[], viewEnd: Date, today = new Date()): CoopSlot[] {
  const cols: FlockColumn[] = flocks
    .filter((f) => f.hatchDate && !f.closedDate)
    .map((f) => ({ flock: f, firstDay: startOfDay(addDays(f.hatchDate, -PREP_DAYS)) }))
    .filter((c) => c.firstDay <= viewEnd)
    .sort((a, b) => +a.flock.hatchDate - +b.flock.hatchDate); // older occupant first

  return INITIAL_COOPS.map((coop) => {
    const here = cols.filter((c) => flockCoopOn(c.flock, today) === coop.id);
    if (here.length > 1) console.warn(`Feed registry: ${coop.id} has ${here.length} active flocks; showing ${here[0].flock.name}`);
    return { coopId: coop.id, coopName: coop.id, col: here[0] };
  });
}

/** Birds alive at the end of each day (same rule as the production card). */
export function birdsByDay(
  flock: Flock,
  mortalityBeforeView: number,
  mortalityByDay: Map<string, number>,
  days: Date[]
): Map<string, number> {
  const out = new Map<string, number>();
  let running = (flock.initialCount || 0) - mortalityBeforeView;
  const hatch = startOfDay(flock.hatchDate);
  for (const d of days) {
    const k = dayKey(d);
    if (d < hatch) continue;
    running -= mortalityByDay.get(k) ?? 0;
    out.set(k, Math.max(0, running));
  }
  return out;
}

export type ConsumptionCell = { value: number | null; negative: boolean };

/**
 * Average consumption (g / bird / day) between two 'Mevcut' readings of the same flock:
 * (start stock + produced in between - end stock) / days / birds at the midpoint.
 * An interval never crosses the transfer day (silo changes).
 */
export function consumptionForColumn(
  col: FlockColumn,
  days: Date[],
  cells: Map<string, FeedCell>,
  birds: Map<string, number>
): Map<string, ConsumptionCell> {
  const out = new Map<string, ConsumptionCell>();
  let lastIdx = -1;
  let lastStock: number | null = null;

  for (let j = 0; j < days.length; j++) {
    const day = days[j];
    if (isTransferDay(col.flock, day)) {
      lastIdx = -1;
      lastStock = null;
    }
    const stock = cells.get(dayKey(day))?.currentFeed ?? null;
    if (stock === null || phaseOn(col, day) === 'none') continue;

    if (lastIdx >= 0 && lastStock !== null) {
      let produced = 0;
      for (let k = lastIdx; k < j; k++) produced += cells.get(dayKey(days[k]))?.producedFeed || 0;
      const span = j - lastIdx;
      const consumed = lastStock + produced - stock;
      const mid = birds.get(dayKey(days[lastIdx + Math.floor(span / 2)])) ?? 0;
      const cell: ConsumptionCell =
        consumed < 0
          ? { value: null, negative: true }
          : { value: mid > 0 ? (consumed * 1000) / span / mid : null, negative: false };
      for (let k = lastIdx; k < j; k++) out.set(dayKey(days[k]), cell);
    }
    lastIdx = j;
    lastStock = stock;
  }
  return out;
}

/** Mean of the consumption values over the last n days up to today (header summary). */
export function recentAverage(cons: Map<string, ConsumptionCell>, days: Date[], n = 7): number | null {
  const today = startOfDay(new Date());
  const vals = days
    .filter((d) => d <= today && d > addDays(today, -n))
    .map((d) => cons.get(dayKey(d))?.value)
    .filter((v): v is number => typeof v === 'number');
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
