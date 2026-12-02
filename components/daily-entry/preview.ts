// Pure helpers for the manual entry: what will be written, and how the
// production card (verim kartı) will look afterwards. Calculations mirror
// components/production/ProductionTable.tsx so the preview matches the card.
import { addDays, differenceInWeeks, eachDayOfInterval, startOfDay } from "date-fns";
import { dayKey } from "@/lib/dailyLogs";
import type { Flock } from "@/lib/utils";
import type { ParsedSlip } from "./types";
import { deriveDaily, isDash } from "./utils";

export type DailyLogValues = {
  mortality?: number;
  eggCount?: number;
  brokenEggCount?: number;
  dirtyEggCount?: number;
  avgWeight?: number;
};
export type PatchField = keyof DailyLogValues;

/** Only fields the user actually filled are written; blank fields keep the saved value. */
export function buildSlipPatch(slip: ParsedSlip, mortalityInput: string): DailyLogValues {
  const d = deriveDaily(slip);
  const patch: DailyLogValues = {};
  const anyFloor = slip.rows.some((r) => !isDash(r.solid) || !isDash(r.dirty) || !isDash(r.broken));
  const anyDirty = slip.rows.some((r) => !isDash(r.dirty)) || !isDash(slip.back.dirty);
  const anyBroken = slip.rows.some((r) => !isDash(r.broken)) || !isDash(slip.back.broken);

  if (anyFloor) patch.eggCount = d.eggCount;
  if (anyDirty) patch.dirtyEggCount = d.dirtyEggCount;
  if (anyBroken) patch.brokenEggCount = d.brokenEggCount;
  if (d.avgWeight != null) patch.avgWeight = d.avgWeight;
  const m = mortalityInput.trim();
  if (m !== "" && Number.isFinite(Number(m))) patch.mortality = Math.max(0, Math.trunc(Number(m)));
  return patch;
}

export function hasSolids(slip: ParsedSlip): boolean {
  return slip.rows.some((r) => !isDash(r.solid));
}

export type PreviewRow = {
  date: Date;
  ageInWeeks: number;
  currentBirds: number;
  mortality: number;
  eggCount: number;
  goodCount: number;
  brokenEggCount: number;
  dirtyEggCount: number;
  avgWeight: number;
  yield: number;
  brokenRate: number;
  dirtyRate: number;
  hasLog: boolean;
  isTarget: boolean;
  isToday: boolean;
  /** true when days are skipped between the previous row and this one */
  gapBefore: boolean;
  /** For the target row: fields the save will change, with their current saved value. */
  changes: Partial<Record<PatchField, number>>;
};

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

export function buildWeekPreview(
  flock: Flock,
  logsByDay: Map<string, DailyLogValues>,
  target: Date,
  patch: DailyLogValues,
  days = 7
): PreviewRow[] {
  const start = startOfDay(flock.hatchDate);
  const targetDay = startOfDay(target);
  if (targetDay < start) return [];
  // 7 days ending at the selected day, plus today (if later) so the latest state is always visible
  const today = startOfDay(new Date());
  const end = today > targetDay ? today : targetDay;
  const windowStart = addDays(targetDay, -(days - 1));
  const targetKey = dayKey(targetDay);
  const todayKey = dayKey(today);

  let population = flock.initialCount || 0;
  const out: PreviewRow[] = [];
  for (const day of eachDayOfInterval({ start, end })) {
    const key = dayKey(day);
    const saved = logsByDay.get(key);
    const isTarget = key === targetKey;
    const v: DailyLogValues = isTarget ? { ...saved, ...patch } : saved ?? {};

    const mortality = num(v.mortality);
    population -= mortality; // same order as the card: subtract the day's deaths first
    if (day < windowStart || (day > targetDay && key !== todayKey)) continue;

    const eggCount = num(v.eggCount);
    const broken = num(v.brokenEggCount);
    const dirty = num(v.dirtyEggCount);
    const changes: PreviewRow["changes"] = {};
    if (isTarget) {
      for (const f of Object.keys(patch) as PatchField[]) {
        if (num(saved?.[f]) !== num(patch[f]) || saved?.[f] === undefined) changes[f] = num(saved?.[f]);
      }
    }
    out.push({
      date: day,
      ageInWeeks: differenceInWeeks(day, flock.hatchDate) + 1,
      currentBirds: population,
      mortality,
      eggCount,
      goodCount: Math.max(0, eggCount - broken - dirty),
      brokenEggCount: broken,
      dirtyEggCount: dirty,
      avgWeight: num(v.avgWeight),
      yield: population > 0 ? (eggCount / population) * 100 : 0,
      brokenRate: eggCount > 0 ? (broken / eggCount) * 100 : 0,
      dirtyRate: eggCount > 0 ? (dirty / eggCount) * 100 : 0,
      hasLog: !!saved || (isTarget && Object.keys(patch).length > 0),
      isTarget,
      isToday: key === todayKey,
      gapBefore: out.length > 0 && dayKey(addDays(day, -1)) !== dayKey(out[out.length - 1].date),
      changes,
    });
  }
  return out;
}
