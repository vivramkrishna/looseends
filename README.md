# Loose Ends

[![Loose Ends: someone leaves, what breaks? Watch the videos](docs/images/video-thumbnail.jpg)](docs/submission/VIDEOS.md)

**Find every loose end before someone leaves.**

> Deactivating someone removes their access. Nothing moves what they were holding.

Loose Ends is an Atlassian Forge app for IT and People-Ops admins. Before a person's account is deactivated, it shows everything that will **break, lock or go dark** across Jira and Confluence: filters and the boards built on them, dashboards, project and component leads, open work, user fields and approvals that name them, pages only they can edit or see, spaces only they administer, and automation rules that run as them. It suggests a successor for each item from real collaboration (Teamwork Graph, with a labelled REST fallback), moves ownership in one approved, dry-run, read-back-verified batch, publishes a handover runbook, and gives a deterministic **READY / NOT READY / CANNOT DETERMINE** verdict that can gate the offboarding ticket.

Built for Atlassian Codegeist 2026 (Apps for Business Teams).

## Try it

- **Install:** [Loose Ends for Jira + Confluence](https://developer.atlassian.com/console/install/2ac8dcb6-c560-47d1-96e2-1e9af0454058?signature=AYABeHaCt8Za%2FRWQAf8OnJ1pZ3AAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBymoM85Jz4Bu2M%2Fs%2BQBIBJgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDIZGQcR4rNpMaG8pWgIBEIA72qRhMAO44LC1k47%2B3JWLhPM7BrHTErdYkmfCDKLRJBver1KzQyyLUthg79Q53X3SvBARWHgrwbQVFFUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGR2yszIYnOqibVivrPj319AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMffPk8Z8rqE2wWdpBAgEQgDvjKqtZhB7Nuw939RwQQMYI41cIyPMaS2NOhKMM%2FsRZpGQa29JjHPak95TMVMcP1mBCvgMTTclSMVoyzgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZK2QiAUKMwlZ3lJTJztnAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxf%2FZ9W15YA8jkg2AMCARCAOwNdnYlYWAtRM5rE%2BaGdJ8FfwSVZQQxzjQH6PCcO%2BwZblZceX8zyGbVX%2BRY4oYX5hTHpvo5DieUE%2BnDiAgAAAAAMAAAQAAAAAAAAAAAAAAAAANfH6%2B2TRZgf0qwkaZ7zWOX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL0iX0vTJvVfaPxPbJ0LBuhDhqxFY9st9TJUtFa0RS4W%2FKAdj%2BxGCYHeMt2dboXrm4bCR%2Bbr4ocTywy0aOYFWlI9Es%3D&product=jira&product=confluence) (shared by link, not on the Marketplace). The app is free and
  stores nothing outside your site.
- **Three minutes:** Jira settings → Apps → Loose Ends. The card "Try Loose Ends in 3 minutes" walks you from demo data
  to a blocked offboarding ticket; the same steps are in [docs/JUDGES.md](docs/JUDGES.md).
- **Videos:** [docs/submission/VIDEOS.md](docs/submission/VIDEOS.md).

## Screenshots

All taken from the production install on the demo site, 10 Dec 2026 ([VERIFY-LOG](docs/VERIFY-LOG.md)).

| | |
|---|---|
| ![Impact headline: 36 things would break, lock or go dark](docs/evidence/impact-headline.png) | ![Every row with its reason](docs/evidence/impact-rows.png) |
| **Impact:** one sentence, then every finding with its break mode and severity. | **Reasons:** why each row matters, and where the fact came from (REST or Teamwork Graph). |
| ![Successor suggestions with reasons and points](docs/evidence/successors.png) | ![Execute: moved and checked, with undo](docs/evidence/execute.png) |
| **Successors:** evidence only, every reason with its points. | **Execute:** written, read back, undoable; what apps can't do says how to do it by hand. |
| ![The gate refuses Done](docs/evidence/gate-blocked.png) | ![Live check 30 of 30](docs/evidence/live-check.png) |
| **Gate:** the workflow validator refuses "Done" while anything still breaks. | **Live check:** the scan against everything the demo planted: 30 of 30. |

More: [ticket panel](docs/evidence/ticket-panel.png) · [coverage](docs/evidence/coverage.png) ·
[dry run](docs/evidence/dry-run.png) · [automation](docs/evidence/automation.png) · [runbook](docs/evidence/runbook.png) ·
[validator](docs/evidence/gate-validator.png) · [READY verdict](docs/evidence/verdict-ready.png) · [gate opens: Done](docs/evidence/gate-done.png) · [benchmark](docs/evidence/benchmark.png) · [judge guide](docs/evidence/judge-guide.png)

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
| **Scan** | 20+ surfaces read as the admin, one page per call (no time-outs on big sites), with a coverage row per surface: complete, partial, denied, skipped or not on this site. Never "nothing found" when something couldn't be read. |
| **Impact** | One finding per object and break mode, a 0–100 severity where every point is a reason, and a headline: "If Maya Patel were deactivated today, 36 things would break, lock or go dark" (the demo, live). |
| **Successors** | Ranked from evidence only (co-authored, commented, shares, owns the board on the filter, same team, role member, recent work), with eligibility checks (can they be assigned, can they see the space) and load spreading. Bulk decisions by project or space. |
| **Approve → dry run → execute** | Prechecks only, then precheck again, write and read back per item. Drifted items are skipped, never overwritten. Undo while the person is still active. |
| **Handover** | Confluence runbook (what moved, kept, who to ask, what only they knew, what couldn't be checked), CSV of the plan and the audit, walkthrough tasks for knowledge only they hold. |
| **Automation** | The admin's automation export is read in the browser; rules that run as, assign to, notify or name the person get exact fix steps. A re-export verifies the fixes. |
| **Gate** | A workflow validator refuses "Deactivate"/"Done" on the offboarding ticket until the case is READY (or an admin overrides with a reason); a workflow condition can hide the transition instead. |
| **Successors** | An *Incoming handovers* page shows each person what is planned for them; they accept, or decline with a reason that goes back to the admin. Optionally Execute waits for acceptance. |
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

**Break modes** (one per finding): `BREAKS` stops working · `LOCKS` nobody else can edit · `DARK` nobody else can see · `MISROUTES` new work keeps going to them · `ORPHANS` keeps working with no owner · `KNOWLEDGE` only they know it · `STALE` still names them. Catalogue and status: [docs/SURFACES.md](docs/SURFACES.md). Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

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

- Every screen and action requires the global *Administer Jira* permission (except *Incoming handovers*, which shows people only their own items); reads and writes run as that admin, so Atlassian's own permissions apply.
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
- Goals and projects in Atlassian Home (X2) are not collected. Group email subscriptions (J2) and per-person notification and security scheme entries (J16) are read from Jira's API but have not been seen on a live site.
- Assets (X3) finds objects whose *User* attribute names the person; schemas that point to a separate "People" object type instead are not followed. Whiteboards and databases (C9) are reported only (no owner API).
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

## License

MIT
