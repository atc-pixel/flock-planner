"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ParsedSlip, Row, Cell } from "./types";
import { isFlockAliveOn, type Flock } from "@/lib/utils";
import { ensureAllLevels, yesterdayMidnightLocal, formatYYYYMMDD, solidsCumToDeltaByLevel } from "./utils";
import { useFlocks } from "./useFlocks";
import { useFlockDailyLogs } from "./useFlockDailyLogs";
import { buildSlipPatch, buildWeekPreview, hasSolids } from "./preview";
import WeekPreview from "./WeekPreview";
import SlipHeaderFields from "./SlipHeaderFields";
import FloorEntryTable from "./FloorEntryTable";

import { db } from "@/lib/firebase";
import { doc, serverTimestamp, Timestamp, writeBatch } from "firebase/firestore";
import { dayKey, resolveDailyLogId } from "@/lib/dailyLogs";

function makeEmptySlip(coop: string = "-"): ParsedSlip {
  return { coop, date: "-", rows: ensureAllLevels([]), back: { dirty: "-", broken: "-" }, note: "-", bottomRight: "-" };
}

export default function ManualSlipEntry() {
  const { loading: flocksLoading, flocks } = useFlocks();

  const [slip, setSlip] = useState<ParsedSlip>(() => makeEmptySlip());
  const [selectedFlockId, setSelectedFlockId] = useState<string>("");
  const [mortality, setMortality] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<Date>(() => yesterdayMidnightLocal());

  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const coop = slip.coop === "-" ? "" : slip.coop;
  const coopOptions = useMemo(() => {
    const set = new Set<string>();
    for (const f of flocks) {
      const v = String((f as Flock).coopId ?? "").trim().toUpperCase();
      if (v) set.add(v);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "tr"));
  }, [flocks]);

  const flockOptions = useMemo(
    // Sürü bazlı: o kümesteki, seçilen tarihte yaşayan (kapanmamış) tavuk sürüleri
    () =>
      flocks.filter(
        (f) => String(f?.coopId || "").toUpperCase() === coop && Number(f?.lane) === 1 && isFlockAliveOn(f, selectedDate)
      ),
    [flocks, coop, selectedDate]
  );
  const selectedFlock = flockOptions.find((f) => f.id === selectedFlockId);

  // coop değişince flock default seç (sadece lane=1)
  useEffect(() => {
    if (flocksLoading || !coop) return;
    if (flockOptions.length === 0) setSelectedFlockId("");
    else if (!flockOptions.some((f) => f.id === selectedFlockId)) setSelectedFlockId(flockOptions[0].id);
  }, [coop, flockOptions, flocksLoading, selectedFlockId]);

  // Yazılacak alanlar (boş bırakılan alan kayıtlı değeri korur) + verim kartı ön izlemesi
  const patch = useMemo(() => buildSlipPatch(slip, mortality), [slip, mortality]);
  const { logsByDay, loading: logsLoading, error: logsError } = useFlockDailyLogs(selectedFlockId);
  const previewRows = useMemo(
    () => (selectedFlock ? buildWeekPreview(selectedFlock, logsByDay, selectedDate, patch) : []),
    [selectedFlock, logsByDay, selectedDate, patch]
  );
  const emptyText = !selectedFlock
    ? "Ön izleme için kümes ve sürü seçin."
    : previewRows.length === 0
      ? "Seçilen tarih sürünün çıkım tarihinden önce."
      : null;

  function setCell(level: number, key: keyof Omit<Row, "level">, value: Cell) {
    setSlip((prev) => ({ ...prev, rows: prev.rows.map((r) => (r.level === level ? { ...r, [key]: value } : r)) }));
  }

  async function saveToFirestore() {
    setSaveErr(null);
    setSaveMsg(null);
    if (!coop) return setSaveErr("Kümes boş olamaz.");
    if (!selectedFlockId) return setSaveErr("Bu kümes için aktif (lane=1) flock bulunamadı.");
    if (Object.keys(patch).length === 0 && !hasSolids(slip)) return setSaveErr("Kaydedilecek veri girilmedi.");

    setSaving(true);
    try {
      const dateTs = Timestamp.fromDate(selectedDate); // 00:00
      const createdAt = serverTimestamp();
      // daily_log_solids: deterministic ID; daily_logs: reuse the day's existing doc (legacy IDs)
      const docId = `${selectedFlockId}_${formatYYYYMMDD(selectedDate)}`;
      const dailyLogId = await resolveDailyLogId(selectedFlockId, selectedDate);

      const batch = writeBatch(db);
      // Sadece doldurulan alanlar yazılır (merge): önce ölü, sonra yumurta girilse bile birbirini ezmez.
      batch.set(
        doc(db, "daily_logs", dailyLogId),
        { coopId: coop, flockId: selectedFlockId, date: dateTs, ...patch, createdAt, createdBy: "manual_entry" },
        { merge: true }
      );
      if (hasSolids(slip)) {
        const cum: Record<string, number> = {};
        for (const r of slip.rows) cum[String(r.level)] = r.solid === "-" ? 0 : r.solid;
        batch.set(
          doc(db, "daily_log_solids", docId),
          { coopId: coop, flockId: selectedFlockId, date: dateTs, solidsByLevel: solidsCumToDeltaByLevel(cum), createdAt, createdBy: "manual_entry" },
          { merge: true }
        );
      }
      await batch.commit();

      setSaveMsg(`Kaydedildi ✅ (${dayKey(selectedDate)})`);
      setSlip(makeEmptySlip(slip.coop)); // kümes ve flock kalsın
      setMortality("");
      setTimeout(() => setSaveMsg(null), 3000);
    } catch (e: unknown) {
      setSaveErr(String((e as Error)?.message ?? e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <WeekPreview
        rows={previewRows}
        loading={logsLoading}
        error={logsError}
        emptyText={emptyText}
        targetHasSavedLog={logsByDay.has(dayKey(selectedDate))}
      />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Manuel Dijital Sayım Fişi</h2>
              <p className="text-[11px] text-slate-500">Boş bırakılan alan kayıtlı değeri değiştirmez.</p>
            </div>
            <button
              type="button"
              onClick={saveToFirestore}
              disabled={saving}
              className={`rounded-xl px-4 py-2 text-sm font-semibold text-white ${saving ? "bg-slate-400 cursor-not-allowed" : "bg-emerald-600 hover:opacity-95"}`}
            >
              {saving ? "Kaydediliyor..." : "Kaydet"}
            </button>
          </div>

          {saveErr && <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">{saveErr}</div>}
          {saveMsg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-800">{saveMsg}</div>}

          <SlipHeaderFields
            coop={coop}
            coopOptions={coopOptions}
            onCoopChange={(v) => setSlip((prev) => ({ ...prev, coop: v || "-" }))}
            date={selectedDate}
            onDateChange={setSelectedDate}
            flockId={selectedFlockId}
            flockOptions={flockOptions}
            onFlockChange={setSelectedFlockId}
            avgWeight={slip.bottomRight === "-" ? "" : slip.bottomRight}
            onAvgWeightChange={(v) => setSlip((prev) => ({ ...prev, bottomRight: v.trim() || "-" }))}
            mortality={mortality}
            onMortalityChange={setMortality}
            flocksLoading={flocksLoading}
          />
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <h3 className="mb-1 text-sm font-semibold text-slate-900">Kat Bazlı Giriş</h3>
          <FloorEntryTable
            slip={slip}
            onCell={setCell}
            onBack={(k, v) => setSlip((prev) => ({ ...prev, back: { ...prev.back, [k]: v } }))}
          />
        </section>
      </div>
    </div>
  );
}
