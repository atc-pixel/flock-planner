import type { LeaveStatus } from "./types";

export function statusLabel(status: LeaveStatus): string {
  switch (status) {
    case "WORK_FULL":
      return "Tam gün mesai";
    case "LEAVE_HALF":
      return "Yarım gün izin";
    case "LEAVE_FULL":
      return "Tam gün izin";
    case "EXCUSE":
      return "Mazeret";
    case "SUNDAY_WORK":
      return "Pazar mesaisi";
    case "REPORT":
      return "Rapor";
  }
}

export function statusColorClasses(status: LeaveStatus): {
  cellClassName: string;
  legendDotClassName: string;
} {
  // Default: çok hafif olsun, göz yormasın
  switch (status) {
    case "WORK_FULL":
      return {
        cellClassName: "bg-slate-50",
        legendDotClassName: "bg-slate-300",
      };
    case "LEAVE_FULL":
      return {
        cellClassName: "bg-rose-200",
        legendDotClassName: "bg-rose-600",
      };
    case "LEAVE_HALF":
      // Hücreyi diagonal gradient ile yarı yarıya boyayacağız (inline style)
      return {
        cellClassName: "bg-slate-50",
        legendDotClassName: "bg-rose-500",
      };
    case "EXCUSE":
      return {
        cellClassName: "bg-amber-200",
        legendDotClassName: "bg-amber-600",
      };
    case "SUNDAY_WORK":
      return {
        cellClassName: "bg-sky-200",
        legendDotClassName: "bg-sky-600",
      };
    case "REPORT":
      return {
        cellClassName: "bg-violet-200",
        legendDotClassName: "bg-violet-600",
      };
  }
}

