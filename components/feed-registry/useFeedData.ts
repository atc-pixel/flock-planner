'use client';

import { useCallback, useEffect, useState } from 'react';
import { startOfDay } from 'date-fns';
import {
  collection, doc, DocumentData, getAggregateFromServer, getDocs, orderBy, query, Query, sum, Timestamp, where, writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Flock } from '@/lib/utils';
import { buildColumns, dayKey, FeedCell, FeedField, flockCoopOn, FlockColumn } from './feedModel';

export type FlockFeedData = {
  cells: Map<string, FeedCell>; // dayKey -> saved feed log
  mortalityBeforeView: number; // sum of mortality from hatch to viewStart (server-side aggregate)
  mortalityByDay: Map<string, number>; // inside the view only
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

/**
 * Loads only what the view needs: flocks, feed logs in the window, and per visible flock
 * the mortality before the window as one aggregate plus daily mortality inside the window.
 * (Previously the page downloaded every daily_logs document.)
 */
export function useFeedData(viewStart: Date, viewEnd: Date) {
  const [columns, setColumns] = useState<FlockColumn[]>([]);
  const [data, setData] = useState<Map<string, FlockFeedData>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const flockSnap = await getDocs(collection(db, 'flocks'));
      const cols = buildColumns(flockSnap.docs.map((d) => toFlock(d.id, d.data())), viewStart, viewEnd);

      const feedSnap = await getDocs(
        query(
          collection(db, 'feed_logs'),
          where('date', '>=', Timestamp.fromDate(startOfDay(viewStart))),
          where('date', '<=', Timestamp.fromDate(startOfDay(viewEnd))),
          orderBy('date', 'asc')
        )
      );
      const feedByFlock = new Map<string, Map<string, FeedCell>>();
      feedSnap.forEach((d) => {
        const x = d.data();
        if (!x.flockId || !x.date?.toDate) return;
        const m = feedByFlock.get(x.flockId) ?? new Map<string, FeedCell>();
        m.set(dayKey(x.date.toDate()), {
          logId: d.id,
          producedFeed: Number(x.producedFeed) || 0,
          currentFeed: x.currentFeed ?? null,
          dirty: [],
        });
        feedByFlock.set(x.flockId, m);
      });

      const entries = await Promise.all(
        cols.map(async ({ flock }) => {
          const hatch = startOfDay(flock.hatchDate);
          const base = query(collection(db, 'daily_logs'), where('flockId', '==', flock.id));
          let before = 0;
          if (hatch < viewStart) {
            const beforeQ = query(base, where('date', '>=', hatch), where('date', '<', startOfDay(viewStart)));
            before = await sumMortality(beforeQ);
          }
          const inView = await getDocs(
            query(base, where('date', '>=', hatch > viewStart ? hatch : startOfDay(viewStart)), where('date', '<=', viewEnd))
          );
          const byDay = new Map<string, number>();
          inView.forEach((d) => {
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

      setColumns(cols);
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

  return { columns, data, loading, error, reload: load, save };
}
