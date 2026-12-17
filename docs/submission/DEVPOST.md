# Loose Ends: Devpost submission (paste-ready)

Field by field, in the order Devpost's form asks. Deadline: **22 Dec 2026, 12:00 PT**. Every number below is backed by
[VERIFY-LOG.md](../VERIFY-LOG.md) (live) or [BENCHMARK.md](../BENCHMARK.md) (offline). The `{{…}}` tokens are filled
by `npx tsx scripts/fill-links.ts v1=… v2=… v3=… devpost=…` after the upload. Images and links into the repo work once the repository is public.

| Requirement | Where |
|---|---|
| Forge app integrating an Atlassian product | Jira + Confluence + Rovo + Teamwork Graph, [Technology explanation](#technology-explanation) |
| Category and bonus prize | [Additional info](#additional-info) |
| Public YouTube video under 5 minutes | V1, 4:06 (`video/out/v1.mp4`) → `https://youtu.be/IN_x4nMTcKE` |
| Installation link plus all setup steps | [Installation link](#installation-link) and [Testing instructions](#testing-instructions) |
| Text description of features | [About the project](#about-the-project) |
| Bonus write-up | [Bonus prizes](#bonus-prizes) |

---

## Project name

Loose Ends

## Elevator pitch (≤ 200 characters)

Before someone leaves, find what breaks in Jira and Confluence, move it to the right people, and keep the offboarding ticket open until nothing is left.

## Thumbnail

`docs/images/video-thumbnail-3x2.jpg` (1500×1000; Devpost crops thumbnails to 3:2).

## Video demo link

`https://youtu.be/IN_x4nMTcKE` (V1, 4:06, public)

## Built with

forge, typescript, react, forge-ui-kit, forge-sql, forge-kvs, teamwork-graph, rovo, mcp, jira, confluence, node.js, vitest, draw.io

## "Try it out" links

- https://vivramkrishna.github.io/looseends/ (install button and all videos)
- https://github.com/vivramkrishna/looseends
- https://github.com/vivramkrishna/looseends/blob/main/docs/JUDGES.md
- https://youtu.be/IN_x4nMTcKE
- https://youtu.be/VxPEugdfaj0 (judge walkthrough, 3:19)
- https://youtu.be/oInfJUa896k (complete feature guide, 6:23)
- https://youtu.be/vqsQG5DssNY (how it is built, 3:18)

## Image gallery (upload in this order; captions in brackets)

1. `docs/evidence/ticket-panel.png` [The offboarding ticket already knows: 36 things flagged, 9 block deactivation.]
2. `docs/evidence/impact-rows.png` [Every row says what breaks and why: here, a page locked to the person leaving.]
3. `docs/evidence/coverage.png` [Coverage per surface: "nothing found" never means "didn't look".]
4. `docs/evidence/successors.png` [Successors from evidence: roles, recent work, shared filters, Teamwork Graph teammates.]
5. `docs/evidence/execute.png` [Execute writes each change and reads it back: 48 moved and checked.]
6. `docs/evidence/gate-blocked.png` [The workflow gate refuses Done while anything still breaks.]
7. `docs/evidence/verdict-ready.png` [READY: every item moved, kept with a reason or not needed.]
8. `docs/evidence/team-continuity.png` [Team continuity: what breaks if any one person on a project left tomorrow.]
9. `docs/images/architecture.png` [Everything runs on Forge: no external servers, no AI deciding anything.]

## "Created by" contribution (project page sidebar)

Built it solo, with Claude Code as pair programmer: the research on Atlassian's own tracker, the deterministic engine,
the Forge app, the benchmark with its frozen holdout, the Rovo agent and MCP tools, and the videos. Maya Patel, the demo's
leaver, has left the company in every test run and never once actually gone.

---

## About the project

*(Devpost's main story field. Markdown. Images load from the public repo.)*

![Loose Ends: someone leaves. What breaks?](https://raw.githubusercontent.com/vivramkrishna/looseends/main/docs/images/video-thumbnail.jpg)

**Before someone leaves, Loose Ends finds what will break, lock or go dark in Jira and Confluence, moves it to the right
people with your approval, checks every change, and keeps the offboarding ticket open until nothing is left.**

🎬 [Demo video (4:06)](https://youtu.be/IN_x4nMTcKE) · ▶️ [Judge walkthrough (3:19)](https://youtu.be/VxPEugdfaj0) · 📖 [Every feature (6:23)](https://youtu.be/oInfJUa896k) · 🏗️ [How it's built (3:18)](https://youtu.be/vqsQG5DssNY) · 🧪 [Live test, without Loose Ends (1:54)](https://youtu.be/CyngFkKvd24) · 🌐 [Website](https://vivramkrishna.github.io/looseends/) · 🧭 [Judge guide](https://github.com/vivramkrishna/looseends/blob/main/docs/JUDGES.md) · 💻 [Source code (MIT)](https://github.com/vivramkrishna/looseends)

### Inspiration

Deactivating an account removes access. It doesn't move what that person was holding. The filter behind the team's
board stops working, pages only they could edit lock, a space they alone administered has no admin, and automation keeps
running as them. Atlassian's own tracker shows the demand: AX-1166 "JIRA API disabling users" (484 votes), ACCESS-720
(214), and several filter and dashboard ownership tickets. Admins work through it by hand, one knowledge-base article at
a time, usually after something has already broken.

### What it does

- **Scan:** 24 surfaces across Jira and Confluence, read as the admin in resumable steps, with a coverage row per
  surface: complete, partial, denied or skipped. Never "nothing found" when something couldn't be read.
- **Impact:** one row per object and break mode (breaks, locks, goes dark, misroutes, orphans, knowledge, stale), a
  0–100 severity where every point is a reason, and a headline: "If Maya Patel were deactivated today, 36 things would
  break, lock or go dark."
- **Successors:** suggested only from evidence (project roles, recent work, shared filters, co-authored pages, Teamwork
  Graph teammates), with eligibility checks and bulk decisions by project or space.
- **Move:** approve → dry run → execute. Each change is read back before it counts as "moved and checked". Undo works
  while the person is still active.
- **Automation:** your rule export is read in the browser; rules that run as, assign to or notify the person get exact
  fix steps, and a re-export proves the fix.
- **Handover:** a Confluence runbook (what moved to whom, what was kept, who to ask now).
- **Gate:** a workflow validator refuses Done on the offboarding ticket until the case is READY. It decides from the
  app's own storage, so editing the ticket doesn't open it. One click adds it to the demo workflow.
- **Before and after:** *Continuity* shows what would break if any one person on a project left tomorrow; the weekly
  *Orphan sweep* finds what deactivated accounts still own.
- **Agents:** a read-only Rovo agent and the same three tools over MCP.

![Architecture](https://raw.githubusercontent.com/vivramkrishna/looseends/main/docs/images/architecture.png)

### How we built it

Forge UI Kit modules (`jira:adminPage`, `jira:globalPage`, `jira:issuePanel`, `jira:workflowValidator`, `rovo:agent`,
`rovo:mcp`, scheduled triggers), Forge SQL and KVS, Jira and Confluence REST, and three persisted Teamwork Graph Cypher
queries. Every decision comes from a pure TypeScript engine with no I/O: 177 unit, property, invariant and fake-site
tests. A benchmark of synthetic orgs with a frozen holdout (15 orgs, 2,143 planted objects, never tuned on) gates every
release, and CI runs it on every push.

### Challenges we ran into

- **Forge time limits on big sites:** scans run in 12-second resumable steps that always make progress.
- **The graph lags:** the Teamwork Graph showed a page owner change 30+ minutes late, so REST confirms ownership and the
  graph supplies candidates and evidence.
- **A gate people can't edit their way past:** the verdict is shown in an issue property that ticket editors can write,
  so the validator reads the app's own storage. A hand-written READY was refused live.
- **Honest agents:** live testing caught the agent overclaiming ("nothing could not be checked"). Fixed test-first; it
  now lists what it skipped.

### Accomplishments that we're proud of

- Holdout: 544 of 544 blocking objects found, 0 of 1,275 decoys flagged, the right successor in the top 3 for 1,452 of
  1,481 items. "Assignee = leaver", what most handovers do, finds 0 of 544.
- READY was never returned while something blocking was open or unchecked: 600 of 600 scenarios.
- Live on a real site: the demo's live check finds 30 of 30 planted problems; 48 changes moved and read back; the gate
  blocked Done, then let it through once the case was READY.

### What we learned

Offboarding is a coverage problem. The dangerous answer is "nothing found" when the app simply couldn't look, so every
screen, verdict and agent answer in Loose Ends says what wasn't checked.

### What's next

Marketplace listing; writing handovers into the Teamwork Graph; automation read directly once an API exists; board
admins and on-call schedules as collectors; a benchmark from real, anonymised org exports.

### Limits (stated plainly)

Automation is read from an export, never edited. Board administrators, API tokens and on-call schedules are a checklist
(no API). Apps can't add a Confluence space admin, so that row tells you what to do by hand and then verifies it. Once an
account is deactivated, Jira won't let it own things, so Undo stops working.

---

## Additional info

**Category:** Apps for Business Teams

**Bonus prize (single choice on Devpost):** recommended **Best apps with Teamwork Graph integration** (the graph
improves successor ranking on our synthetic holdout and was checked live on 21 Nov). Alternatives: Best Agents, Best app with Atlassian MCP. The human chooses.

### Installation link

https://developer.atlassian.com/console/install/2ac8dcb6-c560-47d1-96e2-1e9af0454058?signature=AYABeHaCt8Za%2FRWQAf8OnJ1pZ3AAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBymoM85Jz4Bu2M%2Fs%2BQBIBJgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDIZGQcR4rNpMaG8pWgIBEIA72qRhMAO44LC1k47%2B3JWLhPM7BrHTErdYkmfCDKLRJBver1KzQyyLUthg79Q53X3SvBARWHgrwbQVFFUAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGR2yszIYnOqibVivrPj319AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMffPk8Z8rqE2wWdpBAgEQgDvjKqtZhB7Nuw939RwQQMYI41cIyPMaS2NOhKMM%2FsRZpGQa29JjHPak95TMVMcP1mBCvgMTTclSMVoyzgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZK2QiAUKMwlZ3lJTJztnAAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAxf%2FZ9W15YA8jkg2AMCARCAOwNdnYlYWAtRM5rE%2BaGdJ8FfwSVZQQxzjQH6PCcO%2BwZblZceX8zyGbVX%2BRY4oYX5hTHpvo5DieUE%2BnDiAgAAAAAMAAAQAAAAAAAAAAAAAAAAANfH6%2B2TRZgf0qwkaZ7zWOX%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADL0iX0vTJvVfaPxPbJ0LBuhDhqxFY9st9TJUtFa0RS4W%2FKAdj%2BxGCYHeMt2dboXrm4bCR%2Bbr4ocTywy0aOYFWlI9Es%3D&product=jira&product=confluence

Supports Jira and Confluence. Free developer sites work (Rovo chat is not available there; that step is optional).

### Testing instructions

You need a Jira site where you are an admin, with Confluence. About three minutes.

1. **Install.** Open the link, choose your site, approve the scopes (the Teamwork Graph scopes need an org admin; on a
   demo site that is you). Then Jira → ⚙ Settings → Apps → **Loose Ends**. The **Cases** tab opens with the card
   **Try Loose Ends in 3 minutes**.
2. **Load the demo data** (about a minute). It creates project `LEOPS` and space `LEDEMO` owned by you, so you play the
   person leaving.
3. **Open the demo case.** Read the headline (what breaks, locks or goes dark if you were deactivated today) and the
   reasons per row.
4. **Try to close the demo ticket.** Press **Add the gate for me** (it changes only the demo project's own workflow),
   then **Open LEOPS-9** and move it to Done. Loose Ends blocks it.
5. **Run the live check:** every planted problem found (N of N).
6. Optional: Successors → Build plan → Approve → Dry run → Execute (rows turn "moved and checked" after a read-back);
   Rovo chat → the Loose Ends agent → "Is <your name> ready to be deactivated?"; Continuity and Orphan sweep tabs.

Full guide with troubleshooting: https://github.com/vivramkrishna/looseends/blob/main/docs/JUDGES.md

### Technology explanation

Loose Ends is built entirely on **Atlassian Forge** and integrates with **Jira, Confluence, Rovo and the Teamwork Graph**:

- **Jira:** admin page (console), global page (Incoming handovers for successors), issue panel on the offboarding
  ticket, workflow validator (the deactivation gate), REST for filters, boards, dashboards, projects, roles, work items
  and workflows.
- **Confluence:** REST for page owners, restrictions, space permissions and tasks; publishes the handover runbook.
- **Teamwork Graph:** three persisted Cypher queries (owned pages, co-authors, teammates) feed successor evidence.
- **Rovo:** a read-only `rovo:agent` with three actions, also exposed over `rovo:mcp`.
- **Forge platform:** Forge SQL (cases, plan, hash-chained audit), KVS (settings), scheduled triggers (weekly orphan
  sweep, daily retention) and an issue-created trigger (auto-start from an offboarding ticket). No external hosts and no LLM: nothing leaves Atlassian.

Source and manifest: https://github.com/vivramkrishna/looseends (MIT).

### Other Additional-info answers

- **Project start date:** 20 November 2026 (first commit). **New or existing:** New.
- **App ID:** `2ac8dcb6-c560-47d1-96e2-1e9af0454058`
- **Left for the human:** submitter type, country, organization, survey ratings and the eligibility checkboxes.

**Why this category:**

Offboarding belongs to IT and People Ops, not engineering. The people who run Loose Ends are Jira and Confluence admins
and HR partners closing an offboarding ticket; the people it protects are the business teams whose boards, dashboards,
runbooks and approvals quietly depended on one person. It gives them the context to act before the account goes, and a
ticket that can't close early.

**Experience building with Forge:**

What worked well:
- Every piece runs on Atlassian: SQL, KVS, scheduled triggers, workflow validators and Rovo modules, so "no data leaves
  Atlassian" was a design choice, not extra work.
- One set of actions serves the Rovo agent and MCP clients alike.
- The workflow validator module made a real gate possible on the offboarding ticket.

What we struggled with:
- Function time limits on large sites: we split scans into resumable steps driven by the UI.
- The Teamwork Graph can lag REST by tens of minutes, so it can't be the source of truth for ownership.
- Some admin actions have no app API (Confluence space admins, automation rules), so those stay guided manual steps.

What we would improve:
- An app API for automation rules and for space administrators.
- Easier external MCP testing on development sites.

**AI tools used:**

- Claude Code: design, the TypeScript engine, Forge modules, tests, documentation, the video pipeline and live checks.
- Kokoro TTS: narration for the videos. ChatGPT: the background illustration of the thumbnail.
- Inside the product: none. Loose Ends uses no LLM; Rovo is used only as a channel for its read-only agent.

---

## Bonus prizes

### Best apps with Teamwork Graph integration

Successors come from real collaboration edges: pages the leaver owns and who co-authored them, and who shares an
Atlassian team with them (three persisted Cypher queries, listed in the README). The graph never decides ownership on its
own (it lagged a real owner change by 30+ minutes), so REST confirms. Graph facts carry a "graph" chip, and without the
graph everything still works and says so. Measured on the frozen holdout of our own synthetic benchmark (generated by
us, never tuned on): the right successor in the top 3 rises from
1,355 of 1,481 (REST only) to 1,452 of 1,481 (REST + graph), and all objects found from 2,101 to 2,143 of 2,143.
Live (21 Nov 2026, a developer site): the three persisted queries ran from the app and returned the leaver's owned
pages, shown with a graph chip on 13 pages. The site had no Atlassian teams, so the teammate query returned none.

### Best Agents (Rovo)

A read-only Rovo agent ("Loose Ends") with three actions: get-departure-impact, get-case-status, suggest-successor.
Checked live in Rovo chat on 9 Dec 2026: asked "Is Maya Patel ready to be deactivated? What would break?", it called
*Get departure impact* and answered with the headline, what couldn't be checked, and the next step. Changes happen only
in the app after an admin approves.

### Best app with Atlassian MCP

The same tools through `rovo:mcp`, plus `external/skill.md` telling a coding agent to check before deactivating anyone.
Checked live on 9 Dec 2026 from Claude Code on the development install: it listed the three tools and
`get-departure-impact` returned the same 36 items the console shows, marked read-only.
