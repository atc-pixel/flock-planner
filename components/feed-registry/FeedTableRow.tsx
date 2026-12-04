'use client';

import React from 'react';
import { format } from 'date-fns';
import { tr } from 'date-fns/locale';
import type { FeedField } from './feedModel';
import type { RowCell } from './types';

export const PREP_BG =
  'bg-[repeating-linear-gradient(45deg,#f1f5f9_0,#f1f5f9_4px,#ffffff_4px,#ffffff_8px)]';

const PHASE_BG: Record<RowCell['phase'], string> = {
  none: 'bg-slate-100',
  prep: PREP_BG,
  chick: 'bg-lime-50',
  hen: 'bg-amber-50/70',
};

const INPUT =
  'w-full h-7 px-0 text-center bg-transparent focus:bg-white outline-none focus:ring-1 focus:ring-inset focus:ring-emerald-500 rounded font-bold text-[11px] tabular-nums appearance-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none [-moz-appearance:textfield]';

export const inputId = (flockId: string, field: FeedField, rowIndex: number) => `feed-${flockId}-${field}-${rowIndex}`;

interface FeedTableRowProps {
  rowIndex: number;
  date: Date;
  isToday: boolean;
  isFuture: boolean;
  cells: RowCell[];
  /** Cheap signature of `cells`; rows re-render only when it changes. */
  signature: string;
  onCellChange: (flockId: string, rowIndex: number, field: FeedField, value: string) => void;
}

function FeedTableRowInner({ rowIndex, date, isToday, isFuture, cells, onCellChange }: FeedTableRowProps) {
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, flockId: string, field: FeedField) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const next = document.getElementById(inputId(flockId, field, rowIndex + (e.shiftKey ? -1 : 1)));
    if (next instanceof HTMLInputElement) {
      next.focus();
      next.select();
    }
  };

  const rowBg = isToday ? 'bg-yellow-50' : isFuture ? 'bg-white/60' : 'bg-white';
  return (
    <tr id={`feed-row-${format(date, 'yyyy-MM-dd')}`} className={`border-b border-slate-100 ${rowBg}`}>
      <td
        className={`p-0 border-r border-slate-200 sticky left-0 z-10 w-16 ${isToday ? 'bg-yellow-100' : 'bg-white'}`}
      >
        <div className="flex flex-col items-center justify-center py-0.5">
          <span className={`font-bold text-[10px] leading-tight ${isToday ? 'text-red-600' : isFuture ? 'text-slate-400' : 'text-slate-700'}`}>
            {format(date, 'd MMM', { locale: tr })}
          </span>
          <span className="text-[8px] text-slate-400 uppercase leading-tight">
            {isToday ? 'Bugün' : format(date, 'EEE', { locale: tr })}
          </span>
        </div>
      </td>
      {cells.map((c) => {
        const disabled = c.phase === 'none';
        const bg = PHASE_BG[c.phase];
        const edge = c.transferDay ? 'border-t-2 border-t-sky-500' : '';
        const dirtyBg = (f: FeedField) => (c.dirty.includes(f) ? 'bg-yellow-200' : '');
        const title = !c.flockId ? 'Binada sürü yok' : disabled ? 'Sürü bu tarihte aktif değil' : `${c.coopId}${c.phase === 'prep' ? ' · Hazırlık yemi' : ''}`;
        return (
          <React.Fragment key={c.slotId}>
            <td className={`p-0 border-r border-slate-200 w-14 ${bg} ${edge} ${dirtyBg('producedFeed')}`} title={title}>
              {!disabled && (
                <input
                  id={inputId(c.flockId, 'producedFeed', rowIndex)}
                  type="number"
                  inputMode="numeric"
                  className={INPUT}
                  value={c.producedFeed ?? ''}
                  onChange={(e) => onCellChange(c.flockId, rowIndex, 'producedFeed', e.target.value)}
                  onKeyDown={(e) => onKeyDown(e, c.flockId, 'producedFeed')}
                  onWheel={(e) => e.currentTarget.blur()}
                />
              )}
            </td>
            <td className={`p-0 border-r border-slate-200 w-14 ${bg} ${edge} ${dirtyBg('currentFeed')}`} title={title}>
              {!disabled && (
                <input
                  id={inputId(c.flockId, 'currentFeed', rowIndex)}
                  type="number"
                  inputMode="numeric"
                  className={INPUT}
                  value={c.currentFeed ?? ''}
                  onChange={(e) => onCellChange(c.flockId, rowIndex, 'currentFeed', e.target.value)}
                  onKeyDown={(e) => onKeyDown(e, c.flockId, 'currentFeed')}
                  onWheel={(e) => e.currentTarget.blur()}
                />
              )}
            </td>
            <td className={`p-0 border-r-2 border-slate-400 w-12 ${bg} ${edge}`}>
              <div className="relative flex items-center justify-center h-7">
                {c.transferDay && (
                  <span className="absolute -top-px left-0 rounded-br bg-sky-500 px-1 text-[7px] font-bold leading-3 text-white">
                    → {c.coopId}
                  </span>
                )}
                {c.negative ? (
                  <span
                    className="text-[10px] font-bold text-red-600"
                    title="Tüketim negatif: mevcut yem, önceki mevcut + yapılan yemden fazla. Girişleri kontrol edin."
                  >
                    ⚠ negatif
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-emerald-700 tabular-nums">
                    {c.consumption !== null ? c.consumption.toFixed(1) : disabled ? '' : '-'}
                  </span>
                )}
              </div>
            </td>
          </React.Fragment>
        );
      })}
    </tr>
  );
}

export const FeedTableRow = React.memo(
  FeedTableRowInner,
  (a, b) =>
    a.signature === b.signature &&
    a.rowIndex === b.rowIndex &&
    a.isToday === b.isToday &&
    a.onCellChange === b.onCellChange
);
