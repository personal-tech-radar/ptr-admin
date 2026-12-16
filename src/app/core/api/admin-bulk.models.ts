export type AdminBulkSelection = 'all' | 'selected';

export interface AdminBulkEnqueueDetail {
  id: string;
  outcome: 'skipped' | 'failed';
  reason: string;
}

export interface AdminBulkEnqueueResponse {
  selection: AdminBulkSelection;
  matched: number;
  accepted: number;
  alreadyQueued: number;
  skipped: number;
  failed: number;
  details: AdminBulkEnqueueDetail[];
  detailsTruncated: boolean;
}
