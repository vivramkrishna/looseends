# Feature inventory and live test plan

One row per feature: the problem without Loose Ends, what changes with it, how to test it live, the demo data it needs, and its live status (with the VERIFY-LOG run that proves it). Demo site: **northwind-ops.atlassian.net** (free developer site, from 9 Dec 2026). "Demo" means the data from **Cases → Load demo data** (project LEOPS, space LEDEMO, ticket LEOPS-9, all owned by the admin, who is the demo leaver).

Status key: **live** = seen working on a real site (date, VERIFY-LOG section) · **tests** = unit/fake-site tests only · **open** = not checked yet.

## 1. Find

| # | Feature | Before | After | Live test (steps) | Data | Status |
|---|---|---|---|---|---|---|
| 1 | **Scan surfaces** (24 rows: J1–J16, C1–C9, X1, X3) | An admin checks Shared filters, Shared dashboards, each project, each space, by hand; Confluence locks are invisible. | One scan, stepped in 12 s calls, with a coverage row per surface (complete / partial / denied / skipped / not on this site). | Open the demo case → **Start scan** → every coverage row says *complete*; counts match the demo (filters 4/4, boards 2/2, leads 1/1 and 2/2, work items 8/8, page restrictions 2 and 1). | Demo | live 9 Dec (northwind-ops), 21 Nov (temp-now, judge1) |
| 2 | **Impact and severity** | No answer to "what breaks if we deactivate them today?" | Headline ("If X were deactivated today, N things would break, lock or go dark"), break-mode chips, 0–100 severity where every point has a reason. | After the scan: headline, chips (LOCKS, DARK, MISROUTES, ORPHANS, KNOWLEDGE); **On-call rota** first (C2 LOCKS); click a chip to filter. | Demo | live 9 Dec |
| 3 | **Teamwork Graph** (co-authors, teammates) | Successor = "the manager", by habit. | Graph rows add evidence (co-authored, same team) with a "graph" chip; REST confirms ownership. | Settings → **Test the graph**; scan → graph chips on pages. Co-author evidence needs a second user to edit a demo page. | Demo + a co-edit by +maya | live (chips) 9 Dec; co-author evidence open on northwind |

## 2. Fix

| # | Feature | Before | After | Live test (steps) | Data | Status |
|---|---|---|---|---|---|---|
| 4 | **Successors** | Picked from memory, one object at a time. | Ranked suggestions with reasons and confidence; bulk "give LEOPS/LEDEMO to X"; eligibility checks. | **Successors** → bar at the top: choose +maya for LEDEMO, +priya for LEOPS; override one row with the picker. | Demo + invited users | live 21 Nov (temp-now) |
| 5 | **Approve → dry run → execute → undo** | Bulk owner changes by hand, no proof, no way back. | Approved plan, read-only dry run, writes read back one by one ("moved and checked"), drift skipped, undo while the person is active. | **Build plan → Approve plan → Run dry run → Execute** → rows VERIFIED; space-admin row asks for a manual add, then **Retry failed**. Change one filter owner by hand first → that row SKIPPED "changed by someone else". **Undo all** → owners back. | Demo + invited users | live 21 Nov (28 writes, temp-now); not yet on northwind |
| 6 | **Simulated successor** (judge with one user) | A single-user site can't show the plan. | Plan and dry run with a placeholder; Execute changes nothing for those rows. | Successors → **Use a simulated successor** → plan, dry run, Execute = SKIPPED "dry run only". | Demo | live 21 Nov (clean) |
| 7 | **Handover runbook + CSV** | Knowledge lives in the leaver's head. | Confluence page: what moved, kept, who to ask, what only they knew, what wasn't checked; CSV of plan and audit. | **Handover** → space `LEDEMO` → **Publish runbook** → page with label `looseends-handover`; publish again → same page updated; **Show case.csv and audit.csv**. | Demo (after Execute for a full page) | live 21 Nov |
| 8 | **Walkthrough tasks** | Unique knowledge is lost. | A 15-minute walkthrough task per low-confidence item. | Rows marked "needs walkthrough" → Execute creates the task (after **Announce**). | Demo | live 21 Nov |

## 3. Close safely

| # | Feature | Before | After | Live test (steps) | Data | Status |
|---|---|---|---|---|---|---|
| 9 | **Automation export check** | Rules keep running as the person who left; Jira shows it only when they fail. | The admin's export is read in the browser: rules that run as, assign to, notify or name the person, with exact steps; a re-export verifies. | **Verdict** → Automation rules → **Use the sample export (demo)** → 4 rules; **Use the sample re-export after fixing** → "4 reference(s) fixed". Real export: Jira settings → System → Automation → ••• → Export flows. | Sample file (bundled) | live 21 Nov (sample); a real export file never captured |
| 10 | **Verdict** | "Did we get everything?" is a guess. | READY / NOT READY / CANNOT DETERMINE with reasons; checklist for things with no API. | Before fixing: CANNOT DETERMINE (automation not checked). After execute + automation + checklist: READY. | Demo | live 21 Nov |
| 11 | **Gate: validator** | The ticket closes; the damage shows next week. | "Done" is refused with the reason until READY (or an admin override with a reason). | Workflow editor → Done → Validate details → *Loose Ends - offboarding is ready*; move LEOPS-9 to Done → toast "Transition failed … not ready …". | Demo + validator on the LEOPS workflow | live 9 Dec (northwind, UI toast), 21 Nov (REST 400/204); READY → Done allowed 11 Dec; **Add the gate for me** adds it, 11 Dec |
| 12 | **Gate: condition** | Same. | Hides the transition until READY. | Workflow editor → Done → Restrict transition → *Loose Ends - offboarding is ready* → Done disappears from the status menu. | Demo + condition | expression checked 21 Nov; workflow use **open** |
| 13 | **Issue panel** | The ticket says nothing about readiness. | Verdict, counts and buttons on the offboarding ticket. | LEOPS-9 → apps button → Loose Ends. | Demo | **live 9 Dec** (northwind) |
| 14 | **Auto-start** | Someone has to remember to open the case. | A new offboarding ticket naming the person opens the case. | Settings: project LEOPS, field `customfield_10046`, toggle on → create a LEOPS work item with Person leaving = +leo → `forge logs` "auto-start …: created"; case appears. | Field + invited user | live 21 Nov (stand-in field); real field **open** |
| 15 | **Confidential until Announce** | Colleagues learn about a departure from a reassignment email. | No runbook, comment or task until **Announce**; reassignments send no email. | Before Announce: no comment, no tasks; after: they appear. | Demo | live 21 Nov |

