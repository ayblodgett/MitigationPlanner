# FFXIV Mitigation Planner — v2

A web app for planning raid mitigation in FFXIV: drag party mitigations onto a boss timeline,
see cooldowns, coverage per boss hit, and estimated damage taken. Static site on GitHub Pages,
local-first (IndexedDB), no backend.

- Roadmap and reasoning: [docs/rebuild-plan.md](docs/rebuild-plan.md) — read the current phase before starting work.
- Data model spec: [docs/data-model.md](docs/data-model.md) — the source of truth for `src/domain/types.ts`.
- Decisions: [docs/adr/](docs/adr/) — add an ADR for any decision that changes the stack, data model or an external integration.

## Commands

```sh
npm run dev           # Vite dev server: http://localhost:5173/MitigationPlanner/
npm run check         # typecheck + lint + format check + unit tests — run before saying work is done
npm run e2e           # Playwright against a production build
npm run format        # Prettier
npm run test:watch    # Vitest watch mode
```

Package manager is **npm** (not pnpm). Linter is **oxlint** (`.oxlintrc.json`), not ESLint.

## Layout and layer rules

```
src/domain/      Pure TypeScript game rules: types, Zod schemas, cooldowns, mitigation math, plan commands, migrations.
                 NO React, stores, Dexie, DOM or UI imports (oxlint no-restricted-imports enforces this).
src/data/        Game data: jobs/<JOB>.ts, encounters/*.json. Validated by tests against domain schemas.
src/state/       Zustand store, undo/redo, persistence, share-link codec.
src/features/    UI by feature: timeline/, party/, plans/, summary/, encounter-editor/, fflogs/.
src/components/ui/  shadcn/ui components (generated; add with `npx shadcn@latest add <name>`, don't hand-edit heavily).
src/lib/         Small UI helpers (cn()).
e2e/             Playwright specs.
legacy/v1/       The old JS app. Reference only, for porting data and icons. Never edit; delete once Phase 1's port is done.
```

## Conventions

- **Time** is always seconds relative to the pull, as a number. Prepull is negative. Format with `domain/time.ts`.
- **Mitigation** is stored as a damage _multiplier_ (Rampart = 0.8), split by damage type where it differs (Addle `{ physical: 0.95, magical: 0.9 }`). Stacking is the product of multipliers.
- **Plans are normalized**: a placement stores `{ id, playerId, abilityId, time }` plus optional overrides. Never copy ability data (names, durations, icons) into a plan.
- **All plan mutations go through `domain/commands.ts`.** UI dispatches commands; the store applies them with Immer and records patches for undo/redo. Don't `set()` plan fields directly from components.
- **No `alert` / `confirm` / `prompt`.** Use shadcn dialogs and toasts.
- IDs are kebab-case strings (`divine-veil`, `m9s`). Job codes are upper-case (`PLD`).
- Import alias `@/` → `src/`.

## Testing rules

- Every change to `src/domain/` comes with Vitest tests. Write the failing test first for bug fixes.
- Cooldown/charge logic gets property tests (fast-check) as well as examples.
- Interaction work (drag, zoom, keyboard) gets a Playwright spec in `e2e/`.
- **Tests and CI never call the FFLogs API.** Use recorded JSON fixtures.

## Git workflow

Full reasoning: [ADR 0003](docs/adr/0003-git-workflow.md). `main` is the project's documented work record.

- **Claude never commits, pushes, merges or opens PRs in this repo.** The maintainer does. When work is
  ready, give the commands (branch, `git add`, commit message, `gh pr create`) and a filled-in PR description.
- **Branch from `main`** for every change: `feat/<topic>`, `fix/<topic>`, `docs/<topic>`, `chore/<topic>`.
  No long-lived branches. Check the current branch before editing; don't put unrelated work on one branch.
- **One PR = one complete change** that stands alone: no dependence on unmerged branches, nothing half-wired.
  Split big phases into several PRs that each pass CI. Until Phase 7, v2 need not be user-facing, but it
  must never break the build, tests or docs.
- **PR descriptions use [.github/pull_request_template.md](.github/pull_request_template.md):** What changed /
  Why / How it was tested. Fill in real test evidence (commands run, new tests, manual steps), not placeholders.
  PR titles are short imperative sentences ("Add cooldown engine with charge support"); they become the commit title on `main`.
- **Squash merge only.** A ruleset on `main` requires signed commits; GitHub signs the squash commit. Don't
  suggest a merge commit or rebase merge.
- **Before calling work ready:** `npm run check` and `npm run e2e` pass, and docs touched by the change
  (data-model.md, ADRs, this file, the status line below) are updated in the same PR.

## Status

Phase 0 done except the FFLogs spike (waiting on the maintainer's FFLogs API client) and splitting issue #1.
Next: Phase 1, domain core. Update this line in the PR that finishes a phase.

A Stop hook (`.claude/hooks/check-on-stop.sh`) runs typecheck + unit tests when a session ends and blocks
the stop if they fail. Fix the failure rather than working around the hook.

## FFLogs

See [docs/adr/0002-fflogs-access.md](docs/adr/0002-fflogs-access.md). In short: in-app uses the PKCE flow with
`@onlySpendUserPoints` on every query; the dev CLI uses client credentials from a local `.env`
(never committed). Cache finished reports, fetch sequentially, never retry automatically more than
twice, never poll, and Zod-validate event JSON.
