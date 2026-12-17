# Loose Ends

**Find every loose end before someone leaves.**

[![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC)](https://developer.atlassian.com/platform/forge/)
[![Jira](https://img.shields.io/badge/Jira-filters%20%C2%B7%20boards%20%C2%B7%20projects%20%C2%B7%20workflows-1868DB)](#what-it-does)
[![Confluence](https://img.shields.io/badge/Confluence-pages%20%C2%B7%20restrictions%20%C2%B7%20spaces-1868DB)](#what-it-does)
[![Teamwork Graph](https://img.shields.io/badge/Teamwork%20Graph-3%20persisted%20queries-6554C0)](#teamwork-graph)
[![Rovo](https://img.shields.io/badge/Rovo-agent%20%2B%203%20actions-6554C0)](#what-it-does)
[![MCP](https://img.shields.io/badge/MCP-3%20tools-6554C0)](#what-it-does)
[![Runs on Atlassian](https://img.shields.io/badge/Runs%20on-Atlassian-36B37E)](#trust-and-safety)
[![Tests](https://img.shields.io/badge/tests-178%20passing-36B37E)](#development)
[![Holdout](https://img.shields.io/badge/holdout-544%2F544%20blocking%20found-36B37E)](docs/BENCHMARK.md)
[![Install](https://img.shields.io/badge/Install-Jira%20%2B%20Confluence-0052CC?logo=atlassian&logoColor=white)][install-link]
[![Demo video](https://img.shields.io/badge/YouTube-4%3A06%20demo-FF0000?logo=youtube&logoColor=white)](https://youtu.be/IN_x4nMTcKE)
[![MIT](https://img.shields.io/badge/licence-MIT-lightgrey)](LICENSE)

Codegeist 2026 entry · **Apps for Business Teams** · bonus prizes: Teamwork Graph, Agents, MCP · Devpost: <!--link:devpost-->[devpost.com/software/loose-ends-h83unt](https://devpost.com/software/loose-ends-h83unt)<!--/link-->

**Install:** [one-click install link][install-link] (Jira + Confluence, production, no Marketplace needed) · **Videos:** [submission video](https://youtu.be/IN_x4nMTcKE) and four more below · **Try it in 3 minutes:** [docs/JUDGES.md](docs/JUDGES.md) · **Site:** [vivramkrishna.github.io/looseends](https://vivramkrishna.github.io/looseends/)

[![Loose Ends: someone leaves, what breaks? Watch the videos](docs/images/video-thumbnail.jpg)](https://youtu.be/IN_x4nMTcKE)

**Submission video (4:06):** <!--link:v1-->[youtu.be/IN_x4nMTcKE](https://youtu.be/IN_x4nMTcKE)<!--/link-->. The problem, how it breaks, the fix and how it is built. More videos ([playlist](https://www.youtube.com/playlist?list=PLCZxKVZXFdg8)):

| | Video | For |
|---|---|---|
| [<img src="docs/images/videos/v2.jpg" width="240" alt="Judge walkthrough">](https://youtu.be/VxPEugdfaj0) | **[Judge walkthrough (3:19)](https://youtu.be/VxPEugdfaj0)** | Following [JUDGES.md](docs/JUDGES.md) step by step |
| [<img src="docs/images/videos/v5.jpg" width="240" alt="Without Loose Ends">](https://youtu.be/CyngFkKvd24) | **[Without Loose Ends (1:54)](https://youtu.be/CyngFkKvd24)** | "Is this a real problem?" A user suspended on a live site with nothing checked first: what broke, what didn't |
| [<img src="docs/images/videos/v3.jpg" width="240" alt="Complete feature guide">](https://youtu.be/oInfJUa896k) | **[Complete feature guide (6:23)](https://youtu.be/oInfJUa896k)** | Every feature, one chapter each |
| [<img src="docs/images/videos/v4.jpg" width="240" alt="How it is built">](https://youtu.be/vqsQG5DssNY) | **[How Loose Ends is built (3:18)](https://youtu.be/vqsQG5DssNY)** | One service, resumable scans, the engine, the gate |

Details and scripts: [docs/submission/VIDEOS.md](docs/submission/VIDEOS.md).

> Deactivating someone removes their access. Nothing moves what they were holding.

Loose Ends is an Atlassian Forge app for IT and People-Ops admins. Before a person's account is deactivated, it shows everything that will **break, lock or go dark** across Jira and Confluence: filters and the boards built on them, dashboards, project and component leads, open work, user fields and approvals that name them, pages only they can edit or see, spaces only they administer, and automation rules that run as them. It suggests a successor for each item from real collaboration (Teamwork Graph, with a labelled REST fallback), moves ownership in one approved, dry-run, read-back-verified batch, publishes a handover runbook, and gives a deterministic **READY / NOT READY / CANNOT DETERMINE** verdict that can gate the offboarding ticket.

## Overview

| Step | What happens |
|---|---|
| 1. Scan | 24 surfaces across Jira and Confluence, read as the admin, with coverage per surface |
| 2. Impact | What breaks, locks or goes dark if the person were deactivated today, and why, row by row |
| 3. Successors | Who should take over each item, from evidence only (roles, recent work, shares, Teamwork Graph) |
| 4. Move | Approve → dry run → execute; every change read back; undo while the person is still active |
| 5. Gate | The offboarding ticket can't move to Done until the case is READY |

## What makes this different

### 1. It finds what breaks, not just what is assigned
Most handovers reassign open work items. Loose Ends reads 24 surfaces across Jira and Confluence: filters behind boards,
dashboards, project and component leads, page restrictions only they hold, spaces they alone administer, automation that
runs as them. On the frozen holdout, "assignee = leaver" finds **0 of 544** blocking objects; Loose Ends finds **544 of 544**
([BENCHMARK](docs/BENCHMARK.md)).

### 2. It fixes, then proves it
Every change goes plan → approve → dry run → execute, and a row turns "moved and checked" only after a fresh read from
Jira or Confluence. Undo works while the person is still active. On the demo site: 48 changes, all read back
([VERIFY-LOG](docs/VERIFY-LOG.md)).

### 3. The ticket can't close early
A workflow validator refuses "Done" on the offboarding ticket until the case is READY. It decides from the app's own
storage, so a hand-edited "READY" on the ticket is refused too (checked live). Judges can add it with one click.

### 4. Honest about what it can't see
Every surface reports complete, partial, denied or skipped. If a core surface couldn't be read, the verdict is
CANNOT DETERMINE, never "nothing found". Verdict safety on the benchmark: READY never returned while something
blocking was open, **600 of 600** scenarios.

## How it meets the judging criteria

| Criteria | Evidence |
|---|---|
| Technological implementation | Pure TypeScript engine with no I/O, resumable 12 s scan steps, read-back executor with undo, hash-chained audit, 178 tests, a frozen holdout with a release gate, CI on every push |
| Design | "Try Loose Ends in 3 minutes" card in the app; one-click demo data; a case reads Scan → Impact → Successors → Approve → Dry run → Execute → Handover → Verdict; every row says why |
| Potential impact | Atlassian's own tracker: AX-1166 (484 votes), ACCESS-720 (214); on the demo, 36 things would break, lock or go dark for one person, and the live check finds 30 of 30 planted problems |
| Innovation | The other Codegeist 2026 handover entries cover knowledge silos, cover plans and shift handovers; the closest Marketplace app (Leaver Guard) is Jira-only. None checks Confluence locks, automation that runs as the person, or gates the offboarding ticket ([COMPETITORS.md](docs/COMPETITORS.md)) |
| Presentation | A 4-minute video that shows the break, the fix and the gate on a real site, plus a judge walkthrough with the same steps as the app's card |

### Bonus prizes

| Bonus | Evidence |
|---|---|
| Teamwork Graph | Three persisted Cypher queries (owned pages, co-authors, teammates); REST + graph lifts successors in the top 3 from 1,355 to 1,452 of 1,481 on the holdout ([BENCHMARK](docs/BENCHMARK.md)) |
| Agents | `rovo:agent` with three read-only actions; checked live in Rovo chat ([VERIFY-LOG](docs/VERIFY-LOG.md)) |
| MCP | The same three tools over `rovo:mcp`, plus `external/skill.md`; checked live from Claude Code on the development install ([VERIFY-LOG](docs/VERIFY-LOG.md)) |

## Try it

- **Install:** [Loose Ends for Jira + Confluence](https://developer.atlassian.com/console/install/2ac8dcb6-c560-47d1-96e2-1e9af0454058?signature=AYABeHaCt8Za%2FRWQAf8OnJ1pZ3AAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBymoM85Jz4Bu2M%2Fs%2BQBIBJgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDIZGQcR4rNpMaG8pWgIBEIA72qRhMAO44LC1k47%2B3JWLhPM7BrHTErdYkmfCDKLRJBver1KzQyyLUthg79Q53X3SvBARWHgrwbQVFFUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGR2yszIYnOqibVivrPj319AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMffPk8Z8rqE2wWdpBAgEQgDvjKqtZhB7Nuw939RwQQMYI41cIyPMaS2NOhKMM%2FsRZpGQa29JjHPak95TMVMcP1mBCvgMTTclSMVoyzgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZK2QiAUKMwlZ3lJTJztnAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxf%2FZ9W15YA8jkg2AMCARCAOwNdnYlYWAtRM5rE%2BaGdJ8FfwSVZQQxzjQH6PCcO%2BwZblZceX8zyGbVX%2BRY4oYX5hTHpvo5DieUE%2BnDiAgAAAAAMAAAQAAAAAAAAAAAAAAAAANfH6%2B2TRZgf0qwkaZ7zWOX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL0iX0vTJvVfaPxPbJ0LBuhDhqxFY9st9TJUtFa0RS4W%2FKAdj%2BxGCYHeMt2dboXrm4bCR%2Bbr4ocTywy0aOYFWlI9Es%3D&product=jira&product=confluence) (shared by link, not on the Marketplace). The app is free and
  stores nothing outside your site.
- **Three minutes:** Jira settings → Apps → Loose Ends. The card "Try Loose Ends in 3 minutes" walks you from demo data
  to a blocked offboarding ticket; the same steps are in [docs/JUDGES.md](docs/JUDGES.md).
- **Videos:** [docs/submission/VIDEOS.md](docs/submission/VIDEOS.md).

## Screenshots

All taken from the production install on the demo site, 10–13 Dec 2026 ([VERIFY-LOG](docs/VERIFY-LOG.md)).

| | |
|---|---|
| ![Impact headline: 36 things would break, lock or go dark](docs/evidence/impact-headline.png) | ![Every row with its reason](docs/evidence/impact-rows.png) |
| **Impact:** one sentence, then every finding with its break mode and severity. | **Reasons:** why each row matters, and where the fact came from (REST or Teamwork Graph). |
| ![Successor suggestions with reasons and points](docs/evidence/successors.png) | ![Execute: moved and checked, with undo](docs/evidence/execute.png) |
| **Successors:** evidence only, every reason with its points. | **Execute:** written, read back, undoable; what apps can't do says how to do it by hand. |
| ![The gate refuses Done](docs/evidence/gate-blocked.png) | ![Live check 30 of 30](docs/evidence/live-check.png) |
| **Gate:** the workflow validator refuses "Done" while anything still breaks. | **Live check:** the scan against everything the demo planted: 30 of 30. |
| ![Verdict READY](docs/evidence/verdict-ready.png) | ![Team continuity: three of three people would leave something behind](docs/evidence/team-continuity.png) |
| **READY:** every item moved and checked, kept with a reason, or not needed; now the ticket can close. | **Continuity:** what would break if any one person on a project left tomorrow (11 Dec). |
| ![Audit log with Verify chain](docs/evidence/audit-chain.png) | ![Add the gate for me](docs/evidence/add-gate.png) |
| **Audit:** every scan, decision and write, hash-chained; *Verify chain* checks nothing was edited. | **Judge guide:** one click adds the gate to the demo project's workflow (11 Dec). |

More: [ticket panel](docs/evidence/ticket-panel.png) · [coverage](docs/evidence/coverage.png) ·
[dry run](docs/evidence/dry-run.png) · [automation](docs/evidence/automation.png) · [runbook](docs/evidence/runbook.png) ·
[validator](docs/evidence/gate-validator.png) · [gate opens: Done](docs/evidence/gate-done.png) · [benchmark](docs/evidence/benchmark.png) · [judge guide](docs/evidence/judge-guide.png) · [orphan sweep](docs/evidence/orphan-sweep.png) · [settings](docs/evidence/settings.png) · [new case](docs/evidence/new-case.png)

## Why

Atlassian's own tracker shows the gap (votes as of 21 Nov 2026; AX-1166 rechecked 10 Dec 2026):

- [AX-1166](https://jira.atlassian.com/browse/AX-1166) "JIRA API disabling users": 484 votes. [ACCESS-720](https://jira.atlassian.com/browse/ACCESS-720) "Deactivation policies for managed accounts": 214 votes.
- [JRACLOUD-47656](https://jira.atlassian.com/browse/JRACLOUD-47656) bulk change of filter and dashboard owners (45), [JRACLOUD-84514](https://jira.atlassian.com/browse/JRACLOUD-84514) find filters of former users (23), [JRACLOUD-84848](https://jira.atlassian.com/browse/JRACLOUD-84848) deactivated users can't be found in basic search (6).
- Automation keeps running as people who left: [JSDCLOUD-6238](https://jira.atlassian.com/browse/JSDCLOUD-6238), [AUTO-1136](https://jira.atlassian.com/browse/AUTO-1136).
- The page-owner API Loose Ends uses only arrived recently: [CONFCLOUD-76294](https://jira.atlassian.com/browse/CONFCLOUD-76294) (closed, 28 votes).

Admins work around it by hand: [update filter owners in bulk](https://support.atlassian.com/jira/kb/bulk-change-of-filter-owners-in-jira-cloud/), [transfer user data](https://support.atlassian.com/jira/kb/transfer-user-data-to-another-user-including-assigned-issue/), [automation actor vs owner](https://support.atlassian.com/automation/kb/automation-rule-actor-vs-automation-rule-owner). None of these covers Confluence locks, dark pages, automation and a readiness check in one place.

## What it does

| Step | What happens |
|---|---|
| **Scan** | 24 surfaces read as the admin, one page per call (no time-outs on big sites), with a coverage row per surface: complete, partial, denied, skipped or not on this site. Never "nothing found" when something couldn't be read. |
| **Impact** | One finding per object and break mode, a 0–100 severity where every point is a reason, and a headline: "If Maya Patel were deactivated today, 36 things would break, lock or go dark" (the demo, live). |
| **Successors** | Ranked from evidence only (co-authored, commented, shares, owns the board on the filter, same team, role member, recent work), with eligibility checks (can they be assigned, can they see the space) and load spreading. Bulk decisions by project or space. |
| **Approve → dry run → execute** | Prechecks only, then precheck again, write and read back per item. Drifted items are skipped, never overwritten. Undo while the person is still active. |
| **Handover** | Confluence runbook (what moved, kept, who to ask, what only they knew, what couldn't be checked), CSV of the plan and the audit, walkthrough tasks for knowledge only they hold. |
| **Automation** | The admin's automation export is read in the browser; rules that run as, assign to, notify or name the person get exact fix steps. A re-export verifies the fixes. |
| **Gate** | A workflow validator refuses "Deactivate"/"Done" on the offboarding ticket until the case is READY (or an admin overrides with a reason); a workflow condition can hide the transition instead. |
| **Incoming handovers** | An *Incoming handovers* page shows each person what is planned for them; they accept, or decline with a reason that goes back to the admin. Optionally Execute waits for acceptance. |
| **Team view** | *Continuity*: for a project's people, what would break if any one of them left tomorrow (in-memory checks, nothing stored per person). *Role change*: a case limited to the projects and spaces someone moves away from, keeping their account. |
| **Agents** | The Rovo actions are also an MCP server; `external/skill.md` tells an agent to check before deactivating anyone. |
| **Tickets** | An offboarding ticket naming the person can open the case by itself (auto-start, off by default). Old cases are purged after the retention period. |
| **Orphan sweep** | Weekly: what deactivated accounts still own, site-wide, with a one-click rescue case. |
| **Rovo** | A read-only agent: "What breaks if Maya leaves on Friday?", "Is HR-12 ready?". Checked live in Rovo chat ([VERIFY-LOG](docs/VERIFY-LOG.md)). |
| **MCP** | The same three tools from Claude Code or any MCP client at `https://mcp.atlassian.com/forge/<app id>`, after an admin turns on *Expose tools to MCP-compatible apps*. Checked live from Claude Code ([VERIFY-LOG](docs/VERIFY-LOG.md)). |

## Results (holdout, synthetic orgs)

15 frozen orgs, 30 leavers, 2,143 planted objects (2,448 object + break-mode items). Full tables, intervals and limits: [docs/BENCHMARK.md](docs/BENCHMARK.md).

| Strategy | Blocking objects found | All objects found | Successor in top 3 |
|---|---|---|---|
| "assignee = leaver" (what most handovers do) | 0 / 544 | 401 / 2,143 | n/a |
| Jira-only offboarding tool (filters, dashboards, leads, issues; manager takes everything) | 116 / 544 | 883 / 2,143 | 209 / 836 |
| Native admin screens (shared filters and dashboards) | 57 / 544 | 369 / 2,143 | n/a |
| **Loose Ends, REST only** | **544 / 544** | **2,101 / 2,143** | **1,355 / 1,481** |
| **Loose Ends, REST + Teamwork Graph** | **544 / 544** | **2,143 / 2,143** | **1,452 / 1,481** |

Decoys flagged as blocking: 0 / 1,275. Verdict safety (READY never returned while something blocking is unresolved or unchecked): 600 / 600 scenarios, 259 of them READY.

These orgs are generated by us, so detection recall mostly shows the engine implements its rules. The baseline gap, decoy handling, successor ranking under noise and verdict safety are the informative numbers.

**Live:** on a brand-new site with Jira + Confluence (production build) the demo shows "28 things would break, lock or go dark" and the live check finds 30 / 30 expected demo rows. On a live test run: 28 writes moved and read back (filters, dashboard, project and component leads, work items, page owners, page restrictions, a space admin); undo restored every one it was asked to; a 331-object leaver scans in 30 s. Timings: see [docs/BENCHMARK.md](docs/BENCHMARK.md#live-timings).

## Architecture

![Loose Ends architecture: admin, successor, Rovo and MCP callers; UI Kit pages, read-only agent tools and the deactivation gate on Forge; caseService with collectors, a pure engine, the executor and scheduled jobs; Forge SQL storage; Jira, Confluence and Teamwork Graph APIs](docs/architecture.drawio.svg)

Editable in draw.io (the diagram is embedded in the SVG). Module-by-module notes: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## How it works

**Break modes** (one per finding): `BREAKS` stops working · `LOCKS` nobody else can edit · `DARK` nobody else can see · `MISROUTES` new work meant for them goes to someone else · `ORPHANS` keeps working with no owner · `KNOWLEDGE` only they know it · `STALE` still names them. Catalogue and status: [docs/SURFACES.md](docs/SURFACES.md). Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

**Severity** (0–100, every term is a reason): base by surface + reach (shares, boards and dashboards using it, new items in 90 days) + criticality (runbook, priority, due before the last day, in progress) + exclusivity (sole editor/admin with no group +15, co-authored −20). Tiers: ≥70 critical, 45–69 high, 25–44 medium.

**Successor points:**

| Evidence | Points |
|---|---|
| Co-authored this page | 4 |
| Commented on this work item | 3 each, max 9 |
| Owns a board/dashboard/subscription built on this filter | 5 |
| Shared with them directly | 2 |
| Same Atlassian team as the leaver (graph) | 2 |
| Role member in the project, or edits in the space | 2 |
| Recent items in the same project / component | 1 each, max 3 |
| Manager on the case / admin's default successor | 1 |
| Already receives > 10 items in this case | −0.5 each, max −5 (ranking only) |

Confidence: high ≥ 8, medium ≥ 4, low < 4. Low → "needs walkthrough": a 15-minute walkthrough task for the leaver.

**Verdict** (first match wins): CANNOT DETERMINE if a core surface couldn't be fully scanned (and nobody attested it) or automation wasn't checked; NOT READY if anything that breaks, locks, goes dark or misroutes (medium or above) isn't moved and verified, kept with a reason, or marked not needed; NOT READY if the manual checklist (board admins, tokens and integrations, on-call) isn't ticked; otherwise READY.

## Teamwork Graph

The graph supplies people context: who co-authored the leaver's pages and who shares a team with them. Three persisted Cypher queries, registered once per app id:

```cypher
-- owned-pages (param userId: ARI)
MATCH (u:AtlassianUser {ari: $userId})-[:atlassian_user_owns_confluence_page]->(p:ConfluencePage) RETURN p

-- owned-pages-coauthors (param userId: ARI)
MATCH (u:AtlassianUser {ari: $userId})-[:atlassian_user_owns_confluence_page]->(p:ConfluencePage)
      <-[:atlassian_user_contributed_to_confluence_page]-(c:AtlassianUser) RETURN p, c

-- teammates (param userId: ARI)
MATCH (u:AtlassianUser {ari: $userId})-[:atlassian_user_is_in_atlassian_team]->(t:AtlassianTeam)
      <-[:atlassian_user_is_in_atlassian_team]-(m:AtlassianUser) RETURN t, m
```

Graph rows are candidates and evidence; ownership is always confirmed with REST (the graph lagged an owner change by 30+ minutes on our site). Facts from the graph carry a "graph" chip. Without the graph (scopes not approved), every screen says so and suggestions use Jira and Confluence history only.

## Trust and safety

- Every screen and action requires the global *Administer Jira* permission (except *Incoming handovers*, which shows people only their own items, and the ticket panel, which shows non-admins only the verdict); reads and writes run as that admin, so Atlassian's own permissions apply.
- Every write goes plan → approve → dry run → execute → read-back; idempotent (sha256 per item), drift-safe, page body unchanged on owner change (hash checked), widening access is always labelled.
- Confidential by default: no runbook, ticket comment or walkthrough task until an admin presses Announce; reassignments send no email.
- Hash-chained audit log of every scan, decision, approval, write, undo, attestation, upload and setting; **Verify chain** in the Audit tab.
- The deactivation gate decides from the app's own storage, so editing the ticket's issue property doesn't open it (checked live: a hand-written READY was refused, see [VERIFY-LOG](docs/VERIFY-LOG.md)).
- Zero egress, no LLM. Privacy details: [docs/PRIVACY.md](docs/PRIVACY.md). Threats and controls: [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md).

## Out of scope

Deactivating or deleting accounts (that's Atlassian Admin or your IdP) · leave cover · editing automation rules (Forge can't; we tell you exactly what to change) · Bitbucket, Opsgenie/JSM Ops, Slack, Google Drive (checklist items) · licence clean-up · AI-written summaries.

## Known limits

- Automation is read only from an export you upload.
- Board administrators, tokens, webhooks, Bitbucket and on-call schedules are checklist items (no API).
- Pages only the leaver can view are invisible to anyone else; the coverage panel says so.
- The Teamwork Graph needs an org admin to approve scopes and can lag.
- Space admins are added by hand from a link (Confluence's API refused it); the app verifies.
- Goals and projects in Atlassian Home are not collected. Group email subscriptions and per-person notification and security scheme entries are read from Jira's API but have not been seen on a live site.
- Assets finds objects whose *User* attribute names the person; schemas that point to a separate "People" object type instead are not followed. Whiteboards and databases are reported only (no owner API).
- The continuity check gives each person one call (about 18 s); people with a lot of objects show *partial* (a lower bound).
- Once an account is deactivated, Jira won't let it own things, so Undo stops working.
- Successor suggestions are evidence, not judgement: a human approves every one.

## Development

```
npm ci
npm test               # unit, property, invariant and fake-site tests
npm run typecheck
npm run lint
npm run bench          # dev split
npm run bench:holdout  # frozen holdout + release gate
npm run bench:report   # rewrite docs/BENCHMARK.md and bench/results/latest.json
```

CI (`.github/workflows/ci.yml`) runs the same checks with a read-only token and actions pinned to commit SHAs.

Logs: [DECISIONS](docs/DECISIONS.md) · [FAILURES](docs/FAILURES.md) · [VERIFY-LOG](docs/VERIFY-LOG.md) · [MANUAL-TESTS](docs/MANUAL-TESTS.md).

## Docs in this repo

- [JUDGES.md](docs/JUDGES.md): the 3-minute path, with troubleshooting
- [submission/VIDEOS.md](docs/submission/VIDEOS.md): the videos, scripts and how to rebuild them
- [ARCHITECTURE.md](docs/ARCHITECTURE.md): modules, code layout, data flow
- [SURFACES.md](docs/SURFACES.md): every surface, its break mode and how it is read
- [BENCHMARK.md](docs/BENCHMARK.md) and [FAILURES.md](docs/FAILURES.md)
- [VERIFY-LOG.md](docs/VERIFY-LOG.md): every live check, with date, site and result (failures included)
- [DECISIONS.md](docs/DECISIONS.md): every design decision and why
- [COMPETITORS.md](docs/COMPETITORS.md): other entries and Marketplace apps, and what differs
- [THREAT-MODEL.md](docs/THREAT-MODEL.md), [PRIVACY.md](docs/PRIVACY.md) and [SECURITY.md](SECURITY.md)
- [MANUAL-TESTS.md](docs/MANUAL-TESTS.md): the live test checklist
- Build records (historical, not current state): [HUMAN-TODO.md](docs/HUMAN-TODO.md), [SUBMISSION.md](docs/SUBMISSION.md)
- [submission/DEVPOST.md](docs/submission/DEVPOST.md) and [submission/MARKETPLACE.md](docs/submission/MARKETPLACE.md): submission and listing drafts; [submission/FINAL-CHECKLIST.md](docs/submission/FINAL-CHECKLIST.md): the last steps before submitting

## What's next

1. Marketplace listing, as a separate app id so the shared install link keeps working
2. Write handovers into the Teamwork Graph, so other agents can answer "who owns this now?"
3. Read automation rules directly once Atlassian offers an API (today: from an export)
4. Board administrators and on-call schedules as collectors when their APIs allow (today: checklist items)
5. A benchmark built from real, anonymised org exports, not only our synthetic orgs

## License

MIT

[install-link]: https://developer.atlassian.com/console/install/2ac8dcb6-c560-47d1-96e2-1e9af0454058?signature=AYABeHaCt8Za%2FRWQAf8OnJ1pZ3AAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBymoM85Jz4Bu2M%2Fs%2BQBIBJgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDIZGQcR4rNpMaG8pWgIBEIA72qRhMAO44LC1k47%2B3JWLhPM7BrHTErdYkmfCDKLRJBver1KzQyyLUthg79Q53X3SvBARWHgrwbQVFFUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGR2yszIYnOqibVivrPj319AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMffPk8Z8rqE2wWdpBAgEQgDvjKqtZhB7Nuw939RwQQMYI41cIyPMaS2NOhKMM%2FsRZpGQa29JjHPak95TMVMcP1mBCvgMTTclSMVoyzgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZK2QiAUKMwlZ3lJTJztnAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxf%2FZ9W15YA8jkg2AMCARCAOwNdnYlYWAtRM5rE%2BaGdJ8FfwSVZQQxzjQH6PCcO%2BwZblZceX8zyGbVX%2BRY4oYX5hTHpvo5DieUE%2BnDiAgAAAAAMAAAQAAAAAAAAAAAAAAAAANfH6%2B2TRZgf0qwkaZ7zWOX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL0iX0vTJvVfaPxPbJ0LBuhDhqxFY9st9TJUtFa0RS4W%2FKAdj%2BxGCYHeMt2dboXrm4bCR%2Bbr4ocTywy0aOYFWlI9Es%3D&product=jira&product=confluence
