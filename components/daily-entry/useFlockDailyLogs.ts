"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DAILY_LOGS, dayKey } from "@/lib/dailyLogs";
import type { DailyLogValues } from "./preview";

type Snapshot = { flockId: string; logsByDay: Map<string, DailyLogValues>; error: string | null };
const EMPTY = new Map<string, DailyLogValues>();

/** Live daily_logs of one flock, keyed by local day (yyyy-MM-dd). */
export function useFlockDailyLogs(flockId: string) {
  const [snap, setSnap] = useState<Snapshot | null>(null);

  useEffect(() => {
    if (!flockId) return;
    // Same (flockId, date) query/index as the production card.
    const q = query(collection(db, DAILY_LOGS), where("flockId", "==", flockId), orderBy("date", "asc"));
    return onSnapshot(
      q,
      (s) => {
        const map = new Map<string, DailyLogValues>();
        s.forEach((d) => {
          const data = d.data();
          if (!data.date?.toDate) return;
          map.set(dayKey(data.date.toDate()), {
            mortality: data.mortality,
            eggCount: data.eggCount,
            brokenEggCount: data.brokenEggCount,
            dirtyEggCount: data.dirtyEggCount,
            avgWeight: data.avgWeight ?? undefined,
          });
        });
        setSnap({ flockId, logsByDay: map, error: null });
      },
      (e) => setSnap({ flockId, logsByDay: EMPTY, error: String(e?.message ?? e) })
    );
  }, [flockId]);

  // Data from a previously selected flock is never shown.
  const current = snap && snap.flockId === flockId ? snap : null;
  return {
    logsByDay: current?.logsByDay ?? EMPTY,
    loading: !!flockId && !current,
    error: current?.error ?? null,
  };
}
