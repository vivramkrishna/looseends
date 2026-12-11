# V2 · Judge walkthrough (target 3:30)

Audience: a judge with the app open in another tab. Job: follow `docs/JUDGES.md` step by step, with the same step
numbers and wording as the in-app card "Try Loose Ends in 3 minutes", so nothing has to be guessed. Calm pace, every
click visible, no cuts inside a step except honest time jumps while something loads (marked "≈ N s later").

Columns as in V1.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v2-01 | This is the judge's path through Loose Ends: five steps, about three minutes, the same steps as the card inside the app. | card:title (Judge walkthrough · 5 steps · ≈3 min) | Follow along: docs/JUDGES.md | — | 7 |
| v2-02 | First, install. Open the install link, pick your site, and approve the access Loose Ends asks for. On a demo site you are the org admin, so you can approve the Teamwork Graph scopes too. | rec:install-consent | Install | site picker, scopes | 13 |
| v2-03 | Then open Jira settings, Apps, and Loose Ends in the left menu. The Cases tab opens on the card: Try Loose Ends in 3 minutes. | rec:open-console-card | Settings → Apps → Loose Ends | the card | 10 |
| v2-04 | Each step shows done, the next one is highlighted, and each has one button. | rec:open-console-card (zoom on the steps) | done · next · to do | step list | 6 |
| v2-05 | Step one: load the demo data. It creates a small project and space owned by you, so on a demo site you play the person who is leaving. | rec:guide-load-demo (click) | Step 1 · Load the demo data | button | 11 |
| v2-06 | About half a minute later the case opens by itself: a project with filters, a board, a dashboard and work items, and a space with a runbook, a locked page and a hidden page. | rec:guide-load-demo (done, step 1 ticks) | ≈ 30 s later | done mark | 10 |
| v2-07 | Step two: open the demo case. The headline: if you were deactivated today, thirty-six things would break, lock or go dark. | rec:guide-open-case (headline) | Step 2 · Open the demo case | headline | 11 |
| v2-08 | Look for the on-call rota. You are the only one who can edit it, so nobody else can change it after deactivation. | rec:guide-open-case (On-call rota row) | Locked to you only | row | 9 |
| v2-09 | Each row has a reason, and the coverage table shows every surface that was checked. | rec:guide-open-case (reasons, coverage) | Why each row matters | coverage | 8 |
| v2-10 | Step three: try to close the demo ticket. The card names it: LEOPS-9. Move it to Done. | rec:guide-gate (Open LEOPS-9 → Done) | Step 3 · Try to close the demo ticket | transition | 9 |
| v2-11 | Loose Ends blocks it: not ready to deactivate, nine items still break, lock, go dark or misroute. | rec:guide-gate (error message) | Blocked | message | 9 |
| v2-12 | If the ticket moves instead, the gate isn't on the workflow yet. Press "Add the gate for me": it adds the validator to the demo project's own workflow, and nothing else. Then try again. | rec:add-gate (Add the gate for me → "The gate is on …") | If it moves: Add the gate for me | button | 13 |
| v2-13 | Back in Loose Ends, step three is done. The card noticed the blocked transition by itself. | rec:guide-gate (card ticks step 3) | Ticks itself | step 3 | 7 |
| v2-14 | Step four is optional, for sites with Rovo: pick the Loose Ends agent and paste the question from the card. It answers from the same engine and changes nothing. | rec:rovo-chat (if recorded) or card:rovo-optional | Step 4 · Optional: ask the agent | question | 12 |
| v2-15 | Free developer sites have no Rovo chat; skip it there. The same tools also work from Claude Code over MCP. | rec:mcp-claude-code (short) | Optional | — | 8 |
| v2-16 | Step five: run the live check. It compares the scan with every problem the demo planted. | rec:guide-live-check (click) | Step 5 · Run the live check | button | 8 |
| v2-17 | Thirty of thirty planted problems found, on your own site. | rec:guide-live-check (result) | 30 of 30 | result | 6 |
| v2-18 | With five more minutes: Successors to pick who takes over, a dry run, then Execute. Rows turn "moved and checked" only after a fresh read. Undo puts everything back. | rec:more-fix-it (successors → dry run → execute) | More to try · Fix it | rows | 14 |
| v2-19 | The verdict step checks automation from a sample export, and Handover publishes the runbook to Confluence. | rec:more-automation-handover | Automation · Handover | — | 9 |
| v2-20 | Once nothing is left, the verdict is READY and LEOPS-9 can move to Done. | rec:gate-ready (panel READY, status → Done) | READY → allowed | verdict | 7 |
| v2-21 | When you're done, Remove demo data, at the bottom of the Cases tab, cleans up. | rec:settings-remove-demo (hover only, no click) | Remove demo data | button | 6 |
| v2-22 | That's the whole path. If something doesn't match, the troubleshooting notes in JUDGES dot md cover the usual causes. | card:end (install link · JUDGES.md · repo) | — | — | 7 |

Target total ≈ 3:31.

## Recording notes

- Record on the production install right after the consent screen (v2-02), so the demo lands in a fresh `LEOPS` key
  and the card starts with nothing done.
- v2-12 is shown on a project where the validator is missing (or as a cut-in); on northwind-ops it is already on.
- v2-14: Rovo needs a Rovo site (one-atlas-xqoh, human's yes to install there again). Otherwise show the optional
  card text only.
- Record v2-18–v2-20 after v2-17: executing moves changes what the live check expects.
- v2-21 never clicks Remove demo data.
