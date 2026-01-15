"use client";

import React, { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import type { LeaveEntry, LeaveStatus, Worker } from "./types";
import { statusLabel } from "./statusStyle";

const STATUS_OPTIONS: Array<{ value: LeaveStatus; label: string }> = [
  { value: "WORK_FULL", label: "Tam gün mesai" },
  { value: "LEAVE_HALF", label: "Yarım gün izin" },
  { value: "LEAVE_FULL", label: "Tam gün izin" },
  { value: "EXCUSE", label: "Mazeret" },
  { value: "SUNDAY_WORK", label: "Pazar mesaisi" },
  { value: "REPORT", label: "Rapor" },
];

export function EntrySidebar({
  open,
  workers,
  selectedWorkerId,
  selectedDate,
  existingEntry,
  onClose,
  onSave,
}: {
  open: boolean;
  workers: Worker[];
  selectedWorkerId: string;
  selectedDate: Date;
  existingEntry: LeaveEntry | null;
  onClose: () => void;
  onSave: (payload: {
    workerId: string;
    date: Date;
    status: LeaveStatus;
    note: string;
  }) => Promise<void>;
}) {
  const [workerId, setWorkerId] = useState(selectedWorkerId);
  const [dateStr, setDateStr] = useState(format(selectedDate, "yyyy-MM-dd"));
  const [status, setStatus] = useState<LeaveStatus>("WORK_FULL");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const activeWorkers = useMemo(
    () => workers.filter((w) => w.isActive),
    [workers]
  );

  useEffect(() => {
    setWorkerId(selectedWorkerId);
  }, [selectedWorkerId]);

  useEffect(() => {
    setDateStr(format(selectedDate, "yyyy-MM-dd"));
  }, [selectedDate]);

  useEffect(() => {
    if (!existingEntry) {
      setStatus("WORK_FULL");
      setNote("");
      return;
    }
    setStatus(existingEntry.status);
    setNote(existingEntry.note ? String(existingEntry.note) : "");
  }, [existingEntry]);

  if (!open) return null;

  return (
    <aside className="fixed lg:static right-0 top-16 bottom-0 w-[360px] max-w-[92vw] shrink-0 border-l border-slate-200 bg-white shadow-2xl lg:shadow-none z-50 overflow-auto">
      <div className="p-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <div className="text-xs font-bold text-slate-500">Kayıt</div>
          <div className="text-sm font-extrabold text-slate-900">
            {format(selectedDate, "dd.MM.yyyy")}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-2 rounded-lg text-xs font-extrabold text-slate-600 hover:bg-slate-50 border border-slate-200"
        >
          Kapat
        </button>
      </div>

      <div className="p-4 space-y-3">
        {err && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {err}
          </div>
        )}
        {msg && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            {msg}
          </div>
        )}

        <label className="block">
          <div className="text-xs font-bold text-slate-600">Tarih</div>
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base"
          />
        </label>

        <label className="block">
          <div className="text-xs font-bold text-slate-600">Personel</div>
          <select
            value={workerId}
            onChange={(e) => setWorkerId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base"
          >
            {activeWorkers.length === 0 ? (
              <option value="">Aktif personel yok</option>
            ) : (
              <>
                <option value="">Seçiniz…</option>
                {activeWorkers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </>
            )}
          </select>
        </label>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="text-xs font-bold text-slate-600 mb-2">Durum</div>
          <div className="grid grid-cols-1 gap-2">
            {STATUS_OPTIONS.map((opt) => {
              const active = opt.value === status;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
                  className={[
                    "text-left px-3 py-2 rounded-xl border text-sm font-bold transition-colors",
                    active
                      ? "bg-slate-900 border-slate-900 text-white"
                      : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
                  ].join(" ")}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block">
          <div className="text-xs font-bold text-slate-600">
            Not{" "}
            <span className="font-medium text-slate-400">
              ({statusLabel(status)})
            </span>
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="mt-1 w-full min-h-[110px] rounded-xl border border-slate-300 bg-white px-3 py-3 text-base"
            placeholder={status === "EXCUSE" ? "Mazeret notu..." : "Opsiyonel..."}
          />
          <div className="mt-1 text-[11px] text-slate-500">
            Mazeret hücresine gelince bu not tooltip olarak görünecek.
          </div>
        </label>

        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setErr(null);
            setMsg(null);

            if (!workerId) {
              setErr("Personel seçiniz.");
              return;
            }
            if (!dateStr) {
              setErr("Tarih seçiniz.");
              return;
            }

            const [yyyy, mm, dd] = dateStr.split("-").map(Number);
            const date = new Date(yyyy, mm - 1, dd, 0, 0, 0, 0);

            setSaving(true);
            try {
              await onSave({ workerId, date, status, note: note.trim() });
              setMsg("Kaydedildi.");
              setTimeout(() => setMsg(null), 2500);
              onClose();
            } catch (e: any) {
              setErr(String(e?.message ?? e));
            } finally {
              setSaving(false);
            }
          }}
          className={[
            "w-full rounded-xl px-4 py-3 text-sm font-extrabold text-white",
            saving
              ? "bg-slate-400 cursor-not-allowed"
              : "bg-emerald-600 hover:opacity-95",
          ].join(" ")}
        >
          {saving ? "Kaydediliyor..." : "Kaydet"}
        </button>
      </div>
    </aside>
  );
}

