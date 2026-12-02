// lib/dailyLogs.ts
// Single source of truth for "one daily_logs document per flock per day".
//
// Doc ID convention: `${flockId}_${yyyy-MM-dd}` (local day).
// Legacy documents (created before this helper) have random IDs. Writers must
// reuse an existing doc for that day instead of creating a second one, so every
// write goes through resolveDailyLogIds() right before saving (fresh read, not
// cached UI state).
import { addDays, format, startOfDay } from "date-fns";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";

export const DAILY_LOGS = "daily_logs";

export function dayKey(date: Date): string {
  return format(startOfDay(date), "yyyy-MM-dd");
}

export function dailyLogDocId(flockId: string, date: Date): string {
  return `${flockId}_${dayKey(date)}`;
}

/**
 * Returns dayKey -> docId to write to for the given flock and days.
 * - Deterministic ID wins if that doc exists.
 * - Otherwise an existing legacy (random ID) doc for that day is reused.
 * - Otherwise the deterministic ID is returned, so two concurrent first-time
 *   saves for the same day land on the same document.
 */
export async function resolveDailyLogIds(
  flockId: string,
  dates: Date[]
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (dates.length === 0) return result;

  const times = dates.map((d) => startOfDay(d).getTime());
  const from = new Date(Math.min(...times));
  const to = addDays(new Date(Math.max(...times)), 1);

  // Same (flockId ASC, date ASC) index the production table already uses.
  const snap = await getDocs(
    query(
      collection(db, DAILY_LOGS),
      where("flockId", "==", flockId),
      where("date", ">=", from),
      where("date", "<", to)
    )
  );

  const existingByDay = new Map<string, string[]>();
  snap.forEach((d) => {
    const raw = d.data().date;
    if (!raw?.toDate) return;
    const key = dayKey(raw.toDate());
    const list = existingByDay.get(key) ?? [];
    list.push(d.id);
    existingByDay.set(key, list);
  });

  for (const date of dates) {
    const key = dayKey(date);
    const deterministic = dailyLogDocId(flockId, date);
    const existing = existingByDay.get(key) ?? [];
    if (existing.includes(deterministic) || existing.length === 0) {
      result.set(key, deterministic);
    } else {
      result.set(key, existing[0]);
    }
  }
  return result;
}

export async function resolveDailyLogId(flockId: string, date: Date): Promise<string> {
  const map = await resolveDailyLogIds(flockId, [date]);
  return map.get(dayKey(date)) ?? dailyLogDocId(flockId, date);
}
