import type { Page } from './admin-api.service';
import type { SignalCounts } from './admin-dashboard.models';

export type SourceType = 'rss' | 'atom' | 'web';
export type SourceStatus = 'active' | 'degraded' | 'disabled';
export type SourceMaturity = 'candidate' | 'active';
export type SourceEvidenceProvenance = 'scheduled_daily';
export type SourceDiscoveryOrigin = 'user_submission' | 'technology' | 'interest' | 'seed';
export type SourceRole = 'editorial' | 'specialist' | 'operational';
export type SourceDirection = 'discover' | 'protect';

export interface SourceRef {
  id: string;
  name: string;
}
export interface WebRecipe {
  preferredDiscoveryMethod: string | null;
  preferredExtractionMethod: string | null;
  lastValidatedAt: string | null;
  sitemapUrl: string | null;
  entryUrls: string[];
  articleLinkSelector: string | null;
  articleContentSelector: string | null;
  nextPageSelector: string | null;
  allowedPathPatterns: string[];
  excludedPathPatterns: string[];
}

export interface AdminSource {
  id: string;
  name: string;
  url: string;
  type: SourceType;
  role: SourceRole;
  eligibleDirections: SourceDirection[];
  preferredDirection: SourceDirection | null;
  enabled: boolean;
  status: SourceStatus;
  maturity: SourceMaturity;
  promotionEvidenceCount: number;
  promotionProgress: number;
  consecutiveFailures: number;
  lastSuccessfulFetchAt: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  processedArticleCount: number;
  associatedTechnologies: SourceRef[];
  associatedInterests: SourceRef[];
  trustScore: number;
  lastCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
  webConfig: WebRecipe | null;
  interactionScore: number;
  includedSignalCount: number;
}

export interface SourcePromotionEvidence {
  id: string;
  sourceId: string;
  sourceName: string;
  articleId: string;
  articleTitle: string;
  digestId: string;
  digestPeriodKey: string;
  provenance: SourceEvidenceProvenance;
  firstSuccessAt: string;
  evidenceCount: number;
  promotionProgress: number;
}

export interface SourceCoverage {
  technologyInterestId: string;
  name: string;
  kind: 'technology' | 'interest';
  activeSources: number;
  degradedSources: number;
  disabledSources: number;
  candidateSources: number;
  observationCount: number;
  origin: SourceDiscoveryOrigin | null;
  discoveredAt: string | null;
  provenance: SourceEvidenceProvenance | null;
}

export type SourcePage = Page<AdminSource>;

export interface SourceAttempt {
  id: string;
  startedAt: string;
  completedAt: string | null;
  succeeded: boolean;
  publicationsProcessed: number;
  error: string | null;
}

export interface SourceDetail extends AdminSource {
  signals: SignalCounts;
  volume: {
    receivedArticles: number;
    totalArticles: number;
    attempts: number;
    successfulAttempts: number;
    failedAttempts: number;
    publicationsProcessed: number;
  };
  recentAttempts: SourceAttempt[];
}

export interface CreateSource {
  name: string;
  url: string;
  type: SourceType;
}

export interface SourceCandidate {
  id: string;
  normalizedUrl: string;
  domain: string;
  seedKey: string | null;
  origin: 'user_submission' | 'technology' | 'interest' | 'seed';
  technologyInterestId: string | null;
  technologyInterestName: string | null;
  expectedSourceType: SourceType | null;
  proposedName: string | null;
  relevanceReason: string | null;
  role: SourceRole;
  eligibleDirections: SourceDirection[];
  preferredDirection: SourceDirection | null;
  status: 'pending' | 'verified' | 'rejected' | 'active';
  detectedType: 'rss' | 'atom' | 'web' | null;
  proposedConfig: Record<string, unknown> | null;
  validationError: string | null;
  rejectionCode: string | null;
  activatedSourceId: string | null;
  activatedSourceStatus?: SourceStatus | null;
  activatedSourceMaturity?: SourceMaturity | null;
  promotionProgress?: number | null;
  lastValidatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
