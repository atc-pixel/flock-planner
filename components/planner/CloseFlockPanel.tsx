'use client';

import React, { useState } from 'react';
import { addWeeks, differenceInWeeks, format } from 'date-fns';
import { tr } from 'date-fns/locale';
import { Lock, Unlock } from 'lucide-react';
import { Flock, calculateTimeline } from '@/lib/utils';

interface CloseFlockPanelProps {
  flock: Flock;
  onUpdateFlock: (updatedFlock: Flock) => void;
}

const fmt = (d: Date) => format(d, 'd MMM yyyy', { locale: tr });
const weekOf = (date: Date, hatch: Date) => differenceInWeeks(date, hatch) + 1;

/**
 * Actual exit ("Sürüyü Kapat"), separate from the planned exit week.
 * Closing sets closedDate (records end there). If the planned exit week is later,
 * it is moved to the week that contains the closing date.
 */
export function CloseFlockPanel({ flock, onUpdateFlock }: CloseFlockPanelProps) {
  const [dateStr, setDateStr] = useState('');

  if (!flock.hatchDate) return null;

  if (flock.closedDate) {
    const reopen = () => {
      if (!confirm(`${flock.name} sürüsünün kapanışı geri alınacak. Verim kartı yeniden bugüne kadar açılacak. Devam edilsin mi?`)) return;
      onUpdateFlock({ ...flock, closedDate: undefined });
    };
    return (
      <div className="p-4 rounded-xl border border-red-200 bg-red-50 space-y-2">
        <div className="text-[11px] font-bold text-red-700 uppercase flex items-center gap-1.5">
          <Lock size={12} /> Sürü Kapatıldı
        </div>
        <div className="text-sm font-bold text-red-900">
          {fmt(flock.closedDate)} · {weekOf(flock.closedDate, flock.hatchDate)}. hafta
        </div>
        <p className="text-[10px] text-red-700">Kayıtlar bu tarihte biter.</p>
        <button
          onClick={reopen}
          className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-red-700 bg-white border border-red-200 rounded-lg py-1.5 hover:bg-red-100 transition-colors"
        >
          <Unlock size={12} /> Kapatmayı geri al
        </button>
      </div>
    );
  }

  const [y, m, d] = dateStr ? dateStr.split('-').map(Number) : [];
  const closeDate = dateStr ? new Date(y, m - 1, d) : null;
  const invalid = !!closeDate && closeDate < flock.hatchDate;

  const close = () => {
    if (!closeDate || invalid) return;
    const plannedExit = calculateTimeline(flock)?.exit;
    const week = weekOf(closeDate, flock.hatchDate);
    const moveWeek = !!plannedExit && plannedExit > closeDate;
    const msg =
      `${flock.name} sürüsü ${fmt(closeDate)} (${week}. hafta) tarihinde kapatılacak.\n` +
      `Verim kartı ve diğer kayıtlar bu tarihte bitecek.` +
      (moveWeek ? `\nPlanlanan çıkış haftası ${week}. haftaya çekilecek.` : '') +
      `\n\nDevam edilsin mi?`;
    if (!confirm(msg)) return;
    onUpdateFlock({
      ...flock,
      closedDate: closeDate,
      exitDate: moveWeek ? addWeeks(flock.hatchDate, week - 1) : flock.exitDate,
    });
    setDateStr('');
  };

  return (
    <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-2">
      <label className="text-[11px] font-bold text-slate-600 uppercase flex items-center gap-1.5">
        <Lock size={12} /> Sürüyü Kapat (Gerçek Çıkış)
      </label>
      <input
        type="date"
        value={dateStr}
        onChange={(e) => setDateStr(e.target.value)}
        className="w-full bg-slate-50 border border-slate-200 text-slate-900 text-sm rounded-lg p-2 outline-none focus:ring-2 focus:ring-red-500"
      />
      {invalid && <p className="text-[10px] text-red-600">Tarih sürü giriş tarihinden önce olamaz.</p>}
      <button
        onClick={close}
        disabled={!closeDate || invalid}
        className="w-full text-xs font-bold text-white bg-red-600 rounded-lg py-2 hover:bg-red-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors"
      >
        Sürüyü Kapat
      </button>
      <p className="text-[10px] text-slate-500">Planlanan çıkış haftasından farklıdır: kayıtlar seçilen tarihte biter.</p>
    </div>
  );
}
