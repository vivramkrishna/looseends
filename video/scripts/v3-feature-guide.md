# V3 · Loose Ends: complete feature guide (target 8:00, one YouTube chapter per section)

Audience: admins evaluating Loose Ends, and judges who want depth. Job: every feature, what it is, why it matters,
shown live on the production install (northwind-ops, 10–11 Dec 2026), with its limits. Chapter titles become YouTube
chapters.

Columns as in V1. **Numbers rule:** say only numbers the take shows or VERIFY-LOG records.

## Chapter 1 · What Loose Ends does

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-01 | This is the complete guide to Loose Ends. Each chapter covers one feature; the chapters are in the description. | card:title | Chapters below | — | 6 |
| v3-02 | Deactivating someone removes their access. It doesn't move what they held: the filter behind a team's board, the only admin of a space, a page locked to them, automation that runs as them. | card:statement | What deactivation leaves behind | — | 12 |
| v3-03 | Loose Ends finds all of it before the account goes, moves it to the right people with your approval, checks every change, and keeps the offboarding ticket open until nothing is left. | still:architecture | Find · move · check · gate | — | 11 |

## Chapter 2 · Start a case

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-04 | Everything starts in Jira settings, under Apps. The card at the top walks a new admin through a three-minute demo on objects they own. | rec:console-card | Settings → Apps → Loose Ends | card | 9 |
| v3-05 | For a real person, start a case here: who is leaving, their last day, and optionally their manager as a fallback successor. A case can also open by itself from an offboarding ticket that names the person. | rec:new-case-form | New case · or auto-start from a ticket | form | 12 |

## Chapter 3 · The scan and its coverage

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-06 | The scan reads twenty-four surfaces across Jira and Confluence as you, one page of results per call, so big sites don't time out. | rec:guide-open-case | 24 surfaces · resumable steps | — | 9 |
| v3-07 | Every surface reports what it could read: complete, partial, denied or skipped. If something couldn't be read, Loose Ends says so. It never reports "nothing found" for a surface it didn't see. | rec:guide-open-case (coverage) | Coverage per surface | coverage | 12 |

## Chapter 4 · Impact

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-08 | The headline says what happens if the person were deactivated today. Here: thirty-six things would break, lock or go dark. | rec:guide-open-case (headline) | 36 things | headline | 8 |
| v3-09 | Each row has a break mode and a reason. The on-call rota is locked to her alone. The demo space has no other admin. Her filter feeds the board the team uses every day. | rec:guide-open-case (rows) | Every row says why | oncall | 12 |
| v3-10 | Severity runs from zero to a hundred, and every point is a reason: reach, criticality, and whether anyone else can still edit it. | rec:guide-open-case (rows) | 0–100 · every point a reason | — | 9 |

## Chapter 5 · Successors

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-11 | Next, who takes over. Suggestions come only from evidence: project roles, recent work in the project or component, shared filters, co-authored pages and teammates from the Teamwork Graph. Each reason shows its points. | rec:successors | Evidence, not guesses | reasons | 14 |
| v3-12 | Where nobody else worked with her, the row says so instead of guessing. Decisions can be made one row at a time or in bulk, by project or space. | rec:successors (bulk) | Bulk by project or space | bulk | 10 |

## Chapter 6 · Plan, dry run, execute, undo

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-13 | Build the plan and approve it. Here, forty-eight changes. The dry run reads everything first and changes nothing. | rec:plan-dryrun | 48 changes · dry run | dryresult | 10 |
| v3-14 | Execute writes each change, then reads it back. A row turns "moved and checked" only when Jira or Confluence confirms it. Undo is there while the person is still active. | rec:execute | Write · read back · undo | done | 12 |
| v3-15 | Apps can't add a Confluence space admin, so that row says exactly what to do by hand. After you do it, Retry failed confirms it. | rec:ready (retry) | Manual step · then confirmed | retried | 10 |

