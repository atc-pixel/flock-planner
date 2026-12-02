'use client';

import React from 'react';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { flockCoopOn, FlockColumn } from './feedModel';

export type ColumnSummary = {
  col: FlockColumn;
  birds: number | null;
  avg7: number | null;
  /** Transfer inside the visible window: from -> to on date */
  transfer?: { from: string; to: string; date: Date };
};

export function FeedTableHeader({ columns }: { columns: ColumnSummary[] }) {
  const today = new Date();
  return (
    <thead className="sticky top-0 z-20 text-[10px] font-bold uppercase tracking-wide text-slate-600 shadow-sm">
      <tr>
        <th rowSpan={2} className="sticky left-0 z-30 w-16 border-b border-r border-slate-200 bg-slate-100 p-1">
          Tarih
        </th>
        {columns.map(({ col, birds, avg7, transfer }) => {
          const f = col.flock;
          const coop = flockCoopOn(f, today);
          const closed = !!f.closedDate;
          return (
            <th
              key={f.id}
              colSpan={3}
              className={`border-b border-r-2 border-slate-400 p-1 text-center normal-case ${closed ? 'bg-slate-200' : 'bg-slate-100'}`}
            >
              <div className="flex flex-col items-center leading-tight">
                <span className="text-[12px] font-black text-slate-900">
                  {f.name} <span className="font-bold text-slate-500">· {coop}</span>
                  {closed && (
                    <span className="ml-1 rounded bg-red-100 px-1 text-[9px] font-bold text-red-700">
                      Çıktı {format(f.closedDate!, 'd MMM', { locale: tr })}
                    </span>
                  )}
                </span>
                <span className="text-[9px] font-semibold text-slate-500">
                  {birds !== null ? `${birds.toLocaleString('tr-TR')} hayvan` : 'Giriş öncesi'}
                  {avg7 !== null && <> · 7g ort. <span className="text-emerald-700">{avg7.toFixed(1)} g</span></>}
                </span>
                {transfer && (
                  <span className="text-[9px] font-semibold text-sky-700">
                    {transfer.from} → {transfer.to} · {format(transfer.date, 'd MMM', { locale: tr })}
                  </span>
                )}
              </div>
            </th>
          );
        })}
      </tr>
      <tr>
        {columns.map(({ col }) => (
          <React.Fragment key={col.flock.id}>
            <th className="w-16 border-b border-r border-slate-200 bg-blue-50 p-0.5 text-[9px] font-semibold">Yapılan</th>
            <th className="w-16 border-b border-r border-slate-200 bg-amber-50 p-0.5 text-[9px] font-semibold">Mevcut</th>
            <th className="w-16 border-b border-r-2 border-slate-400 bg-emerald-50 p-0.5 text-[9px] font-semibold" title="gram / hayvan / gün">
              Ort. g
            </th>
          </React.Fragment>
        ))}
      </tr>
    </thead>
  );
}
