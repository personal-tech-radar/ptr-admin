-- Deterministic persisted candidate for the M6 admin live Playwright flow.
INSERT INTO source_candidates (
  id, "normalizedUrl", domain, "seedKey", status, "detectedType", origin,
  "proposedName", "expectedSourceType", "relevanceReason", "createdAt", "updatedAt"
) VALUES (
  '00000000-0000-4000-8000-000000000006',
  'https://candidate.example.dev/feed.xml',
  'candidate.example.dev',
  'm6-admin-live-candidate',
  'pending',
  'rss',
  'seed',
  'M6 local candidate',
  'rss',
  'Deterministic persisted candidate for the admin live flow.',
  now(), now()
)
ON CONFLICT (id) DO UPDATE SET
  "normalizedUrl" = EXCLUDED."normalizedUrl",
  domain = EXCLUDED.domain,
  "seedKey" = EXCLUDED."seedKey",
  status = EXCLUDED.status,
  "detectedType" = EXCLUDED."detectedType",
  origin = EXCLUDED.origin,
  "proposedName" = EXCLUDED."proposedName",
  "expectedSourceType" = EXCLUDED."expectedSourceType",
  "relevanceReason" = EXCLUDED."relevanceReason",
  "updatedAt" = now();
