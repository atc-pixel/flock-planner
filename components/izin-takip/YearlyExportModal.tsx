"use client";

import React, { useEffect, useMemo, useState } from "react";
import { collection, getDocs, orderBy, query, Timestamp, where } from "firebase/firestore";
import { format } from "date-fns";
import { CalendarRange, Loader2, Printer, X } from "lucide-react";
import { db } from "@/lib/firebase";
import type { LeaveEntry, LeaveStatus, Worker } from "./types";
import { statusLabel } from "./statusStyle";

// Leave and sick-report days (Pazar mesaisi and full work days are not part of this list)
const INCLUDED: LeaveStatus[] = ["LEAVE_FULL", "LEAVE_HALF", "EXCUSE", "REPORT"];

type Row = { worker: Worker; entries: LeaveEntry[]; counts: Record<string, number> };

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function buildRows(workers: Worker[], entries: LeaveEntry[]): Row[] {
  const byWorker = new Map<string, LeaveEntry[]>();
  for (const e of entries) {
    if (!INCLUDED.includes(e.status)) continue;
    const list = byWorker.get(e.workerId) ?? [];
    list.push(e);
    byWorker.set(e.workerId, list);
  }
  return workers
    .filter((w) => w.isActive)
    .sort((a, b) => a.name.localeCompare(b.name, "tr"))
    .map((worker) => {
      const list = (byWorker.get(worker.id) ?? []).sort((a, b) => a.date.getTime() - b.date.getTime());
      const counts: Record<string, number> = {};
      for (const s of INCLUDED) counts[s] = list.filter((e) => e.status === s).length;
      return { worker, entries: list, counts };
    });
}

const summary = (c: Record<string, number>) =>
  `Tam gün izin: <b>${c.LEAVE_FULL}</b> · Yarım gün izin: <b>${c.LEAVE_HALF}</b> · Mazeret: <b>${c.EXCUSE}</b> · Rapor: <b>${c.REPORT}</b>`;