## Chapter 7 · Automation, checklist and verdict

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-16 | Apps can't read automation rules, so you export them and Loose Ends reads the file in your browser. Here, four rules name Maya, each with exact fix steps. A re-export after fixing proves it. | rec:verdict (automation) | Automation · fix steps · re-export | rules | 14 |
| v3-17 | Things with no API, like API tokens and on-call schedules, are a checklist: done, or not applicable with a note. | rec:verdict (checklist) | Checklist for what has no API | checklist | 9 |
| v3-18 | The verdict is READY only when nothing that breaks is left, every core surface was checked, automation was checked and the checklist is done. | rec:ready (verdict) | READY | verdict | 10 |

## Chapter 8 · Handover runbook

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-19 | Cases are confidential until you press Announce. Then Loose Ends publishes a handover runbook to Confluence: what moved to whom, what was kept, and who to ask now. | rec:handover | Announce · runbook in Confluence | — | 12 |

## Chapter 9 · The deactivation gate

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-20 | One click adds the gate to the demo project's workflow. It only ever changes a workflow no other project uses. | rec:add-gate | Add the gate for me | on | 9 |
| v3-21 | While anything still breaks, the offboarding ticket can't move to Done. | rec:guide-gate | Blocked | error | 8 |
| v3-22 | Editing the ticket's verdict by hand doesn't help: the gate reads the app's own record. | term:tamper | A forged READY is refused | — | 9 |
| v3-23 | Once the case is READY, the same transition goes through. | rec:gate-ready | READY → Done | — | 7 |

## Chapter 10 · Where else it shows up

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-24 | On the ticket itself, a panel shows the verdict to everyone, and counts and actions to admins. | rec:ticket-panel | Ticket panel | panel | 8 |
| v3-25 | Ask from Rovo chat or from Claude Code over MCP: the same engine answers, read-only. | term:mcp | Rovo · MCP | — | 8 |

## Chapter 11 · Orphan sweep

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-26 | People who already left can still own things. The orphan sweep runs every week, or now, and lists filters, dashboards and leads that deactivated accounts still hold, with a rescue case for each. This site comes back clean. | rec:orphan-sweep | Weekly orphan sweep | result | 12 |

## Chapter 12 · Team continuity

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-27 | Before anyone resigns: pick a project, and Loose Ends checks what would break if any one of its people left tomorrow. Here, all three people on LEOPS would leave something behind. Nothing is stored per person and nothing changes. | rec:continuity | What if they left tomorrow? | result | 14 |

## Chapter 13 · Settings, audit and proof

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-28 | Settings name the offboarding project, turn on auto-start, test the Teamwork Graph and set how long cases are kept. | rec:settings-tab | Settings | — | 9 |
| v3-29 | Every scan, decision, write and undo goes into a hash-chained audit log. Verify chain checks that nothing was edited. | rec:audit-tab | Hash-chained audit | chain | 9 |
| v3-30 | The Benchmark tab shows the offline results: on fifteen frozen synthetic orgs, five hundred forty-four of five hundred forty-four blocking objects found, and READY never returned while something blocking was open. | rec:benchmark-tab | 544 of 544 · 600 of 600 | table | 13 |
| v3-31 | And on your own site, the live check compares the scan with every problem the demo planted: thirty of thirty. | rec:guide-live-check | 30 of 30 | result | 8 |

## Chapter 14 · How it is built

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-32 | Everything runs on Forge: UI Kit pages, a pure TypeScript engine, Forge SQL with a hash-chained audit, and Jira, Confluence and Teamwork Graph APIs called as the signed-in admin. No external servers, no AI writing anything. | still:architecture | Runs on Atlassian | — | 14 |
| v3-33 | Limits, plainly: automation comes from an export, board admins and on-call stay a checklist, and space admins need one manual step. | card:limits | What it doesn't do | — | 9 |
| v3-34 | That's Loose Ends. The install link and the three-minute guide are in the description. | card:end | — | — | 6 |
