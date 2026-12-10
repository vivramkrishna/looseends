# Loose Ends: Devpost submission draft

Every claim below is backed by [VERIFY-LOG.md](../VERIFY-LOG.md) (live) or [BENCHMARK.md](../BENCHMARK.md) (offline).
`{{TBD}}` marks links that exist only after the production deploy, the public repo and the video upload.

**Tagline:** Find every loose end before someone leaves.

**Category:** Apps for Business Teams.

## Inspiration

Deactivating an account removes access. It doesn't move what that person was holding. Filters and the boards built on
them stop working, pages only they could edit lock, spaces they alone administered have no admin, and automation keeps
running as them. Atlassian's own tracker shows the demand: AX-1166 "JIRA API disabling users" (484 votes),
ACCESS-720 (214), and several filter and dashboard ownership tickets. Admins work through it by hand, one knowledge-base
article at a time.

## What it does

Before an account is deactivated, Loose Ends shows everything that will **break, lock or go dark** across Jira and
Confluence, suggests who should take over each item, moves ownership in one approved batch, and gives the offboarding
ticket a **READY / NOT READY / CANNOT DETERMINE** verdict that a workflow validator enforces.

- **Scan:** 20+ ownership surfaces, read as the admin, with a coverage row per surface. Never "nothing found" when
  something couldn't be read.
- **Impact:** one finding per object and break mode, a 0–100 severity where every point has a reason, and a headline:
  "If Maya Patel were deactivated today, 36 things would break, lock or go dark."
- **Successors:** ranked from collaboration evidence (co-authored pages, comments, shared filters, teams from the
  Teamwork Graph), with eligibility checks.
- **Move:** approve, dry run, execute, read back. Idempotent and drift-safe, with undo while the person is still active.
- **Gate:** the "Deactivate" transition is refused until the case is READY, or an admin overrides with a reason.
- **Agents:** a read-only Rovo agent and the same three tools over MCP, so Claude Code can ask "is Maya ready to be
  deactivated?".
- **Judge guide:** a first-run card in the app takes a new user from demo data to a blocked transition in about three
  minutes, ticking itself off as each step happens.

## How we built it

Forge (UI Kit, `jira:adminPage`, `jira:issuePanel`, `jira:globalPage`, `jira:workflowValidator`, `rovo:agent`,
`rovo:mcp`, scheduled triggers), Forge SQL and KVS, Jira and Confluence REST, and three persisted Teamwork Graph Cypher
queries. All decisions come from a pure, deterministic TypeScript engine with no I/O, tested with unit, property,
invariant and fake-site tests (157 tests). A synthetic-org benchmark with a frozen holdout (15 orgs, 2,143 planted
objects, never tuned on) gates every release.

## Challenges we ran into

- **Big sites vs Forge time limits:** scans run in resumable steps, and each step always makes progress.
- **The graph lags:** the Teamwork Graph showed a page owner change 30+ minutes late, so REST always confirms ownership
  and the graph only supplies candidates and evidence.
- **Honest agents:** testing the Rovo agent live exposed two overclaims ("nothing could not be checked"). Both were
  fixed test-first. The agent now lists checks it skipped or didn't reach.
- **A gate people can't edit their way past:** the verdict lives in an issue property that ticket editors can also
  write, so the validator takes the verdict from the app's own storage instead.

## Accomplishments that we're proud of

- Holdout benchmark: 544 / 544 blocking objects found, 0 / 1,275 decoys flagged as blocking, successor in the top 3 for
  1,452 / 1,481 items (REST + Teamwork Graph). The best baseline ("assignee = leaver") found 0 blocking objects.
- Verdict safety: READY was never returned while something blocking was open or unchecked (600 / 600 holdout scenarios).
- Live: the demo's live check finds 30 / 30 planted problems; the gate blocks the "Deactivate" transition and names
  the person; the Rovo agent and Claude Code over MCP answer from the same engine.

## What we learned

Offboarding is mostly a **coverage** problem: the dangerous answer is "nothing found" when the app simply couldn't look.
Every screen, verdict and agent answer in Loose Ends carries what wasn't checked.

