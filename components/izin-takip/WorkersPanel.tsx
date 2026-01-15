"use client";

import React, { useMemo, useState } from "react";
import type { Worker } from "./types";

export function WorkersPanel({
  workers,
  onAddWorker,
  onToggleActive,
}: {
  workers: Worker[];
  onAddWorker: (name: string) => Promise<void>;
  onToggleActive: (workerId: string, nextActive: boolean) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const sorted = useMemo(() => {
    const copy = [...workers];
    copy.sort((a, b) => a.name.localeCompare(b.name, "tr"));
    return copy;
  }, [workers]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">Yeni Personel</h3>
        <p className="mt-1 text-xs text-slate-600">
          Silme yok; personeli pasife alarak saklı tutuyoruz.
        </p>

        {err && (
          <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {err}
          </div>
        )}

        <div className="mt-3 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base"
            placeholder="Ad Soyad"
          />
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setErr(null);
              const v = name.trim();
              if (!v) {
                setErr("İsim boş olamaz.");
                return;
              }
              setSaving(true);
              try {
                await onAddWorker(v);
                setName("");
              } catch (e: any) {
                setErr(String(e?.message ?? e));
              } finally {
                setSaving(false);
              }
            }}
            className={[
              "rounded-xl px-4 py-3 text-sm font-extrabold text-white",
              saving
                ? "bg-slate-400 cursor-not-allowed"
                : "bg-slate-900 hover:opacity-95",
            ].join(" ")}
          >
            {saving ? "Ekleniyor..." : "Ekle"}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">Personel Listesi</h3>
        <div className="mt-3 divide-y divide-slate-100">
          {sorted.length === 0 ? (
            <div className="py-6 text-sm text-slate-600">Kayıt yok.</div>
          ) : (
            sorted.map((w) => (
              <div key={w.id} className="py-3 flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {w.name}
                  </div>
                  <div className="text-xs text-slate-500 font-bold">
                    {w.isActive ? "AKTİF" : "PASİF"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleActive(w.id, !w.isActive)}
                  className={[
                    "px-3 py-2 rounded-lg text-xs font-extrabold border transition-colors",
                    w.isActive
                      ? "border-slate-200 text-slate-600 hover:bg-slate-50"
                      : "border-emerald-200 text-emerald-700 hover:bg-emerald-50",
                  ].join(" ")}
                >
                  {w.isActive ? "Pasife Al" : "Aktif Et"}
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

