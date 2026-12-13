export type AdminPeriod = '24h' | '7d' | '30d';

export interface AdminDashboardDirectionMetrics {
  discover: number;
  protect: number;
}

export interface AdminDashboardSourceMetrics {
  total: number;
  active: number;
  candidate: number;
  degraded: number;
  disabled: number;
}

export interface AdminDashboardCandidateMetrics {
  total: number;
  pending: number;
  verified: number;
  rejected: number;
  active: number;
}

export interface AdminDashboardPeriodMetrics {
  users: {
    registered: number;
    verified: number;
    onboarded: number;
    dau: number;
    wau: number;
    mau: number;
  };
  sources: AdminDashboardSourceMetrics;
  candidates: AdminDashboardCandidateMetrics;
  sourceTypes: { rss: number; atom: number; web: number };
  articles: { discovered: number; analyzed: number; failed: number; pending: number };
  digests: {
    sent: number;
    failed: number;
    skipped: number;
    directions: AdminDashboardDirectionMetrics;
  };
  signals: { opens: number; saves: number; useful: number; notUseful: number };
}

export interface AdminDashboardOverviewDto {
  selectedPeriod?: 'allTime' | AdminPeriod;
  users: number;
  sources: number;
  sourceCandidates: number;
  articles: number;
  digests: number;
  failedJobs: number;
  backendHealth: { status: 'ok'; uptimeSeconds: number };
  queueHealth: Record<string, Record<string, number>>;
  directions: AdminDashboardDirectionMetrics;
  sourceMetrics: AdminDashboardSourceMetrics;
  candidateMetrics: AdminDashboardCandidateMetrics;
  allTime: AdminDashboardPeriodMetrics;
  last24h: AdminDashboardPeriodMetrics;
  last7d: AdminDashboardPeriodMetrics;
  last30d: AdminDashboardPeriodMetrics;
  generatedAt: string;
}

// Compatibility alias for existing API consumers while the DTO contract is updated.
export type DashboardOverview = AdminDashboardOverviewDto;

export interface SignalCounts {
  opened: number;
  saved: number;
  useful: number;
  notUseful: number;
  total: number;
}
