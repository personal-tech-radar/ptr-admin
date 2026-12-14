import { execFileSync } from 'node:child_process';
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';

const email = process.env['ADMIN_EMAIL'];
const password = process.env['ADMIN_PASSWORD'];

async function signIn(page: Page) {
  if (!email || !password) throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required for E2E');
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

async function expectDialogCentered(page: Page, dialog: Locator) {
  const bounds = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(bounds).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport!.width / 2)).toBeLessThan(2);
  expect(Math.abs(bounds!.y + bounds!.height / 2 - viewport!.height / 2)).toBeLessThan(2);
}

test('dashboard loads real totals and links to operational sections', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  await signIn(page);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Dashboard totals' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Users', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sources', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Articles', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Digests', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Failed jobs' })).toHaveAttribute(
    'href',
    /state=failed/,
  );
  await expect(page.getByText('Last refreshed')).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('sources and candidates preserve filters and open full details', async ({ page }) => {
  const browserErrors: string[] = [];
  let candidateListResponseStatus: number | undefined;
  let sourceDetailPeriod: string | null | undefined;
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (
      /\/admin\/sources\/[0-9a-f-]+$/.test(url.pathname) &&
      response.request().method() === 'GET'
    ) {
      sourceDetailPeriod = url.searchParams.get('period');
    }
    if (
      response.url().includes('/admin/source-candidates') &&
      response.request().method() === 'GET'
    ) {
      candidateListResponseStatus = response.status();
    }
  });
  await signIn(page);
  await page.goto('/sources');
  await expect(page.getByRole('heading', { name: 'Sources' })).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByText('Content pipeline', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Period article count:', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Web method' })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: 'Last attempt' })).toHaveCount(0);
  for (const header of [
    'Name & URL',
    'Type',
    'Enabled',
    'Role & coverage',
    'Eligible / preferred directions',
    'Maturity / 3-step progress',
    'Fetch health / failures',
    'Last successful fetch',
  ]) {
    await expect(page.getByRole('columnheader', { name: header })).toBeVisible();
  }
  await expect(page.getByRole('columnheader').first()).toHaveText('Name & URL');
  await expect(page.getByRole('button', { name: 'Apply filters' })).toHaveClass(/primary/);
  await expect(page.getByLabel('Fetching status').first()).toHaveValue('');
  const sourceRow = page.locator('tbody tr').first();
  await sourceRow.locator('td').nth(0).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/sources\/[0-9a-f-]+/);
  await expect.poll(() => sourceDetailPeriod).toBe('24h');
  expect(new URL(page.url()).searchParams.has('period')).toBe(false);
  await expect(page.getByRole('heading', { name: 'Lifecycle' })).toBeVisible();
  await expect(page.getByText('Daily publication evidence', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Promotion evidence' })).toBeVisible();
  await expect(page.locator('.source-status')).toBeVisible();
  await expect(
    page.locator('.header-source-actions').getByRole('button', { name: /Disable|Activate/ }),
  ).toBeVisible();
  await expect(
    page.locator('.header-source-actions').getByRole('button', { name: 'Soft-delete source' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /View source articles/ })).toBeVisible();

  await page.goto('/sources?tab=candidates&status=pending');
  await expect(page.getByLabel('Verification status').first()).toHaveValue('pending');
  await expect(page.getByRole('link', { name: /Candidates/ })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('status')).toBe('pending');
  const pendingRows = page.locator('tbody tr');
  if ((await pendingRows.count()) === 0) {
    await expect(page.getByText('No candidates found', { exact: true })).toBeVisible();
  } else {
    await expect(pendingRows.first()).toBeVisible();
  }

  await page.goto('/sources?tab=candidates&status=verified');
  await expect(page.getByLabel('Verification status').first()).toHaveValue('verified');
  expect(new URL(page.url()).searchParams.get('status')).toBe('verified');
  const candidateRow = page.locator('tbody tr').first();
  await expect(candidateRow).toBeVisible();
  for (const header of [
    'Name & URL',
    'Origin & taxonomy',
    'Role / directions',
    'Verification / detected type',
    'Reason',
    'Activated source',
    'Submitted',
  ]) {
    await expect(page.getByRole('columnheader', { name: header })).toBeVisible();
  }
  await expect(page.getByRole('columnheader').first()).toHaveText('Name & URL');
  await expect(candidateRow).toContainText(/verified/i);
  const candidateName = await candidateRow.locator('td').first().locator('strong').innerText();
  const candidateUrl = await candidateRow.locator('td').first().locator('a').innerText();
  expect(candidateName).toBeTruthy();
  expect(candidateUrl).toMatch(/^https?:\/\//);
  await expect.poll(() => candidateListResponseStatus).toBe(200);
  await candidateRow.locator('a').first().click();
  await expect(page).toHaveURL(/\/sources\/candidates\/[0-9a-f-]+/);
  await expect(page.getByRole('heading', { name: candidateName })).toBeVisible();
  await expect(page.locator('header.page-header a[target="_blank"]')).toHaveText(candidateUrl);
  await expect(page.getByRole('heading', { name: 'Proposal context' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Validation result' })).toBeVisible();
  expect(browserErrors).toEqual([]);
});

test('articles expose every populated analysis attribute from the live API', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await signIn(page);
  await page.goto('/articles?status=analyzed');
  await expect(page.getByRole('heading', { name: 'Articles' })).toBeVisible();
  await expect(page.getByLabel('Status')).toHaveValue('analyzed');
  const token = await page.evaluate(() => localStorage.getItem('ptr-admin-token'));
  expect(token).toBeTruthy();
  const apiBaseUrl = process.env['PLAYWRIGHT_API_BASE_URL'] ?? 'http://localhost:3300';
  const authorization = { Authorization: `Bearer ${token}` };
  const listResponse = await page.request.get(
    `${apiBaseUrl}/admin/articles?status=analyzed&page=1&limit=100`,
    { headers: authorization },
  );
  expect(listResponse.status()).toBe(200);
  const list = (await listResponse.json()) as { data: { id: string; title: string }[] };
  const fixture = list.data.find(
    (article) => article.title === 'Node.js — Weekly Update - Jun 12th, 2015',
  );
  expect(fixture).toBeDefined();

  const detailResponse = await page.request.get(`${apiBaseUrl}/admin/articles/${fixture!.id}`, {
    headers: authorization,
  });
  expect(detailResponse.status()).toBe(200);
  const detail = (await detailResponse.json()) as {
    title: string;
    analysis: Record<string, unknown> | null;
  };
  expect(detail.title).toBe(fixture!.title);
  expect(detail.analysis).not.toBeNull();
  const analysis = detail.analysis!;

  await page.goto(`/articles/${fixture!.id}`);
  await expect(page.getByRole('heading', { name: detail.title })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Source data and processing' })).toBeVisible();
  await expect(page.getByText('Feed summary', { exact: true })).toHaveCount(0);
  await expect(page.locator('.article-sections > .panel:first-child dd dl')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Analysis', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Analysis attributes' })).toBeVisible();
  await expect(page.getByText('No extraction configuration.', { exact: true })).toHaveCount(0);
  await expect(page.locator('pre')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Soft-delete article' })).toBeVisible();

  const analysisField = (label: string) =>
    page.locator('.analysis-panel dt', { hasText: label }).locator('..');
  const attributeField = (label: string) =>
    page.locator('.analysis-attributes > dl dt', { hasText: label }).locator('..');
  const display = (value: unknown) =>
    value === null || value === undefined
      ? '—'
      : typeof value === 'boolean'
        ? value
          ? 'Yes'
          : 'No'
        : typeof value === 'string' || typeof value === 'number'
          ? String(value)
          : JSON.stringify(value);

  for (const [field, label] of [
    ['preScreenIsRelevant', 'Pre-screen relevant'],
    ['preScreenReason', 'Pre-screen reason'],
    ['shortSummary', 'Short summary'],
    ['longSummary', 'Long summary'],
    ['whyItMatters', 'Why it matters'],
    ['practicalValue', 'Practical value'],
  ] as const) {
    expect(analysis[field]).not.toBeNull();
    await expect(analysisField(label)).toContainText(display(analysis[field]));
  }
  for (const [field, label] of [
    ['preScreenAt', 'Pre-screened'],
    ['fullAnalysisAt', 'Full analysis'],
  ] as const) {
    expect(analysis[field]).not.toBeNull();
    await expect(analysisField(label)).not.toContainText('—');
  }
  await expect(attributeField('Tags')).toContainText((analysis['tags'] as string[]).join(', '));
  await expect(attributeField('Scores')).toContainText(
    `Relevance ${display(analysis['relevanceScore'])}`,
  );
  await expect(attributeField('Scores')).toContainText(
    `Quality ${display(analysis['qualityScore'])}`,
  );
  await expect(attributeField('Scores')).toContainText(`Final ${display(analysis['finalScore'])}`);
  await expect(attributeField('Scores')).toContainText(
    `Urgency ${display(analysis['urgencyScore'])}`,
  );
  await expect(attributeField('Material type')).toContainText(display(analysis['materialType']));
  await expect(attributeField('Evergreen / breaking changes')).toContainText(
    `${display(analysis['evergreen'])} / ${display(analysis['breakingChanges'])}`,
  );
  await expect(attributeField('Digest eligible')).toContainText(
    `Daily: ${display(analysis['shouldIncludeInDailyDigest'])} · Weekly: ${display(analysis['shouldIncludeInWeeklyDigest'])}`,
  );
  await expect(page.getByRole('heading', { name: 'Release data' })).toBeVisible();
  await expect(page.getByText('Version', { exact: true })).toBeVisible();
  await expect(
    page.getByText(String((analysis['releaseData'] as Record<string, unknown>)['version']), {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText('Breaking', { exact: true })).toBeVisible();
  await expect(page.getByText('No', { exact: true }).last()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Security data' })).toBeVisible();
  await expect(page.getByText('Cve', { exact: true })).toBeVisible();
  await expect(page.getByText('CVE-2015-1788', { exact: true })).toBeVisible();
  await expect(page.getByText('Severity', { exact: true })).toBeVisible();
  await expect(page.getByText('high', { exact: true })).toBeVisible();

  const extractedContentButton = page.getByRole('button', { name: 'View extracted content' });
  await expect(extractedContentButton).toBeVisible();
  const extractedContentSpacing = await page
    .locator('.extracted-content-control')
    .evaluate((element) => {
      const styles = getComputedStyle(element);
      return { marginTop: styles.marginTop, paddingTop: styles.paddingTop };
    });
  expect(extractedContentSpacing).toEqual({ marginTop: '18px', paddingTop: '16px' });
  const extractedContentDialog = page.getByRole('dialog', { name: 'Extracted content' });
  await expect(extractedContentDialog).toBeHidden();
  await extractedContentButton.click();
  await expect(extractedContentDialog).toBeVisible();
  await expectDialogCentered(page, extractedContentDialog);
  await expect(extractedContentDialog.locator('.raw-content')).not.toContainText(/<[^>]+>/);
  await extractedContentDialog.getByRole('button', { name: 'Close' }).click();
  await expect(extractedContentDialog).toBeHidden();
  await expect(extractedContentButton).toBeFocused();
  const sectionColumns = await page
    .locator('.article-sections')
    .evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(' ').length);
  expect(sectionColumns).toBe(1);
  await expect(page.getByRole('heading', { name: 'Taxonomy' })).toBeVisible();
  await expect(page.getByText('Primary stream', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Streams', { exact: true })).toHaveCount(0);
  await page.goto('/articles');
  await page.getByLabel('Status').selectOption('failed');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/status=failed/);
  expect(browserErrors).toEqual([]);
});

test('taxonomy topics, source coverage, and confirmed source discovery', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await signIn(page);
  await page.goto('/taxonomy?kind=technology');
  await expect(page.getByRole('heading', { name: 'Taxonomy' })).toBeVisible();
  await expect(page.getByLabel('Kind').first()).toHaveValue('technology');
  await expect(page.getByText('Content model', { exact: true })).toHaveCount(0);
  await expect(
    page.getByText('Manage topics and streams; inspect actual source coverage.'),
  ).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Coverage', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add technology or interest' }).click();
  const createDialog = page.getByRole('dialog', { name: 'Add technology or interest' });
  await expect(createDialog).toBeVisible();
  await expectDialogCentered(page, createDialog);
  await expect(createDialog.getByLabel('Name')).toBeVisible();
  await expect(createDialog.getByLabel('Kind')).toBeVisible();
  await page.route('**/admin/technology-interests', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Topic already exists' }),
    });
  });
  await createDialog.getByLabel('Name').fill('Existing topic');
  await createDialog.getByRole('button', { name: 'Add technology or interest' }).click();
  await expect(createDialog.getByRole('alert')).toHaveText('Topic already exists');
  await createDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(createDialog).toBeHidden();
  await expect(page.getByLabel('Kind').first()).toHaveValue('technology');
  await expect(page.getByRole('table').or(page.getByText('No topics found.'))).toBeVisible();
  if (await page.getByRole('table').count()) {
    await expect(page.getByRole('columnheader', { name: 'Aliases' })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Updated' })).toHaveCount(0);
  }
  const topicRow = page.locator('tbody tr').first();
  if (await topicRow.count()) {
    await topicRow.locator('td').nth(1).click();
    await expect(page.getByRole('heading', { name: 'Source coverage' })).toBeVisible();
    await expect(
      page.getByText('No source coverage is associated with a content stream.', { exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByLabel('Overall source coverage').getByText('Active sources'),
    ).toBeVisible();
    await expect(page.getByLabel('Content stream coverage')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Topic details' })).toBeVisible();
    await expect(page.getByText('Updated', { exact: true })).toBeVisible();
    await expect(page.getByText('Aliases', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Discover sources' })).toBeVisible();
    await page.getByRole('button', { name: 'Discover sources' }).click();
    const discoverDialog = page.getByRole('dialog', { name: 'Confirm source discovery' });
    await expect(discoverDialog).toBeVisible();
    await expectDialogCentered(page, discoverDialog);
    await expect(discoverDialog.getByRole('button', { name: 'Confirm and discover' })).toHaveClass(
      /primary/,
    );
    await discoverDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(discoverDialog).toBeHidden();
    await page.goBack();
  }
  await expect(page.getByRole('link', { name: 'Content streams' })).toHaveCount(0);
  await expect(page.getByText('Content streams', { exact: true })).toHaveCount(0);
  await page.goto('/coverage');
  await expect(page).toHaveURL(/\/taxonomy$/);
  expect(browserErrors).toEqual([]);
});

test('source maturity, health, promotion evidence, and discovered coverage are non-empty', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/sources');
  const evidenceSourceRow = page.locator('tbody tr').filter({ hasText: 'M6 Candidate' }).first();
  await expect(evidenceSourceRow).toHaveCount(1);
  await expect(evidenceSourceRow.locator('td').nth(2)).toContainText('active');
  await expect(evidenceSourceRow.locator('td').nth(2)).toContainText('3/3 Daily publications');
  await expect(evidenceSourceRow.locator('td').nth(3)).toContainText(/active|degraded|disabled/);
  await evidenceSourceRow.locator('td').nth(0).getByRole('link').click();
  await expect(page).toHaveURL(/\/sources\/[0-9a-f-]+/);
  await expect(page.getByRole('heading', { name: 'Lifecycle' })).toBeVisible();
  await expect(page.locator('.source-status')).toHaveText(/active|degraded|disabled/);
  await expect(page.getByText('Daily publication evidence', { exact: true })).toBeVisible();
  await expect(page.getByText('3/3 distinct publications', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Promotion evidence' })).toBeVisible();
  await expect(page.locator('.promotion-evidence tbody tr')).toHaveCount(3);
  await expect(page.locator('.promotion-evidence tbody tr').first()).not.toContainText('—');

  const token = await page.evaluate(() => localStorage.getItem('ptr-admin-token'));
  const evidence = (await (
    await page.request.get(
      'http://localhost:3300/admin/source-coverage/promotion-evidence?page=1&limit=100',
      { headers: { Authorization: `Bearer ${token ?? ''}` } },
    )
  ).json()) as {
    data: { articleTitle: string; provenance: string; promotionProgress: number }[];
  };
  expect(evidence.data.length).toBeGreaterThan(0);
  expect(evidence.data[0].articleTitle).not.toBe('');
  expect(evidence.data[0].provenance).toBe('scheduled_daily');
  expect(evidence.data[0].promotionProgress).toBeGreaterThan(0);

  await page.goto('/taxonomy?kind=interest');
  await expect(page.getByRole('heading', { name: 'Taxonomy' })).toBeVisible();
  const interestRow = page.locator('tbody tr').first();
  await expect(interestRow).toHaveCount(1);
  await interestRow.locator('td').nth(1).click();
  await expect(
    page.getByRole('heading', { name: 'Discovered and observed associations' }),
  ).toBeVisible();
  const topicId = new URL(page.url()).pathname.split('/').pop();
  const coverage = (await (
    await page.request.get(
      `http://localhost:3300/admin/source-coverage?technologyInterestId=${topicId}&page=1&limit=100`,
      { headers: { Authorization: `Bearer ${token ?? ''}` } },
    )
  ).json()) as {
    data: { origin: string | null; observationCount: number }[];
  };
  expect(coverage.data.length).toBeGreaterThan(0);
  expect(coverage.data[0].origin).toBe('technology');
  expect(coverage.data[0].observationCount).toBe(0);
});

test('queues show real counts and URL-filterable jobs', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await signIn(page);
  await page.goto('/jobs?state=failed');
  await expect(page.getByRole('heading', { name: 'Queues' })).toBeVisible();
  await expect(page.getByText('Operations', { exact: true })).toHaveCount(0);
  await expect(
    page.getByText('Current job snapshots from the five backend queues.', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'State' })).toHaveValue('failed');
  await expect(page.getByRole('region', { name: 'Queue state counts' })).toBeVisible();
  await expect(page.getByRole('table').or(page.getByText('No jobs found.'))).toBeVisible();
  const jobRow = page.locator('tbody tr').first();
  if (await jobRow.count()) {
    await expect(page.getByRole('columnheader').first()).toHaveText('State');
    await jobRow.locator('td').nth(1).click();
    await expect(page.getByRole('heading', { name: 'Job details' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel pending job' })).toHaveCount(0);
  }
  await page.goto('/jobs');
  await page.getByRole('combobox', { name: 'State' }).selectOption('waiting');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/state=waiting/);
  expect(browserErrors).toEqual([]);
});

test('admin can cancel a real queued job and observes its persisted removal', async ({
  page,
}, testInfo: TestInfo) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  await signIn(page);

  const token = await page.evaluate(() => localStorage.getItem('ptr-admin-token'));
  expect(token).toBeTruthy();
  const apiBaseUrl = process.env['PLAYWRIGHT_API_BASE_URL'] ?? 'http://localhost:3300';
  const authorization = { Authorization: `Bearer ${token}` };
  const articlesResponse = await page.request.get(
    `${apiBaseUrl}/admin/articles?status=analyzed&page=1&limit=1`,
    { headers: authorization },
  );
  expect(articlesResponse.status()).toBe(200);
  const articles = (await articlesResponse.json()) as { data: { id: string }[] };
  expect(articles.data).toHaveLength(1);
  const articleId = articles.data[0].id;

  // Seed a real delayed BullMQ job in ptr-local. This uses the backend's installed BullMQ client,
  // not a browser route mock, and keeps the job delayed long enough for the UI flow to cancel it.
  const jobId = `e2e-admin-cancel-${testInfo.project.name}-${Date.now()}`;
  const seedScript = [
    "const { Queue } = require('bullmq');",
    "const queue = new Queue('article-analysis', { connection: { host: process.env.REDIS_HOST || 'redis', port: Number(process.env.REDIS_PORT || 6379), password: process.env.REDIS_PASSWORD || undefined } });",
    `queue.add('analyze-article', { articleId: '${articleId}' }, { jobId: '${jobId}', delay: 60000 }).then(() => queue.close());`,
  ].join('');
  execFileSync('docker', [
    'exec',
    process.env['PLAYWRIGHT_BACKEND_CONTAINER'] ?? 'ptr-local-backend-1',
    'node',
    '-e',
    seedScript,
  ]);

  const seededJobResponse = await page.request.get(
    `${apiBaseUrl}/admin/jobs/${encodeURIComponent('article-analysis')}/${encodeURIComponent(jobId)}`,
    { headers: authorization },
  );
  expect(seededJobResponse.status()).toBe(200);
  expect((await seededJobResponse.json()) as { state: string }).toMatchObject({ state: 'delayed' });
  await page.goto(`/jobs?queue=article-analysis&state=delayed`);
  const jobRow = page.locator('tbody tr').filter({
    has: page.locator(`a[href="/jobs/article-analysis/${jobId}"]`),
  });
  await expect(jobRow).toHaveCount(1);
  await expect(jobRow).toContainText('analyze-article');
  await jobRow.locator(`a[href="/jobs/article-analysis/${jobId}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/jobs/article-analysis/${jobId}`));
  await expect(page.getByRole('heading', { name: 'Job details' })).toBeVisible();
  await expect(page.getByText(jobId, { exact: false })).toBeVisible();

  page.once('dialog', (dialog) => void dialog.accept());
  const deleteResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes(`/admin/jobs/article-analysis/${jobId}`) &&
      response.request().method() === 'DELETE',
  );
  await page.getByRole('button', { name: 'Cancel pending job' }).click();
  expect((await deleteResponsePromise).status()).toBe(200);
  await expect(page).toHaveURL(/\/jobs$/);
  await expect(page.getByRole('heading', { name: 'Queues' })).toBeVisible();

  const detailResponse = await page.request.get(
    `${apiBaseUrl}/admin/jobs/article-analysis/${jobId}`,
    { headers: authorization },
  );
  expect(detailResponse.status()).toBe(404);
  const listResponse = await page.request.get(
    `${apiBaseUrl}/admin/jobs?queue=article-analysis&page=1&limit=100`,
    { headers: authorization },
  );
  expect(listResponse.status()).toBe(200);
  const listedJobs = (await listResponse.json()) as { data: { id: string }[] };
  expect(listedJobs.data.some((job) => job.id === jobId)).toBe(false);
  expect(browserErrors).toEqual([]);
});

test('digests preserve filters and show stored recipient and article details', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await signIn(page);
  await page.goto('/digests?deliveryMode=admin_preview');
  await expect(page.getByRole('heading', { name: 'Digests' })).toBeVisible();
  await expect(page.getByText('Delivery', { exact: true })).toHaveCount(0);
  await expect(
    page.getByText('Review stored deliveries and create administrator previews.', { exact: true }),
  ).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Delivery mode' })).toHaveValue('admin_preview');
  await expect(page.getByRole('table').or(page.getByText('No digests found.'))).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Create administrator preview' })).toBeVisible();
  const digestRow = page.locator('tbody tr').first();
  if (await digestRow.count()) {
    await expect(page.getByRole('columnheader').first()).toHaveText('Status');
    await digestRow.locator('td').nth(1).click();
    await expect(page.getByRole('heading', { name: 'Delivery and recipient' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Included articles' })).toBeVisible();
    await expect(
      page.getByText(/Administrator preview — delivered only to administrator/),
    ).toBeVisible();
  }
  await page.goto('/digests');
  await page.getByRole('combobox', { name: 'Status' }).selectOption('failed');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await expect(page).toHaveURL(/status=failed/);
  expect(browserErrors).toEqual([]);
});

test('digest detail renders an administrator preview grouped by direction', async ({ page }) => {
  await signIn(page);
  const id = '00000000-0000-4000-8000-000000000001';
  await page.route(`**/admin/digests/${id}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id,
        userId: '00000000-0000-4000-8000-000000000002',
        userEmail: 'reader@example.org',
        actualRecipientEmail: 'administrator@example.org',
        type: 'daily',
        deliveryMode: 'admin_preview',
        status: 'sent',
        periodStart: '2026-10-01T00:00:00.000Z',
        periodEnd: '2026-10-02T00:00:00.000Z',
        subject: 'Administrator preview digest',
        createdAt: '2026-10-02T01:00:00.000Z',
        sentAt: '2026-10-02T01:01:00.000Z',
        triggeringAdministratorId: 'administrator',
        items: [
          {
            id: 'digest-item',
            articleId: '00000000-0000-4000-8000-000000000003',
            article: {
              title: 'Stored article',
              url: 'https://example.org/article',
              status: 'analyzed',
            },
            position: 1,
            direction: 'discover',
            isCandidate: null,
            scoreBreakdown: {
              interestMatch: 2,
              qualityScore: 3,
              recencyScore: 4,
              sourcePreferenceAdjustment: 5,
              technologyMatch: 6,
            },
          },
          {
            id: 'legacy-digest-item',
            articleId: '00000000-0000-4000-8000-000000000004',
            article: {
              title: 'Legacy article',
              url: 'https://example.org/legacy-article',
              status: 'analyzed',
            },
            position: 2,
            isCandidate: null,
            scoreBreakdown: {
              interestMatch: 7,
              qualityScore: 8,
              recencyScore: 9,
              sourcePreferenceAdjustment: 10,
              technologyMatch: 11,
            },
          },
          {
            id: 'protect-digest-item',
            articleId: '00000000-0000-4000-8000-000000000005',
            article: {
              title: 'Protect article',
              url: 'https://example.org/protect-article',
              status: 'analyzed',
            },
            position: 3,
            direction: 'protect',
            isCandidate: null,
            scoreBreakdown: {
              interestMatch: 12,
              qualityScore: 13,
              recencyScore: 14,
              sourcePreferenceAdjustment: 15,
              technologyMatch: 16,
            },
          },
        ],
      }),
    }),
  );
  await page.goto(`/digests/${id}`);
  await expect(
    page.getByText('Administrator preview — delivered only to administrator'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Discover' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Protect' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Legacy' })).toBeVisible();
  await expect(page.getByText('Provenance unavailable for this item')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Stored article' })).toBeVisible();
  await expect(page.locator('.digest-article').filter({ hasText: 'Stored article' })).toContainText(
    'Interest',
  );
  await expect(
    page.locator('.digest-article').filter({ hasText: 'Stored article' }),
  ).not.toContainText('Technology');
  await expect(page.locator('.digest-article').filter({ hasText: 'Legacy article' })).toContainText(
    'Technology',
  );
  await expect(page.locator('.digest-article').filter({ hasText: 'Legacy article' })).toContainText(
    'Interest',
  );
  await expect(
    page.locator('.digest-article').filter({ hasText: 'Protect article' }),
  ).toContainText('Technology');
  await expect(
    page.locator('.digest-article').filter({ hasText: 'Protect article' }),
  ).not.toContainText('Interest');
  await expect(page.getByText('Build snapshot', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Stream pages', { exact: true })).toHaveCount(0);
  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: 'Resend stored digest' }).click();
  await expect(page.getByRole('heading', { name: 'Delivery and recipient' })).toBeVisible();
});

test('live sent digest groups Discover before Protect', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  await signIn(page);

  const token = await page.evaluate(() => localStorage.getItem('ptr-admin-token'));
  expect(token).toBeTruthy();
  const apiBaseUrl = process.env['PLAYWRIGHT_API_BASE_URL'] ?? 'http://localhost:3300';
  const authorization = { Authorization: `Bearer ${token}` };
  const listResponse = await page.request.get(
    `${apiBaseUrl}/admin/digests?status=sent&page=1&limit=100`,
    { headers: authorization },
  );
  expect(listResponse.status()).toBe(200);
  const list = (await listResponse.json()) as {
    data: { id: string; type: string; status: string }[];
  };

  let digestId: string | undefined;
  for (const candidate of list.data.filter((item) => item.type === 'daily')) {
    const detailResponse = await page.request.get(`${apiBaseUrl}/admin/digests/${candidate.id}`, {
      headers: authorization,
    });
    if (detailResponse.status() !== 200) continue;
    const detail = (await detailResponse.json()) as {
      items: { direction: 'discover' | 'protect' }[];
    };
    const directions = new Set(detail.items.map((item) => item.direction));
    if (directions.has('discover') && directions.has('protect')) {
      digestId = candidate.id;
      break;
    }
  }
  expect(digestId).toBeDefined();

  await page.goto(`/digests/${digestId}`);
  await expect(page.getByRole('heading', { name: 'Included articles' })).toBeVisible();
  const groups = page.locator('.digest-group h3');
  await expect(groups).toHaveCount(2);
  await expect(groups.nth(0)).toContainText('Discover');
  await expect(groups.nth(1)).toContainText('Protect');
  await expect(page.getByText('Streams', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Experience level', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Daily / weekly digest', { exact: true })).toHaveCount(0);
  expect(browserErrors).toEqual([]);
});

test('live digest archive exposes the complete historical original email', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  await signIn(page);

  const token = await page.evaluate(() => localStorage.getItem('ptr-admin-token'));
  expect(token).toBeTruthy();
  const apiBaseUrl = process.env['PLAYWRIGHT_API_BASE_URL'] ?? 'http://localhost:3300';
  const authorization = { Authorization: `Bearer ${token}` };
  const response = await page.request.get(`${apiBaseUrl}/admin/digest-archive?page=1&limit=100`, {
    headers: authorization,
  });
  expect(response.status()).toBe(200);
  const archive = (await response.json()) as {
    data: { id: string; subject: string; itemCount: number }[];
    meta: { total: number };
  };
  expect(archive.meta.total).toBe(38);
  expect(archive.data).toHaveLength(38);
  expect(archive.data[0].subject).toBeTruthy();

  await page.goto('/digest-archive');
  await expect(page.getByRole('heading', { name: 'Digest archive' })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(38);
  const firstArchive = archive.data[0];
  await page.getByRole('link', { name: firstArchive.subject }).click();
  await expect(page).toHaveURL(new RegExp(`/digest-archive/${firstArchive.id}$`));
  await expect(page.getByRole('heading', { name: firstArchive.subject })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Original text' })).toBeVisible();
  await expect(page.locator('pre.original-text')).not.toHaveText('');
  await expect(page.locator('pre.original-text')).toContainText(firstArchive.subject);
  expect(browserErrors).toEqual([]);
});

test('users expose actual taxonomy selections without legacy labels', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await signIn(page);
  await page.goto('/users');
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  await expect(page.getByText('Product', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Inspect users, selections and retained activity.')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Analytics' })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Include deleted' })).toHaveValue('');
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Technologies / interests' })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Period activity' })).toHaveCount(0);
  await expect(page.getByText('Activity period', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Selected streams', { exact: true })).toHaveCount(0);

  const userRow = page.locator('tbody tr').first();
  await expect(userRow).toHaveCount(1);
  const selectionCell = userRow.locator('td').nth(4);
  await expect(selectionCell).not.toHaveText('—');
  await userRow.locator('td').nth(0).click();
  await expect(page).toHaveURL(/\/users\/[0-9a-f-]+/);
  await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Selections' })).toBeVisible();
  await expect(page.getByText('Level', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Daily / weekly digest', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Streams', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Activity' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Source preferences' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View user digests' })).toBeVisible();
  await expect(page.getByText('Technologies', { exact: true })).toBeVisible();
  await expect(page.getByText('Interests', { exact: true })).toBeVisible();
  const selectionValues = page.locator('.user-detail section').filter({ hasText: 'Selections' });
  await expect(selectionValues).not.toContainText('—');
  expect(browserErrors).toEqual([]);
});

test('administrators retain list, creation form, and logout', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));
  await signIn(page);
  await page.goto('/admins');
  await expect(page.getByRole('heading', { name: 'Administrators' })).toBeVisible();
  await expect(page.getByText('Access', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Manage administrator accounts.', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Apply filter' })).toHaveCount(0);
  await expect(page.locator('input[name="email"]:visible')).toHaveCount(0);
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('button', { name: 'Add administrator' }).click();
  const adminDialog = page.getByRole('dialog', { name: 'Add administrator' });
  await expect(adminDialog).toBeVisible();
  await expectDialogCentered(page, adminDialog);
  const createDialog = page.getByRole('dialog');
  await expect(createDialog).toBeVisible();
  await expect(createDialog.getByLabel('Email')).toBeVisible();
  await expect(page.getByRole('dialog').getByLabel('Password')).toBeVisible();
  const dialogCenter = await createDialog.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });
  const viewport = page.viewportSize();
  expect(dialogCenter.x).toBeCloseTo((viewport?.width ?? 0) / 2, 0);
  expect(dialogCenter.y).toBeCloseTo((viewport?.height ?? 0) / 2, 0);
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.getByRole('button', { name: /Log out|Logout|Sign out/ }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(browserErrors).toEqual([]);
});

test('info pages reflect URL filters and edit Editor.js JSON blocks', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ptr-admin-token', 'e2e-admin-token'));
  const id = '00000000-0000-4000-8000-000000000017';
  const item = {
    id,
    title: 'Privacy policy',
    isActive: false,
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-02T12:00:00.000Z',
    fullText: {
      time: 1790942400000,
      version: '2.31.7',
      blocks: [
        { id: 'heading-one', type: 'header', data: { text: 'Your privacy', level: 2 } },
        { id: 'paragraph-one', type: 'paragraph', data: { text: 'Existing privacy text.' } },
      ],
    },
  };
  await page.route(
    (url) => url.pathname === '/admin/info-pages' && url.searchParams.get('isActive') === 'false',
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              id,
              title: item.title,
              isActive: item.isActive,
              createdAt: item.createdAt,
              updatedAt: item.updatedAt,
            },
          ],
          meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
        }),
      }),
  );
  let saved: { fullText?: { blocks?: { type: string; data: { text: string } }[] } } | undefined;
  await page.route(
    (url) => url.pathname === `/admin/info-pages/${id}`,
    async (route) => {
      if (route.request().method() === 'PATCH') {
        saved = route.request().postDataJSON() as {
          fullText?: { blocks?: { type: string; data: { text: string } }[] };
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ...item, ...saved }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(item),
      });
    },
  );

  await page.goto('/info-pages?isActive=false');
  await expect(page.getByLabel('Status')).toHaveValue('false');
  const row = page.locator('tbody tr').first();
  await row.locator('td').nth(2).click();
  await expect(page).toHaveURL(new RegExp(`/info-pages/${id}\\?isActive=false`));
  await expect(page.getByLabel('Page title')).toHaveValue('Privacy policy');
  await expect(page.locator('.codex-editor')).toBeVisible();
  const paragraph = page.locator('[contenteditable="true"]').last();
  await paragraph.fill('Updated privacy text.');
  await page.getByRole('button', { name: 'Save page' }).click();
  await expect(page).toHaveURL(/\/info-pages\?isActive=false/);
  expect(saved?.fullText?.blocks?.some((block) => block.type === 'header')).toBe(true);
  expect(
    saved?.fullText?.blocks?.some((block) => block.data.text.includes('Updated privacy text.')),
  ).toBe(true);
  await expect(page.getByRole('status')).toContainText('Information page updated.');
});

test('admin create dialogs are centered on desktop and mobile', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ptr-admin-token', 'e2e-admin-token'));
  await page.route(
    (url) =>
      ['/admin/sources', '/admin/technology-interests'].includes(url.pathname) ||
      url.pathname === '/admin/admins',
    (route) => {
      const isAdmins = route.request().url().includes('/admin/admins');
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          isAdmins
            ? { items: [], total: 0, page: 1, limit: 20 }
            : { data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } },
        ),
      });
    },
  );
  await page.goto('/taxonomy');
  await page.getByRole('button', { name: 'Add technology or interest' }).click();
  const taxonomyDialog = page.getByRole('dialog', { name: 'Add technology or interest' });
  await expect(taxonomyDialog).toBeVisible();
  await expectDialogCentered(page, taxonomyDialog);
  await taxonomyDialog.getByRole('button', { name: 'Cancel' }).click();

  await page.goto('/sources');
  await page.getByRole('button', { name: 'Add source' }).click();
  const sourceDialog = page.getByRole('dialog', { name: 'Add source' });
  await expect(sourceDialog).toBeVisible();
  await expectDialogCentered(page, sourceDialog);
  await sourceDialog.getByRole('button', { name: 'Cancel' }).click();

  await page.goto('/admins');
  await page.getByRole('button', { name: 'Add administrator' }).click();
  const administratorDialog = page.getByRole('dialog', { name: 'Add administrator' });
  await expect(administratorDialog).toBeVisible();
  await expectDialogCentered(page, administratorDialog);
});

test('source creation preserves fields and server error after a rejected submission', async ({
  page,
}) => {
  await signIn(page);
  await page.route('**/admin/sources', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 150));
    await route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Source URL already exists' }),
    });
  });
  await page.goto('/sources');
  await expect(page.getByRole('button', { name: 'Apply filters' })).toHaveClass(/primary/);
  await page.getByRole('button', { name: 'Add source' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add source' });
  await expectDialogCentered(page, dialog);
  const bounds = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(bounds).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport!.width / 2)).toBeLessThan(2);
  expect(Math.abs(bounds!.y + bounds!.height / 2 - viewport!.height / 2)).toBeLessThan(2);
  await dialog.getByLabel('Name').fill('Rejected web source');
  await dialog.getByLabel('URL').fill('https://example.org/updates');
  await dialog.getByLabel('Type', { exact: true }).selectOption('web');
  await dialog.getByRole('button', { name: 'Create source' }).click();
  await expect(dialog.getByRole('button', { name: 'Creating…' })).toBeDisabled();
  await expect(dialog.getByRole('alert')).toHaveText('Source URL already exists');
  await expect(dialog.getByLabel('Name')).toHaveValue('Rejected web source');
  await expect(dialog.getByLabel('URL')).toHaveValue('https://example.org/updates');
  await expect(dialog.getByLabel('Type', { exact: true })).toHaveValue('web');
});

test('article list distinguishes API error and empty results', async ({ page }) => {
  await signIn(page);
  await page.route('**/admin/articles?*', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ message: 'Article API unavailable' }),
    }),
  );
  await page.goto('/articles');
  await expect(page.getByRole('alert')).toHaveText('Article API unavailable');
  await page.unrouteAll();
  await page.route('**/admin/articles?*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } }),
    }),
  );
  await page.reload();
  await expect(page.getByText('No articles found.')).toBeVisible();
});
