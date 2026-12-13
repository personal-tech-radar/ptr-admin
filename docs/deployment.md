# Deployment and release runbook

This repository deploys a static Angular admin bundle. There is no automatic production deploy on
push. Pull requests run the verification workflow; production is started manually from the
production workflow.

## Release sequence

For the Discover/Protect admin work, keep the implementation on the exact branch
`dev/discover-protect-admin`. The release sequence is explicit because the production workflow is
manual:

1. Run `.github/workflows/deploy-prod.yml` with **Run workflow** and select
   `dev/discover-protect-admin` as the feature ref. This builds, publishes, and deploys that ref.
2. Open a pull request from `dev/discover-protect-admin` to `main` after the feature-ref deploy
   completes. The PR workflow is `.github/workflows/pr-checks.yml` and runs on opened, reopened,
   and synchronized pull requests.
3. Verify the deployed feature ref in production: check `/nginx-health`, open `/login`, confirm
   that the browser reaches the configured administrator API, and exercise one read-only route.
4. Merge the approved pull request into `main`.
5. Run `.github/workflows/deploy-prod.yml` again with **Run workflow**, this time selecting
   `main`, to deploy the merged production ref. Repeat the smoke checks after this deployment.

Push the feature branch only when release scope for the change authorizes it. Do not treat a push
or a pull-request merge as an automatic deployment; both deployments above require the manual
workflow dispatch.

The PR checks run, in a Node 22 Ubuntu runner:

1. `npm ci`
2. `npm test`
3. `npm run lint`
4. `npm run format:check`
5. `npx tsc -p tsconfig.e2e.json --noEmit`
6. `npm run build`
7. `docker build --tag ptr-admin:pr .`

## Manual workflow jobs

`.github/workflows/deploy-prod.yml` has three sequential jobs for whichever ref is selected in the
manual dispatch:

- `verify` repeats `npm ci`, unit tests, lint, format check, Playwright type-check, and production
  build.
- `docker` waits for `verify`, logs in to Docker Hub, and publishes
  `${DOCKERHUB_IMAGE}:prod` plus `${DOCKERHUB_IMAGE}:${GITHUB_SHA}`.
- `deploy` waits for `docker` and POSTs `DOKPLOY_WEBHOOK_URL`; any non-2xx response fails the job.

Required repository secrets are `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`, `DOCKERHUB_IMAGE`, and
`DOKPLOY_WEBHOOK_URL`. The Dokploy application must also define the public, browser-reachable
`PTR_ADMIN_API_BASE_URL` value (HTTP(S), no credentials/query string; a trailing slash is removed).
The container writes it to `runtime-config.js`; it is public configuration, not a secret.

## Post-deploy smoke checks

After Dokploy reports the new image, check `/nginx-health`, open `/login`, and confirm the browser
can reach the configured administrator API. Sign in with administrator credentials at runtime and
exercise one read-only route such as Dashboard or Digest archive. Do not put credentials or tokens
in repository variables, the image, runtime configuration, or logs.
