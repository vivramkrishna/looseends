# Architecture

```mermaid
flowchart LR
  subgraph Jira
    AP[jira:adminPage<br/>Console]
    IP[jira:issuePanel<br/>Offboarding ticket]
    GP[jira:globalPage<br/>Incoming handovers]
    WV[jira:workflowValidator<br/>Deactivation gate]
  end
  AP & IP & GP --> R[UI resolvers<br/>client-driven steps]
  R --> COL[Collectors<br/>Jira REST / Confluence REST / TWG]
  COL --> SNAP[(OrgSnapshot<br/>per case, Forge SQL)]
  SNAP --> ENG[Engine - pure TS<br/>findings, severity, successors,<br/>plan, verdict, explain]
  AUTO[Automation export JSON<br/>uploaded by admin] --> PARSE[Export parser - pure TS] --> ENG
  ENG --> DB[(Forge SQL: cases, findings,<br/>plan_items, executions, audit)]
  R --> EXE[Executor<br/>drift check, write, read-back]
  EXE --> JR[Jira / Confluence REST writes]
  EXE --> DB
  WV -->|reads case verdict| DB
  S[scheduledTrigger weekly<br/>orphan sweep asApp] --> COL
  ENG --> RB[Runbook template] --> CP[Confluence page]
```

## Pieces and status

| Path | What | Status |
|---|---|---|
| `src/shared/` | Types, brand constants, sha256, canonical JSON, hash-chained audit | done |
| `src/engine/` | Pure engine: `analyse(snapshot, settings, caseState, decisions)` → findings, rows, successors, checklist, verdict, headline. `buildPlan` → ordered, idempotent plan items. No I/O, no Forge imports (lint rule + test) | done |
| `src/engine/automation/` | Automation export parser, re-upload diff, manual steps | done (real export keys ⚠ S12) |
| `src/engine/runbook/` | Confluence storage-format runbook, plan and audit CSV | done |
| `src/forge/executor/runner.ts` | Approval, idempotency, drift, read-back verify, undo; adapters injected | done (adapters Phase 2) |
| `src/forge/guard.ts` | Admin-only resolver wrapper with 5-minute cache | done |
| `src/forge/collectors`, `twg`, `store`, `resolvers`, `seed`, `validator`, `sweep`, `actions` | Forge layer | Phase 2+ (needs the dev site and the Phase 0 spikes) |
| `src/frontend/` | UI Kit screens | Phase 2+ |
| `bench/` | Seeded org generator, frozen holdout, baselines, runner, report | done |

## Engine pipeline (plan §9.2)

1. **Normalize:** dedupe by object, merge REST and GRAPH facts (REST wins on conflicts), index which boards/dashboards/subscriptions use each filter.
2. **Findings:** one rule per surface (`src/engine/findings/rules.ts`), one finding per (object, break mode).
3. **Severity:** base + reach + criticality + exclusivity, each term a reason with points (`severity.ts`).
4. **Rows:** findings grouped by the object their fix acts on.
5. **Successors:** candidate pool, points table, eligibility, greedy load spreading (`successors.ts`).
6. **Verdict:** ordered rules (`verdict.ts`).
7. **Explain:** templated sentences only (`explain.ts`).

Same input → byte-identical output (I-5).
