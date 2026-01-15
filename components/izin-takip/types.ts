export type LeaveStatus =
  | "WORK_FULL"
  | "LEAVE_HALF"
  | "LEAVE_FULL"
  | "EXCUSE"
  | "SUNDAY_WORK"
  | "REPORT";

export type SegmentedView = "puantaj" | "personel" | "rapor";

export interface Worker {
  id: string;
  name: string;
  isActive: boolean;
}

export interface LeaveEntry {
  id: string;
  workerId: string;
  date: Date;
  status: LeaveStatus;
  note?: string | null;
}

export type EntriesByWorkerAndDay = Record<string, Record<string, LeaveEntry>>;

