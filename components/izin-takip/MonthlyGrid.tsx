"use client";

import React, { useMemo, useState } from "react";
import { eachDayOfInterval, format, isSunday } from "date-fns";
import type { EntriesByWorkerAndDay, LeaveStatus, Worker } from "./types";
import { monthRange, ymd } from "./monthUtils";
import { statusColorClasses, statusLabel } from "./statusStyle";

function getStatusForCell(
  entries: EntriesByWorkerAndDay,
  workerId: string,
  dayYmd: string
): { status: LeaveStatus; note?: string | null } {
  const e = entries?.[workerId]?.[dayYmd];
  if (!e) return { status: "WORK_FULL" };
  return { status: e.status, note: e.note };
}

export function MonthlyGrid({
  monthAnchor,
  workers,
  entriesByWorkerAndDay,
  onPickCell,
}: {
  monthAnchor: Date;
  workers: Worker[];
  entriesByWorkerAndDay: EntriesByWorkerAndDay;
  onPickCell: (args: { workerId: string; date: Date }) => void;
}) {
  const { start, end } = useMemo(() => monthRange(monthAnchor), [monthAnchor]);
  const days = useMemo(() => eachDayOfInterval({ start, end }), [start, end]);

  const [tooltip, setTooltip] = useState<{
    open: boolean;
    title: string;
    text: string;
    x: number;
    y: number;
  }>({ open: false, title: "", text: "", x: 0, y: 0 });

  const placeTooltip = (
    clientX: number,
    clientY: number,
    title: string,
    text: string
  ) => {
    // Tooltip boyutu sabit değil, ama yaklaşık bir kutu varsayıp ekranda tutuyoruz.
    const maxW = 360;
    const maxH = 140;
    const pad = 12;
    const x = Math.min(clientX + 12, Math.max(pad, window.innerWidth - maxW - pad));
    const y = Math.min(clientY + 12, Math.max(pad, window.innerHeight - maxH - pad));
    setTooltip({ open: true, title, text, x, y });
  };

  if (workers.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Personel yok. Önce Personel sekmesinden kayıt ekleyin.
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="overflow-auto max-h-[75vh] bg-slate-50">
        <table className="w-full text-xs text-left border-collapse border-spacing-0 bg-white table-fixed">
          <thead className="sticky top-0 z-20 bg-white">
            <tr className="border-b border-slate-200">
              <th className="sticky left-0 z-30 bg-white w-[220px] px-3 py-2 text-slate-600 font-extrabold">
                Personel
              </th>
              {days.map((d) => {
                const dayNum = format(d, "d");
                const sunday = isSunday(d);
                return (
                  <th
                    key={ymd(d)}
                    className={[
                      "w-[34px] px-0 py-2 text-center font-extrabold border-l border-slate-100",
                      sunday ? "text-red-600" : "text-slate-500",
                    ].join(" ")}
                    title={format(d, "dd.MM.yyyy")}
                  >
                    {dayNum}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {workers.map((w) => (
              <tr key={w.id} className="hover:bg-slate-50/50">
                <td className="sticky left-0 z-10 bg-white px-3 py-2 font-bold text-slate-800 border-r border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{w.name}</span>
                    {!w.isActive && (
                      <span className="text-[10px] font-extrabold text-slate-400">
                        PASİF
                      </span>
                    )}
                  </div>
                </td>

                {days.map((d) => {
                  const key = ymd(d);
                  const { status, note } = getStatusForCell(
                    entriesByWorkerAndDay,
                    w.id,
                    key
                  );
                  const { cellClassName } = statusColorClasses(status);

                  const isHalf = status === "LEAVE_HALF";
                  const cellStyle: React.CSSProperties | undefined = isHalf
                    ? {
                        backgroundImage:
                          "linear-gradient(135deg, rgb(248 250 252) 0 50%, rgb(254 202 202) 50% 100%)",
                      }
                    : undefined;

                  const tooltipText =
                    note && String(note).trim() ? String(note).trim() : "";

                  return (
                    <td
                      key={`${w.id}_${key}`}
                      className="border-l border-slate-100 p-0"
                    >
                      <button
                        type="button"
                        onClick={() => onPickCell({ workerId: w.id, date: d })}
                        onMouseEnter={(e) => {
                          if (!tooltipText) return;
                          placeTooltip(e.clientX, e.clientY, statusLabel(status), tooltipText);
                        }}
                        onMouseMove={(e) => {
                          if (!tooltipText) return;
                          placeTooltip(e.clientX, e.clientY, statusLabel(status), tooltipText);
                        }}
                        onMouseLeave={() => {
                          if (!tooltipText) return;
                          setTooltip((prev) => ({ ...prev, open: false }));
                        }}
                        className={[
                          "w-full h-8",
                          "border border-transparent hover:border-slate-300",
                          "transition-colors",
                          cellClassName,
                          w.isActive ? "" : "opacity-60",
                        ].join(" ")}
                        style={cellStyle}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {tooltip.open && (
        <div
          className="fixed z-80 pointer-events-none max-w-[360px] rounded-xl border border-slate-200 bg-slate-900 text-slate-100 px-3 py-2 text-xs shadow-xl"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            whiteSpace: "pre-wrap",
          }}
        >
          <div className="text-[10px] font-extrabold text-slate-300 mb-1">
            Not · {tooltip.title}
          </div>
          {tooltip.text}
        </div>
      )}
    </div>
  );
}