## What's next

Atlassian Home goals and projects, Bitbucket and on-call schedules (checklist items today), and Marketplace listing.

## Explanation field: technology and trust boundary

`jira:adminPage` console → scan in resumable steps of 20+ surfaces through Jira and Confluence REST, as the admin →
Teamwork Graph persisted queries for owned pages, co-authors and teammates (REST confirms ownership; labelled fallback)
→ pure deterministic engine (break modes, severity with reasons, evidence-point successors, verdict) → Forge SQL (cases,
plan, hash-chained audit) → approved, dry-run, idempotent writes verified by read-back, with undo → Confluence handover
runbook → `jira:workflowValidator` gate deciding from app storage, plus `jira:issuePanel` on the offboarding ticket →
weekly orphan sweep → read-only Rovo agent and MCP tools (admins only). Zero egress: no external hosts, no LLM.
Threats and controls: [THREAT-MODEL.md](../THREAT-MODEL.md).

## Teamwork Graph bonus draft

Successors come from real collaboration edges: pages the leaver owns and who co-authored them, and who shares an
Atlassian team with them. The three persisted Cypher queries are in the README. The graph never decides ownership on its
own (it lagged a real owner change by 30+ minutes), so REST confirms. Graph facts carry a "graph" chip, and without the
graph everything still works and says so. Benchmark: successor in top 3 rises from 1,355 / 1,481 (REST only) to
1,452 / 1,481 (REST + graph).

## Rovo / agents bonus draft

A read-only Rovo agent ("Loose Ends") with three actions: get-departure-impact, get-case-status, suggest-successor.
Checked live in Rovo chat on a Forge demo site on 9 Dec 2026: asked "Is Maya Patel ready to be deactivated? What would
break?", it invoked *Get departure impact* and answered with the headline, a table, what couldn't be checked, and the
next step. The actions only read; changes happen in the app after an admin approves.

## MCP bonus draft

The same tools are exposed through `rovo:mcp`. Checked live on 9 Dec 2026: with *Expose tools to MCP-compatible apps*
enabled on the site, Claude Code (`claude mcp add --transport http looseends https://mcp.atlassian.com/forge/<app id>`,
then OAuth) listed all three tools and `get-departure-impact` returned the same 36 items the console shows, marked
read-only.

## Links

- Repository (public): {{TBD}}
- Installation link (production, Jira + Confluence): https://developer.atlassian.com/console/install/2ac8dcb6-c560-47d1-96e2-1e9af0454058?signature=AYABeHaCt8Za%2FRWQAf8OnJ1pZ3AAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBymoM85Jz4Bu2M%2Fs%2BQBIBJgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDIZGQcR4rNpMaG8pWgIBEIA72qRhMAO44LC1k47%2B3JWLhPM7BrHTErdYkmfCDKLRJBver1KzQyyLUthg79Q53X3SvBARWHgrwbQVFFUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGR2yszIYnOqibVivrPj319AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMffPk8Z8rqE2wWdpBAgEQgDvjKqtZhB7Nuw939RwQQMYI41cIyPMaS2NOhKMM%2FsRZpGQa29JjHPak95TMVMcP1mBCvgMTTclSMVoyzgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZK2QiAUKMwlZ3lJTJztnAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxf%2FZ9W15YA8jkg2AMCARCAOwNdnYlYWAtRM5rE%2BaGdJ8FfwSVZQQxzjQH6PCcO%2BwZblZceX8zyGbVX%2BRY4oYX5hTHpvo5DieUE%2BnDiAgAAAAAMAAAQAAAAAAAAAAAAAAAAANfH6%2B2TRZgf0qwkaZ7zWOX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL0iX0vTJvVfaPxPbJ0LBuhDhqxFY9st9TJUtFa0RS4W%2FKAdj%2BxGCYHeMt2dboXrm4bCR%2Bbr4ocTywy0aOYFWlI9Es%3D&product=jira&product=confluence
- Video (YouTube, public): {{TBD}}
