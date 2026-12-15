# V5 · Without Loose Ends: what suspending someone actually did (target 2:10)

Audience: anyone who asks "is this a real problem?". Job: show, live, what happens when a person's access is suspended
and nothing checks first. **Real results only**, filmed on northwind-ops on 15 Dec 2026, including what did *not*
break. Every result is logged in `docs/VERIFY-LOG.md` (V5 section).

Test account: **Sam Rivera** (invited, owns nothing real), suspended and then restored. Set-up as Maya (site admin):
filter "Sam's open payments work" owned by Sam behind the "Payments team board"; component "Payments API" with Sam as
lead and default assignee; automation flow "Auto-triage new payment work" with Sam as the actor. No email address in
frame: the recording kit blurs email-shaped text.

Not filmed, and why: the Confluence page only Sam can edit (Confluence won't let an admin set a restriction that leaves
the admin out); the dashboard gadget and filter subscription from the draft were not set up.

Columns as in V1.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v5-01 | Sam Rivera is a test account on our demo site. Sam is the actor on this automation rule: new payment work that Leo reports goes straight to Priya. | rec:v5-before-rule | Before: the rule runs as Sam | actor | 10 |
| v5-02 | Sam also leads the Payments API component, so new Payments API work lands with Sam. | rec:v5-before-ticket | Before: new work goes to Sam | assignee | 7 |
| v5-03 | Sam is leaving. The admin does what admins do: suspend access. One click, no confirmation, and nothing says that anything depends on Sam. | rec:v5-suspend | Suspend access: one click | suspended | 10 |
| v5-04 | A new Payments API ticket. It doesn't reach Sam, or whoever took over from Sam. Jira quietly falls back to the project's default assignee, Leo. No message. | rec:v5-ticket-after | Misrouted, silently | assignee | 11 |
| v5-05 | Leo reports a payment incident. The rule should hand it to Priya. It stays with Leo. | rec:v5-rule-ticket-after | The rule didn't run | assignee | 7 |
| v5-06 | The rule's audit log says why: some errors. The actor, Sam, no longer has permission to see the event. It now fails on every new ticket, and only someone who opens this log will know. | rec:v5-audit-after | Fails on every new ticket | error | 12 |
| v5-07 | Not everything broke. The team board still loads, because Sam's filter still runs. But it now belongs to an inactive account, so only an admin can take it over. | rec:v5-board-after | Still works, no owner | — | 10 |
| v5-08 | Two silent failures, found only by digging after the fact. | card:statement | Found after, by digging | — | 5 |
| v5-09 | So we restored Sam's access, and asked Loose Ends first. | rec:v5-restore | Restore, then check | restore | 5 |
| v5-10 | Four things would break, lock or go dark: the filter and the board on it, the component that routes new work, and an open ticket only Sam has worked on. | rec:v5-case (scan → findings) | 4 found before the click | findings | 13 |
| v5-11 | And it won't call Sam ready. Apps can't read automation rules, so until someone uploads the automation export, the verdict is Cannot determine. That export is where the failing rule lives. | rec:v5-case (verdict chip) | Automation: export needed | verdict | 12 |
| v5-12 | Recorded live on our demo site on 15 December 2026. Results as filmed, including what didn't break. | card:end | — | — | 6 |

Retakes: `npx tsx record/run.ts v5-before-rule v5-before-ticket` (Sam active), `v5-suspend`, then the `*-after`
scenes, then `v5-restore` and `v5-case`. A retake of `v5-suspend` needs Sam restored first (Restore access).
