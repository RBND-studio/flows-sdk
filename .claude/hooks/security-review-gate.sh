#!/usr/bin/env bash
# PreToolUse hook (Bash): before `git push` or opening a PR (`gh pr create`, or `gh api` on a
# `repos/.../pulls` endpoint), ask the user to confirm that the security-review skill ran on the final
# diff. AGENTS.md requires a security review of every change. This is a reminder gate, not a security
# boundary: it only ever asks, and anything it doesn't recognise falls through to the normal
# permission flow.
cmd=$(jq -r '.tool_input.command // empty' 2>/dev/null) || exit 0
# `push` must be git's subcommand. git may be called by path (/usr/bin/git) and global options may come
# first (-C <dir>, -c <k=v>, --git-dir <dir>, --flags), with quoted values. So `git stash push` doesn't
# match, `bash -c "git push"` does, and a commit message only matches if it literally says "git push".
# Listing PRs with `gh api .../pulls` also asks; that's an accepted extra prompt.
b='(^|[^[:alnum:]_./-])'
q="'"
val="(\"[^\"]*\"|${q}[^${q}]*${q}|[^[:space:]]+)"
git="${b}([^[:space:];&|\"${q}]*/)?git"
opts="([[:space:]]+(-C|-c|--git-dir|--work-tree|--namespace)[[:space:]]+${val}|[[:space:]]+--?[[:alnum:]][^[:space:]]*)*"
end="([[:space:]]|$|[;&|\"${q}\)])"
push="${git}${opts}[[:space:]]+push${end}"
pr="${b}gh([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+pr[[:space:]]+create${end}"
api="${b}gh[[:space:]]+api([[:space:]]+[^[:space:];&|]+)*[[:space:]]+[\"${q}]?/?repos/[^[:space:]\"${q}]+/pulls${end}"
if printf '%s' "$cmd" | grep -Eq "$push|$pr|$api"; then
  jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask",
    permissionDecisionReason: "Security review gate: approve only if the security-review skill ran on this exact diff and every finding is fixed or explained in the PR."}}'
fi
exit 0
