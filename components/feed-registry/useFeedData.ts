'use client';

import { useCallback, useEffect, useState } from 'react';
import { addDays, startOfDay } from 'date-fns';
import {
  collection, doc, DocumentData, getAggregateFromServer, getDocs, orderBy, query, Query, sum, Timestamp, where, writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Flock } from '@/lib/utils';
import { buildSlots, CoopSlot, dayKey, FeedCell, FeedField, flockCoopOn, FlockColumn, transferOf } from './feedModel';

export type FlockFeedData = {
  cells: Map<string, FeedCell>; // dayKey -> saved feed log
  mortalityBeforeView: number; // sum of mortality from hatch to calcStart (server-side aggregate)
  mortalityByDay: Map<string, number>; // calcStart .. viewEnd
};

export type FeedChange = { flock: Flock; day: Date; values: Partial<Record<FeedField, number | null>> };

function toFlock(id: string, d: DocumentData): Flock {
  return {
    ...d,
    id,
    hatchDate: d.hatchDate?.toDate(),
    transferDate: d.transferDate?.toDate(),
    exitDate: d.exitDate?.toDate(),
    closedDate: d.closedDate?.toDate(),
    moltDate: d.moltDate?.toDate(),
    name: d.name || '#??',
    initialCount: d.initialCount || 0,
    chickCoopId: d.chickCoopId || undefined,
  } as Flock;
}

let aggregateUnavailable = false;

/**
 * Server-side sum needs the composite index (flockId, date, mortality) on daily_logs.
 * Until it exists, fall back to reading the documents (old behaviour, slower).
 */
async function sumMortality(q: Query): Promise<number> {
  if (!aggregateUnavailable) {
    try {
      const agg = await getAggregateFromServer(q, { total: sum('mortality') });
      return agg.data().total ?? 0;
    } catch (e: unknown) {
      if ((e as { code?: string })?.code !== 'failed-precondition') throw e;
      aggregateUnavailable = true;
      console.warn('daily_logs (flockId, date, mortality) index missing; summing on the client.');
    }
  }
  const snap = await getDocs(q);
  let total = 0;
  snap.forEach((d) => (total += Number(d.data().mortality) || 0));
  return total;
}

/** Lookback step when searching the 'Mevcut' reading before the view (readings are ~monthly). */
const LOOKBACK_STEP_DAYS = 35;
const LOOKBACK_MAX_STEPS = 4;

function readFeedDocs(
  docs: { id: string; data: () => DocumentData }[],
  into: Map<string, Map<string, FeedCell>>
) {
  for (const d of docs) {
    const x = d.data();
    if (!x.flockId || !x.date?.toDate) continue;
    const m = into.get(x.flockId) ?? new Map<string, FeedCell>();
    m.set(dayKey(x.date.toDate()), {
      logId: d.id,
      producedFeed: Number(x.producedFeed) || 0,
      currentFeed: x.currentFeed ?? null,
      dirty: [],
    });
    into.set(x.flockId, m);
  }
}

const feedRange = (from: Date, toExclusive: Date) =>
  getDocs(
    query(
      collection(db, 'feed_logs'),
      where('date', '>=', Timestamp.fromDate(startOfDay(from))),
      where('date', '<', Timestamp.fromDate(startOfDay(toExclusive))),
      orderBy('date', 'asc')
    )
  );

/**
 * Loads only what the view needs: flocks, feed logs in the window plus a lookback to the last
 * 'Mevcut' reading before it (so averages are filled from the first row), and per visible flock
 * the mortality before that point as one aggregate plus daily mortality after it.
 */
