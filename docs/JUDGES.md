# For judges: try it in 3 minutes

**You need:** a Jira site where you are a Jira admin, with Confluence (Jira Service Management and Rovo are optional). Everything the demo creates is owned by you, so on a demo site **you are the person who is leaving**.

> Installation link: added before submission (the app is installed from a private distribution link, not the Marketplace).

**Install.** Open the link → pick your site → approve the scopes. The Teamwork Graph scopes need an org admin; on a demo site that is you. If Confluence asks separately, approve there too. Then open Jira → ⚙ **Settings** → **Apps** → **Loose Ends** (left menu). The **Cases** tab opens with the card **Try Loose Ends in 3 minutes**. Each step shows *done*, the next one is highlighted, and each has one button:

1. **Load the demo data.** About a minute. It creates a small project and space owned by you, so you play the person leaving. (Project `LEOPS`, space `LEDEMO`: filters, a board, a dashboard, components, work items, a runbook, a locked page, a hidden page and a checklist. `LEOPS2`/`LEDEMO2` if an earlier demo is still in the trash.)
2. **Open the demo case.** Read the headline: what breaks, locks or goes dark if you were deactivated today, and why each row matters. *"If <your name> were deactivated today, N things would break, lock or go dark."* Look for **On-call rota**: *locked to <you> only. Nobody else can change it after deactivation.*
3. **Try to close the demo ticket** (LEOPS-9 on a fresh site; the card names it). Move it to Done. Loose Ends blocks it while you still hold things that would break. If it moves, the gate is not on the workflow yet: project settings → Workflows → Done transition → Validate details → add "Loose Ends - offboarding is ready", then try again.
4. **Optional, if your site has Rovo: ask the Loose Ends agent.** Open Rovo chat, pick the agent and paste the question below. It answers from the same engine, read-only. The card shows the question: *"Is <your name> ready to be deactivated? What would break?"* Free developer sites have no Rovo chat; skip this step there.
5. **Run the live check.** Compares the scan with every problem the demo planted, so you can see nothing was missed (*N of N planted problems found*).

## More to try (5 more minutes)

1. **Fix it.** **Successors** → pick who takes over (one person for everything: use the bar at the top, scoped to `LEOPS` or `LEDEMO` if you like).
   - **Only you on the site?** Click **Use a simulated successor**: you see the whole plan and the dry run; Execute changes nothing for those rows. To move things for real, invite a colleague first (any email you control, e.g. `you+leo@…`; an invited user can own things right away).
   - **Build plan** → **Approve plan** → **Run dry run** (reads only) → **Execute**. Rows turn *moved and checked* only after a fresh read shows the change. The space admin row asks you to add them by hand (link on the row), then **Retry failed** checks it.
   - **Undo all** puts everything back while you are still active.
2. **Automation.** **Verdict** step → *Automation rules* → **Use the sample export (demo)** → 4 rules found (two run as you, one assigns to you, one notifies you), each with exact fix steps. **Use the sample re-export after fixing** → "4 reference(s) fixed (verified by re-export)". With your own export: Jira settings → System → Automation → ••• → Export flows, then pick the file (it is read in your browser and never stored).
3. **Handover.** **Handover** step → space key `LEDEMO` → **Publish runbook**: a Confluence page with what moved, what was kept, who to ask now, what only you knew and what could not be checked.
4. **Verdict.** The verdict is READY only when nothing that breaks, locks, goes dark or misroutes is left, every core surface was checked, automation was checked and the checklist is ticked. Once it is READY, LEOPS-9 can move to Done.
5. **More.** **Orphan sweep** tab → **Run sweep now**: what deactivated accounts still own, with **Start rescue case**. **Continuity** tab: what would break if any one person on a project left tomorrow. **Benchmark** tab: the offline results on synthetic organisations.
6. **Clean up.** **Remove demo data** (pages and the project go to the trash; the space is deleted).

**Troubleshooting**

- *Graph unavailable* on the Impact step: the graph scopes were not approved. Everything still works; suggestions use Jira and Confluence history only.
- Confluence surfaces show *not on this site*: Confluence isn't installed; the Jira part works on its own.
- *Only Jira administrators can use Loose Ends*: you need the global Administer Jira permission.
- The verdict says *cannot determine*: the coverage table and the verdict reasons say which check is missing.

What it never does: deactivate or delete accounts, edit automation rules, send anything outside Atlassian, or use AI to write anything.
