"use client";

import React from "react";
import type { Flock } from "@/lib/utils";
import { formatYYYYMMDD } from "./utils";

const inputCls = "mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm";
const labelCls = "text-[11px] font-medium text-slate-600";

export default function SlipHeaderFields({
  coop,
  coopOptions,
  onCoopChange,
  date,
  onDateChange,
  flockId,
  flockOptions,
  onFlockChange,
  avgWeight,
  onAvgWeightChange,
  mortality,
  onMortalityChange,
  flocksLoading,
}: {
  coop: string;
  coopOptions: string[];
  onCoopChange: (v: string) => void;
  date: Date;
  onDateChange: (d: Date) => void;
  flockId: string;
  flockOptions: Flock[];
  onFlockChange: (id: string) => void;
  avgWeight: string;
  onAvgWeightChange: (v: string) => void;
  mortality: string;
  onMortalityChange: (v: string) => void;
  flocksLoading: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <label className="block">
        <div className={labelCls}>Kümes</div>
        <select
          value={coop}
          onChange={(e) => onCoopChange(e.target.value.trim().toUpperCase())}
          disabled={flocksLoading || coopOptions.length === 0}
          className={inputCls}
        >
          <option value="">{flocksLoading ? "Yükleniyor..." : coopOptions.length ? "Kümes seçin..." : "Kümes bulunamadı"}</option>
          {coopOptions.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </label>

      <label className="block">
        <div className={labelCls}>Tarih</div>
        <input
          type="date"
          value={formatYYYYMMDD(date)}
          onChange={(e) => {
            if (!e.target.value) return;
            const [y, m, d] = e.target.value.split("-").map(Number);
            onDateChange(new Date(y, m - 1, d, 0, 0, 0, 0));
          }}
          className={inputCls}
        />
      </label>

      <label className="block col-span-2">
        <div className={labelCls}>Flock (aktif – lane=1)</div>
        <select value={flockId} onChange={(e) => onFlockChange(e.target.value)} disabled={flocksLoading || !coop} className={inputCls}>
          {!coop ? (
            <option value="">Önce kümes seçin</option>
          ) : flockOptions.length === 0 ? (
            <option value="">Aktif sürü yok</option>
          ) : (
            flockOptions.map((f) => (
              <option key={f.id} value={f.id}>{f.name} — {String(f.id).slice(0, 6)}…</option>
            ))
          )}
        </select>
      </label>

      <label className="block">
        <div className={labelCls}>Ölü sayısı</div>
        <input
          type="number"
          min="0"
          inputMode="numeric"
          value={mortality}
          onChange={(e) => onMortalityChange(e.target.value)}
          className={inputCls}
          placeholder="boş = değişmez"
        />
      </label>

      <label className="block">
        <div className={labelCls}>Ortalama gramaj</div>
        <input
          value={avgWeight}
          onChange={(e) => onAvgWeightChange(e.target.value)}
          inputMode="decimal"
          className={inputCls}
          placeholder="örn 63,5"
        />
      </label>
    </div>
  );
}
