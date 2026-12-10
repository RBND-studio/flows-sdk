<!-- cspell:words xhigh -->

# CLAUDE.md

@AGENTS.md

## Claude Code specifics

Everything in `AGENTS.md` applies. This section adds what only Claude Code has here.

- **Public repo.** Before writing a comment, test fixture, commit message or PR description, check it contains nothing private: no internal host names or repo names, no team or customer data, no values from your environment, no paths from your machine.
- **Formatting.** A `PostToolUse` hook (`.claude/settings.json`) runs oxfmt on every `.ts/.tsx/.js/.jsx/.mjs/.cjs` file you write or edit, so don't format those by hand. The hook needs `node_modules`; run `pnpm install` first in a fresh worktree.
- **Seeing a change run.** Run the specs for what you changed in Playwright UI mode (`pnpm e2e playwright tests/<spec>.spec.ts --ui`) or headed, so you watch both SDKs render the mocked blocks; keep `pnpm -r --parallel dev` running if you iterate. The `e2e-app` preview in `.claude/launch.json` serves the same test app, but without mocks it calls the real API with a fake organization and renders no blocks unless you pass `?apiUrl=` pointing at a backend with data. Stop it before running Playwright, which needs port 3000 free.
- **Search.** For questions that span packages, send an `Explore` subagent and keep its conclusion. When you change `js`, look up the matching file in `react` (and `js-components` against `react-components`) before you finish.
- **Review before handing off.** Run the `security-review` skill on **every** change before you commit, push or open a PR, however small, and fix or explain each finding (a change without a security review is not ready to push). Also run the `code-review` skill at `xhigh` (`/code-review xhigh`, or pass `xhigh` as the skill argument) on any non trivial diff and fix what it confirms. Always name the level: without one it reuses whatever level was last typed on that machine. Use `max` or `ultra` only when a person asks. Mention both in your report and tick the security item in the PR template. A `PreToolUse` hook (`.claude/hooks/security-review-gate.sh`) asks the user to confirm the review before every `git push` and before opening a PR (`gh pr create` or `gh api` on `.../pulls`); run the review first so the answer can be yes.
- **Report honestly.** Say which checks from the definition of done ran and passed, and which you skipped (for example webkit e2e, or a manual check in one SDK).
- Don't commit, push or open a PR unless asked. When asked, follow the commit rules in `AGENTS.md` and never use `--no-verify`.
