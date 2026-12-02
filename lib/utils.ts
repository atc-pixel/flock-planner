import { addWeeks } from 'date-fns';

// --- TİPLER ---
// type özelliğini ekledik (UI'da ikon ve renk değişimi için)
export type Coop = { id: string; name: string; type: 'hen' | 'chick' };

export type Flock = { 
  id: string; 
  name: string;
  coopId: string; // Transfer sonrası tavuk kümesi (hen)
  chickCoopId?: string; // Transfer öncesi civciv kümesi (C1 veya C2) - sadece chick sürüleri için
  hatchDate: Date; 
  initialCount: number;
  isMolting: boolean; 
  lane: 0 | 1; 
  moltDate?: Date;
  transferDate?: Date;
  exitDate?: Date; // planned exit (planner)
  closedDate?: Date; // actual exit: flock closed, records end here
};

// --- SABİTLER ---
// 8 Kümes Tanımı (6 Tavuk, 2 Civciv)
export const INITIAL_COOPS: Coop[] = [
  // Tavuk Kümesleri (K)
  { id: 'T1', name: 'Kümes T1', type: 'hen' }, 
  { id: 'T2', name: 'Kümes T2', type: 'hen' },
  { id: 'T3', name: 'Kümes T3', type: 'hen' }, 
  { id: 'T4', name: 'Kümes T4', type: 'hen' },
  { id: 'T5', name: 'Kümes T5', type: 'hen' }, 
  { id: 'T6', name: 'Kümes T6', type: 'hen' },
  // Civciv Kümesleri (C)
  { id: 'C1', name: 'Civciv C1', type: 'chick' }, 
  { id: 'C2', name: 'Civciv C2', type: 'chick' },
];

export const RULES = {
  transferRangeStart: 13, 
  transferRangeDuration: 5, 
  peakMaxWeek: 24,
  // Default planned exit, independent of molting
  defaultExitWeek: 125,
  exitWeekMin: 70,
  exitWeekMax: 130,
  sanitationWeeks: 3,
  pixelsPerWeek: 24,
};

export type ProductionLog = {
  id?: string;
  flockId: string;
  coopId: string;
  date: Date;
  mortality: number;
  cull: number; // Iskarta/Kesim
  avgWeight?: number;
  eggCount: number;
  brokenEggCount: number;
  dirtyEggCount: number;
  feedConsumed: number;
  waterConsumed: number;
  updatedAt?: Date;
};

// --- HESAPLAMA MOTORU ---
export const calculateTimeline = (flock: Flock) => {
  if (!flock.hatchDate) return null;

  const transfer = flock.transferDate 
    ? flock.transferDate 
    : addWeeks(flock.hatchDate, RULES.transferRangeStart);

  const peak = addWeeks(flock.hatchDate, RULES.peakMaxWeek);
  
  // Actual exit (closed) wins over the planned week
  const exit: Date =
    flock.closedDate ?? flock.exitDate ?? addWeeks(flock.hatchDate, RULES.defaultExitWeek);
  
  const sanWeeks = RULES.sanitationWeeks || 3; 
  const sanitationEnd = addWeeks(exit, sanWeeks);
  
  return { transfer, peak, exit, sanitationEnd };
};
// --- SÜRÜ YAŞAMI ---
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Last day that belongs to the flock's records (closed flocks only). */
export const flockRecordsEnd = (flock: Flock): Date | undefined =>
  flock.closedDate ? dayStart(flock.closedDate) : undefined;

/** Flock exists on this day: hatched and not yet closed. */
export const isFlockAliveOn = (flock: Flock, date: Date): boolean => {
  if (!flock.hatchDate) return false;
  const d = dayStart(date);
  if (d < dayStart(flock.hatchDate)) return false;
  const end = flockRecordsEnd(flock);
  return !end || d <= end;
};
