'use client';

import React from 'react';
import { FlockColumn } from './feedModel';

export type ColumnSummary = {
  coopId: string;
  col?: FlockColumn; // undefined = empty building
  birds: number | null;
};

export function FeedTableHeader({ columns }: { columns: ColumnSummary[] }) {
  return (
    <thead className="sticky top-0 z-20 text-[10px] font-bold uppercase tracking-wide text-slate-600 shadow-sm">
      <tr>
        <th rowSpan={2} className="sticky left-0 z-30 w-16 border-b border-r border-slate-200 bg-slate-100 p-1">
          Tarih
        </th>
        {columns.map(({ coopId, col, birds }) => {
          const chick = coopId.startsWith('C');
          return (
            <th
              key={coopId}
              colSpan={3}
              className={`border-b border-r-2 border-slate-400 p-1 text-center normal-case ${chick ? 'bg-lime-100' : 'bg-amber-100'}`}
            >
              <div className="flex flex-col items-center leading-tight">
                <span className="text-[12px] font-black text-slate-900">
                  {coopId}
                  {col && <span className="font-bold text-slate-600"> · {col.flock.name}</span>}
                </span>
                {col ? (
                  <span className="text-[9px] font-semibold text-slate-500">
                    {birds !== null ? `${birds.toLocaleString('tr-TR')} hayvan` : 'Hazırlık'}
                  </span>
                ) : (
                  <span className="text-[9px] font-semibold text-slate-400">Boş</span>
                )}
              </div>
            </th>
          );
        })}
      </tr>
      <tr>
        {columns.map(({ coopId }) => (
          <React.Fragment key={coopId}>
            <th className="w-14 border-b border-r border-slate-200 bg-blue-50 p-0.5 text-[9px] font-semibold">Yapılan</th>
            <th className="w-14 border-b border-r border-slate-200 bg-amber-50 p-0.5 text-[9px] font-semibold">Mevcut</th>
            <th className="w-12 border-b border-r-2 border-slate-400 bg-emerald-50 p-0.5 text-[9px] font-semibold" title="gram / hayvan / gün">
              Ort. g
            </th>
          </React.Fragment>
        ))}
      </tr>
    </thead>
  );
}
