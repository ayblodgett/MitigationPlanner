> Approved rebuild plan (2026-12-14). Stack deviations made during Phase 0 (npm instead of pnpm, oxlint instead of ESLint, shadcn in `src/components/ui`) are recorded in [ADR 0001](adr/0001-v2-stack.md). FFLogs facts and open questions: [ADR 0002](adr/0002-fflogs-access.md).

# MitigationPlanner v2 — Rebuild Plan

## Context

v1 (Nov–Dec 2025, about 4.7k LOC, React 19 + Vite + Tailwind, plain JS) shows the idea works: drag mitigations onto a boss timeline and see durations and cooldowns. Fightline is down, and at least one user (issue #2) already calls this its spiritual successor. Development stalled because the architecture fought every new feature:

| v1 symptom (from issue #1 + git churn)                                                                                                                                                                                                               | Root cause                                                                                                | v2 answer                                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| ~40% of commits fix drag, drop, zoom or pan (`Timeline.jsx` touched 17×, `App.jsx` 9×); open bugs: "drag visual disappears outside container", "can't drop palette ability outside its row"                                                          | HTML5 Drag-and-Drop API with global `drop`/`dragend` listeners; drag state split between App and Timeline | Pointer events + `setPointerCapture`, one drag state machine shared by the palette and the timeline |
| Snap and valid-zone logic copied into 3 places (`App.jsx` ×2, `Timeline.jsx`); charge simulation copied in `cooldownCalculations.js` and `validDropZones.js`                                                                                         | No domain layer: game rules live inside components                                                        | Pure TS `domain/` module with one cooldown engine that everything calls                             |
| Cooldown bugs: single-charge check only looks backward (placing _before_ an existing use within its CD passes); the charge simulation recharges from t=0 even while charges are full (2-charge, 60s CD: uses at 100/110 then 125 is wrongly allowed) | Untested ad-hoc logic, per-second brute force                                                             | Event-sweep engine + Vitest/fast-check tests; both bugs become regression tests                     |
| Saved plans copy the whole ability object (name, duration, colour, **built icon URL with hash**)                                                                                                                                                     | Denormalized placements                                                                                   | Placements store only `{playerId, abilityId, time}`; ability data looked up at render               |
| ~13 `TODO`s in `jobs.js` (shields vs DR, combos, shared CDs, Living Dead, Star, Tempera, Dissipation lockout)                                                                                                                                        | Ability = `{duration, cooldown}`, nothing more                                                            | Effect-based ability schema (below)                                                                 |
| Plan in dropdown but data doesn't load on reopen; no unsaved-changes guard; `alert`/`confirm` everywhere                                                                                                                                             | Ad-hoc localStorage, autosave only when a plan id exists                                                  | Versioned plan store in IndexedDB, autosave + dirty tracking, real dialogs                          |
| Swapping a job leaves orphan abilities                                                                                                                                                                                                               | Placements keyed by slot, not by player + ability                                                         | Party-change command removes invalid placements (undoable)                                          |
| 1.3k-line hand-typed boss file mid-migration (`type` → `attackType`/`damageType`)                                                                                                                                                                    | Encounters are code, not data                                                                             | Zod-validated JSON encounters + in-app editor                                                       |

**Outcome:** a typed, tested, local-first v2, built on `main` one feature PR at a time ([ADR 0003](adr/0003-git-workflow.md)), that reaches v1 parity, then adds a mitigation summary with damage estimates (replacing the manual spreadsheet workflow), an encounter editor, share links, and FFLogs import for boss timelines and damage/shield calibration. Plans are designed as a command-driven document so that a backend (accounts, Discord, FFLogs) and real-time collaboration (Yjs) can be added later without a rewrite.

---

## Tech stack

| Concern            | Choice                                                                                               | Why                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Language           | **TypeScript (strict)**                                                                              | The game data model is the hard part; types plus Zod catch mistakes before Claude or you ship them               |
| Build/UI           | Vite + React 19 (keep)                                                                               | Already familiar; no reason to churn                                                                             |
| Styling/components | Tailwind v4 + **shadcn/ui** (Radix) + lucide                                                         | Accessible dialogs, menus, tooltips and popovers ready-made; replaces `alert`/`confirm` and hand-rolled tooltips |
| State              | **Zustand + Immer** (patches)                                                                        | Small and predictable; Immer patches give undo/redo for free and map cleanly onto Yjs later                      |
| Validation         | **Zod**                                                                                              | One schema set for game data, encounters and plan files (import + migration)                                     |
| Persistence        | **Dexie** (IndexedDB)                                                                                | Async, robust, room to grow; replaces localStorage key scanning                                                  |
| Share links        | **lz-string** → URL hash (`#p=…`)                                                                    | No backend needed; works on GitHub Pages                                                                         |
| Timeline rendering | DOM (absolutely positioned bars) + one `TimeScale` (time ↔ px) + CSS `position: sticky` label column | Fine at 8 rows × ~100 bars, keyboard-focusable and accessible; sticky fixes v1's frozen-column edge bugs         |
| Drag               | Custom pointer-events controller (`setPointerCapture`) + portal overlay                              | Full control over snapping; no DnD-library mismatch with time-based dropping                                     |
| Unit tests         | **Vitest** + **fast-check** (property tests for cooldown invariants) + Testing Library               | Domain rules proven by tests, not by clicking around                                                             |
| E2E                | **Playwright**                                                                                       | v1's bugs were interaction bugs; Playwright lets Claude check drag behaviour itself                              |
| Tooling            | npm, oxlint, Prettier, GitHub Actions                                                                | CI runs typecheck → lint → test → e2e → build → deploy to GitHub Pages (same URL)                                |
| FFLogs access      | PKCE OAuth in the browser + `graphql-request`; client credentials only in the local dev CLI          | No server, no shared secret; follows FFLogs' own guidance for browser apps                                       |
| Later backend      | Same Cloudflare account: Workers + D1 (+ Durable Objects for Yjs)                                    | One platform for Discord OAuth, cloud plans and the collaboration server                                         |

---

## Architecture

```
src/
  domain/              # pure TS, zero React/DOM imports (enforced by eslint no-restricted-imports)
    types.ts           # Ability, Effect, Encounter, Plan, Placement…
    schemas.ts         # Zod mirrors of the types
    cooldowns.ts       # charge/cooldown/shared-group engine → availability windows + conflicts
    rules.ts           # validatePlan(plan, data) → Issue[] (errors + warnings)
    mitigation.ts      # coverage per boss event (multiplicative DR, shields, damage-type aware)
    commands.ts        # every plan mutation: addPlacement, movePlacement, setJob, … (pure)
    migrations.ts      # planV1 (old export JSON) → v2, and future schema bumps
  data/
    jobs/<JOB>.ts      # one file per job; roles.ts for shared role actions
    encounters/*.json  # boss timelines (validated at test time)
  state/               # zustand store, undo/redo, Dexie persistence, share-link codec
  features/
    timeline/          # TimeScale, Timeline, PlayerRow, AbilityBar, BossTrack, useDrag
    party/             # merged party setup + ability palette (an issue #1 design item)
    plans/             # plan list, rename, duplicate, import/export, share
    summary/           # mitigation summary panel
    encounter-editor/
  components/ui/       # shadcn components (lib/ holds cn())
e2e/                   # Playwright specs
docs/                  # architecture.md, data-model.md, adr/
CLAUDE.md
```

**Rules:** UI never mutates the plan directly; it dispatches `domain/commands`. The store applies a command with Immer, records patches (undo/redo), and persists the result. The same command stream can later drive a Yjs doc.

### Core data model (sketch, `domain/types.ts`)

```ts
Ability {
  id; name; job | role; gameActionId?;           // gameActionId → icon/recast lookup via XIVAPI
  cooldown; charges?;                            // default 1
  sharedCooldownGroup?;                          // Tempera Coat/Grassa
  effects: Effect[];                             // one ability can have several (Holos: DR 20s + shield)
  durationAdjustable?: { min; max };             // shields, Earthly Star, Living Dead: drag the bar's right edge
  requires?: { abilityId; within };              // Sun Sign after Neutral Sect
  locksOut?: { abilityIds; duration };           // Dissipation/Seraphism (warning, not a hard block)
}
Effect { kind: 'mitigation'|'shield'|'invuln'|'heal'|'regen'; duration /* 0 = instant */;
         target: 'self'|'party'|'single'|'enemy';
         multiplier?: { physical; magical };           // stored like the spreadsheet: Addle {0.95, 0.9}
         segments?: { from; to; multiplier }[];        // Sheltron/HoC first 4s ×0.85 more (sheet's 0.7225)
         bonusIf?: { activeAbilityIds; multiplier };   // Intervention +10% if Rampart/Guardian up (sheet's "Intervention20")
         shieldKey? }                                  // links to an estimated value in a ShieldProfile
Encounter { id; name; patch; prepull /* e.g. -30 */; duration; phases?: {id; name; start}[];
            events: { id; time; name; kind: 'tankbuster'|'raidwide'|'mechanic'|'enrage';
                      damageType?: 'physical'|'magical'|'shadow'|'unique';
                      target: 'party'|'MT'|'OT'|'both-tanks';   // sheet's "Current Aggro" column
                      rawDamage? }[] }                          // estimate; editable per plan
ShieldProfile { id; name; values: Record<shieldKey, number> }   // the sheet's Data tab: group averages from logs
Plan { schemaVersion; id; name; encounterId; encounterRev;
       party: { id; jobId; label; maxHp? }[];  // stable player ids
       placements: { id; playerId; abilityId; time; durationOverride?; targetPlayerId?; note? }[];
       aggro?: { time; mtPlayerId }[];          // tank swaps
       rawDamageOverrides?: Record<eventId, number>; shieldProfileId?;
       updatedAt }
```

`cooldowns.ts` exposes one function, `availability(placementsForAbility, ability, range) → { windows, conflicts }`. It powers the shaded valid zones, snapping, conflict borders and drop validation, replacing v1's three copies.

---

## Phased roadmap (each phase ends deployable and green in CI)

### Phase 0 — Set up (on `main`, then branch)

- Commit v1's uncommitted WIP (`bossTimelines.js` schema migration + attack filters) and tag `v1-final`.
- Split issue #1 into labelled GitHub issues (bug / design / feature / later) so each can become one Claude session.
- `git checkout -b rebuild`; scaffold the Vite React-TS template, Tailwind v4, shadcn, ESLint/Prettier, Vitest, Playwright, CI workflow.
- Write `CLAUDE.md` (commands, folder rules, "domain changes need tests", "no React in domain/", "all times are seconds, prepull negative") plus `docs/data-model.md` as the spec.
- Add a Claude Code Stop hook that runs `npm run typecheck && npm test`, so a broken build ends a session loudly.
- FFLogs data spike (see Phase 6), done before the encounter schema is final.

### Phase 1 — Domain core (no UI)

- Types, Zod schemas, `cooldowns.ts` (charges + shared groups), `rules.ts`, `commands.ts`, undo/redo over Immer patches.
- Regression tests for both v1 cooldown bugs; fast-check invariant: _any plan accepted by `availability` replays with no charge below 0_.
- Port the data with a one-off script that reads v1's `src/data/jobs.js` and `bossTimelines.js` (post-WIP) and emits v2 files; then annotate effects by hand, job by job. Test: every ability has an icon, valid schema, unique ids.
- `migrations.ts`: import v1 export JSON (map `slot` → player, look up `id` → abilityId, drop denormalized fields).

### Phase 2 — Timeline parity

- `TimeScale`, sticky player column, boss event track with label lanes (port `calculateLabelLanes` logic from `src/utils/laneCalculations.js`), bar lane stacking (port `calculateAbilityLanes`), prepull region.
- Zoom (Ctrl+wheel, anchored at cursor) and pan (wheel/drag); min zoom fits the container (port idea from `Timeline.jsx` `updateMinZoom`).
- `useDrag`: palette → timeline and bar → move both go through one path, with capture so leaving the container never loses the drag. Shaded invalid zones, snapping to window edges (reuse the 2s threshold from `snapToValidZone`), live timestamp tooltip.
- Keyboard: focus a bar, ←/→ nudge 1s (Shift = 5s), Delete removes, Ctrl+Z/Y undo/redo. Right-click context menu (delete, set target, note).
- Merged party + palette panel; changing a job runs `setJob`, which removes that player's now-invalid placements.
- Attack filters (from the v1 WIP) and damage-type colouring.

### Phase 3 — Plans, persistence, sharing

- Dexie store: plan list per encounter, create/rename/duplicate/delete, autosave (debounced), dirty indicator + `beforeunload` guard, reopen restores the last plan (fixes the v1 reopen bug).
- Import/export JSON (v2 + v1 via migration), share link `#p=<lz-string>` that opens read-only with "Save a copy".
- All prompts are shadcn dialogs and toasts; no `alert`/`confirm`.

### Phase 4 — Mitigation summary + damage estimator

Scope: a **damage estimator** that does your spreadsheet's math automatically, not a simulator. The math that is known exactly (DR multipliers, durations, who is covered) is computed. Anything uncertain (raw hit damage, shield sizes, HP) is an input you can see and edit, labelled as an estimate.

- `mitigation.ts`: for each boss event, find the players it hits (party, or MT/OT via the aggro track) and their active effects by damage type. `totalMultiplier = Π multipliers` (segments + `bonusIf` applied), `shields = Σ shield estimates`. Invulns short-circuit.
- `estimate.ts`: `net = raw × totalMultiplier − shields` (the sheet's formula), compared with `maxHp` → status `ok / close (<10% HP left) / lethal`. Optional ±5% variance band shown as a range.
- Shield profiles: a default profile seeded from your sheet's Data tab, plus user profiles ("our group's averages"), editable in a table and exportable.
- Summary panel (table: time · attack · type · target · raw · ×DR · shields · net · HP margin · contributors), filterable; lethal or close rows tint the boss track. Hovering a row highlights the event and its covering bars.
- Placement editing for `durationAdjustable` (right-edge drag), instant effects (tick marks), `requires`/`locksOut` warnings in an Issues list.
- Fixture test: rebuild one finished tab from your sheet as a plan and assert the same net damage per row.

**Out of scope (explicitly):** shield sizes from stat formulas, healing/GCD simulation, crit/RNG modelling. These are theorycraft with uncertain formulas; an estimator built on log averages is more useful and more honest.

### Phase 5 — Encounter editor

- Edit/add/remove events and phases inline on the boss track or in a table; custom encounters saved in Dexie; JSON import/export; plans pin `encounterRev` and warn when the encounter changed.

### Phase 6 — FFLogs import (boss timelines + calibration)

Goal: remove the grunt work of hand-typing boss timelines and copying damage and shield averages out of logs.

- **Access (from the FFLogs OAuth docs):**
  - In-app: **PKCE code flow** against `https://www.fflogs.com/oauth/authorize` and `/oauth/token`, querying `https://www.fflogs.com/api/v2/user`. The docs name PKCE as the flow for browser apps without a server: no client secret, it stays fully static and local-first, and it can reach the user's private reports (common for statics). Users sign in with FFLogs only when they import. The verifier and state are kept in `sessionStorage`; the token stays in memory and is never put in plans or share links.
  - Dev CLI: **client credentials** (`/api/v2/client`, public reports only), with your key in a local `.env` (gitignored). It never ships to the browser; the docs say client credentials in a browser needs a server because of CORS.
- **What the schema docs confirm (read from your saved RateLimitData / onlySpendUserPoints / Report / ReportFight / ReportEventPaginator / EventDataType pages):**
  - `@onlySpendUserPoints` on a query charges everything to the signed-in user's points; any field that would spend app points errors instead. The app key only gets a **1-point hold per request**, released when the request succeeds. → No shared budget to drain, so **no Worker is needed**.
  - `events`, `fights`, `masterData` and `phases` are **[User-Eligible Points]**; only `rankings` is [Database Points] (not used). `phases` doesn't double-charge when loaded together with fights.
  - A user's point limit is **shared across every app they've authenticated**, so frugality protects their other tools too.
  - `rateLimitData.currentRequest` (JSON: total/application/user/database), plus `userHasRemainingPoints` and `userPointsResetIn`.
  - `events` returns **untyped JSON that "is not considered frozen, and it can change without notice"**. Default `limit` 10000; follow `nextPageTimestamp` **until null, even when a page is empty**.
  - `Report.revision` goes up when a report is re-exported; `ReportFight.inProgress`, `kill`, `phaseTransitions`, `combatTime` (excludes prepull, 6.4+); `Report.phases`; `archiveStatus` (archived reports need a subscription).
- **Good API citizen rules (built into `features/fflogs/client.ts`, all required):**
  1. **Most users make zero requests.** Built-in encounters are generated once per tier by the dev CLI and shipped as static JSON. The API is only called when someone explicitly imports or calibrates.
  2. **Fetch a finished report once, ever.** Raw responses are cached in IndexedDB keyed by `(reportCode, revision, fightId, queryHash)`, and the derived drafts and profiles are stored too. A re-import reads the cache. Fights with `inProgress` are refused, so nothing ever polls.
  3. **Spend the user's points, not the app's.** Every in-app query uses `@onlySpendUserPoints`. If it errors because the user is out of points, the UI says "FFLogs points reset in N min" (from `userPointsResetIn`); it never retries automatically and never falls back to app points.
  4. **Ask only for what's needed.** One cheap metadata query first (`fights(killType: Kills)`, `phases`, `revision`, `archiveStatus`, minimal `masterData`) so the user picks fights before any events are fetched. Then only the selected `fightIDs`, with `dataType` / `hostilityType` / `filterExpression` narrowed to damage taken from enemies, enemy casts and shield absorbs. Leave `includeResources` off; no rankings or character data.
  5. **Strictly sequential.** One request in flight per import; follow `nextPageTimestamp` page by page; identical requests share one in-flight call (single-flight); a hard cap on pages and fights per import (e.g. 5 kills).
  6. **No retry storms.** On 429/5xx: exponential backoff with jitter, at most 2 retries, then stop and tell the user. Nothing runs in the background, on a timer, or automatically.
  7. **Treat event JSON as untrusted.** Zod-parse every event at the boundary. Unknown shapes fail loudly with a "FFLogs format changed" message instead of producing wrong numbers. Recorded fixtures in tests catch format drift.
  8. **Identifiable.** A registered client named "MitigationPlanner", so FFLogs can see and contact the app.
  - **Subscriptions:** points can't be bought individually. App-point limits come from the key owner's FFLogs subscription (Archon's subscriber-benefits pages list 3,600/h free, 9,000 Gold, 18,000 Platinum; reset hourly). It's unconfirmed whether a user's own subscription raises their user points. The app never assumes a number: it reads limits at runtime. `archiveStatus` → a clear "this report is archived; FFLogs needs an archive subscription to read it" message.
  - The dev CLI (client credentials) spends _your_ app points: it uses the same cache, logs `currentRequest` cost per query, and stops below a safety margin of `limitPerHour`.
- **Pure transforms in `domain/fflogs/`** (no network, tested against recorded JSON fixtures):
  - `reportToEncounterDraft(fights[])`: enemy casts plus party damage-taken events, grouped into hits by ability and time window. Time is relative to pull (phase-relative using FFLogs phase transitions). `kind` comes from targets hit (≥6 players → raidwide, tank-only heavy hit → tankbuster), `damageType` from the ability type, and `rawDamage` is the median `unmitigatedAmount`. Several pulls/kills are merged with median timings, and timing spread is flagged when phases push.
  - `reportToShieldProfile(reports[])`: median absorbed amount per shield application from your group's logs → ShieldProfile. Caveat shown in the UI: shields that weren't fully used pull the estimate down.
  - `reportToPlacements(fight)` (stretch): the party's actual mitigation casts → a plan, which enables "planned vs actual".
- **Two front doors:**
  - `npm run import:encounter -- <reportUrl…>` is a dev CLI using your local API key. It generates the shipped `data/encounters/*.json`, replacing the hand-typed 1.3k-line file for every new tier.
  - In-app: paste report link(s) → preview → the draft opens in the **encounter editor** (Phase 5), which is the review and cleanup step (rename mechanics, merge multi-hit casts, fix tankbuster/raidwide). The same dialog can "calibrate this plan" (fills `rawDamage` + shield profile).
- **Schema in the repo:** the spike's first step is to create an FFLogs client (you, in the FFLogs client management page; also register the PKCE redirect URIs for localhost and the Pages URL), then run one introspection query with client credentials and commit the result as `src/features/fflogs/schema.graphql`. **graphql-codegen** generates typed queries from it. Neither Claude nor anyone else can query a field that doesn't exist, and the whole schema is readable offline (the fflogs.com doc pages block automated fetches). Refresh the file when FFLogs changes its API.
- **Pulled forward as a Phase 0 spike (half a day):** a throwaway script against one of your M-tier reports to confirm what the schema can't, because event payloads are untyped JSON: whether damage-taken events carry `unmitigatedAmount` and `absorbed`, how shield absorption is attributed (per shield buff or only as a total), how to read ability damage type, and how `phaseTransitions` line up with event timestamps. It logs `rateLimitData.currentRequest` for each query to get real per-import point costs, which set the page and fight caps. It also checks whether `useAbilityIDs` / `useActorIDs` / `translate: false` reduce payload size or cost, and whether the new client must **opt in to the new point system**: Warcraft Logs developers report 401s until opted in, and the RateLimitData docs mention opting in. It records the free-tier user-point allowance a PKCE login actually gets, to judge whether a typical import (a few kills) fits comfortably. Findings go into an ADR before Phase 1 locks the encounter schema. If the CLI works early, use it in Phase 1 for data porting instead of converting `bossTimelines.js`.

### Phase 7 — Ship v2

- Accessibility pass: contrast-checked palette, focus rings, colour-blind-safe damage-type colours + icons, screen-reader labels on bars.
- Play through every shipped encounter against the v1 deploy; switch the GitHub Pages deploy from the frozen v1 `gh-pages` branch to a CI deploy from `main` (same URL); keep v1 reachable at `/v1/` for a transition period.

### Later (designed for, not built)

Cloudflare backend (Workers + D1) → Discord OAuth, cloud plans, saved shield profiles per static, Yjs collaboration on Durable Objects, a full planned-vs-actual review view, AST cards.

---

## AI-assisted workflow, built in from day one

- **Spec first:** `docs/data-model.md` and an ADR per big decision; Claude reads these through `CLAUDE.md`, not chat history.
- **One issue = one session = one PR:** plan mode per slice, `/code-review` before merge, small diffs.
- **Tests as the contract:** domain features start with failing Vitest cases; interaction features start with a Playwright spec. Claude verifies its own work instead of you clicking around.
- **Guardrails:** strict TS, lint-enforced layer boundaries, Zod validation of all data, CI that blocks merges, Stop-hook typecheck.

## Verification

- `npm run check` green: domain unit + property tests, data validation tests.
- `npm run e2e` Playwright scenarios: drag palette → row; move bar; drop on invalid time snaps or rejects; leave the container mid-drag and the drag continues; job swap removes orphans; undo/redo; reload restores the plan; share link round-trips; v1 export imports correctly; mitigation summary totals for a known fixture.
- FFLogs: transform tests run on recorded report fixtures (no network in CI). Client tests with a mocked fetch check that:
  - a re-import makes 0 requests
  - pages are fetched one at a time and paging continues through empty pages until `nextPageTimestamp` is null
  - a 429 gives up after 2 retries
  - every in-app query string contains `@onlySpendUserPoints`
  - an out-of-points error shows the reset message without retrying
  - a malformed event fails Zod parsing loudly. Manual check: import an M-tier kill, compare the draft against the existing hand-made timeline (event count, timings within ±1s), and compare calibrated net damage against your spreadsheet for the same fight.
- Manual: the same plan built in the v1 deploy and the v2 preview shows the same bars and conflicts.
- CI deploy preview on GitHub Pages before the `main` merge.
