"use client";

import React, { useMemo } from "react";
import { X, FileDown, Printer } from "lucide-react";
import type { LeaveEntry, Worker } from "./types";

type Grouped = Record<
  string,
  {
    leaveFull: number;
    leaveHalf: number;
    excuse: number;
    sundayWork: number;
    report: number;
  }
>;

function buildGrouped(entries: LeaveEntry[]): Grouped {
  const g: Grouped = {};
  for (const e of entries) {
    // Default durumları rapora sokmayalım
    if (e.status === "WORK_FULL") continue;
    if (!g[e.workerId]) {
      g[e.workerId] = {
        leaveFull: 0,
        leaveHalf: 0,
        excuse: 0,
        sundayWork: 0,
        report: 0,
      };
    }
    if (e.status === "LEAVE_FULL") g[e.workerId].leaveFull += 1;
    if (e.status === "LEAVE_HALF") g[e.workerId].leaveHalf += 1;
    if (e.status === "EXCUSE") g[e.workerId].excuse += 1;
    if (e.status === "SUNDAY_WORK") g[e.workerId].sundayWork += 1;
    if (e.status === "REPORT") g[e.workerId].report += 1;
  }

  return g;
}

function buildPrintHtml(params: {
  monthLabel: string; // yyyy-MM
  workersById: Map<string, Worker>;
  grouped: Grouped;
}): string {
  const { monthLabel, workersById, grouped } = params;

  const style = `
    <style>
      * { box-sizing: border-box; }
      body { font-family: Inter, system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; margin: 24px; color: #0f172a; }
      h1 { font-size: 18px; margin: 0 0 6px 0; }
      .meta { font-size: 12px; color: #475569; margin-bottom: 16px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px; margin-bottom: 10px; }
      .name { font-size: 14px; font-weight: 800; margin: 0 0 6px 0; }
      .line { font-size: 12px; margin: 3px 0; }
      .muted { color: #64748b; }
      @media print {
        body { margin: 10mm; }
        .card { break-inside: avoid; }
      }
      @media print {
        .card { margin-bottom: 0; }
      }
    </style>
  `;

  const workerIds = Object.keys(grouped).sort((a, b) => {
    const wa = workersById.get(a)?.name ?? a;
    const wb = workersById.get(b)?.name ?? b;
    return wa.localeCompare(wb, "tr");
  });

  const cards = workerIds
    .map((workerId) => {
      const wName = workersById.get(workerId)?.name ?? workerId;
      const g = grouped[workerId];

      // Kişi başına maksimum 6 satır: isim + 5 tür
      return `
        <div class="card">
          <div class="name">${wName}</div>
          <div class="line"><span class="muted">Tam gün izin:</span> <strong>${g.leaveFull}</strong></div>
          <div class="line"><span class="muted">Yarım gün izin:</span> <strong>${g.leaveHalf}</strong></div>
          <div class="line"><span class="muted">Mazeret:</span> <strong>${g.excuse}</strong></div>
          <div class="line"><span class="muted">Pazar mesaisi:</span> <strong>${g.sundayWork}</strong></div>
          <div class="line"><span class="muted">Rapor:</span> <strong>${g.report}</strong></div>
        </div>
      `;
    })
    .join("");

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>İzin Takip · Özet Rapor</title>
        ${style}
      </head>
      <body>
        <h1>İzin Takip · Özet Rapor</h1>
        <div class="meta">Ay: <strong>${monthLabel}</strong> · Kişi başına: isim + 5 tür satırı.</div>
        ${
          cards
            ? `<div class="grid">${cards}</div>`
            : `<div class="muted">Bu ay için default dışı kayıt yok.</div>`
        }
      </body>
    </html>
  `;
}

export function PdfExportModal({
  isOpen,
  onClose,
  monthLabel,
  workers,
  entries,
}: {
  isOpen: boolean;
  onClose: () => void;
  monthLabel: string; // yyyy-MM
  workers: Worker[];
  entries: LeaveEntry[];
}) {
  const workersById = useMemo(() => {
    const m = new Map<string, Worker>();
    for (const w of workers) m.set(w.id, w);
    return m;
  }, [workers]);

  const grouped = useMemo(() => buildGrouped(entries), [entries]);
  const hasAny = useMemo(() => Object.keys(grouped).length > 0, [grouped]);

  if (!isOpen) return null;

  const handlePrint = () => {
    const html = buildPrintHtml({ monthLabel, workersById, grouped });
    const w = window.open("", "_blank");
    if (!w) {
      alert("Popup engellendi. Lütfen popup izni verin.");
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => {
      w.focus();
      w.print();
    }, 250);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white border border-slate-200 rounded-xl">
              <FileDown size={18} className="text-slate-700" />
            </div>
            <div>
              <div className="text-sm font-black text-slate-900">
                PDF Export · Özet Rapor
              </div>
              <div className="text-xs text-slate-500 font-medium">Ay: {monthLabel}</div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 hover:bg-white rounded-xl transition-colors"
            title="Kapat"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div className="text-xs text-slate-500 font-medium">
              PDF almak için yazdır penceresi açılır. Oradan “PDF olarak kaydet”
              seçebilirsiniz.
            </div>
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              title="PDF Export (Yazdır)"
            >
              <Printer size={14} />
              PDF Export
            </button>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="max-h-[70vh] overflow-auto">
              {!hasAny ? (
                <div className="p-6 text-center text-slate-500 text-sm font-bold">
                  Bu ay için default dışı kayıt yok.
                </div>
              ) : (
                <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {Object.keys(grouped)
                    .sort((a, b) => {
                      const wa = workersById.get(a)?.name ?? a;
                      const wb = workersById.get(b)?.name ?? b;
                      return wa.localeCompare(wb, "tr");
                    })
                    .map((workerId) => {
                      const w = workersById.get(workerId);
                      const g = grouped[workerId];

                      return (
                        <div
                          key={workerId}
                          className="rounded-2xl border border-slate-200 bg-white p-4"
                        >
                          <div className="text-sm font-extrabold text-slate-900">
                            {w?.name ?? workerId}
                          </div>
                          <div className="mt-2 space-y-1 text-xs text-slate-700">
                            <div>
                              <span className="text-slate-500 font-bold">Tam gün izin:</span>{" "}
                              <span className="font-extrabold">{g.leaveFull}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 font-bold">Yarım gün izin:</span>{" "}
                              <span className="font-extrabold">{g.leaveHalf}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 font-bold">Mazeret:</span>{" "}
                              <span className="font-extrabold">{g.excuse}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 font-bold">Pazar mesaisi:</span>{" "}
                              <span className="font-extrabold">{g.sundayWork}</span>
                            </div>
                            <div>
                              <span className="text-slate-500 font-bold">Rapor:</span>{" "}
                              <span className="font-extrabold">{g.report}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

