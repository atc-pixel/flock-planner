'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Flock, flockRecordsEnd } from '@/lib/utils';
import { db } from '@/lib/firebase';
import { Timestamp, collection, getDocs, orderBy, query, where } from 'firebase/firestore';
import { addDays, eachDayOfInterval, format, isToday, startOfDay } from 'date-fns';
import { tr } from 'date-fns/locale';
import { Loader2 } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DailyLogSolidsDoc, LevelNo, LevelsRowData, SolidsByLevel } from './types';

const LEVELS: LevelNo[] = [1, 2, 3, 4, 5, 6, 7];
const CHART_RANGES = [30, 90] as const;
type ChartRange = (typeof CHART_RANGES)[number];

function toDateOrUndefined(v: unknown): Date | undefined {
  return v instanceof Timestamp ? v.toDate() : undefined;
}

function normalizeSolidsByLevel(raw: unknown): SolidsByLevel {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: SolidsByLevel = {};
  for (const level of LEVELS) {
    const v = obj[String(level)];
    if (typeof v === 'number' && Number.isFinite(v)) out[level] = v;
  }
  return out;
}

function solidsCumToDelta(cum: SolidsByLevel): SolidsByLevel {
  const get = (lvl: LevelNo) => cum[lvl] ?? 0;
  const out: SolidsByLevel = {};
  for (const lvl of LEVELS) {
    if (lvl === 7) {
      out[7] = Math.max(0, get(7));
    } else {
      const next = (lvl + 1) as LevelNo;
      out[lvl] = Math.max(0, get(lvl) - get(next));
    }
  }
  return out;
}

function formatDayLabel(d: Date) {
  return format(d, 'dd MMM', { locale: tr });
}

