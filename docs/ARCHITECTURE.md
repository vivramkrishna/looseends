# Architecture

```mermaid
flowchart LR
  subgraph Jira
    AP[jira:adminPage<br/>Console]
    IP[jira:issuePanel<br/>Offboarding ticket]
    WV[jira:workflowValidator<br/>Deactivation gate]
  end
  RV[rovo:agent + 3 read-only actions]
  AP & IP --> R[UI resolvers<br/>client-driven steps, 12 s each]
  R --> COL[Collectors<br/>Jira REST · Confluence REST · Teamwork Graph]
  COL --> SNAP[(OrgSnapshot per case<br/>Forge SQL)]
  SNAP --> ENG[Engine, pure TS<br/>findings · severity · successors<br/>plan · verdict · explain]
  AUTO[Automation export<br/>parsed in the browser] --> ENG
  ENG --> DB[(Forge SQL<br/>cases · plan · executions · audit chain)]
  R --> EXE[Executor<br/>precheck · write · read-back · undo]
  EXE --> W[Jira / Confluence writes]
  ENG -->|verdict| PROP[Issue property<br/>looseends.verdict]
  PROP --> WV
  S[Weekly orphan sweep<br/>scheduledTrigger, asApp] --> DB
  RV -->|quick scan in memory| ENG
  ENG --> RB[Runbook] --> CP[Confluence page]
```

## Modules (`manifest.yml`)

| Module | Function | What |
|---|---|---|
| `jira:adminPage` looseends-console | `ui-resolver` | Console: Cases, Orphan sweep, Settings, Audit, Benchmark, About |
| `jira:issuePanel` looseends-panel | `ui-resolver` | Offboarding ticket: verdict for everyone; counts, start case (leaver pre-filled from the configured field), comment for admins |
| `jira:globalPage` looseends-incoming | `ui-resolver` | Incoming handovers: a successor's own items in announced cases; Accept / Decline with a reason |
| `jira:workflowValidator` looseends-ready-gate | `ready-gate` | Blocks a transition unless the ticket's verdict property is READY (or overridden with a reason) |
| `jira:workflowCondition` looseends-ready-condition | (Jira expression) | Hides the transition on the same rule |
| `scheduledTrigger` orphan-sweep-weekly | `orphan-sweep` | Weekly sweep of objects owned by deactivated accounts (900 s, asApp) |
| `scheduledTrigger` maintenance-daily | `maintenance` | Purges cases older than the retention setting |
| `trigger` offboarding-created (`avi:jira:created:issue`) | `on-issue-created` | Auto-start: opens a case for a configured offboarding ticket naming the person |
| `rovo:agent` + 3 `action`s | `action-*` | Departure impact, case status, successor for one object. Read-only, admin-only |
| `rovo:mcp` looseends-mcp | (the same actions) | MCP server for other agents; `external/skill.md` |
| `sql` main | | Forge SQL (MySQL dialect), 10 versioned migrations |

## Code

| Path | What |
|---|---|
| `src/shared/` | Types, brand, sha256, canonical JSON, hash-chained audit |
| `src/engine/` | Pure engine: `analyse(snapshot, settings, caseState, decisions)` and `buildPlan`. No I/O, no Forge imports (lint rule + test) |
| `src/engine/automation/` | Automation export parser, re-upload comparison, manual steps |
| `src/engine/runbook/` | Confluence storage-format runbook, plan and audit CSV |
| `src/forge/http.ts` | HTTP wrapper: injected transport, 429/503 backoff, error mapping, encoding path tag |
| `src/forge/collectors/` | One job per surface group; a page of results per call; coverage per surface |
| `src/forge/steps.ts` | Step runner: job list, 12 s budget, resume, stale-job recovery; snapshot assembly |
| `src/forge/twg/` | Teamwork Graph client (persisted Cypher via `customQuery`) and query keys |
| `src/forge/executor/` | Runner (approval, idempotency, drift, read-back, undo) and adapters for Jira, Confluence and walkthrough tasks |
| `src/forge/service.ts` | `caseService`: the one service behind the console, the panel, the gate property and Rovo |
| `src/forge/store/` | Repository interface, Forge SQL implementation and migrations, in-memory implementation |
| `src/forge/seed/` | Demo data: create, remove, expected findings for the live check |
| `src/forge/sweep.ts`, `triggers.ts` | Orphan sweep; the weekly, daily and issue-created triggers |
| `src/forge/continuity.ts` | Team continuity map: a project's people, one in-memory scan each |
| `src/engine/scope.ts` | Role change: narrows a snapshot to projects and spaces |
| `src/forge/collectors/assets.ts` | X3 Assets (AQL on User attributes) |
| `src/forge/offboarding.ts` | Which tickets are offboarding tickets, the leaver field, auto-start, retention |
| `src/forge/rovo-core.ts`, `rovo.ts` | Rovo actions |
| `src/forge/validator.ts` | Deactivation gate |
| `src/forge/platform.ts` | The only file that imports `@forge/api` and `@forge/sql` |
| `src/frontend/` | UI Kit screens (console, panel, incoming handovers) |
| `bench/` | Seeded org generator, frozen holdout, baselines, runner, report |

## A case, end to end

1. **Scan** (`scan.start`, then `scan.step` until done): the leaver, then graph context, J1 filters, J3 dashboards, J7 projects, J8 components, J9 open work, J5 boards, J11 roles, J10 user fields, J14 approvals, J13 others' JQL, J12 permission grants, Confluence candidates (CQL + graph), page facts, spaces, tasks, people, activity. Each job reads one page per call and records coverage.
2. **Analyse** (pure engine): normalize (REST wins on conflicts), one finding per object and break mode, severity with reasons, rows per object a fix acts on, successors from evidence with load spreading, checklist, verdict, headline.
3. **Decide and plan:** a decision per row (give to, walkthrough, keep, not needed); the plan orders writes (grants first) with a sha256 id per item.
4. **Approve → dry run → execute:** prechecks only, then precheck again + write + read-back per item, ≤ 12 s per call; drifted items are skipped, never overwritten.
5. **Verify scan, runbook, verdict:** the verdict is mirrored to the ticket's issue property for the gate.

Same input → byte-identical engine output (I-5). Every write and every decision is in the audit chain.
