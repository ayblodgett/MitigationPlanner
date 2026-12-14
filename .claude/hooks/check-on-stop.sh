#!/usr/bin/env bash
# Claude Code Stop hook: typecheck + unit tests when a session tries to finish.
# Silent on success. On failure it blocks the stop once (exit 2) and shows Claude
# the errors so they get fixed. If Claude is already retrying after a block
# (stop_hook_active), it lets the session end but warns, to avoid an endless loop.
input=$(cat)
cd "${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}" || exit 0

if output=$( { npm run -s typecheck && npm test --silent; } 2>&1 ); then
  exit 0
fi

if printf '%s' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  echo '{"systemMessage":"Stop hook: typecheck or unit tests are still failing (npm run check)."}'
  exit 0
fi

{
  echo "Stop hook: typecheck or unit tests failed. Fix them before finishing (npm run check)."
  printf '%s\n' "$output" | tail -n 40
} >&2
exit 2
