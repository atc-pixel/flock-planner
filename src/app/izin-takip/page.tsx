"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from "firebase/firestore";
import { addMonths, format } from "date-fns";
import { CalendarRange, FileDown, Loader2 } from "lucide-react";

import { auth, db } from "@/lib/firebase";
import type { EntriesByWorkerAndDay, LeaveEntry, LeaveStatus, SegmentedView, Worker } from "@/components/izin-takip/types";
import { SegmentedControl } from "@/components/izin-takip/SegmentedControl";
import { IzinTakipHeader } from "@/components/izin-takip/IzinTakipHeader";
import { EntrySidebar } from "@/components/izin-takip/EntrySidebar";
import { MonthlyGrid } from "@/components/izin-takip/MonthlyGrid";
import { monthRange, ymd } from "@/components/izin-takip/monthUtils";
import { ReportPanel } from "@/components/izin-takip/ReportPanel";
import { WorkersPanel } from "@/components/izin-takip/WorkersPanel";
import { addWorker, deactivateWorker, parsePeriods, reactivateWorker } from "@/components/izin-takip/workersApi";
import { PdfExportModal } from "@/components/izin-takip/PdfExportModal";
import { YearlyExportModal } from "@/components/izin-takip/YearlyExportModal";
import { statusColorClasses, statusLabel } from "@/components/izin-takip/statusStyle";

function toEntriesMap(entries: LeaveEntry[]): EntriesByWorkerAndDay {
  const map: EntriesByWorkerAndDay = {};
  for (const e of entries) {
    const key = ymd(e.date);
    if (!map[e.workerId]) map[e.workerId] = {};
    map[e.workerId][key] = e;
  }
  return map;
}

