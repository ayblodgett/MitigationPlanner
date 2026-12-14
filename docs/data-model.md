# Data model (v2)

Source of truth for `src/domain/types.ts` and `src/domain/schemas.ts`. Change this document first,
then the code. Fields marked _(later)_ are reserved so the format doesn't need a breaking change
when the feature lands; they may be omitted until then.

## Units and conventions

| Thing              | Unit / form                                                        |
| ------------------ | ------------------------------------------------------------------ |
| Time               | seconds relative to the pull (`number`); prepull is negative       |
| Duration, cooldown | seconds                                                            |
| Mitigation         | damage multiplier, 0–1 (Rampart = `0.8`). Combined by multiplying. |
| Shield             | absolute HP amount, from a ShieldProfile estimate                  |
| IDs                | kebab-case strings; job codes upper-case (`PLD`)                   |

## Game data (shipped, read-only)

### Ability

| Field                 | Type                                 | Notes                                                                                               |
| --------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `id`                  | string                               | unique across all jobs and roles (`rampart`, `divine-veil`)                                         |
| `name`                | string                               | English display name                                                                                |
| `owner`               | `{ job: JobCode } \| { role: Role }` | role abilities are shared (Rampart, Addle, Feint)                                                   |
| `gameActionId`        | number?                              | in-game action ID, for icon/recast lookups and FFLogs matching                                      |
| `icon`                | string                               | asset key, resolved at render time; never stored in plans                                           |
| `cooldown`            | number                               | recast in seconds                                                                                   |
| `charges`             | number?                              | default 1                                                                                           |
| `sharedCooldownGroup` | string?                              | abilities in a group share one recast (Tempera Coat / Grassa)                                       |
| `effects`             | Effect[]                             | at least one                                                                                        |
| `durationAdjustable`  | `{ min, max }`?                      | user can shorten/extend the bar (shields consumed early, Earthly Star, Living Dead)                 |
| `requires`            | `{ abilityId, within }`?             | only usable within `within` s after `abilityId` (Sun Sign after Neutral Sect) — warning if violated |
| `locksOut`            | `{ abilityIds, duration }`?          | using this blocks those abilities for `duration` (Dissipation) — warning if violated                |

### Effect

| Field        | Type                                                        | Notes                                                                                                       |
| ------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `kind`       | `'mitigation' \| 'shield' \| 'invuln' \| 'heal' \| 'regen'` |                                                                                                             |
| `duration`   | number                                                      | `0` = instant                                                                                               |
| `target`     | `'self' \| 'party' \| 'single' \| 'enemy'`                  | `enemy` = debuff on the boss (Reprisal, Addle, Feint) — applies to everyone the boss hits                   |
| `multiplier` | `{ physical, magical }`?                                    | for `mitigation`. `shadow`/`unique` damage uses `magical` unless stated otherwise                           |
| `segments`   | `{ from, to, multiplier }[]`?                               | extra multiplier during part of the duration, relative to cast (Holy Sheltron / Heart of Corundum first 4s) |
| `bonusIf`    | `{ activeAbilityIds, multiplier }`?                         | extra multiplier if any listed ability is active on the target (Intervention + Rampart/Guardian)            |
| `shieldKey`  | string?                                                     | for `shield`: key into a ShieldProfile                                                                      |

### Job

`{ code: JobCode, name, role: Role, color, icon, abilityIds: string[] }` where
`Role = 'tank' | 'healer' | 'melee' | 'physical-ranged' | 'magical-ranged'`.

### Encounter

| Field        | Type                                                           | Notes                                |
| ------------ | -------------------------------------------------------------- | ------------------------------------ |
| `id`, `name` | string                                                         | `m9s`, "AAC Heavyweight M1 (Savage)" |
| `rev`        | number                                                         | bumped on any change; plans pin it   |
| `patch`      | string                                                         | `"7.4"`                              |
| `prepull`    | number                                                         | negative, e.g. `-30`                 |
| `duration`   | number                                                         | seconds until enrage                 |
| `phases`     | `{ id, name, start }[]`?                                       |                                      |
| `events`     | BossEvent[]                                                    |                                      |
| `source`     | `{ kind: 'manual' } \| { kind: 'fflogs', reports: string[] }`? | provenance                           |

### BossEvent

| Field        | Type                                                   | Notes                                         |
| ------------ | ------------------------------------------------------ | --------------------------------------------- |
| `id`         | string                                                 | stable within the encounter                   |
| `time`       | number                                                 |                                               |
| `name`       | string                                                 |                                               |
| `kind`       | `'tankbuster' \| 'raidwide' \| 'mechanic' \| 'enrage'` |                                               |
| `damageType` | `'physical' \| 'magical' \| 'shadow' \| 'unique'`?     | absent for non-damaging                       |
| `target`     | `'party' \| 'MT' \| 'OT' \| 'both-tanks'`              | which players the estimator applies damage to |
| `rawDamage`  | number?                                                | unmitigated damage per target, estimate       |
| `phaseId`    | string?                                                |                                               |

## User data (persisted, versioned)

### ShieldProfile

`{ id, name, values: Record<shieldKey, number>, source?: 'default' | 'manual' | 'fflogs' }` —
average shield sizes. The default profile is seeded from the static's spreadsheet averages.

### Plan (`schemaVersion: 2`)

| Field                         | Type                                | Notes                                                  |
| ----------------------------- | ----------------------------------- | ------------------------------------------------------ |
| `schemaVersion`               | `2`                                 | v1 export files are migrated by `domain/migrations.ts` |
| `id`, `name`                  | string                              |                                                        |
| `encounterId`, `encounterRev` | string, number                      |                                                        |
| `party`                       | `{ id, jobCode, label?, maxHp? }[]` | up to 8; `id` is stable when the job changes           |
| `placements`                  | Placement[]                         |                                                        |
| `aggro`                       | `{ time, mtPlayerId }[]`?           | tank swaps; first entry at `prepull`                   |
| `rawDamageOverrides`          | `Record<eventId, number>`?          |                                                        |
| `shieldProfileId`             | string?                             |                                                        |
| `notes`                       | string?                             |                                                        |
| `createdAt`, `updatedAt`      | ISO string                          |                                                        |

### Placement

`{ id, playerId, abilityId, time, durationOverride?, targetPlayerId?, note? }`

## Rules (validation)

`validatePlan(plan, gameData) → Issue[]`, each `{ severity: 'error' | 'warning', code, placementIds, message }`:

- **error** `cooldown-conflict` — a use when no charge is available (shared groups count together).
- **error** `unknown-ability` / `ability-not-on-job` — after a job change or data update.
- **warning** `requires-missing`, `locked-out`, `outside-encounter` (time beyond enrage).

## Charges (reference semantics)

An ability with `n` charges and recast `c`: each use spends a charge; while below `n` charges, one
charge regenerates every `c` seconds, the timer starting at the first use made at full charges and
running continuously while below full. (v1 got this wrong by counting recharge time from t=0.)
