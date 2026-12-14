# ADR 0003 — Git workflow: squash-merged feature PRs into `main`

Status: accepted (2026-12-14)

## Context

`main` should be a readable record of the project: every commit a complete, documented change.
v2 was first started on a long-lived `rebuild` branch, to be merged into `main` at Phase 7. That
would have put the whole rebuild on `main` as one giant commit, with no per-feature record.

A new repository was considered for clean history and rejected: it would lose the issues
(including outside feedback in #2), the GitHub Pages URL and the v1 history, and squash merging
already gives a clean `main` from here on.

## Decision

- **All work lands on `main` through a pull request** from a short-lived branch cut from `main`:
  `feat/…`, `fix/…`, `docs/…`, `chore/…`. No long-lived integration branch.
- **One PR = one complete change.** It works on its own and depends on no unmerged branch. Until
  v2 replaces v1 it does not need to be user-facing, but it must not break the build, tests or docs.
- **Squash merge only.** The ruleset on `main` requires signed commits, and GitHub signs the squash
  commit. The squash commit uses the PR title and description, so `main`'s log carries the same
  documentation as the PR.
- **PR descriptions follow [the template](../../.github/pull_request_template.md):** what changed,
  why, how it was tested.
- **The maintainer commits, pushes and merges.** Claude prepares changes and suggests commands and
  messages.
- **Deploys:** the live site stays on v1 (frozen `gh-pages` branch) until Phase 7. From then on, CI
  deploys `main`, so every merge must be shippable. Unfinished features stay unmerged or are
  hidden from the UI.

## Consequences

- The Phase 0 scaffold goes into `main` as the first v2 PR. v1's source moves to `legacy/v1/` on
  `main`; a v1 hotfix, if one is ever needed, branches from the `v1-final` tag and is deployed by hand.
- A large phase is split into several PRs that each stand alone (for example, Phase 1's cooldown
  engine, then commands and undo, then the data port).