export default function IzinTakipPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<SegmentedView>("puantaj");

  const [monthAnchor, setMonthAnchor] = useState<Date>(() => new Date());
  const monthLabel = useMemo(() => format(monthAnchor, "yyyy-MM"), [monthAnchor]);

  const [workers, setWorkers] = useState<Worker[]>([]);
  const [entries, setEntries] = useState<LeaveEntry[]>([]);

  const entriesByWorkerAndDay = useMemo(() => toEntriesMap(entries), [entries]);

  // Sidebar state
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedWorkerId, setSelectedWorkerId] = useState("");
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [isPdfOpen, setIsPdfOpen] = useState(false);
  const [isYearlyOpen, setIsYearlyOpen] = useState(false);

  const existingEntry = useMemo(() => {
    if (!selectedWorkerId) return null;
    const key = ymd(selectedDate);
    return entriesByWorkerAndDay?.[selectedWorkerId]?.[key] ?? null;
  }, [entriesByWorkerAndDay, selectedWorkerId, selectedDate]);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.push("/login");
        return;
      }
      setLoading(false);
    });
    return () => unsubscribeAuth();
  }, [router]);

  // Workers subscribe
  useEffect(() => {
    if (loading) return;
    const q = query(collection(db, "workers"), orderBy("name", "asc"));
    const unsub = onSnapshot(q, (snap) => {
      const list: Worker[] = snap.docs.map((d) => {
        const data = d.data() as any;
        return {
          id: d.id,
          name: String(data?.name ?? ""),
          isActive: Boolean(data?.isActive ?? true),
          periods: parsePeriods(data?.periods),
        };
      });
      setWorkers(list);
    });
    return () => unsub();
  }, [loading]);

  // Entries subscribe (selected month)
  useEffect(() => {
    if (loading) return;
    const { start, end } = monthRange(monthAnchor);
    const q = query(
      collection(db, "leave_entries"),
      where("date", ">=", Timestamp.fromDate(start)),
      where("date", "<=", Timestamp.fromDate(end)),
      orderBy("date", "asc")
    );
    const unsub = onSnapshot(q, (snap) => {
      const list: LeaveEntry[] = snap.docs.map((d) => {
        const data = d.data() as any;
        const date = data?.date?.toDate ? data.date.toDate() : new Date();
        return {
          id: d.id,
          workerId: String(data?.workerId ?? ""),
          date,
          status: (String(data?.status ?? "WORK_FULL") as LeaveStatus),
          note: data?.note ?? null,
        };
      });
      setEntries(list.filter((x) => x.workerId));
    });
    return () => unsub();
  }, [loading, monthAnchor]);

  const activeWorkers = useMemo(() => workers.filter((w) => w.isActive), [workers]);

  useEffect(() => {
    // ilk açılışta aktif ilk personeli seçelim
    if (selectedWorkerId) return;
    if (activeWorkers.length === 0) return;
    setSelectedWorkerId(activeWorkers[0].id);
  }, [activeWorkers, selectedWorkerId]);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50">
        <Loader2 className="animate-spin text-emerald-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans flex flex-col">
      <IzinTakipHeader />

      <main className="flex-1 p-4 md:p-6 max-w-[1920px] mx-auto w-full">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
          <SegmentedControl value={view} onChange={setView} />

          <div className="flex items-center gap-2">
            {view === "rapor" && (
              <button
                type="button"
                onClick={() => setIsPdfOpen(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-extrabold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                title="Özet raporu PDF olarak dışa aktar"
              >
                <FileDown size={14} />
                PDF Export
              </button>
            )}
            {view === "rapor" && (
              <button
                type="button"
                onClick={() => setIsYearlyOpen(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-extrabold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                title="Aktif personelin yıllık izin ve rapor gün sayıları"
              >
                <CalendarRange size={14} />
                Yıllık PDF
              </button>
            )}
            <button
              type="button"
              onClick={() => setMonthAnchor((d) => addMonths(d, -1))}
              className="px-3 py-2 rounded-lg text-xs font-extrabold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              ◀︎
            </button>
            <input
              type="month"
              value={monthLabel}
              onChange={(e) => {
                const v = e.target.value; // yyyy-MM
                if (!v) return;
                const [yyyy, mm] = v.split("-").map(Number);
                setMonthAnchor(new Date(yyyy, mm - 1, 1, 0, 0, 0, 0));
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-extrabold text-slate-800"
            />
            <button
              type="button"
              onClick={() => setMonthAnchor((d) => addMonths(d, 1))}
              className="px-3 py-2 rounded-lg text-xs font-extrabold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              ▶︎
            </button>
          </div>
        </div>

        {view === "puantaj" && (
          <div className="flex gap-4 min-w-0">
            <div className="grow min-w-0 space-y-3">
              {/* Legend */}
              <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-600">
                  {(
                    [
                      "WORK_FULL",
                      "LEAVE_HALF",
                      "LEAVE_FULL",
                      "EXCUSE",
                      "SUNDAY_WORK",
                      "REPORT",
                    ] as LeaveStatus[]
                  ).map((s) => {
                    const c = statusColorClasses(s);
                    return (
                      <div key={s} className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded ${c.legendDotClassName}`} />
                        <span>{statusLabel(s)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <MonthlyGrid
                monthAnchor={monthAnchor}
                workers={activeWorkers}
                entriesByWorkerAndDay={entriesByWorkerAndDay}
                onPickCell={({ workerId, date }) => {
                  setSelectedWorkerId(workerId);
                  setSelectedDate(date);
                  setSidebarOpen(true);
                }}
              />
            </div>

            {/* Mobil/Tablet overlay backdrop */}
            {sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="fixed inset-0 bg-black/20 z-40 lg:hidden"
                aria-label="Sidebar kapat"
              />
            )}

            <EntrySidebar
              open={sidebarOpen}
              workers={workers}
              selectedWorkerId={selectedWorkerId}
              selectedDate={selectedDate}
              existingEntry={existingEntry}
              onClose={() => setSidebarOpen(false)}
              onSave={async ({ workerId, date, status, note }) => {
                const docId = `${workerId}_${ymd(date)}`;
                await setDoc(
                  doc(db, "leave_entries", docId),
                  {
                    workerId,
                    date: Timestamp.fromDate(date),
                    status,
                    note: note || null,
                    updatedAt: serverTimestamp(),
                  },
                  { merge: true }
                );
              }}
            />
          </div>
        )}

        {view === "personel" && (
          <WorkersPanel
            workers={workers}
            onAddWorker={addWorker}
            onDeactivate={deactivateWorker}
            onReactivate={reactivateWorker}
          />
        )}

        {view === "rapor" && <ReportPanel workers={workers} entries={entries} />}
      </main>

      <PdfExportModal
        isOpen={isPdfOpen}
        onClose={() => setIsPdfOpen(false)}
        monthLabel={monthLabel}
        workers={workers}
        entries={entries}
      />
      <YearlyExportModal
        isOpen={isYearlyOpen}
        onClose={() => setIsYearlyOpen(false)}
        initialYear={monthAnchor.getFullYear()}
        workers={workers}
      />
    </div>
  );
}

