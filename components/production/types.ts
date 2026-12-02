export type DailyLogField =
  | 'mortality'
  | 'eggCount'
  | 'brokenEggCount'
  | 'dirtyEggCount'
  | 'avgWeight'
  | 'feedConsumed'
  | 'waterConsumed'
  | 'notes';

export type TableRowData = {
  date: Date;
  logId?: string;
  mortality: number;
  
  // Yumurta Verileri
  goodCount: number;
  brokenEggCount: number;
  dirtyEggCount: number;
  eggCount: number; // DB'deki Toplam
  
  avgWeight: number;
  feedConsumed: number;
  waterConsumed: number;
  
  notes: string;
  
  // Hesaplananlar
  currentBirds: number; 
  yield: number;
  brokenRate: number;
  dirtyRate: number;
  ageInWeeks: number;
  
  isDirty: boolean;
  // daily_logs fields edited since last load; only these are written on save
  dirtyFields?: DailyLogField[];
  
  specialEvent?: {
    title: string;
    color: string;
  } | null;
};

export type LevelNo = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type SolidsByLevel = Partial<Record<LevelNo, number>>;

export type DailyLogSolidsDoc = {
  id: string;
  flockId: string;
  coopId?: string;
  date: Date;
  createdAt?: Date;
  createdBy?: string;
  solidsByLevel: SolidsByLevel;
};

export type LevelsRowData = {
  date: Date;
  flockId: string;
  levels: Record<LevelNo, number | null>;
  hasLog: boolean;
};

// BU TİP GÜNCELLENDİ: avgWeight EKLENDİ
export type WeeklyData = {
    key: string;
    weekNum: number;
    startDate: Date;
    endDate: Date;
    
    totalMortality: number;
    totalEggs: number;
    totalBroken: number;
    totalDirty: number;
    
    avgWeight: number; 
    birdDays: number;
    startBirds: number;
    days: number;

    avgYield: number
    
    notes: Set<string>;
};