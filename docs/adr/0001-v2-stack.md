# ADR 0001 — v2 rebuild stack

- **Status:** accepted
- **Date:** 2026-12-14

## Context

v1 (React + plain JS, Nov–Dec 2025) stalled under drag-and-drop bugs, rule logic duplicated across
components, denormalized saved plans and untested cooldown maths. Full reasoning is in
[../rebuild-plan.md](../rebuild-plan.md). v2 is built on `main` through feature-branch PRs ([ADR 0003](0003-git-workflow.md)); v1 is tagged `v1-final`.

## Decision

| Area            | Choice                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------- |
| Language        | TypeScript 7, `strict` + `noUncheckedIndexedAccess`                                                |
| Build           | Vite 8, `base: '/MitigationPlanner/'` (GitHub Pages URL unchanged)                                 |
| UI              | React 19, Tailwind CSS v4 (`@tailwindcss/vite`), shadcn/ui (Radix base, Nova preset), lucide icons |
| State           | Zustand + Immer patches (undo/redo, later Yjs) — added in Phase 1/2                                |
| Validation      | Zod — added in Phase 1                                                                             |
| Persistence     | Dexie (IndexedDB) — added in Phase 3                                                               |
| Tests           | Vitest + Testing Library + fast-check; Playwright e2e against the production build                 |
| Lint/format     | oxlint, Prettier                                                                                   |
| Package manager | npm                                                                                                |
| CI              | GitHub Actions: typecheck, lint, format check, unit tests, e2e. Pages deploy added in Phase 7.     |

## Deviations from the original plan, and why

- **npm instead of pnpm:** pnpm isn't installed on the dev machine and offers nothing this project
  needs; npm avoids a global install.
- **oxlint instead of ESLint + typescript-eslint:** it is now the default in the official
  `create-vite` React-TS template and much faster. The layer rule ("`src/domain` imports no React,
  stores, persistence or UI") is enforced with oxlint's `no-restricted-imports` override; this was
  verified to fire on a deliberate violation.
- **shadcn paths `src/components/ui` + `src/lib`** instead of `src/ui`: shadcn's default aliases,
  so `npx shadcn@latest add` works without extra config.

## Consequences

- Libraries are added in the phase that first needs them, not up front.
- Revisit if oxlint can't express a rule we need (e.g. type-aware lint rules).
