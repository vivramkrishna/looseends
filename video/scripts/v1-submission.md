# V1 · Loose Ends in under 4 minutes (target 3:40; Codegeist limit: under 5:00)

Audience: Codegeist judges who have never seen the app. Job: the problem in 20 seconds, then one leaver from scan to a
gate that opens only when nothing is left, then why it can be trusted. Public on YouTube.

Columns (same as Plainsight's kit): **id**, **narration** (voice), **screen** (`rec:` = screen recording, `card:` =
title card, `still:` = image), **caption** (burned in), **zoom** (what to zoom on), **sec**.

**Numbers rule:** say only numbers the take shows. Re-read from the 10 Dec production takes on northwind-ops
(VERIFY-LOG "Recording-site reset, sharing, V2 takes"): 36 flagged · 9 block, 484 votes, 48 changes, 30 of 30.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v1-01 | When someone leaves, IT deactivates their account. That removes their access. It doesn't move anything they owned. | card:title (Loose Ends · find every loose end before someone leaves) | — | — | 7 |
| v1-02 | Their filters, and the boards built on them, stop working. Pages only they could edit are locked. Spaces they alone ran have no admin. Automation keeps running as them. | still:problem-collage (filter error, locked page, space permissions) | What deactivation leaves behind | each tile | 12 |
| v1-03 | Atlassian's own tracker has asked for help with this for years: four hundred and eighty-four votes on one ticket alone. | rec:ax-1166 (jira.atlassian.com, vote count) | AX-1166 · 484 votes | vote count | 8 |
| v1-04 | Loose Ends is a Forge app for Jira and Confluence admins. It starts from the offboarding ticket. | rec:ticket-panel (LEOPS-9 "Offboard: Maya Patel", panel) | Jira work item panel | panel | 8 |
| v1-05 | The panel already knows: thirty-six things flagged, nine of them block deactivation. | rec:ticket-panel (zoom on the line) | 36 flagged · 9 block deactivation | the line | 7 |
| v1-06 | Open the case. One sentence says it all: if Maya Patel were deactivated today, thirty-six things would break, lock or go dark. | rec:case-impact (headline, donut) | Impact | headline | 10 |
| v1-07 | Every row says why. The on-call rota: Maya is the only one who can edit it. The demo space: she is its only admin. Her filter feeds the board the team uses every day. | rec:case-impact (rows, hover reasons) | Every row has a reason | three rows | 14 |
| v1-08 | And when something couldn't be read, it says so. Coverage is checked surface by surface; "nothing found" never means "didn't look". | rec:case-coverage (coverage table) | 20+ surfaces · coverage per surface | coverage table | 10 |
| v1-09 | Next, who takes over. Suggestions come only from evidence, and each reason shows its points: here, membership of the project's roles, recent work in the project and in the component. Where nobody else worked with her, it says so instead of guessing. | rec:successors (suggestions with reasons, graph chip) | Successors · evidence, not guesses | reasons, graph chip | 13 |
| v1-10 | Pick people, build the plan, approve it. A dry run reads everything first and changes nothing. | rec:plan-approve-dryrun | Approve → dry run | dry run result | 10 |
| v1-11 | Execute. Each change is written, then read back. A row turns "moved and checked" only when Jira or Confluence confirms it. Where apps aren't allowed, like adding a space admin, the row says exactly what to do by hand. Undo is there while she's still active. | rec:execute (rows turning green) | Execute · read back · undo | rows | 13 |
| v1-12 | Automation can't be edited by apps, so Loose Ends reads your export: here, four rules name Maya, each with exact fix steps. A re-export after fixing proves it. | rec:automation (sample export → 4 rules) | Automation · exact fix steps | rule list | 12 |
| v1-13 | The handover runbook goes to Confluence: what moved, who to ask now, and what couldn't be checked. | rec:runbook (Confluence page) | Handover runbook | page | 8 |
| v1-14 | Now the part that stops mistakes. Before the work is done, try to close the offboarding ticket. | rec:gate-blocked (move LEOPS-9 to Done) | The deactivation gate | transition | 7 |
| v1-15 | Refused: not ready to deactivate Maya Patel, with what is still open. | rec:gate-blocked (error message) | Blocked until READY | error message | 7 |
| v1-16 | And editing the ticket's hidden verdict field doesn't help. The gate checks the app's own record, so a fake "ready" is refused too. | term:tamper (VERIFY-LOG 9 Dec, real output) | Can't be edited past | message | 10 |
| v1-17 | Once everything is moved, kept with a reason, or checked by hand, the verdict is READY, and the ticket closes. | rec:gate-ready (verdict READY, Done allowed) | READY → allowed | verdict, status | 9 |
| v1-18 | You can ask, too. From Claude Code over MCP, or the Rovo agent: is Maya ready to be deactivated? Same engine, same thirty-six, read-only. | term:mcp (VERIFY-LOG 9 Dec, real output) | MCP · Rovo agent | answer headline | 13 |
| v1-19 | How it's built: one Forge app, a pure TypeScript engine with no I/O, Forge SQL with a hash-chained audit log. Nothing leaves Atlassian, and no AI decides anything. | still:architecture (docs/architecture.drawio.svg) | Zero egress · no LLM | diagram | 13 |
| v1-20 | We measured it on fifteen synthetic organisations held back from tuning. Loose Ends found all five hundred and forty-four blocking objects. Reassigning work items alone, what most handovers do, finds none of them. | rec:benchmark-tab (holdout table) | Holdout · 544 / 544 vs 0 / 544 | table rows | 14 |
| v1-21 | And READY was never given while something blocking was still open or unchecked. On your own site, the live check finds every planted problem: thirty of thirty. | rec:live-check (30 of 30) | Verdict safety · live check 30 / 30 | result | 11 |
| v1-22 | Limits, honestly: board admins, tokens and on-call schedules stay a checklist, automation is read from an export, and space admins need one manual step. | card:limits | What it doesn't do | — | 8 |
| v1-23 | Try it in three minutes: the guide in the app walks you from demo data to a blocked ticket. Loose Ends: find every loose end before someone leaves. | card:end (install link · JUDGES.md · repo) | — | — | 9 |

Target total ≈ 3:44.

## Recording notes

- Record on the **production** install after the production deploy (Plainsight did the same). Development and
  production installs can coexist on one site (VERIFY-LOG, 21 Nov), so northwind-ops keeps its development install;
  the production console shows as "Loose Ends" next to "Loose Ends DEV". Load the demo data in the production console.
- v1-11 needs real successors: Priya Shah, Leo Park and Sam Rivera are on northwind-ops (active since 9 Dec).
- Record v1-14/15 **before** v1-10–v1-13 (the gate must still be blocked), and v1-17 last.
- v1-16: show the PUT in browser devtools or a terminal `curl`, then restore the property (as in VERIFY-LOG
  "Gate tamper check").
- v1-18: Rovo chat needs a Rovo site (one-atlas-xqoh); installing there again needs the human's yes. Without it, use
  only the Claude Code clip and say "from Claude Code over MCP".
- Do not show: real email addresses, the `+` invite addresses, the developer console.
