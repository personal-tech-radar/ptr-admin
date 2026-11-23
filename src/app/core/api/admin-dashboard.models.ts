export type AdminPeriod = '24h' | '7d' | '30d';

export interface PeriodBounds {
  value: AdminPeriod;
  from: string;
  to: string;
  dauFrom: string;
  wauFrom: string;
  mauFrom: string;
  semantics: string;
}

export interface SignalCounts {
  opened: number;
  saved: number;
  useful: number;
  notUseful: number;
  total: number;
}

export interface DashboardOverview {
  users: number;
  sources: number;
  articles: number;
  digests: number;
  failedJobs: number;
  generatedAt: string;
}
