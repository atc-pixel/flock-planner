export type LeaveStatus =
  | "WORK_FULL"
  | "LEAVE_HALF"
  | "LEAVE_FULL"
  | "EXCUSE"
  | "SUNDAY_WORK"
  | "REPORT";

export type SegmentedView = "puantaj" | "personel" | "rapor";

/** One employment period. start is null only for workers added before periods existed. */
export interface WorkPeriod {
  start: Date | null;
  end: Date | null; // null = still working
}

export interface Worker {
  id: string;
  name: string;
  isActive: boolean;
  periods: WorkPeriod[]; // oldest first; empty for workers added before periods existed
}

export interface LeaveEntry {
  id: string;
  workerId: string;
  date: Date;
  status: LeaveStatus;
  note?: string | null;
}

export type EntriesByWorkerAndDay = Record<string, Record<string, LeaveEntry>>;

