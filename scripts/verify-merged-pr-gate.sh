#!/usr/bin/env bash

set -euo pipefail

readonly REQUIRED_JOB="Test, lint, format, and build"
readonly WORKFLOW_FILE="pr-checks.yml"

fail() { echo "Merged PR gate failed: $*" >&2; exit 1; }

validate_gate_data() {
  local pr_json=$1 runs_json=$2 jobs_json=$3 merge_sha=$4 pr_number=$5
  local head_sha latest_run run_id

  jq -e --arg merge_sha "$merge_sha" --argjson pr_number "$pr_number" '
    .number == $pr_number and .base.ref == "main" and .merged == true
    and .merged_at != null and .merge_commit_sha == $merge_sha
    and (.head.sha | type == "string" and test("^[0-9a-fA-F]{40}$"))
  ' <<<"$pr_json" >/dev/null || fail "PR #$pr_number is not a merged main PR for exact merge commit $merge_sha"
  head_sha=$(jq -r '.head.sha' <<<"$pr_json")

  jq -e '(.total_count | type == "number" and floor == . and . <= 100)' <<<"$runs_json" >/dev/null || fail "workflow runs total_count is absent, nonnumeric, or over 100"
  latest_run=$(jq -c --arg head_sha "$head_sha" '[.workflow_runs[] | select(.head_sha == $head_sha and .event == "pull_request")] | sort_by(.created_at, .id) | last // empty' <<<"$runs_json")
  [[ -n "$latest_run" ]] || fail "no $WORKFLOW_FILE run found for exact PR head $head_sha"
  run_id=$(jq -r '.id // empty' <<<"$latest_run")
  [[ "$(jq -r '.status' <<<"$latest_run")" == "completed" && "$(jq -r '.conclusion' <<<"$latest_run")" == "success" ]] || fail "latest $WORKFLOW_FILE run for PR head $head_sha is not successful"

  jq -e '(.total_count | type == "number" and floor == . and . <= 100)' <<<"$jobs_json" >/dev/null || fail "jobs total_count is absent, nonnumeric, or over 100"
  jq -e --arg job_name "$REQUIRED_JOB" '[.jobs[] | select(.name == $job_name)] | length == 1 and .[0].status == "completed" and .[0].conclusion == "success"' <<<"$jobs_json" >/dev/null || fail "required job '$REQUIRED_JOB' is missing, duplicated, or unsuccessful in workflow run $run_id"

  echo "Merged PR gate passed for PR #$pr_number (merge $merge_sha, PR head $head_sha, workflow run $run_id)."
}

run_live_gate() {
  : "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
  : "${GITHUB_SHA:?GITHUB_SHA is required}"
  : "${GITHUB_TOKEN:?GITHUB_TOKEN is required}"
  : "${PR_NUMBER:?PR_NUMBER is required}"
  [[ "$PR_NUMBER" =~ ^[1-9][0-9]*$ ]] || fail "PR_NUMBER must be a positive integer"

  local merge_sha=${MERGE_SHA:-$GITHUB_SHA}
  local pr_json runs_json jobs_json head_sha run_id
  pr_json=$(gh api -H "Accept: application/vnd.github+json" "repos/${GITHUB_REPOSITORY}/pulls/${PR_NUMBER}")
  head_sha=$(jq -r --arg merge_sha "$merge_sha" --argjson pr_number "$PR_NUMBER" 'if (.number == $pr_number and .base.ref == "main" and .merged == true and .merged_at != null and .merge_commit_sha == $merge_sha and (.head.sha | type == "string" and test("^[0-9a-fA-F]{40}$"))) then .head.sha else empty end' <<<"$pr_json")
  [[ -n "$head_sha" ]] || fail "PR #$PR_NUMBER is not a merged main PR for exact merge commit $merge_sha"

  runs_json=$(gh api -H "Accept: application/vnd.github+json" "repos/${GITHUB_REPOSITORY}/actions/workflows/${WORKFLOW_FILE}/runs?event=pull_request&head_sha=${head_sha}&per_page=100")
  run_id=$(jq -r --arg head_sha "$head_sha" '[.workflow_runs[] | select(.head_sha == $head_sha and .event == "pull_request")] | sort_by(.created_at, .id) | last.id // empty' <<<"$runs_json")
  [[ -n "$run_id" ]] || fail "no $WORKFLOW_FILE run found for exact PR head $head_sha"
  jobs_json=$(gh api -H "Accept: application/vnd.github+json" "repos/${GITHUB_REPOSITORY}/actions/runs/${run_id}/jobs?per_page=100")

  validate_gate_data "$pr_json" "$runs_json" "$jobs_json" "$merge_sha" "$PR_NUMBER"
}

run_self_tests() {
  local merge_sha=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa head_sha=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
  local pr_json runs_json jobs_json
  pr_json=$(jq -cn --arg merge_sha "$merge_sha" --arg head_sha "$head_sha" '{number: 1, base: {ref: "main"}, merged: true, merged_at: "2026-12-18T00:00:00Z", merge_commit_sha: $merge_sha, head: {sha: $head_sha}}')
  runs_json=$(jq -cn --arg head_sha "$head_sha" '{total_count: 1, workflow_runs: [{id: 101, event: "pull_request", head_sha: $head_sha, status: "completed", conclusion: "success", created_at: "2026-12-18T00:01:00Z"}]}')
  jobs_json=$(jq -cn '{total_count: 1, jobs: [{name: "Test, lint, format, and build", status: "completed", conclusion: "success"}]}')
  validate_gate_data "$pr_json" "$runs_json" "$jobs_json" "$merge_sha" 1
  if (validate_gate_data "$pr_json" "$(jq '.workflow_runs[0].conclusion = "failure"' <<<"$runs_json")" "$jobs_json" "$merge_sha" 1); then fail "failure case unexpectedly passed"; fi
  if (validate_gate_data "$pr_json" "$(jq '.workflow_runs += [{id: 102, event: "pull_request", head_sha: $head_sha, status: "in_progress", conclusion: null, created_at: "2026-12-18T00:02:00Z"}]' --arg head_sha "$head_sha" <<<"$runs_json")" "$jobs_json" "$merge_sha" 1); then fail "newer pending case unexpectedly passed"; fi
  if (validate_gate_data "$pr_json" "$(jq '.total_count = 101' <<<"$runs_json")" "$jobs_json" "$merge_sha" 1); then fail "over-limit runs case unexpectedly passed"; fi
  if (validate_gate_data "$pr_json" "$(jq 'del(.total_count)' <<<"$runs_json")" "$jobs_json" "$merge_sha" 1); then fail "missing runs total_count case unexpectedly passed"; fi
  if (validate_gate_data "$pr_json" "$runs_json" "$(jq '.total_count = "1"' <<<"$jobs_json")" "$merge_sha" 1); then fail "nonnumeric jobs total_count case unexpectedly passed"; fi
  if (validate_gate_data "$pr_json" "$runs_json" "$(jq '.jobs += [{name: "Test, lint, format, and build", status: "completed", conclusion: "success"}]' <<<"$jobs_json")" "$merge_sha" 1); then fail "duplicate job case unexpectedly passed"; fi
  if (validate_gate_data "$(jq '.merged = false' <<<"$pr_json")" "$runs_json" "$jobs_json" "$merge_sha" 1); then fail "unmerged PR case unexpectedly passed"; fi
  echo "Simulated merged-PR gate cases passed."
}

if [[ "${1:-}" == "--self-test" ]]; then run_self_tests; else run_live_gate; fi
