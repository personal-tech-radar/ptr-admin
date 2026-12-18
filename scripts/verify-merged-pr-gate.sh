#!/usr/bin/env bash

set -euo pipefail

readonly REQUIRED_CHECKS=(
  "Verify application"
)

fail() {
  echo "Merged PR gate failed: $*" >&2
  exit 1
}

check_latest_success() {
  local checks_json=$1
  local head_sha=$2
  local check_name=$3

  jq -e --arg head_sha "$head_sha" --arg check_name "$check_name" '
    map(select(.name == $check_name and .head_sha == $head_sha))
    | sort_by(.completed_at // .started_at // "")
    | last
    | (.status == "completed" and .conclusion == "success")
  ' <<<"$checks_json" >/dev/null ||
    fail "latest check '$check_name' for PR head $head_sha is not successful"
}

validate_gate_data() {
  local pulls_json=$1
  local checks_json=$2
  local merge_sha=$3
  local pr
  local head_sha

  pr=$(jq -c --arg merge_sha "$merge_sha" '
    [ .[]
      | select(.base.ref == "main")
      | select(.merged_at != null)
      | select(.merge_commit_sha == $merge_sha)
    ]
    | first // empty
  ' <<<"$pulls_json")
  [[ -n "$pr" ]] || fail "no merged pull request into main has exact merge commit $merge_sha"

  head_sha=$(jq -r '.head.sha // empty' <<<"$pr")
  [[ "$head_sha" =~ ^[0-9a-fA-F]{40}$ ]] || fail "merged pull request has no valid head SHA"

  for check_name in "${REQUIRED_CHECKS[@]}"; do
    check_latest_success "$checks_json" "$head_sha" "$check_name"
  done

  echo "Merged PR gate passed for merge $merge_sha (PR head $head_sha)."
}

run_live_gate() {
  : "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
  : "${GITHUB_SHA:?GITHUB_SHA is required}"
  : "${GITHUB_TOKEN:?GITHUB_TOKEN is required}"

  local pulls_json checks_json pr_number head_sha
  pulls_json=$(gh api \
    -H "Accept: application/vnd.github+json" \
    "repos/${GITHUB_REPOSITORY}/commits/${GITHUB_SHA}/pulls")
  pr_number=$(jq -r --arg merge_sha "$GITHUB_SHA" '
    [ .[]
      | select(.base.ref == "main")
      | select(.merged_at != null)
      | select(.merge_commit_sha == $merge_sha)
    ]
    | first.number // empty
  ' <<<"$pulls_json")
  [[ -n "$pr_number" ]] || fail "no merged pull request into main has exact merge commit $GITHUB_SHA"

  head_sha=$(jq -r --argjson pr_number "$pr_number" '
    .[] | select(.number == $pr_number) | .head.sha
  ' <<<"$pulls_json")
  checks_json=$(gh api \
    -H "Accept: application/vnd.github+json" \
    "repos/${GITHUB_REPOSITORY}/commits/${head_sha}/check-runs?per_page=100" \
    | jq '.check_runs')

  validate_gate_data "$pulls_json" "$checks_json" "$GITHUB_SHA"
}

run_self_tests() {
  local merge_sha=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
  local head_sha=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
  local pulls_json checks_json

  pulls_json=$(jq -cn --arg merge_sha "$merge_sha" --arg head_sha "$head_sha" \
    '[{number: 1, base: {ref: "main"}, merged_at: "2026-12-18T00:00:00Z", merge_commit_sha: $merge_sha, head: {sha: $head_sha}}]')
  checks_json=$(jq -cn --arg head_sha "$head_sha" '[
    {name: "Verify application", status: "completed", conclusion: "success", head_sha: $head_sha, completed_at: "2026-12-18T00:01:00Z"}
  ]')
  validate_gate_data "$pulls_json" "$checks_json" "$merge_sha"

  if (validate_gate_data "$pulls_json" "$(jq 'map(.conclusion = "failure")' <<<"$checks_json")" "$merge_sha"); then
    fail "failure case unexpectedly passed"
  fi

  if (validate_gate_data "$(jq 'map(.merged_at = null)' <<<"$pulls_json")" "$checks_json" "$merge_sha"); then
    fail "unmerged PR case unexpectedly passed"
  fi

  echo "Simulated merged-PR gate cases passed."
}

if [[ "${1:-}" == "--self-test" ]]; then
  run_self_tests
else
  run_live_gate
fi
