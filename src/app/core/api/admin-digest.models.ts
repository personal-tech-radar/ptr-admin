import type { Page } from './admin-api.service';

export type DigestDirection = 'discover' | 'protect';

export interface AdminDigest {
  id: string;
  userId: string | null;
  userEmail: string | null;
  actualRecipientEmail: string | null;
  type: 'daily' | 'weekly';
  deliveryMode: 'scheduled' | 'admin_preview';
  status: string;
  periodStart: string;
  periodEnd: string;
  subject: string;
  createdAt: string;
  sentAt: string | null;
  triggeringAdministratorId: string | null;
}
export interface DigestScoreBreakdown {
  interestMatch: number;
  qualityScore: number;
  recencyScore: number;
  sourcePreferenceAdjustment: number;
  technologyMatch: number;
}
export interface DigestItem {
  id: string;
  articleId: string;
  article: { title: string; url: string; status: string };
  position: number;
  direction?: DigestDirection | null;
  isCandidate: boolean | null;
  scoreBreakdown: DigestScoreBreakdown | null;
}
export interface DigestDetail extends AdminDigest {
  items: DigestItem[];
}
export interface DigestArchiveSummary {
  id: string;
  digestId: string;
  archiveVersion: number;
  type: string;
  periodKey: string;
  subject: string;
  sentAt: string | null;
  itemCount: number;
}
export interface DigestArchive extends DigestArchiveSummary {
  userId: string | null;
  userEmail: string | null;
  userDisplayName: string | null;
  periodStart: string;
  periodEnd: string;
  intro: string;
  htmlBody: string;
  textBody: string;
  status: string;
  deliveryMode: string;
  actualRecipientEmail: string | null;
  buildDebug: Record<string, unknown> | null;
  statisticsSnapshot: Record<string, unknown> | null;
  items: Record<string, unknown>[];
  streamPages: Record<string, unknown>[];
}
export type DigestPage = Page<AdminDigest>;
export type DigestArchivePage = Page<DigestArchiveSummary>;

export interface AdminPreviewResult {
  accepted: boolean;
  digestId: string;
  status: string;
  queued: boolean;
  reused: boolean;
}

export interface AdminReplayDailyResult {
  accepted: true;
  date: string;
  digestId: string;
}

export interface AdminReplayWorkweekResult {
  accepted: true;
  friday: string;
  dailyDigestIds: string[];
  weeklyDigestId: string;
}