export function ProductionLevels({ flock }: { flock: Flock }) {
  const [loading, setLoading] = useState(false);
  const [docs, setDocs] = useState<DailyLogSolidsDoc[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const hasScrolledRef = useRef(false);
  const [chartRange, setChartRange] = useState<ChartRange>(30);

  const fetchSolids = useCallback(async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, 'daily_log_solids'),
        where('flockId', '==', flock.id),
        orderBy('date', 'asc')
      );
      const snap = await getDocs(q);
      const next: DailyLogSolidsDoc[] = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const date = toDateOrUndefined(data.date);
        const createdAt = toDateOrUndefined(data.createdAt);

        return {
          id: d.id,
          flockId: String(data.flockId ?? ''),
          coopId: typeof data.coopId === 'string' ? data.coopId : undefined,
          date: date ?? new Date(0),
          createdAt,
          createdBy: typeof data.createdBy === 'string' ? data.createdBy : undefined,
          solidsByLevel: normalizeSolidsByLevel(data.solidsByLevel),
        };
      });
      setDocs(next);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [flock.id]);

  useEffect(() => {
    if (flock.id) fetchSolids();
  }, [fetchSolids, flock.id]);

  useEffect(() => {
    // Flock değişince tekrar bugüne ışınlanabilsin
    hasScrolledRef.current = false;
  }, [flock.id]);

  const solidsByDay = useMemo<Record<string, DailyLogSolidsDoc>>(() => {
    const map: Record<string, DailyLogSolidsDoc> = {};
    for (const d of docs) {
      if (!d?.date) continue;
      map[format(startOfDay(d.date), 'yyyy-MM-dd')] = d;
    }
    return map;
  }, [docs]);

  const rows = useMemo<LevelsRowData[]>(() => {
    const start = startOfDay(flock.hatchDate);
    const end = flockRecordsEnd(flock) ?? addDays(new Date(), 30);
    const days = eachDayOfInterval({ start, end });

    return days.map((day) => {
      const key = format(day, 'yyyy-MM-dd');
      const doc = solidsByDay[key];
      const hasLog = Boolean(doc);
      const levels: LevelsRowData['levels'] = {
        1: null,
        2: null,
        3: null,
        4: null,
        5: null,
        6: null,
        7: null,
      };

      if (doc) {
        const semantics = doc.createdBy === 'llm_entry' ? 'cum' : 'delta';
        const base = semantics === 'cum' ? solidsCumToDelta(doc.solidsByLevel) : doc.solidsByLevel;
        for (const lvl of LEVELS) {
          levels[lvl] = base[lvl] ?? 0;
        }
      }

      return { date: day, flockId: flock.id, levels, hasLog };
    });
  }, [flock.hatchDate, flock.id, solidsByDay]);

  // Açılışta bugüne scroll
  useLayoutEffect(() => {
    if (loading) return;
    if (rows.length === 0) return;
    if (hasScrolledRef.current) return;
    if (!containerRef.current) return;

    const todayKey = format(new Date(), 'yyyy-MM-dd');
    const todayEl = document.getElementById(`levels-row-${todayKey}`);
    if (!todayEl) return;

    const container = containerRef.current;
    const rowHeight = 40;
    const offsetRows = 3;
    const topPos = (todayEl as HTMLElement).offsetTop;
    const scrollTo = Math.max(0, topPos - rowHeight * offsetRows);
    container.scrollTo({ top: scrollTo, behavior: 'auto' });
    hasScrolledRef.current = true;
  }, [loading, rows]);

  const chartData = useMemo(() => {
    // Last N days up to today (or the flock's closing day, if earlier)
    const today = startOfDay(new Date());
    const end = rows.length && rows[rows.length - 1].date < today ? rows[rows.length - 1].date : today;
    const start = addDays(end, -(chartRange - 1));
    return rows
      .filter((r) => r.date >= start && r.date <= end)
      .map((r) => ({
        key: format(r.date, 'yyyy-MM-dd'),
        label: formatDayLabel(r.date),
        date: r.date,
        ...LEVELS.reduce<Record<string, number | null>>((acc, lvl) => {
          acc[`l${lvl}`] = r.hasLog ? r.levels[lvl] : null;
          return acc;
        }, {}),
      }));
  }, [rows, chartRange]);

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-400 flex flex-col items-center justify-center h-64">
        <Loader2 className="animate-spin mb-3 text-emerald-500" size={32} />
        <span className="text-xs font-medium">Kat verileri yükleniyor...</span>
      </div>
    );
  }

  return (
    <div className="p-4">
      <div className="grid grid-cols-10 gap-4">
        {/* SOL: TABLO */}
        <div className="col-span-10 lg:col-span-5">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div ref={containerRef} className="overflow-auto max-h-[70vh] bg-slate-50">
              <table className="w-full text-xs text-left border-collapse border-spacing-0 bg-white">
                <thead className="bg-slate-100 text-slate-600 font-bold uppercase tracking-wider sticky top-0 z-20 shadow-sm text-[10px]">
                  <tr>
                    <th className="p-1 border-b border-r border-slate-200 sticky left-0 top-0 bg-slate-100 z-30 w-20 text-center shadow-[1px_0_0_0_rgba(0,0,0,0.05)]">
                      Tarih
                    </th>
                    {LEVELS.map((lvl) => (
                      <th
                        key={lvl}
                        className="p-1 border-b border-r border-slate-200 text-center w-12"
                      >
                        {lvl}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => {
                    const key = format(r.date, 'yyyy-MM-dd');
                    const currentDay = isToday(r.date);
                    const colCount = 1 + LEVELS.length; // Tarih + 7 kat

                    return (
                      <React.Fragment key={key}>
                        {/* BUGÜN KIRMIZI ÇİZGİSİ */}
                        {currentDay && (
                          <tr>
                            <td
                              colSpan={colCount}
                              className="p-0 border-t border-red-300 relative h-0 z-20 shadow-[0_1px_3px_rgba(252,165,165,0.4)]"
                            >
                              <div className="absolute right-0 -top-2 bg-red-400 text-white text-[8px] px-1.5 py-0 rounded-l font-bold shadow-sm opacity-90">
                                BUGÜN
                              </div>
                            </td>
                          </tr>
                        )}

                        <tr
                          id={`levels-row-${key}`}
                          className={`hover:bg-slate-50 transition-colors ${
                            currentDay ? 'bg-amber-50/60' : ''
                          }`}
                        >
                      <td className="p-0 border-r border-slate-100 sticky left-0 z-10 w-20 bg-white">
                        <div className="flex flex-col items-center justify-center h-full py-1">
                          <span className="font-bold text-[10px] text-slate-700">
                            {format(r.date, 'd MMM', { locale: tr })}
                          </span>
                          <span className="text-[9px] text-slate-400 uppercase">
                            {format(r.date, 'EEEE', { locale: tr })}
                          </span>
                        </div>
                      </td>

                      {LEVELS.map((lvl) => {
                        const v = r.levels[lvl];
                        const text = v === null ? '-' : Number(v).toLocaleString('tr-TR');
                        return (
                          <td
                            key={lvl}
                            className="p-1 border-r border-slate-100 text-center font-mono font-bold text-[10px] text-slate-700"
                          >
                            {text}
                          </td>
                        );
                      })}
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* SAĞ: 7 GRAFİK */}
        <div className="col-span-10 lg:col-span-5">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/50">
              <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Kat Grafikleri
              </h3>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5" role="tablist" aria-label="Grafik aralığı">
                {CHART_RANGES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="tab"
                    aria-selected={chartRange === r}
                    onClick={() => setChartRange(r)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      chartRange === r ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Son {r} gün
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[70vh] overflow-auto p-3 bg-slate-50">
              <div className="grid grid-cols-1 gap-3">
                {LEVELS.map((lvl) => (
                  <div
                    key={lvl}
                    className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm h-32"
                  >
                    <h3 className="text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-wider">
                      {lvl}. Kat
                    </h3>
                    <ResponsiveContainer width="100%" height="80%">
                      <LineChart
                        data={chartData}
                        syncId="levelsSync"
                        margin={{ top: 0, right: 8, bottom: 0, left: -18 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 9 }}
                          axisLine={false}
                          tickLine={false}
                          minTickGap={12}
                        />
                        <YAxis tick={{ fontSize: 9 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                          formatter={(value) => [value ?? '-', 'Mevcut']}
                          labelFormatter={(label) => `Tarih: ${label}`}
                        />
                        <Line
                          type="monotone"
                          dataKey={`l${lvl}`}
                          name={`${lvl}. Kat`}
                          stroke="#10b981"
                          strokeWidth={2}
                          dot={false}
                          connectNulls={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

