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
npm run check         # typecheck + lint + unit tests — run before saying work is done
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

## FFLogs

See [docs/adr/0002-fflogs-access.md](docs/adr/0002-fflogs-access.md). In short: in-app uses the PKCE flow with
`@onlySpendUserPoints` on every query; the dev CLI uses client credentials from a local `.env`
(never committed). Cache finished reports, fetch sequentially, never retry automatically more than
twice, never poll, and Zod-validate event JSON.