function buildPrintHtml(year: number, rows: Row[]): string {
  const withData = rows.filter((r) => r.entries.length > 0);
  const without = rows.filter((r) => r.entries.length === 0);
  const sections = withData
    .map(
      (r) => `
      <section>
        <h2>${esc(r.worker.name)}</h2>
        <div class="sum">${summary(r.counts)}</div>
        <table>
          <thead><tr><th style="width:90px">Tarih</th><th style="width:120px">Tür</th><th>Not</th></tr></thead>
          <tbody>
            ${r.entries
              .map(
                (e) =>
                  `<tr><td>${format(e.date, "dd.MM.yyyy")}</td><td>${esc(statusLabel(e.status))}</td><td>${esc(
                    String(e.note ?? "").trim()
                  )}</td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      </section>`
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8" />
    <title>İzin ve Rapor Dökümü ${year}</title>
    <style>
      * { box-sizing: border-box; }
      body { font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; margin: 24px; color: #0f172a; }
      h1 { font-size: 18px; margin: 0 0 4px 0; }
      .meta { font-size: 12px; color: #475569; margin-bottom: 14px; }
      section { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; break-inside: avoid; }
      h2 { font-size: 14px; margin: 0 0 4px 0; }
      .sum { font-size: 11px; color: #334155; margin-bottom: 6px; }
      table { width: 100%; border-collapse: collapse; font-size: 11px; }
      th, td { text-align: left; padding: 3px 6px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
      th { color: #64748b; font-weight: 700; }
      .none { font-size: 11px; color: #64748b; }
      @media print { body { margin: 10mm; } }
    </style></head><body>
    <h1>İzin ve Rapor Dökümü · ${year}</h1>
    <div class="meta">Aktif personel · 01.01.${year} – 31.12.${year} · Tam gün izin, yarım gün izin, mazeret ve rapor günleri, notlarıyla.</div>
    ${sections || '<div class="none">Bu yıl için izin veya rapor kaydı yok.</div>'}
    ${
      without.length
        ? `<div class="none"><b>Kaydı olmayan aktif personel:</b> ${without.map((r) => esc(r.worker.name)).join(", ")}</div>`
        : ""
    }
    </body></html>`;
}

export function YearlyExportModal({
  isOpen,
  onClose,
  initialYear,
  workers,
}: {
  isOpen: boolean;
  onClose: () => void;
  initialYear: number;
  workers: Worker[];
}) {
  const [year, setYear] = useState(initialYear);
  const [entries, setEntries] = useState<LeaveEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      setEntries(null);
      setError(null);
      try {
        const snap = await getDocs(
          query(
            collection(db, "leave_entries"),
            where("date", ">=", Timestamp.fromDate(new Date(year, 0, 1))),
            where("date", "<", Timestamp.fromDate(new Date(year + 1, 0, 1))),
            orderBy("date", "asc")
          )
        );
        if (cancelled) return;
        setEntries(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              workerId: String(x.workerId ?? ""),
              date: x.date?.toDate ? x.date.toDate() : new Date(0),
              status: String(x.status ?? "WORK_FULL") as LeaveStatus,
              note: x.note ?? null,
            };
          })
        );
      } catch (e: unknown) {
        if (!cancelled) setError(String((e as Error)?.message ?? e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, year]);

  const rows = useMemo(() => (entries ? buildRows(workers, entries) : []), [workers, entries]);

  if (!isOpen) return null;

  const print = () => {
    const w = window.open("", "_blank");
    if (!w) {
      alert("Popup engellendi. Lütfen popup izni verin.");
      return;
    }
    w.document.open();
    w.document.write(buildPrintHtml(year, rows));
    w.document.close();
    setTimeout(() => {
      w.focus();
      w.print();
    }, 250);
  };

  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => thisYear - i);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white border border-slate-200 rounded-xl">
              <CalendarRange size={18} className="text-slate-700" />
            </div>
            <div>
              <div className="text-sm font-black text-slate-900">Yıllık İzin ve Rapor Dökümü</div>
              <div className="text-xs text-slate-500 font-medium">Aktif personel · notlarıyla</div>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white rounded-xl transition-colors" title="Kapat">
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
              Yıl
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-extrabold text-slate-800"
              >
                {[...new Set([initialYear, ...years])].sort((a, b) => b - a).map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={print}
              disabled={!entries}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-300"
            >
              <Printer size={14} />
              PDF Export
            </button>
          </div>
          <div className="text-xs text-slate-500">
            Tam gün izin, yarım gün izin, mazeret ve rapor günleri tarih ve notlarıyla listelenir. Yazdır penceresinden
            &quot;PDF olarak kaydet&quot; seçin.
          </div>

          <div className="border border-slate-200 rounded-xl max-h-[60vh] overflow-auto">
            {error ? (
              <div className="p-4 text-sm text-red-700">Yüklenemedi: {error}</div>
            ) : !entries ? (
              <div className="p-6 flex justify-center text-slate-400">
                <Loader2 className="animate-spin" />
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-2 text-left">Personel</th>
                    <th className="p-2 text-center">Tam gün</th>
                    <th className="p-2 text-center">Yarım gün</th>
                    <th className="p-2 text-center">Mazeret</th>
                    <th className="p-2 text-center">Rapor</th>
                    <th className="p-2 text-center">Notlu gün</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <tr key={r.worker.id}>
                      <td className="p-2 font-bold text-slate-800">{r.worker.name}</td>
                      <td className="p-2 text-center">{r.counts.LEAVE_FULL}</td>
                      <td className="p-2 text-center">{r.counts.LEAVE_HALF}</td>
                      <td className="p-2 text-center">{r.counts.EXCUSE}</td>
                      <td className="p-2 text-center">{r.counts.REPORT}</td>
                      <td className="p-2 text-center">{r.entries.filter((e) => String(e.note ?? "").trim()).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
