# Deployment and release runbook

This repository deploys a static Angular admin bundle. There is no automatic production deploy on
push. Pull requests run the verification workflow; production is started manually from the
production workflow.

## Branch and pull request

For the Discover/Protect admin work, keep the implementation on the exact branch
`dev/discover-protect-admin`. Push that branch only when release scope for the change authorizes it,
then open the pull request from `dev/discover-protect-admin` to the repository's protected/default
integration branch. Do not substitute another feature branch. The PR workflow is
`.github/workflows/pr-checks.yml` and runs on opened, reopened, and synchronized pull requests.

The PR checks run, in a Node 22 Ubuntu runner:

1. `npm ci`
2. `npm test`
3. `npm run lint`
4. `npm run format:check`
5. `npx tsc -p tsconfig.e2e.json --noEmit`
6. `npm run build`
7. `docker build --tag ptr-admin:pr .`

## Production check and deployment

Run `.github/workflows/deploy-prod.yml` with **Run workflow** on the intended ref. For this branch's
production check, select `dev/discover-protect-admin` explicitly; after merge, select the protected
production/integration ref used by the repository. The workflow has three sequential jobs:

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
