'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDays, eachDayOfInterval, startOfDay } from 'date-fns';
import { FeedToolbar } from './FeedToolbar';
import { ColumnSummary, FeedTableHeader } from './FeedTableHeader';
import { FeedTableRow } from './FeedTableRow';
import { FeedChange, useFeedData } from './useFeedData';
import {
  birdsByDay, consumptionForColumn, ConsumptionCell, dayKey, FeedCell, FeedField, flockCoopOn,
  FlockColumn, isTransferDay, phaseOn, recentAverage, VIEW_FUTURE_DAYS, VIEW_PAST_DAYS,
} from './feedModel';
import type { RowCell } from './types';

type Draft = Partial<Record<FeedField, number | null>>;
/** Unsaved edits: flockId -> dayKey -> changed fields only */
type Edits = Record<string, Record<string, Draft>>;

const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export function FeedTable() {
  const [today] = useState(() => startOfDay(new Date()));
  const [pastDays, setPastDays] = useState(VIEW_PAST_DAYS);
  const viewStart = useMemo(() => addDays(today, -pastDays), [today, pastDays]);
  const viewEnd = useMemo(() => addDays(today, VIEW_FUTURE_DAYS), [today]);
  const days = useMemo(() => eachDayOfInterval({ start: viewStart, end: viewEnd }), [viewStart, viewEnd]);

  const { slots, data, calcStart, loading, error, reload, save } = useFeedData(viewStart, viewEnd);
  const columns = useMemo(() => slots.map((s) => s.col).filter((c): c is FlockColumn => !!c), [slots]);
  // Consumption is computed from the lookback reading on, but only the view rows are shown
  const calcDays = useMemo(
    () => eachDayOfInterval({ start: calcStart < viewStart ? calcStart : viewStart, end: viewEnd }),
    [calcStart, viewStart, viewEnd]
  );
  const [edits, setEdits] = useState<Edits>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Saved values with unsaved edits on top, per flock
  const effective = useMemo(() => {
    const out = new Map<string, Map<string, FeedCell>>();
    for (const { flock } of columns) {
      const saved = data.get(flock.id)?.cells ?? new Map<string, FeedCell>();
      const m = new Map(saved);
      for (const [k, draft] of Object.entries(edits[flock.id] ?? {})) {
        const base = saved.get(k) ?? { producedFeed: 0, currentFeed: null, dirty: [] };
        m.set(k, {
          ...base,
          producedFeed: draft.producedFeed !== undefined ? draft.producedFeed ?? 0 : base.producedFeed,
          currentFeed: draft.currentFeed !== undefined ? draft.currentFeed : base.currentFeed,
          dirty: Object.keys(draft) as FeedField[],
        });
      }
      out.set(flock.id, m);
    }
    return out;
  }, [columns, data, edits]);

  const perSlot = useMemo(
    () =>
      slots.map((slot) => {
        const col = slot.col;
        if (!col) return { slot, col };
        const d = data.get(col.flock.id);
        const cells = effective.get(col.flock.id) ?? new Map<string, FeedCell>();
        const birds = birdsByDay(col.flock, d?.mortalityBeforeView ?? 0, d?.mortalityByDay ?? new Map(), calcDays);
        const cons = consumptionForColumn(col, calcDays, cells, birds);
        return { slot, col, cells, birds, cons };
      }),
    [slots, data, effective, calcDays]
  );

  const summaries: ColumnSummary[] = useMemo(
    () =>
      perSlot.map(({ slot, col, birds, cons }) => {
        if (!col || !birds || !cons) return { coopId: slot.coopId, birds: null, avg7: null };
        const f = col.flock;
        const t = f.transferDate;
        return {
          coopId: slot.coopId,
          col,
          birds: birds.get(dayKey(today)) ?? null,
          avg7: recentAverage(cons, calcDays),
          transfer:
            t && f.chickCoopId && startOfDay(t) >= viewStart && startOfDay(t) <= viewEnd
              ? { from: f.chickCoopId, to: f.coopId, date: t }
              : undefined,
        };
      }),
    [perSlot, calcDays, today, viewStart, viewEnd]
  );

  const rows = useMemo(
    () =>
      days.map((day) => {
        const k = dayKey(day);
        const cells: RowCell[] = perSlot.map(({ slot, col, cells, cons }) => {
          if (!col || !cells || !cons) {
            return {
              slotId: slot.coopId, flockId: '', phase: 'none', transferDay: false, coopId: slot.coopId,
              producedFeed: null, currentFeed: null, consumption: null, negative: false, dirty: [],
            };
          }
          const phase = phaseOn(col, day);
          const cell = cells.get(k);
          const c: ConsumptionCell | undefined = cons.get(k);
          return {
            slotId: slot.coopId,
            flockId: col.flock.id,
            phase,
            transferDay: phase !== 'none' && isTransferDay(col.flock, day),
            coopId: flockCoopOn(col.flock, day),
            producedFeed: cell && cell.producedFeed !== 0 ? cell.producedFeed : null,
            currentFeed: cell?.currentFeed ?? null,
            consumption: c?.value ?? null,
            negative: !!c?.negative,
            dirty: cell?.dirty ?? [],
          };
        });
        const signature = cells
          .map((c) => `${c.slotId}:${c.flockId}:${c.phase}:${c.producedFeed}:${c.currentFeed}:${c.consumption}:${c.negative}:${c.dirty.join(',')}`)
          .join('|');
        return { day, key: k, cells, signature };
      }),
    [days, perSlot]
  );

  const dirtyCount = useMemo(
    () => Object.values(edits).reduce((n, byDay) => n + Object.keys(byDay).length, 0),
    [edits]
  );

  const daysRef = useRef(days);
  daysRef.current = days;
  const dataRef = useRef(data);
  dataRef.current = data;

  const onCellChange = useCallback((flockId: string, rowIndex: number, field: FeedField, raw: string) => {
    const k = dayKey(daysRef.current[rowIndex]);
    const trimmed = raw.trim();
    const value = trimmed === '' ? null : Number(trimmed);
    if (value !== null && !Number.isFinite(value)) return;
    const saved = dataRef.current.get(flockId)?.cells.get(k);
    const savedValue = field === 'producedFeed' ? saved?.producedFeed ?? 0 : saved?.currentFeed ?? null;
    const same = field === 'producedFeed' ? (value ?? 0) === savedValue : value === savedValue;

    setEdits((prev) => {
      const byDay = { ...(prev[flockId] ?? {}) };
      const draft: Draft = { ...(byDay[k] ?? {}) };
      if (same) delete draft[field];
      else draft[field] = value;
      if (Object.keys(draft).length) byDay[k] = draft;
      else delete byDay[k];
      const next = { ...prev };
      if (Object.keys(byDay).length) next[flockId] = byDay;
      else delete next[flockId];
      return next;
    });
  }, []);

  // Warn before leaving with unsaved edits
  useEffect(() => {
    if (dirtyCount === 0) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirtyCount]);

  // Bring today into view once the first load is done
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (loading || scrolled.current || slots.length === 0) return;
    scrolled.current = true;
    const row = document.getElementById(`feed-row-${dayKey(today)}`);
    const box = scrollRef.current;
    if (row && box) box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight * 0.6);
  }, [loading, slots.length, today]);

  const handleSave = async () => {
    const changes: FeedChange[] = [];
    for (const [flockId, byDay] of Object.entries(edits)) {
      const flock = columns.find((c) => c.flock.id === flockId)?.flock;
      if (!flock) continue;
      for (const [k, draft] of Object.entries(byDay)) {
        const values: Draft = { ...draft };
        if ('producedFeed' in values) values.producedFeed = values.producedFeed ?? 0;
        changes.push({ flock, day: parseKey(k), values });
      }
    }
    if (changes.length === 0) return;
    setSaving(true);
    setMessage(null);
    try {
      await save(changes);
      setEdits({});
      await reload();
      setMessage({ type: 'ok', text: `${changes.length} gün kaydedildi ✅` });
      setTimeout(() => setMessage(null), 3000);
    } catch (e: unknown) {
      setMessage({ type: 'err', text: `Kaydedilemedi: ${String((e as Error)?.message ?? e)}` });
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    if (confirm(`${dirtyCount} günlük kaydedilmemiş değişiklik silinecek. Emin misiniz?`)) setEdits({});
  };

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <FeedToolbar
        onSave={handleSave}
        onDiscard={discard}
        onLoadOlder={() => setPastDays((p) => p + VIEW_PAST_DAYS)}
        saving={saving}
        loading={loading}
        dirtyCount={dirtyCount}
        pastDays={pastDays}
        message={message}
      />
      {error && <div className="m-2 rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">Yüklenemedi: {error}</div>}
      <div ref={scrollRef} className="relative flex-1 overflow-auto">
        {loading && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/60 text-sm font-semibold text-slate-500">
            Yükleniyor...
          </div>
        )}
        {slots.length > 0 && (
          <table className="border-collapse text-left text-xs w-max">
            <FeedTableHeader columns={summaries} />
            <tbody>
              {rows.map((r, i) => (
                <FeedTableRow
                  key={r.key}
                  rowIndex={i}
                  date={r.day}
                  isToday={r.key === dayKey(today)}
                  isFuture={r.day > today}
                  cells={r.cells}
                  signature={r.signature}
                  onCellChange={onCellChange}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
