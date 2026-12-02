"use client";

import React from "react";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { Loader2 } from "lucide-react";
import type { PatchField, PreviewRow } from "./preview";

const pct = (v: number) => (v > 0 ? `%${v.toFixed(2).replace(".", ",")}` : "-");
const int = (v: number, hasLog: boolean) => (hasLog ? v.toLocaleString("tr-TR") : "-");

type Col = {
  label: string;
  head: string;
  cell: (r: PreviewRow) => string;
  // patch fields that change this column (highlighted on the target row)
  fields?: PatchField[];
  strong?: boolean;
};

const COLS: Col[] = [
  { label: "Hafta", head: "text-slate-500", cell: (r) => String(r.ageInWeeks) },
  { label: "Mevcut", head: "", cell: (r) => r.currentBirds.toLocaleString("tr-TR"), fields: ["mortality"] },
  { label: "Ölü", head: "bg-red-50/80 text-red-700", cell: (r) => int(r.mortality, r.hasLog), fields: ["mortality"] },
  { label: "% Verim", head: "bg-emerald-50/50 text-slate-800", cell: (r) => pct(r.yield), fields: ["eggCount", "mortality"], strong: true },
  { label: "Sağlam", head: "bg-emerald-50/80 text-emerald-700", cell: (r) => int(r.goodCount, r.hasLog), fields: ["eggCount", "brokenEggCount", "dirtyEggCount"] },
  { label: "Kırık", head: "bg-slate-100", cell: (r) => int(r.brokenEggCount, r.hasLog), fields: ["brokenEggCount"] },
  { label: "Kırık%", head: "bg-slate-50 text-slate-500", cell: (r) => pct(r.brokenRate), fields: ["brokenEggCount", "eggCount"] },
  { label: "Kirli", head: "bg-slate-100", cell: (r) => int(r.dirtyEggCount, r.hasLog), fields: ["dirtyEggCount"] },
  { label: "Kirli%", head: "bg-slate-50 text-slate-500", cell: (r) => pct(r.dirtyRate), fields: ["dirtyEggCount", "eggCount"] },
  { label: "Toplam", head: "bg-amber-50/80 text-amber-800", cell: (r) => int(r.eggCount, r.hasLog), fields: ["eggCount"] },
  { label: "Ort.Gr", head: "text-indigo-600", cell: (r) => (r.avgWeight > 0 ? r.avgWeight.toFixed(1).replace(".", ",") : "-"), fields: ["avgWeight"] },
];

const FIELD_LABEL: Record<PatchField, string> = {
  mortality: "Ölü",
  eggCount: "Toplam yumurta",
  brokenEggCount: "Kırık",
  dirtyEggCount: "Kirli",
  avgWeight: "Ort. gramaj",
};

export default function WeekPreview({
  rows,
  loading,
  error,
  emptyText,
  targetHasSavedLog,
}: {
  rows: PreviewRow[];
  loading: boolean;
  error: string | null;
  emptyText: string | null;
  targetHasSavedLog: boolean;
}) {
  const target = rows.find((r) => r.isTarget);
  const changed = target ? (Object.keys(target.changes) as PatchField[]) : [];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-100">
        <h3 className="text-sm font-semibold text-slate-900">Verim Kartı Ön İzleme · seçili gün ve önceki 6 gün + bugün</h3>
        {target && (
          <div className="text-[11px] text-slate-600">
            {targetHasSavedLog ? "Bu gün için kayıt var: sadece doldurulan alanlar güncellenir." : "Bu gün için yeni kayıt açılacak."}
            {changed.length > 0 && (
              <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
                Değişecek: {changed.map((f) => FIELD_LABEL[f]).join(", ")}
              </span>
            )}
          </div>
        )}
      </div>

      {error ? (
        <div className="p-4 text-sm text-red-700">{error}</div>
      ) : loading ? (
        <div className="p-6 flex justify-center text-slate-400"><Loader2 className="animate-spin" size={20} /></div>
      ) : emptyText ? (
        <div className="p-4 text-sm text-slate-500">{emptyText}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-slate-100 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="p-1 border-b border-r border-slate-200 w-24 text-center">Tarih</th>
                {COLS.map((c) => (
                  <th key={c.label} className={`p-1 border-b border-r border-slate-200 text-center ${c.head}`}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <React.Fragment key={r.date.getTime()}>
                {r.gapBefore && (
                  <tr><td colSpan={COLS.length + 1} className="p-0.5 text-center text-[10px] text-slate-400 bg-slate-50">⋯</td></tr>
                )}
                <tr className={r.isTarget ? "bg-amber-100 font-semibold" : "bg-white"}>
                  <td className={`p-1 border-r border-slate-100 text-center whitespace-nowrap ${r.isTarget ? "border-l-4 border-l-amber-500" : ""}`}>
                    {format(r.date, "d MMM EEE", { locale: tr })}
                    {r.isToday && <span className="ml-1 rounded bg-slate-200 px-1 text-[9px] font-bold text-slate-600">BUGÜN</span>}
                  </td>
                  {COLS.map((c) => {
                    const hit = r.isTarget && c.fields?.some((f) => f in r.changes);
                    const old = hit ? c.fields!.filter((f) => f in r.changes).map((f) => `${FIELD_LABEL[f]} kayıtlı: ${r.changes[f]}`).join(" · ") : undefined;
                    return (
                      <td
                        key={c.label}
                        title={old}
                        className={`p-1 border-r border-slate-100 text-center tabular-nums ${c.strong ? "font-bold text-slate-800" : "text-slate-700"} ${hit ? "bg-amber-200/70 ring-1 ring-inset ring-amber-400" : ""}`}
                      >
                        {c.cell(r)}
                      </td>
                    );
                  })}
                </tr>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
