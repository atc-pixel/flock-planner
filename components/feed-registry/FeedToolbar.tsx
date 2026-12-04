'use client';

import React from 'react';
import { History, RotateCcw, Save } from 'lucide-react';
import { PREP_BG } from './FeedTableRow';

interface FeedToolbarProps {
  onSave: () => void;
  onDiscard: () => void;
  onLoadOlder: () => void;
  saving: boolean;
  loading: boolean;
  dirtyCount: number;
  pastDays: number;
  message: { type: 'ok' | 'err'; text: string } | null;
}

export function FeedToolbar({
  onSave, onDiscard, onLoadOlder, saving, loading, dirtyCount, pastDays, message,
}: FeedToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 p-2 border-b border-slate-200 bg-white">
      <div className="flex flex-wrap items-center gap-3 px-2">
        <span className="text-sm font-bold text-slate-700">Yem Kayıt · Sürü Bazlı</span>
        <span className="text-[11px] text-slate-500">Son {pastDays} gün + 7 gün</span>
        <button
          onClick={onLoadOlder}
          disabled={loading || saving}
          className="flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <History size={12} /> Önceki 70 gün
        </button>
        <Legend />
      </div>
      <div className="flex items-center gap-2">
        {message && (
          <span className={`text-xs font-semibold ${message.type === 'ok' ? 'text-emerald-700' : 'text-red-700'}`}>
            {message.text}
          </span>
        )}
        {dirtyCount > 0 && (
          <button
            onClick={onDiscard}
            disabled={saving}
            className="flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
          >
            <RotateCcw size={14} /> Vazgeç
          </button>
        )}
        <button
          onClick={onSave}
          disabled={saving || dirtyCount === 0}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-xs transition-all ${
            saving || dirtyCount === 0
              ? 'bg-slate-100 text-slate-400'
              : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-md active:scale-95'
          }`}
        >
          <Save size={16} />
          {saving ? 'Kaydediliyor...' : dirtyCount > 0 ? `Kaydet (${dirtyCount})` : 'Kaydet'}
        </button>
      </div>
    </div>
  );
}

function Legend() {
  const item = (cls: string, label: string) => (
    <span className="flex items-center gap-1">
      <span className={`inline-block h-3 w-3 rounded-sm border border-slate-300 ${cls}`} />
      {label}
    </span>
  );
  return (
    <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
      {item(PREP_BG, 'Hazırlık')}
      {item('bg-lime-100', 'Civciv binası')}
      {item('bg-amber-100', 'Tavuk binası')}
      <span className="flex items-center gap-1">
        <span className="inline-block h-0.5 w-4 bg-sky-500" /> Transfer
      </span>
      {item('bg-yellow-200', 'Kaydedilmedi')}
    </div>
  );
}
