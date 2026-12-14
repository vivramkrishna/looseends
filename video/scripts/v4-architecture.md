# V4 · How Loose Ends is built (target 3:00) · DRAFT, waiting for the human's OK

Audience: judges scoring Technological Implementation, and developers. Job: how a scan becomes a verdict the gate can
trust, built around the draw.io diagram (`still:architecture` with a highlight box per scene) and short code inserts
from this repository (`code:<file>:<lines>`, shown as terminal cards) plus existing takes. **No new live recording
needed**: every screen is the diagram, code, or a take already recorded on 10–13 Dec.

Columns as in V1. **Numbers rule:** only numbers from VERIFY-LOG or BENCHMARK.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v4-01 | Loose Ends is one Forge app. Everything runs on Atlassian: UI Kit pages, functions, Forge SQL and storage. The manifest declares no outside hosts and no AI model. | still:architecture (whole) | No external hosts · no LLM | — | 11 |
| v4-02 | Five ways in: the admin console, the successor's Incoming handovers page, the panel on the offboarding ticket, Rovo and MCP, and the workflow transition itself. | still:architecture (top row) | Five entry points | callers | 10 |
| v4-03 | They all go through one service, so the console, the panel, the gate and the agent can never disagree. Every call checks for a Jira admin first. | still:architecture (caseService bar) | One service · admin check on every call | caseService | 10 |
| v4-04 | A scan reads twenty-four surfaces as the signed-in admin, so Atlassian's own permissions apply. Each call does about twelve seconds of work and saves its place, so a big site never hits a time limit. | code:src/forge/steps.ts:83-95 | Resumable 12-second steps | — | 12 |
| v4-05 | What it couldn't read is recorded too: complete, partial, denied or skipped, per surface. | rec:guide-open-case (coverage) | Coverage per surface | coverage | 7 |
| v4-06 | The Teamwork Graph adds people context: who co-authored the person's pages and who shares a team with them. Three persisted Cypher queries. The graph can lag, so ownership is always confirmed with REST. | code:README Teamwork Graph queries | Graph = evidence · REST = truth | — | 13 |
| v4-07 | Then the engine: pure TypeScript with no input or output at all. A snapshot goes in; findings, severity, successors and a verdict come out. The same input always gives the same answer. | code:src/engine/index.ts:60-70 | Pure engine · no I/O | — | 12 |
| v4-08 | Because it's pure, it can be tested hard: unit, property and invariant tests, and a benchmark of synthetic orgs we generate, with a holdout frozen before the first run. | rec:benchmark-tab | 544 of 544 · 600 of 600 | table | 11 |
| v4-09 | Changes run through the executor. Before each write it checks the object again; if someone changed it since the scan, it skips it instead of overwriting. | code:src/forge/executor/runner.ts:70-74 | Precheck · drift is skipped | — | 11 |
| v4-10 | After each write it reads the object back. Only a fresh read turns a row into "moved and checked". Undo puts it back while the person is still active. | rec:execute (done) | Write · read back · undo | done | 11 |
| v4-11 | Every scan, decision, write and undo is appended to an audit log where each entry carries the hash of the one before. Verify chain recomputes them all. | code:src/shared/audit.ts:37-49 → rec:audit-tab | Hash-chained audit | chain | 12 |
| v4-12 | Now the gate. The verdict is also written to the ticket as an issue property, for display. But anyone who can edit the ticket can edit that property. | still:architecture (gate) | The property is only a pointer | gate | 10 |
| v4-13 | So the validator uses the property only to find the case, and takes the verdict and any override from the app's own storage, which users can't write. | code:src/forge/validator.ts:30-44 | Verdict from app storage | — | 11 |
| v4-14 | We tested it live on 9 December: a hand-written READY and a forged override on the ticket, and Jira still refused Done. | still:tamper (VERIFY-LOG 9 Dec, 400 response) | A forged READY is refused | — | 6 |
| v4-15 | Agents get the same engine, read-only: the Rovo agent and the MCP tools can answer "what breaks?" but can't change anything. | term:mcp | Read-only agents | — | 9 |
| v4-16 | A weekly job finds what people who already left still own, a daily job purges old cases, and an issue trigger can open a case from a new offboarding ticket. | still:architecture (jobs and triggers) | Jobs and triggers | jobs | 10 |
| v4-17 | That's the whole system: one service, a pure engine, writes that prove themselves, and a gate that can't be edited open. | still:architecture (whole) | — | — | 8 |
| v4-18 | The source, the benchmark and the verify log are in the repository. | card:end | — | — | 5 |

Total ≈ 3:00. Build: add `card`/`term` inserts for the code scenes in `video/edit/shots/v4.json`, highlight boxes on the
diagram as `still` zooms, register V4 in `remotion/Root.tsx` and `edit/build.ts`, voice with Kokoro, render alone.
