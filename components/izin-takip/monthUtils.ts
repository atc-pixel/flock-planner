import { endOfMonth, format, startOfDay, startOfMonth } from "date-fns";

export function ymd(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function monthRange(monthAnchor: Date): { start: Date; end: Date } {
  // monthAnchor herhangi bir gün olabilir; ayın başına/sonuna normalize ediyoruz
  const start = startOfDay(startOfMonth(monthAnchor));
  const end = startOfDay(endOfMonth(monthAnchor));
  return { start, end };
}

