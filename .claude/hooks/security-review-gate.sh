#!/usr/bin/env bash
# PreToolUse hook (Bash): before `git push` or `gh pr create`, ask the user to confirm that the
# security-review skill ran on the final diff. AGENTS.md requires a security review of every change.
# Never blocks on its own: anything unexpected falls through to the normal permission flow.
cmd=$(jq -r '.tool_input.command // empty' 2>/dev/null) || exit 0
# `push` must be git's subcommand: global options (-C <dir>, -c <k=v>, --flags) may come before it,
# so `git stash push` and commit messages don't match. Quotes are not stripped, so `bash -c "git push"`
# is still caught.
b='(^|[^[:alnum:]_./-])'
push="${b}git([[:space:]]+(-C|-c)[[:space:]]+[^[:space:]]+|[[:space:]]+--?[[:alnum:]][^[:space:]]*)*[[:space:]]+push([[:space:]]|$|[;&|\"'\)])"
pr="${b}gh([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+pr[[:space:]]+create([[:space:]]|$|[;&|\"'\)])"
if printf '%s' "$cmd" | grep -Eq "$push|$pr"; then
  jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask",
    permissionDecisionReason: "Security review gate: approve only if the security-review skill ran on this exact diff and every finding is fixed or explained in the PR."}}'
fi
exit 0