## 4. Around the case

| # | Feature | Before | After | Live test (steps) | Data | Status |
|---|---|---|---|---|---|---|
| 16 | **Incoming handovers** | Successors find out by surprise. | A page where each successor sees what's planned for them, accepts or declines with a reason; optionally Execute waits. | Announce a case with +maya as successor → sign in as +maya → Jira → Apps → **Incoming handovers** → Decline one → admin sees "declined". | Announced case + +maya signed in | page renders (21 Nov, admin, empty); accept/decline **open** (needs the human to sign in as +maya) |
| 17 | **Continuity map** | Bus factor is a feeling. | For a project's people: what would break if any one left tomorrow. | **Continuity** → LEOPS → **Check the team**. | Demo + invited users with objects | live 21 Nov (partial for the admin); live 13 Dec (LEOPS: 3 of 3 people checked) |
| 18 | **Role change** | Moving teams = forgotten access and ownership. | A case limited to the projects/spaces they move away from; account kept. | New case → "They are moving teams…" → pick LEOPS → scan shows only LEOPS items. | Demo | tests only: **open** |
| 19 | **Orphan sweep** | Objects of people who already left stay broken for months. | Weekly sweep of filters, dashboards, project and component leads owned by deactivated accounts; rescue case per person. | **Orphan sweep** → **Run sweep now** → counts; with a deactivated owner: **Start rescue case**. | A deactivated user owning something | live 21 Nov and 13 Dec (0 found; no deactivated owners on either site); deactivated path tests only |
| 20 | **Retention purge** | Case data piles up. | Daily purge after N days (audit chain kept). | Settings → purge after 1 day → next day the old case is gone, audit verifies. | Old case | tests only |
| 21 | **Audit chain** | No record of who moved what. | Hash-chained log; **Verify chain**. | Audit → Verify chain → "intact". | Any | live 21 Nov; 13 Dec "Chain intact (108 entries)" |

## 5. Agents and proof

| # | Feature | Before | After | Live test (steps) | Data | Status |
|---|---|---|---|---|---|---|
| 22 | **Rovo agent** | — | "What breaks if Maya leaves on Friday?", "Is LEOPS-9 ready?" in Rovo chat. | Rovo chat → agent *Loose Ends* → the two questions. Needs a site with Rovo chat (Forge demo site). | Demo | live 9 Dec (Rovo chat on a second site: called *Get departure impact*, answered with the headline and what wasn't checked) |
| 23 | **MCP server** | — | The three read-only actions as MCP tools for any agent; `external/skill.md`. | admin → Connected apps → app → Tools → Enable tools → Claude Code connects to the Atlassian MCP → call get-departure-impact. | Demo | live 9 Dec (Claude Code over MCP, development install: three tools listed, the same 36 items as the console) |
| 24 | **Benchmark tab + live check** | — | Offline holdout results; live check compares the demo's expected objects with what the scan found. | **Benchmark** → table; Cases → **Live check** → "Found N of N". | Demo | live 21 Nov (30/30) |

## First run on a site that already has people, filters, pages and automation

What an admin sees, in order (checked on the fresh northwind-ops site 9 Dec; behaviour with existing data from the code and the 331-object load check on temp-now):

1. **Install** asks for Jira (and Confluence) scopes; the Teamwork Graph scopes need an org admin.
2. **Open** Jira settings → Apps → Loose Ends: the getting-started card and "No cases yet". Nothing runs on install: no scan, no writes, no email. The weekly orphan sweep and the daily purge are scheduled but change nothing.
3. **Without demo data**, the useful first actions are **Orphan sweep → Run sweep now** (what already-deactivated accounts still own: instant value on an old site) and **New case** for a real leaver.
4. **A real leaver's scan** reads everything they own, lead or are assigned across all projects and spaces, including Atlassian's sample content (on our fresh site: the signup space "Software Development" and the admin's personal space). Large leavers take longer (331 objects in 30 s); nothing is written.
5. **Automation** is never read from the site (apps can't): the verdict stays CANNOT DETERMINE until the admin uploads an export or attests.
6. **Existing workflows are untouched**: the gate works only after an admin adds the validator or condition to the offboarding workflow.
7. **Load demo data** on a real site creates one project and one space owned by the admin (no one else's objects are touched); **Remove demo data** removes only recorded ids.
