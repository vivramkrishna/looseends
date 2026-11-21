# For judges: the 5-minute path

**You need:** a Jira site where you are a Jira admin, with Confluence (Jira Service Management and Rovo are optional). Everything the demo creates is owned by you, so on a demo site **you are the person who is leaving**.

> Installation link: added before submission (the app is installed from a private distribution link, not the Marketplace).

1. **Install.** Open the link → pick your site → approve the scopes. The Teamwork Graph scopes need an org admin; on a demo site that is you. If Confluence asks separately, approve there too.
2. **Open.** Jira → ⚙ **Settings** → **Apps** → **Loose Ends** (left menu). On the **Cases** tab click **Load demo data** (about a minute). It creates a project `LEOPS` and a space `LEDEMO` (`LEOPS2`/`LEDEMO2` if an earlier demo is still in the trash) with filters, a board, a dashboard, components, work items, a runbook, a locked page, a hidden page and a checklist with children, all owned by you. The demo case opens.
3. **Scan.** Click **Start scan** (about a minute). You get the headline: *"If you were deactivated today, N things would break, lock or go dark"*, a severity chart, and a coverage table that says exactly what was and wasn't checked. Look for **On-call rota**: *locked to you only. Nobody else can change it after deactivation.*
4. **Fix it.** **Successors** → pick who takes over (one person for everything: use the bar at the top, scoped to `LEOPS` or `LEDEMO` if you like).
   - **Only you on the site?** Click **Use a simulated successor**: you see the whole plan and the dry run; Execute changes nothing for those rows. To move things for real, invite a colleague first (any email you control, e.g. `you+leo@…`; an invited user can own things right away).
   - **Build plan** → **Approve plan** → **Run dry run** (reads only) → **Execute**. Rows turn *moved and checked* only after a fresh read shows the change. The space admin row asks you to add them by hand (link on the row), then **Retry failed** checks it.
   - **Undo all** puts everything back while you are still active.
5. **Automation.** **Verdict** step → *Automation rules* → **Use the sample export (demo)** → 4 rules found (two run as you, one assigns to you, one notifies you), each with exact fix steps. **Use the sample re-export after fixing** → "4 reference(s) fixed (verified by re-export)". With your own export: Jira settings → System → Automation → ••• → Export flows, then pick the file (it is read in your browser and never stored).
6. **Handover.** **Handover** step → space key `LEDEMO` → **Publish runbook**: a Confluence page with what moved, what was kept, who to ask now, what only you knew and what could not be checked.
7. **Verdict and gate (optional).** The verdict is READY only when nothing that breaks, locks, goes dark or misroutes is left, every core surface was checked, automation was checked and the checklist is ticked. To try the gate: add the validator *Loose Ends - offboarding is ready* to the Done transition of LEOPS (project settings → Workflows → Edit → Done → Validate details), then move the demo ticket "Offboard: <you>" to Done: it is refused with the reason until the case is READY.
8. **More.** **Orphan sweep** tab → **Run sweep now**: what deactivated accounts still own, with **Start rescue case**. **Rovo** (if enabled): ask the *Loose Ends* agent "What breaks if I leave on Friday?". **Benchmark** tab: the offline results and **Run live check** (expected vs found on the demo data).
9. **Clean up.** **Remove demo data** (pages and the project go to the trash; the space is deleted).

**Troubleshooting**

- *Graph unavailable* on the Impact step: the graph scopes were not approved. Everything still works; suggestions use Jira and Confluence history only.
- Confluence surfaces show *not on this site*: Confluence isn't installed; the Jira part works on its own.
- *Only Jira administrators can use Loose Ends*: you need the global Administer Jira permission.
- The verdict says *cannot determine*: the coverage table and the verdict reasons say which check is missing.

What it never does: deactivate or delete accounts, edit automation rules, send anything outside Atlassian, or use AI to write anything.
