"use client";

import React, { useMemo, useState } from "react";
import { format } from "date-fns";
import type { Worker, WorkPeriod } from "./types";

const todayStr = () => format(new Date(), "yyyy-MM-dd");
const parseDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const fmt = (d: Date | null) => (d ? format(d, "dd.MM.yyyy") : "?");
const norm = (s: string) => s.trim().toLocaleLowerCase("tr").replace(/\s+/g, " ");

function periodText(p: WorkPeriod) {
  return `${fmt(p.start)} – ${p.end ? fmt(p.end) : "devam ediyor"}`;
}

function Periods({ periods }: { periods: WorkPeriod[] }) {
  if (periods.length === 0) {
    return <div className="text-[11px] text-slate-400">Dönem bilgisi yok (eski kayıt)</div>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {periods.map((p, i) => (
        <span
          key={i}
          className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
            p.end ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {periods.length > 1 && <span className="text-slate-400">{i + 1}. dönem · </span>}
          {periodText(p)}
        </span>
      ))}
    </div>
  );
}

function WorkerRow({
  worker,
  onConfirm,
}: {
  worker: Worker;
  onConfirm: (date: Date) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [dateStr, setDateStr] = useState(todayStr);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const active = worker.isActive;

  return (
    <div className="py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="text-sm font-extrabold text-slate-900">{worker.name}</div>
          <Periods periods={worker.periods} />
        </div>
        {!open && (
          <button
            type="button"
            onClick={() => {
              setDateStr(todayStr());
              setErr(null);
              setOpen(true);
            }}
            className={[
              "shrink-0 px-3 py-2 rounded-lg text-xs font-extrabold border transition-colors",
              active
                ? "border-slate-200 text-slate-600 hover:bg-slate-50"
                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50",
            ].join(" ")}
          >
            {active ? "Pasife Al" : "Aktif Et"}
          </button>
        )}
      </div>

      {open && (
        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <div className="text-[11px] font-bold text-slate-600">
                {active ? "Son çalışma günü (çıkış)" : "İşe dönüş tarihi (yeni dönem)"}
              </div>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
              />
            </label>
            <button
              type="button"
              disabled={saving || !dateStr}
              onClick={async () => {
                setErr(null);
                setSaving(true);
                try {
                  await onConfirm(parseDay(dateStr));
                  setOpen(false);
                } catch (e: unknown) {
                  setErr(String((e as Error)?.message ?? e));
                } finally {
                  setSaving(false);
                }
              }}
              className={`rounded-lg px-3 py-2 text-xs font-extrabold text-white ${
                saving ? "bg-slate-400" : active ? "bg-slate-900 hover:opacity-95" : "bg-emerald-600 hover:opacity-95"
              }`}
            >
              {saving ? "Kaydediliyor..." : active ? "Pasife Al" : "Aktif Et"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2 text-xs font-bold text-slate-600 hover:bg-white"
            >
              Vazgeç
            </button>
          </div>
          {err && <div className="text-xs font-semibold text-red-700">{err}</div>}
        </div>
      )}
    </div>
  );
}

export function WorkersPanel({
  workers,
  onAddWorker,
  onDeactivate,
  onReactivate,
}: {
  workers: Worker[];
  onAddWorker: (name: string, start: Date) => Promise<void>;
  onDeactivate: (workerId: string, end: Date) => Promise<void>;
  onReactivate: (workerId: string, start: Date) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [startStr, setStartStr] = useState(todayStr);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const { active, passive } = useMemo(() => {
    const sorted = [...workers].sort((a, b) => a.name.localeCompare(b.name, "tr"));
    return { active: sorted.filter((w) => w.isActive), passive: sorted.filter((w) => !w.isActive) };
  }, [workers]);

  const add = async () => {
    setErr(null);
    const v = name.trim().replace(/\s+/g, " ");
    if (!v) return setErr("İsim boş olamaz.");
    if (!startStr) return setErr("İşe giriş tarihi seçin.");
    // A returning worker must get a new period on the same record, not a second worker
    const same = workers.find((w) => norm(w.name) === norm(v));
    if (same) {
      const msg = same.isActive
        ? `"${same.name}" zaten aktif listede. Aynı isimde farklı bir kişi mi ekliyorsunuz?`
        : `"${same.name}" pasif listede var. İşe geri döndüyse yeni kayıt açmayın, Pasif listesinden "Aktif Et" ile yeni dönem başlatın.\n\nAynı isimde FARKLI bir kişi ise Tamam'a basın.`;
      if (!confirm(msg)) return;
    }
    setSaving(true);
    try {
      await onAddWorker(v, parseDay(startStr));
      setName("");
      setStartStr(todayStr());
    } catch (e: unknown) {
      setErr(String((e as Error)?.message ?? e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">Yeni Personel</h3>
        <p className="mt-1 text-xs text-slate-600">
          Silme yok; çıkan personel pasife alınır. İşe geri dönen personel için yeni kayıt açmayın, Pasif listesinden
          &quot;Aktif Et&quot; ile yeni dönem başlatın.
        </p>
        {err && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{err}</div>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <label className="block flex-1 min-w-[200px]">
            <div className="text-xs font-bold text-slate-600">Ad Soyad</div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base"
              placeholder="Ad Soyad"
            />
          </label>
          <label className="block">
            <div className="text-xs font-bold text-slate-600">İşe giriş tarihi</div>
            <input
              type="date"
              value={startStr}
              onChange={(e) => setStartStr(e.target.value)}
              className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base"
            />
          </label>
          <button
            type="button"
            disabled={saving}
            onClick={add}
            className={[
              "rounded-xl px-4 py-3 text-sm font-extrabold text-white",
              saving ? "bg-slate-400 cursor-not-allowed" : "bg-slate-900 hover:opacity-95",
            ].join(" ")}
          >
            {saving ? "Ekleniyor..." : "Ekle"}
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-extrabold text-emerald-700">Aktif Personel ({active.length})</h3>
          <div className="mt-1 divide-y divide-slate-100">
            {active.length === 0 ? (
              <div className="py-6 text-sm text-slate-600">Aktif personel yok.</div>
            ) : (
              active.map((w) => <WorkerRow key={w.id} worker={w} onConfirm={(d) => onDeactivate(w.id, d)} />)
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-extrabold text-slate-500">Pasif Personel ({passive.length})</h3>
          <div className="mt-1 divide-y divide-slate-100">
            {passive.length === 0 ? (
              <div className="py-6 text-sm text-slate-600">Pasif personel yok.</div>
            ) : (
              passive.map((w) => <WorkerRow key={w.id} worker={w} onConfirm={(d) => onReactivate(w.id, d)} />)
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
