# Deployment and release runbook

This repository deploys a static Angular admin bundle. Pull requests run the verification workflow;
a push to `main` starts the production workflow automatically. Feature branches are not deployable
through the production workflow.

## Release sequence

Keep implementation on the approved feature branch and open a pull request into `main`. The PR
workflow runs the verification gate. After approval and all required checks pass, merge the PR into
`main`; the push-to-main production workflow then builds, publishes, and deploys the merged commit.
Verify `/nginx-health`, `/login`, the configured administrator API, and one read-only route after the
workflow completes. Do not manually dispatch the production workflow or deploy feature refs.

## Production workflow jobs

`.github/workflows/deploy-prod.yml` has three sequential jobs for the commit pushed to `main`:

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

After the automatic `main` deployment and Dokploy report the new image, check `/nginx-health`, open `/login`, and confirm the browser
can reach the configured administrator API. Sign in with administrator credentials at runtime and
exercise one read-only route such as Dashboard or Digest archive. Do not put credentials or tokens
in repository variables, the image, runtime configuration, or logs.
