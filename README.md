# FFXIV Mitigation Planner

A utility for planning mitigations in FFXIV encounters. Drag and drop abilities onto a boss
timeline and see their durations, cooldowns and coverage of each boss hit — no spreadsheets or
timestamp math in your head.

The current version is live [here](https://ayblodgett.github.io/MitigationPlanner/).

## v2 rebuild (in progress)

This is a ground-up rebuild in TypeScript. The live site still serves v1 until v2 reaches parity. The plan is in
[docs/rebuild-plan.md](docs/rebuild-plan.md); v1's code is tagged `v1-final` and kept under
`legacy/v1/` for porting until Phase 1 is done.

```sh
npm install
npm run dev      # http://localhost:5173/MitigationPlanner/
npm run check    # typecheck + lint + unit tests
npm run e2e      # Playwright (run `npx playwright install chromium` once first)
```

Contributor and AI-assistant guidance: [CLAUDE.md](CLAUDE.md).
