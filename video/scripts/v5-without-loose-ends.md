# V5 · Without Loose Ends: what deactivation actually breaks (target 3:00) · DRAFT, needs the human's yes

Audience: anyone who asks "is this a real problem?". Job: show, live, what breaks when a person is deactivated and
nothing checks first. **Real results only**: lines marked ⟲ are rewritten after filming to match what actually
happened, including anything that did *not* break.

**Needs the human first:**
1. A yes to deactivate one test user on northwind-ops (reversible: Atlassian Administration → Directory → Users →
   Reactivate). Proposed: **Sam Rivera** (invited test account, owns nothing real).
2. Loose Ends not used on camera (it stays installed; we never open it until the last scene).
3. No email address in frame: the admin user list shows emails, so that screen is cropped or blurred.

Set-up as Maya (admin), all demo objects, before filming:
- Filter "Sam's open payments" owned by Sam, behind a board column and a dashboard gadget; Sam subscribed to it daily.
- Component "Payments API" in LEOPS with Sam as component lead and default assignee.
- Automation rule "Auto-triage payment incidents" with **Sam as the actor**.
- Page "Payments on-call notes" restricted to Sam only (edit), in LEDEMO.

Columns as in V1.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v5-01 | Sam is leaving. IT does what IT always does: deactivate the account. Nothing else was checked. | rec:admin-deactivate (email blurred) | Deactivate, and nothing else | — | 9 |
| v5-02 | ⟲ The next day, the team's board still loads, but the column built on Sam's filter shows … | rec:board-after | ⟲ | board | 10 |
| v5-03 | ⟲ The dashboard gadget that used Sam's filter says … | rec:dashboard-after | ⟲ | gadget | 8 |
| v5-04 | ⟲ A new work item in Payments API is assigned to … , because Sam is still the component's default assignee. | rec:create-issue-after | ⟲ | assignee | 10 |
| v5-05 | ⟲ The automation rule that runs as Sam: its audit log shows … | rec:automation-audit-after | ⟲ | audit log | 10 |
| v5-06 | ⟲ The on-call page restricted to Sam: Maya, a site admin, opens it and sees … | rec:page-after | ⟲ | message | 9 |
| v5-07 | ⟲ And to fix any of it, Jira now refuses to make a deactivated account the owner of anything, so undo is gone too. | rec:filter-owner-after | Can't undo | — | 9 |
| v5-08 | Four objects, four different screens, found only when someone hit them. Loose Ends finds them before the account goes. | card:statement | Found before, not after | — | 8 |
| v5-09 | Reactivated, and the same check with Loose Ends: ⟲ N things would break, lock or go dark, each with a reason. | rec:case-headline | ⟲ | headline | 10 |
| v5-10 | Recorded live on our demo site on ⟲ date. Results as filmed. | card:end | — | — | 5 |

After filming: log every result (including "did not break") in `docs/VERIFY-LOG.md`, rewrite the ⟲ lines, then build
and render alone.
