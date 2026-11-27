# Admin operations

This document describes the current administrator UI and the read-only checks used for the
`dev/discover-protect-admin` branch. It is intentionally about the current two-direction product;
the retired five-stream administration UI is not a supported route or workflow.

## Authentication and route boundaries

1. Open `/login` and authenticate with the administrator email and password.
2. The browser stores only the short-lived administrator access token in `localStorage` under
   `ptr-admin-token`. It is attached only to API requests whose path contains `/admin/`.
3. The route guard protects the shell and all operational pages. A `401` clears the token and sends
   the administrator back through login. Normal-user authentication is not used by this SPA.

The current sidebar is: Dashboard, Users, Taxonomy, Sources, Articles, Digests, Jobs, Info pages,
and Administrators. The `/coverage` compatibility URL redirects to `/taxonomy`. There is no current
stream editor, stream filter, experience-level editor, digest opt-in editor, Users Analytics route,
or activity-events route.

## Source discovery and Candidate → Active

Taxonomy contains technologies and interests. From a taxonomy detail page, **Discover sources**
queues the backend discovery job. The job proposes source entry points, then the shared candidate
verifier normalizes, deduplicates, and validates them. The Sources page has the candidate tab and
candidate detail view; source detail separates lifecycle maturity from operational health.

### Candidate lifecycle

- A new proposal starts as `pending`.
- A verified proposal creates or reuses a source with `candidate` maturity and enters the normal
  scheduler/ingestion pipeline. The UI exposes the candidate's origin, expected/detected type,
  proposal reason, validation error, linked taxonomy, source health, and promotion progress.
- Promotion evidence is recorded only for a distinct article from a successfully delivered,
  scheduled **Daily** digest. The threshold is three distinct publications from the source. The
  progress shown in Sources, Candidates, Coverage, and Promotion evidence is capped at `0–3`.
- On the third qualifying publication, source maturity changes from `candidate` to `active` and
  the linked candidate status becomes `active`.
- Previews, resends, feedback, failed deliveries, and repeated copies of the same article do not
  count. Operational status (`active`, `degraded`, or `disabled`) remains separate from maturity.

### Discovery exclusions

Discovery does not persist a candidate when validation finds an invalid or unreachable entry point,
an unsupported source type, no publications, failed extraction, a taxonomy mismatch, a duplicate,
or processing failure. Homepages and individual article URLs are not valid discovery entry points;
the verifier requires a reachable RSS/Atom feed or article-section listing with real article links.
GitHub Releases sources are explicitly rejected by candidate verification and user submission.

## Articles, digests, and historical archive

Article detail presents extracted content as plain text and renders analysis attributes as labeled
fields. The attributes include pre-screen relevance/reason, short and long summaries, why it matters,
practical value, pre-screen/full-analysis timestamps, relevance/quality/final/urgency scores,
daily/weekly inclusion flags, evergreen/breaking-change flags, tags, material type, complexity,
and structured release/security data. **Retry analysis** is an administrator action; it does not
change the global article model boundary.

Current digest details render persisted items in `Discover` then `Protect` order and preserve each
item's stored direction. Candidate provenance is shown when returned by the API. The admin preview
uses the selected user's profile but is delivered to the authenticated administrator.

`/digest-archive` is a separate, read-only historical view. It calls `/admin/digest-archive` and
`/admin/digest-archive/:id`, displays the immutable original subject/body and delivery metadata,
and does not resend, edit, or reclassify a historical email. Archive routes are behind the same
administrator guard and API bearer authentication as the rest of the shell; the archive is not a
public or normal-user-authenticated endpoint. Legacy stream-page data may remain inside an archive
payload for historical fidelity, but it is not current admin UI or current email structure.

Info Pages use the admin-only `/admin/info-pages` API and Editor.js OutputData JSON (`fullText` is
an object, not a JSON-encoded string). Deploy the coordinated backend contract/migration before
using create or edit against production.

## Local `ptr-local` verification

The Compose file lives in the sibling backend checkout. The stack uses these browser-reachable
ports: portal `4300`, admin `4301`, backend `3300`, and mail capture `3400`.

```bash
cd ../ptr-backend
cp .env.example .env # first setup only; set local DB, API, admin, and AI values
docker compose -f docker-compose.local.yml up -d --build
docker compose -f docker-compose.local.yml ps
```

From this checkout, run the full desktop/mobile Chromium suite against the built admin container:

```bash
PLAYWRIGHT_STACK_MODE=1 \
  node --env-file=../ptr-backend/.env node_modules/playwright/cli.js test
```

The same command can target another browser-reachable origin with `PLAYWRIGHT_BASE_URL`. The suite
reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the backend `.env` without printing them. Install the
repository's browser once when needed: `npx playwright install chromium`. The suite is read-only
with respect to production; local fixtures and the local mail capture are the only permitted test
data.

Useful checks are:

```bash
npm run lint
npm test
npm run format:check
npx tsc -p tsconfig.e2e.json --noEmit
npm run build
git diff --check
```
