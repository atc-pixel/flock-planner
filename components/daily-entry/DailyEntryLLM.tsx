"use client";

import React, { useMemo, useState, useEffect } from "react";
import DailyEntryUploader from "./DailyEntryUploader";
import SlipEditor from "./SlipEditor";
import JsonPanels from "./JsonPanels";
import { useFlocks } from "./useFlocks";

import type { ParsedSlip, Row, Cell, FirestoreDraft } from "./types";
import {
  ensureAllLevels,
  deriveDaily,
  formatDDMMYYYY,
  formatYYYYMMDD,
  yesterdayMidnightLocal,
  parseDDMMYYYYToDate,
} from "./utils";
import { isFlockAliveOn } from "@/lib/utils";

import { db } from "@/lib/firebase";
import { doc, serverTimestamp, Timestamp, writeBatch } from "firebase/firestore";
import { resolveDailyLogId } from "@/lib/dailyLogs";

export default function DailyEntryLLM() {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [slip, setSlip] = useState<ParsedSlip | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const { loading: flocksLoading, flocks } = useFlocks();
  const [selectedFlockId, setSelectedFlockId] = useState<string>("");
  const [mortality, setMortality] = useState<number>(0);
  const coopOptions = useMemo(() => {
    const set = new Set<string>();
    for (const f of flocks) {
      const v = String(f.coopId ?? "").trim().toUpperCase();
      if (v) set.add(v);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "tr"));
  }, [flocks]);

  async function analyze() {
    if (!imageDataUrl) return;
    setLoading(true);
    setApiError(null);

    try {
      const res = await fetch("/api/daily-entry/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl }),
      });

      const data = await res.json();
      if (!res.ok) {
        setApiError(data?.error ? `${data.error}\n${data?.detail ?? ""}` : "API error");
        setLoading(false);
        return;
      }

      const parsed = data?.parsed as ParsedSlip;
      const rows = ensureAllLevels(Array.isArray(parsed?.rows) ? parsed.rows : []);
      const defaultDate = formatDDMMYYYY(yesterdayMidnightLocal());
      const parsedDate = typeof parsed?.date === "string" ? parsed.date : "-";
      const parsedCoop = String(parsed?.coop ?? "-").trim().toUpperCase() || "-";

      setSlip({
        coop: parsedCoop,
        date: parsedDate === "-" ? defaultDate : parsedDate,
        rows,
        back: {
          dirty: parsed?.back?.dirty ?? "-",
          broken: parsed?.back?.broken ?? "-",
        },
        note: parsed?.note ?? "-",
        bottomRight: parsed?.bottomRight ?? "-",
      });

    } catch (e: any) {
      setApiError(String(e?.message ?? e));
    } finally {
      setLoading(false);
    }
  }

  // slip.coop geldikten sonra aynı coopId’ye ait flock’lardan ilkini default seç
  useEffect(() => {
    if (!slip) return;
    if (flocksLoading) return;
    if (slip.coop === "-") return;

    // Kümes listesinde yoksa kaydetmeyi engellemek için seçimi sıfırla
    const normalized = String(slip.coop || "").trim().toUpperCase();
    if (coopOptions.length > 0 && normalized && !coopOptions.includes(normalized)) {
      setSlip((prev) => (prev ? { ...prev, coop: "-" } : prev));
      setSelectedFlockId("");
      return;
    }

    // Sürü bazlı: fiş tarihinde yaşayan (kapanmamış) tavuk sürüsü otomatik seçilir
    const slipDate = parseDDMMYYYYToDate(String(slip.date ?? "-")) ?? yesterdayMidnightLocal();
    const coopFlocks = flocks.filter(
      (f) =>
        String(f.coopId ?? "").trim().toUpperCase() === normalized &&
        Number(f.lane) === 1 &&
        isFlockAliveOn(f, slipDate)
    );
    if (coopFlocks.length === 0) return;

    const stillValid = coopFlocks.some((f) => f.id === selectedFlockId);
    if (!stillValid) setSelectedFlockId(coopFlocks[0].id);
  }, [slip, flocks, flocksLoading, selectedFlockId, coopOptions]);

  const derived = useMemo(() => (slip ? deriveDaily(slip) : null), [slip]);

  const draft: FirestoreDraft | null = useMemo(() => {
    if (!slip || !derived) return null;

    return {
      coopId: slip.coop === "-" ? null : slip.coop,
      date: slip.date,
      eggCount: derived.eggCount,
      dirtyEggCount: derived.dirtyEggCount, // zaten 30 ile çarpılmış (deriveDaily'de)
      brokenEggCount: derived.brokenEggCount, // zaten 30 ile çarpılmış (deriveDaily'de)
      avgWeight: derived.avgWeight,
      flockId: selectedFlockId || null,
      mortality: mortality,
    };
  }, [slip, derived, selectedFlockId, mortality]);

  const solidsDraft = useMemo(() => {
    if (!slip || !derived) return null;
    if (!selectedFlockId) return null;

    const solidsByLevel: Record<string, number> = {};
    for (const r of slip.rows) {
      solidsByLevel[String(r.level)] = r.solid === "-" ? 0 : r.solid;
    }

    return {
      coopId: slip.coop === "-" ? null : slip.coop,
      flockId: selectedFlockId,
      date: slip.date,
      solidsByLevel,
      createdBy: "llm_entry",
    };
  }, [slip, derived, selectedFlockId]);

  async function saveToFirestore() {
    if (!slip || !derived || !draft) return;

    setSaveErr(null);
    setSaveMsg(null);

    const coopId = slip.coop === "-" ? "" : slip.coop;
    if (!coopId) {
      setSaveErr("Kümes boş olamaz.");
      return;
    }
    if (coopOptions.length > 0 && !coopOptions.includes(String(coopId).toUpperCase())) {
      setSaveErr("Kümes seçimi geçersiz.");
      return;
    }
    if (!selectedFlockId) {
      setSaveErr("Flock seçilmedi.");
      return;
    }

    setSaving(true);
    try {
      // Tarih parse et - slip.date DD-MM-YYYY formatında
      let dateObj = derived.dateObj;
      if (!dateObj) {
        // Parse edilemezse dünü kullan
        dateObj = yesterdayMidnightLocal();
      }

      const dateTs = Timestamp.fromDate(dateObj);
      const createdAt = serverTimestamp();
      const dateYmd = formatYYYYMMDD(dateObj);
      // daily_log_solids: deterministic ID; daily_logs: reuse the day's existing doc (legacy IDs)
      const docId = `${selectedFlockId}_${dateYmd}`;
      const dailyLogId = await resolveDailyLogId(selectedFlockId, dateObj);

      const payload = {
        coopId,
        flockId: selectedFlockId,
        eggCount: derived.eggCount,
        dirtyEggCount: derived.dirtyEggCount, // zaten 30 ile çarpılmış (deriveDaily'de)
        brokenEggCount: derived.brokenEggCount, // zaten 30 ile çarpılmış (deriveDaily'de)
        avgWeight: derived.avgWeight ?? null,
        mortality: mortality,
        date: dateTs,
        createdAt,
        createdBy: "llm_entry",
      };

      const solidsByLevel: Record<string, number> = {};
      for (const r of slip.rows) {
        solidsByLevel[String(r.level)] = r.solid === "-" ? 0 : r.solid;
      }

      const solidsPayload = {
        coopId,
        flockId: selectedFlockId,
        date: dateTs,
        solidsByLevel,
        createdAt,
        createdBy: "llm_entry",
      };

      const batch = writeBatch(db);
      batch.set(doc(db, "daily_logs", dailyLogId), payload, { merge: true });
      batch.set(doc(db, "daily_log_solids", docId), solidsPayload, { merge: true });
      await batch.commit();

      setSaveMsg("Kaydedildi ✅");
      setTimeout(() => setSaveMsg(null), 3000);
    } catch (e: any) {
      setSaveErr(String(e?.message ?? e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-5xl p-4 md:p-8 space-y-6">
      <DailyEntryUploader
        onImageSelected={(f, url) => {
          setImageFile(f);
          setImageDataUrl(url);
          setSlip(null);
          setApiError(null);
        }}
      />

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="text-sm text-slate-600">
          {imageFile ? (
            <span>
              Hazır: <span className="font-semibold text-slate-900">{imageFile.name}</span>
            </span>
          ) : (
            "Görsel seçince LLM’e gönderebilirsin."
          )}
        </div>

        <button
          type="button"
          onClick={analyze}
          disabled={!imageDataUrl || loading}
          className={[
            "rounded-xl px-4 py-2 text-sm font-semibold text-white",
            loading || !imageDataUrl ? "bg-slate-400 cursor-not-allowed" : "bg-slate-900 hover:opacity-95",
          ].join(" ")}
        >
          {loading ? "Okunuyor..." : "LLM’e Gönder"}
        </button>
      </div>

      {apiError ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 whitespace-pre-wrap">
          {apiError}
        </div>
      ) : null}

      {slip && derived && draft ? (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SlipEditor
            slip={slip}
            onChange={(next) => setSlip(next)}
            coopOptions={coopOptions}
            coopDisabled={flocksLoading}
          />
          <JsonPanels 
            slip={slip} 
            draft={draft}
            solidsDraft={solidsDraft}
            onSave={saveToFirestore}
            saving={saving}
            saveMsg={saveMsg}
            saveErr={saveErr}
            selectedFlockId={selectedFlockId}
            onFlockChange={setSelectedFlockId}
            flocks={flocks}
            mortality={mortality}
            onMortalityChange={setMortality}
          />
        </section>
      ) : null}
    </main>
  );
}
