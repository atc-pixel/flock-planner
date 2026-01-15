"use client";

import React, { useMemo } from "react";
import { format } from "date-fns";
import type { LeaveEntry, Worker } from "./types";

function asTrDate(d: Date): string {
  return format(d, "dd.MM.yyyy");
}

export function ReportPanel({
  workers,
  entries,
}: {
  workers: Worker[];
  entries: LeaveEntry[];
}) {
  const workersById = useMemo(() => {
    const m = new Map<string, Worker>();
    for (const w of workers) m.set(w.id, w);
    return m;
  }, [workers]);

  const grouped = useMemo(() => {
    const map: Record<
      string,
      {
        fullLeave: Array<{ date: Date }>;
        reportDays: Array<{ date: Date }>;
        halfLeave: Array<{ date: Date }>;
        excuses: Array<{ date: Date; note: string }>;
        sundayWork: Array<{ date: Date }>;
      }
    > = {};

    for (const e of entries) {
      if (!map[e.workerId]) {
        map[e.workerId] = {
          fullLeave: [],
          reportDays: [],
          halfLeave: [],
          excuses: [],
          sundayWork: [],
        };
      }
      if (e.status === "LEAVE_FULL") map[e.workerId].fullLeave.push({ date: e.date });
      if (e.status === "REPORT") map[e.workerId].reportDays.push({ date: e.date });
      if (e.status === "LEAVE_HALF") map[e.workerId].halfLeave.push({ date: e.date });
      if (e.status === "EXCUSE")
        map[e.workerId].excuses.push({ date: e.date, note: String(e.note ?? "").trim() });
      if (e.status === "SUNDAY_WORK")
        map[e.workerId].sundayWork.push({ date: e.date });
    }

    // tarihe göre sırala
    for (const k of Object.keys(map)) {
      map[k].fullLeave.sort((a, b) => a.date.getTime() - b.date.getTime());
      map[k].reportDays.sort((a, b) => a.date.getTime() - b.date.getTime());
      map[k].halfLeave.sort((a, b) => a.date.getTime() - b.date.getTime());
      map[k].excuses.sort((a, b) => a.date.getTime() - b.date.getTime());
      map[k].sundayWork.sort((a, b) => a.date.getTime() - b.date.getTime());
    }

    return map;
  }, [entries]);

  const orderedWorkers = useMemo(() => {
    const ids = Object.keys(grouped);
    ids.sort((a, b) => {
      const wa = workersById.get(a)?.name ?? a;
      const wb = workersById.get(b)?.name ?? b;
      return wa.localeCompare(wb, "tr");
    });
    return ids;
  }, [grouped, workersById]);

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Seçili ay için raporlanacak kayıt yok.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {orderedWorkers.map((workerId) => {
        const w = workersById.get(workerId);
        const g = grouped[workerId];

        const fullCount = g.fullLeave.length;
        const reportCount = g.reportDays.length;
        const halfCount = g.halfLeave.length;
        const totalLeaveDays = fullCount + reportCount + halfCount * 0.5;

        return (
          <section
            key={workerId}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-base font-extrabold text-slate-900">
                  {w?.name ?? workerId}
                </div>
                <div className="mt-1 text-xs text-slate-600 font-bold">
                  İzin toplamı:{" "}
                  <span className="text-slate-900">{totalLeaveDays}</span> gün
                  (Tam: {fullCount}, Rapor: {reportCount}, Yarım: {halfCount})
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 lg:grid-cols-5 gap-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-extrabold text-slate-700">
                  Tam Gün İzin
                </div>
                <div className="mt-2 text-sm text-slate-800">
                  {g.fullLeave.length === 0 ? (
                    <span className="text-slate-500">—</span>
                  ) : (
                    <ul className="space-y-1">
                      {g.fullLeave.map((x) => (
                        <li key={x.date.toISOString()}>{asTrDate(x.date)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-extrabold text-slate-700">
                  Yarım Gün İzin
                </div>
                <div className="mt-2 text-sm text-slate-800">
                  {g.halfLeave.length === 0 ? (
                    <span className="text-slate-500">—</span>
                  ) : (
                    <ul className="space-y-1">
                      {g.halfLeave.map((x) => (
                        <li key={x.date.toISOString()}>{asTrDate(x.date)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-extrabold text-slate-700">
                  Mazeret (Notlar)
                </div>
                <div className="mt-2 text-sm text-slate-800">
                  {g.excuses.length === 0 ? (
                    <span className="text-slate-500">—</span>
                  ) : (
                    <ul className="space-y-2">
                      {g.excuses.map((x) => (
                        <li key={x.date.toISOString()} className="leading-snug">
                          <div className="font-bold">{asTrDate(x.date)}</div>
                          <div className="text-slate-700">
                            {x.note ? x.note : <span className="text-slate-500">—</span>}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-extrabold text-slate-700">
                  Pazar Mesaisi
                </div>
                <div className="mt-2 text-sm text-slate-800">
                  {g.sundayWork.length === 0 ? (
                    <span className="text-slate-500">—</span>
                  ) : (
                    <ul className="space-y-1">
                      {g.sundayWork.map((x) => (
                        <li key={x.date.toISOString()}>{asTrDate(x.date)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="text-xs font-extrabold text-slate-700">Rapor</div>
                <div className="mt-2 text-sm text-slate-800">
                  {g.reportDays.length === 0 ? (
                    <span className="text-slate-500">—</span>
                  ) : (
                    <ul className="space-y-1">
                      {g.reportDays.map((x) => (
                        <li key={x.date.toISOString()}>{asTrDate(x.date)}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

