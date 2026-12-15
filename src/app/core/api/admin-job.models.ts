import type { Page } from './admin-api.service';

export type QueueName =
  | 'feed-fetch'
  | 'article-analysis'
  | 'digest'
  | 'web-source-browser-fetch'
  | 'taxonomy-source-discovery';
/** Bull job.name values currently registered by the backend QueueService. */
export const jobTypes = [
  'fetch-source',
  'analyze-article',
  'digest-sweep',
  'send-personal-digest',
  'browser-fetch-source',
  'discover-taxonomy-sources',
  'process-source-candidate',
  'cleanup-technical-history',
  'resend-digest',
] as const;
export type JobType = (typeof jobTypes)[number];
export type JobState =
  | 'waiting'
  | 'active'
  | 'delayed'
  | 'paused'
  | 'prioritized'
  | 'failed'
  | 'completed'
  | 'unknown'
  | 'waiting-children';
export interface QueueSummary {
  waiting: number;
  active: number;
  completed: number;
  delayed: number;
  paused: number;
  prioritized: number;
  failed: number;
}
export type QueueSummaryMap = Partial<Record<QueueName, Omit<QueueSummary, 'queue'>>>;
export interface JobReference {
  type: 'source' | 'article' | 'candidate' | 'taxonomy' | 'digest' | 'user';
  id: string;
}
export interface AdminJob {
  queue: QueueName;
  id: string;
  type: string;
  name: string;
  state: JobState;
  timestamp: number;
  processedOn: number | null;
  finishedOn: number | null;
  attemptsMade: number;
  attempts: number;
  failedReason: string | null;
  attemptErrors: string[];
  reference: JobReference | null;
  result?:
    | {
        outcome: 'skipped';
        reason: 'source_missing';
        sourceId: string;
      }
    | {
        outcome: 'completed';
        cutoff: string;
        removed: {
          ingestionAttempts: number;
          discoveryQuotaRecords: number;
          discoveryRequests: number;
        };
      }
    | null;
}
export type JobPage = Page<AdminJob>;
export const cancellableStates: JobState[] = ['waiting', 'delayed', 'paused', 'prioritized'];
export function jobReferencePath(reference: JobReference | null): string | null {
  if (!reference) return null;
  switch (reference.type) {
    case 'source':
      return `/sources/${reference.id}`;
    case 'article':
      return `/articles/${reference.id}`;
    case 'candidate':
      return `/sources/candidates/${reference.id}`;
    case 'taxonomy':
      return `/taxonomy/${reference.id}`;
    case 'digest':
      return `/digests/${reference.id}`;
    case 'user':
      return `/users/${reference.id}`;
  }
}
