# ADR 0002 — FFLogs API access

- **Status:** accepted (open questions to be closed by the Phase 0 spike)
- **Date:** 2026-12-14

## Context

FFLogs import (Phase 6) removes two chores: hand-typing boss timelines, and copying raw-damage and
shield averages out of logs for damage estimates. The API is FFLogs v2 (GraphQL, OAuth 2.0). We
must not burden FFLogs or users' point budgets.

## What the docs say

From the FFLogs API docs (OAuth section) and the schema reference (RateLimitData,
onlySpendUserPoints, Report, ReportFight, ReportEventPaginator, EventDataType), read 2026-12-14:

- Token URI `https://www.fflogs.com/oauth/token`, authorize URI `https://www.fflogs.com/oauth/authorize`.
- **Client credentials** → `https://www.fflogs.com/api/v2/client`, public reports only. In a
  browser it needs a server (CORS); "If you do not have a server, then you should consider using the
  PKCE code flow instead."
- **PKCE** → `https://www.fflogs.com/api/v2/user`, for apps "not able to securely access a client
  secret". Reaches the user's private reports.
- **`@onlySpendUserPoints`** (query directive): "Require that all rate limit points spent by this
  query be user points… If there is no OAuth user, this returns an error. If any non-user points
  would be spent on a field, that field errors." A 1-point hold is placed on the app key per request
  and released when it succeeds or fails non-fatally.
- **User points** are "shared across all applications the user authenticates with".
- `events`, `fights`, `masterData`, `phases`, `table`, `graph` are **[User-Eligible Points]**;
  `rankings` is **[Database Points]**.
- `rateLimitData`: `limitPerHour`, `pointsSpentThisHour`, `pointsResetIn`, `currentRequest` (JSON
  breakdown: total / application / user / database), `databaseLimitPerHour`,
  `databasePointsSpentThisHour`, `userHasRemainingPoints`, `userPointsResetIn`. The docs mention
  opting in to a new point system.
- `events` data is untyped JSON, "not considered frozen, and it can change without notice".
  Default page `limit` 10000; follow `nextPageTimestamp` "until null, even when data is empty".
- `Report.revision` increases on re-export. `ReportFight.inProgress`, `kill`, `phaseTransitions`,
  `combatTime` (excludes prepull, 6.4+). `Report.archiveStatus`: archived reports' events need a
  subscription with archive access.
- Subscriptions (Archon's subscriber pages, not the API docs): app limit 3,600 points/h free,
  9,000 Gold, 18,000 Platinum. Points can't be bought individually.

## Decision

1. **In-app import uses PKCE + `@onlySpendUserPoints` on every query.** No server, no shared
   secret, no shared budget to drain. Tokens stay in memory; never stored in plans or share links.
2. **The dev CLI (`npm run import:encounter`) uses client credentials** from a gitignored `.env`.
   Built-in encounters are generated with it and shipped as static JSON, so most users never call the API.
3. **Good-citizen rules** (enforced in `src/features/fflogs/client.ts` and tested with mocked fetch):
   cache finished reports by `(code, revision, fightId, queryHash)`; refuse `inProgress` fights; a
   cheap metadata query before any events; narrow filters; one request in flight; paginate to
   null; at most 2 retries with backoff on 429/5xx; nothing in the background; Zod-validate events;
   registered client named "MitigationPlanner".
4. **The schema is committed** (`src/features/fflogs/schema.graphql`, from one introspection query)
   and queries are typed with graphql-codegen.

## Open questions (Phase 0 spike)

- Do DamageTaken events carry `unmitigatedAmount` and `absorbed`? How are shield absorbs attributed?
- How is the ability damage type exposed?
- Real point cost of a full import (metadata + events for N kills), from `currentRequest`.
- Does a new client need to opt in to the new point system (401s reported for Warcraft Logs)?
- Free-account user-point allowance under PKCE.
- Do `useAbilityIDs` / `useActorIDs` / `translate: false` reduce size or cost?
