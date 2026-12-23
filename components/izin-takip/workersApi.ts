// Worker employment periods: every add / deactivate / reactivate is stored with its date,
// so it is visible who worked in which date range. A worker who leaves and comes back gets
// a second period on the same record (not a new worker).
import { addDoc, collection, doc, runTransaction, serverTimestamp, Timestamp } from "firebase/firestore";
import { format, startOfDay } from "date-fns";
import { auth, db } from "@/lib/firebase";
import type { WorkPeriod } from "./types";

type StoredPeriod = {
  start: Timestamp | null;
  end: Timestamp | null;
  startedBy?: string | null;
  endedBy?: string | null;
};

const who = () => auth.currentUser?.email ?? null;
const ts = (d: Date) => Timestamp.fromDate(startOfDay(d));
const fmt = (d: Date) => format(d, "dd.MM.yyyy");

export function parsePeriods(raw: unknown): WorkPeriod[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((p) => {
      const x = p as Partial<StoredPeriod>;
      return {
        start: x?.start?.toDate ? x.start.toDate() : null,
        end: x?.end?.toDate ? x.end.toDate() : null,
      };
    })
    .sort((a, b) => (a.start?.getTime() ?? -Infinity) - (b.start?.getTime() ?? -Infinity));
}

export async function addWorker(name: string, start: Date) {
  const by = who();
  await addDoc(collection(db, "workers"), {
    name,
    isActive: true,
    periods: [{ start: ts(start), end: null, startedBy: by, endedBy: null }],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    updatedBy: by,
  });
}

/** Closes the open period on `end` (inclusive: the last working day). */
export async function deactivateWorker(workerId: string, end: Date) {
  const ref = doc(db, "workers", workerId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Personel bulunamadı.");
    const periods = [...((snap.data().periods as StoredPeriod[] | undefined) ?? [])];
    const last = periods[periods.length - 1];
    if (last && last.end === null) {
      if (last.start && startOfDay(end) < startOfDay(last.start.toDate())) {
        throw new Error(`Çıkış tarihi, işe giriş tarihinden (${fmt(last.start.toDate())}) önce olamaz.`);
      }
      periods[periods.length - 1] = { ...last, end: ts(end), endedBy: who() };
    } else {
      // Worker added before periods existed: start unknown
      periods.push({ start: null, end: ts(end), startedBy: null, endedBy: who() });
    }
    tx.update(ref, { periods, isActive: false, updatedAt: serverTimestamp(), updatedBy: who() });
  });
}

/** Opens a new period on `start` (a returning worker gets a second period). */
export async function reactivateWorker(workerId: string, start: Date) {
  const ref = doc(db, "workers", workerId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Personel bulunamadı.");
    const periods = [...((snap.data().periods as StoredPeriod[] | undefined) ?? [])];
    const last = periods[periods.length - 1];
    if (last && last.end === null) throw new Error("Personel zaten aktif.");
    if (last?.end && startOfDay(start) <= startOfDay(last.end.toDate())) {
      throw new Error(`Yeni dönem, önceki çıkıştan (${fmt(last.end.toDate())}) sonra başlamalı.`);
    }
    periods.push({ start: ts(start), end: null, startedBy: who(), endedBy: null });
    tx.update(ref, { periods, isActive: true, updatedAt: serverTimestamp(), updatedBy: who() });
  });
}