export function useFeedData(viewStart: Date, viewEnd: Date) {
  const [slots, setSlots] = useState<CoopSlot[]>([]);
  const [data, setData] = useState<Map<string, FlockFeedData>>(new Map());
  const [calcStart, setCalcStart] = useState<Date>(viewStart);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const flockSnap = await getDocs(collection(db, 'flocks'));
      const nextSlots = buildSlots(flockSnap.docs.map((d) => toFlock(d.id, d.data())), viewEnd);
      const cols = nextSlots.map((s) => s.col).filter((c): c is FlockColumn => !!c);

      const feedByFlock = new Map<string, Map<string, FeedCell>>();
      readFeedDocs((await feedRange(viewStart, addDays(viewEnd, 1))).docs, feedByFlock);

      // Lookback: find, per flock, the last 'Mevcut' reading before the view. Not needed before the
      // flock's first day, nor before its transfer (intervals restart on the transfer day).
      const bound = (c: FlockColumn) => {
        const tr = transferOf(c.flock);
        const t = tr && startOfDay(tr);
        return t && t <= viewStart && t > c.firstDay ? t : c.firstDay;
      };
      const anchor = new Map<string, Date>();
      const pending = () => cols.filter((c) => bound(c) < viewStart && !anchor.has(c.flock.id));
      let cursor = viewStart;
      for (let step = 0; step < LOOKBACK_MAX_STEPS && pending().length > 0; step++) {
        const from = addDays(cursor, -LOOKBACK_STEP_DAYS);
        const snap = await feedRange(from, cursor);
        readFeedDocs(snap.docs, feedByFlock);
        for (const c of pending()) {
          const cells = feedByFlock.get(c.flock.id);
          let best: Date | undefined;
          cells?.forEach((cell, k) => {
            const [y, m, d] = k.split('-').map(Number);
            const day = new Date(y, m - 1, d);
            if (cell.currentFeed !== null && day < viewStart && day >= bound(c) && (!best || day > best)) best = day;
          });
          if (best) anchor.set(c.flock.id, best);
        }
        cursor = from;
      }
      const start = [...anchor.values()].reduce((a, b) => (b < a ? b : a), startOfDay(viewStart));

      const entries = await Promise.all(
        cols.map(async ({ flock }) => {
          const hatch = startOfDay(flock.hatchDate);
          const base = query(collection(db, 'daily_logs'), where('flockId', '==', flock.id));
          let before = 0;
          if (hatch < start) {
            before = await sumMortality(query(base, where('date', '>=', hatch), where('date', '<', start)));
          }
          const inRange = await getDocs(
            query(base, where('date', '>=', hatch > start ? hatch : start), where('date', '<=', viewEnd))
          );
          const byDay = new Map<string, number>();
          inRange.forEach((d) => {
            const x = d.data();
            if (x.date?.toDate) byDay.set(dayKey(x.date.toDate()), Number(x.mortality) || 0);
          });
          const value: FlockFeedData = {
            cells: feedByFlock.get(flock.id) ?? new Map(),
            mortalityBeforeView: before,
            mortalityByDay: byDay,
          };
          return [flock.id, value] as const;
        })
      );

      setSlots(nextSlots);
      setCalcStart(start);
      setData(new Map(entries));
    } catch (e: unknown) {
      console.error(e);
      setError(String((e as Error)?.message ?? e));
    } finally {
      setLoading(false);
    }
  }, [viewStart, viewEnd]);

  useEffect(() => {
    load();
  }, [load]);

  /** Writes only the edited fields; one document per flock per day. */
  const save = useCallback(async (changes: FeedChange[]) => {
    if (changes.length === 0) return;
    const times = changes.map((c) => startOfDay(c.day).getTime());
    // Fresh read at save time: reuse a document created meanwhile (another screen/user)
    const fresh = await getDocs(
      query(
        collection(db, 'feed_logs'),
        where('date', '>=', Timestamp.fromDate(new Date(Math.min(...times)))),
        where('date', '<=', Timestamp.fromDate(new Date(Math.max(...times))))
      )
    );
    const existing = new Map<string, string>();
    fresh.forEach((d) => {
      const x = d.data();
      if (x.flockId && x.date?.toDate) existing.set(`${x.flockId}|${dayKey(x.date.toDate())}`, d.id);
    });

    const batch = writeBatch(db);
    for (const c of changes) {
      const k = dayKey(c.day);
      const id = existing.get(`${c.flock.id}|${k}`) ?? `${c.flock.id}_${k}`;
      batch.set(
        doc(db, 'feed_logs', id),
        {
          flockId: c.flock.id,
          coopId: flockCoopOn(c.flock, c.day), // building on that day, from the planner
          date: Timestamp.fromDate(startOfDay(c.day)),
          ...c.values,
        },
        { merge: true }
      );
    }
    await batch.commit();
  }, []);

  return { slots, data, calcStart, loading, error, reload: load, save };
}
