#!/usr/bin/env bash

set -euo pipefail

readonly REQUIRED_JOB="Test, lint, format, and build"
readonly WORKFLOW_FILE="pr-checks.yml"

fail() {
  echo "Merged PR gate failed: $*" >&2
  exit 1
}

validate_gate_data() {
  local pulls_json=$1
  local runs_json=$2
  local jobs_json=$3
  local merge_sha=$4
  local pr head_sha latest_run run_id

  pr=$(jq -c --arg merge_sha "$merge_sha" '[.[] | select(.base.ref == "main") | select(.merged_at != null) | select(.merge_commit_sha == $merge_sha)] | first // empty' <<<"$pulls_json")
  [[ -n "$pr" ]] || fail "no merged pull request into main has exact merge commit $merge_sha"

  head_sha=$(jq -r '.head.sha // empty' <<<"$pr")
  [[ "$head_sha" =~ ^[0-9a-fA-F]{40}$ ]] || fail "merged pull request has no valid head SHA"

  [[ "$(jq '.total_count // (.workflow_runs | length)' <<<"$runs_json")" -le 100 ]] ||
    fail "more than 100 workflow runs returned; refusing to select a possibly incomplete latest run"
  latest_run=$(jq -c --arg head_sha "$head_sha" '[.workflow_runs[] | select(.head_sha == $head_sha and .event == "pull_request")] | sort_by(.created_at, .id) | last // empty' <<<"$runs_json")
  [[ -n "$latest_run" ]] || fail "no $WORKFLOW_FILE run found for exact PR head $head_sha"
  run_id=$(jq -r '.id // empty' <<<"$latest_run")
  [[ "$(jq -r '.status' <<<"$latest_run")" == "completed" && "$(jq -r '.conclusion' <<<"$latest_run")" == "success" ]] ||
    fail "latest $WORKFLOW_FILE run for PR head $head_sha is not successful"

  [[ "$(jq '.total_count // (.jobs | length)' <<<"$jobs_json")" -le 100 ]] ||
    fail "more than 100 jobs returned; refusing to accept an incomplete job list"
  jq -e --arg job_name "$REQUIRED_JOB" '[.jobs[] | select(.name == $job_name)] | length == 1 and .[0].status == "completed" and .[0].conclusion == "success"' <<<"$jobs_json" >/dev/null ||
    fail "required job '$REQUIRED_JOB' is missing, duplicated, or unsuccessful in workflow run $run_id"

  echo "Merged PR gate passed for merge $merge_sha (PR head $head_sha, workflow run $run_id)."
}

run_live_gate() {
  : "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
  : "${GITHUB_SHA:?GITHUB_SHA is required}"
  : "${GITHUB_TOKEN:?GITHUB_TOKEN is required}"

  local merge_sha=${MERGE_SHA:-$GITHUB_SHA}
  local pulls_json runs_json jobs_json pr_number head_sha run_id
  pulls_json=$(gh api -H "Accept: application/vnd.github+json" "repos/${GITHUB_REPOSITORY}/commits/${merge_sha}/pulls")
  pr_number=$(jq -r --arg merge_sha "$merge_sha" '[.[] | select(.base.ref == "main") | select(.merged_at != null) | select(.merge_commit_sha == $merge_sha)] | first.number // empty' <<<"$pulls_json")
  [[ -n "$pr_number" ]] || fail "no merged pull request into main has exact merge commit $merge_sha"

  head_sha=$(jq -r --argjson pr_number "$pr_number" '.[] | select(.number == $pr_number) | .head.sha' <<<"$pulls_json")
  runs_json=$(gh api -H "Accept: application/vnd.github+json" "repos/${GITHUB_REPOSITORY}/actions/workflows/${WORKFLOW_FILE}/runs?event=pull_request&head_sha=${head_sha}&per_page=100")
  run_id=$(jq -r --arg head_sha "$head_sha" '[.workflow_runs[] | select(.head_sha == $head_sha and .event == "pull_request")] | sort_by(.created_at, .id) | last.id // empty' <<<"$runs_json")
  [[ -n "$run_id" ]] || fail "no $WORKFLOW_FILE run found for exact PR head $head_sha"
  jobs_json=$(gh api -H "Accept: application/vnd.github+json" "repos/${GITHUB_REPOSITORY}/actions/runs/${run_id}/jobs?per_page=100")

  validate_gate_data "$pulls_json" "$runs_json" "$jobs_json" "$merge_sha"
}

run_self_tests() {
  local merge_sha=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
  local head_sha=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
  local pulls_json runs_json jobs_json

  pulls_json=$(jq -cn --arg merge_sha "$merge_sha" --arg head_sha "$head_sha" '[{number: 1, base: {ref: "main"}, merged_at: "2026-12-18T00:00:00Z", merge_commit_sha: $merge_sha, head: {sha: $head_sha}}]')
  runs_json=$(jq -cn --arg head_sha "$head_sha" '{total_count: 1, workflow_runs: [{id: 101, event: "pull_request", head_sha: $head_sha, status: "completed", conclusion: "success", created_at: "2026-12-18T00:01:00Z"}]}')
  jobs_json=$(jq -cn '{total_count: 1, jobs: [{name: "Test, lint, format, and build", status: "completed", conclusion: "success"}]}')
  validate_gate_data "$pulls_json" "$runs_json" "$jobs_json" "$merge_sha"

  if (validate_gate_data "$pulls_json" "$(jq '.workflow_runs[0].conclusion = "failure"' <<<"$runs_json")" "$jobs_json" "$merge_sha"); then fail "failure case unexpectedly passed"; fi
  if (validate_gate_data "$pulls_json" "$(jq '.workflow_runs += [{id: 102, event: "pull_request", head_sha: $head_sha, status: "in_progress", conclusion: null, created_at: "2026-12-18T00:02:00Z"}]' --arg head_sha "$head_sha" <<<"$runs_json")" "$jobs_json" "$merge_sha"); then fail "newer pending case unexpectedly passed"; fi
  if (validate_gate_data "$pulls_json" "$(jq '.total_count = 101' <<<"$runs_json")" "$jobs_json" "$merge_sha"); then fail "over-limit runs case unexpectedly passed"; fi
  if (validate_gate_data "$pulls_json" "$runs_json" "$(jq '.jobs += [{name: "Test, lint, format, and build", status: "completed", conclusion: "success"}]' <<<"$jobs_json")" "$merge_sha"); then fail "duplicate job case unexpectedly passed"; fi
  if (validate_gate_data "$(jq 'map(.merged_at = null)' <<<"$pulls_json")" "$runs_json" "$jobs_json" "$merge_sha"); then fail "unmerged PR case unexpectedly passed"; fi

  echo "Simulated merged-PR gate cases passed."
}

if [[ "${1:-}" == "--self-test" ]]; then run_self_tests; else run_live_gate; fi
