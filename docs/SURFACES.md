# Ownership surfaces

Final status per surface. **Engine** = finding rule, severity and fix (pure, tested, benchmarked). **Collector** = reads the live site. **Executor** = changes it after approval and checks by reading back. "Live" = run on a real Atlassian site (docs/VERIFY-LOG.md).

| ID | Surface | Break mode | Fix | Engine | Collector | Executor |
|---|---|---|---|---|---|---|
| J1 | Filters owned | ORPHANS / DARK | filter owner | ✅ | ✅ live | ✅ live |
| J2 | Group email subscriptions the leaver set up | BREAKS | report | ✅ | ✅ (no live sample: no API creates one) | n/a |
| J3 | Dashboards owned | ORPHANS | dashboard owner | ✅ | ✅ live (dashboards shared with nobody are invisible to admins; they affect only the person) | ✅ live |
| J4 | Others' dashboards reading the leaver's private filters | BREAKS | via J1 | ✅ | ✅ live (gadget item property `config`) | via J1 |
| J5 | Boards on the leaver's filters | ORPHANS | via J1 | ✅ | ✅ live | via J1 |
| J6 | Board administrators | LOCKS | checklist (no API) | ✅ | n/a | n/a |
| J7 | Project lead | MISROUTES / ORPHANS | project lead | ✅ | ✅ live | ✅ live |
| J8 | Component lead | MISROUTES / ORPHANS | component lead | ✅ | ✅ live | ✅ live |
| J9 | Open work items | KNOWLEDGE / ORPHANS | assignee, walkthrough task | ✅ | ✅ live | ✅ live |
| J10 | User-picker fields on open work | STALE | replace in field (no emails) | ✅ | ✅ live | ✅ (tests) |
| J11 | Sole project role member | LOCKS | add role actor | ✅ | ✅ live | ✅ (tests) |
| J12 | Permission granted to the person alone | LOCKS | grant the successor the same permission | ✅ | ✅ live | ✅ (request shape verified live; grant not run live) |
| J13 | Others' filters whose JQL names the person | STALE | report | ✅ | ✅ live | n/a |
| J14 | Pending approvals | BREAKS | via approver field, else manual | ✅ | ✅ live | via J10 |
| J15 | Automation rules (from the admin's export) | BREAKS / ORPHANS / MISROUTES / STALE | manual, exact steps; verified by re-export | ✅ | ✅ upload, live with the sample | n/a (apps can't edit rules) |
| J16 | Security levels / notification events naming the person | DARK / STALE | report | ✅ | ✅ live (none on the site) | n/a |
| C1 | Pages owned | ORPHANS | page owner (body unchanged) | ✅ | ✅ live (graph + CQL, REST confirms) | ✅ live |
| C2 | Edit-locked to the person | LOCKS | add to restriction (the admin stays in) | ✅ | ✅ live | ✅ live |
| C3 | View-locked to the person | DARK | add to restriction | ✅ | ✅ live (pages only the person can view are invisible to anyone else; the coverage says so) | ✅ live |
| C4 | Sole space admin (app accounts ignored) | LOCKS | assist: add by hand, verified | ✅ | ✅ live | ✅ live (verify only) |
| C5 | Personal-space runbooks | DARK | manual (move page) | ✅ | ✅ (flag on pages) | n/a |
| C6 | Sole-author pages (runbook-like or with children) | KNOWLEDGE | walkthrough task | ✅ | ✅ live | ✅ live |
| C7 | Confluence tasks | STALE | report | ✅ | ✅ (tasks assigned in the editor; API-made tasks have no assignee) | n/a |
| C8 | Pages others own that mention the person | STALE | report | ✅ | ✅ live | n/a |
| C9 | Whiteboards / databases owned | ORPHANS | report | ✅ | ✅ live | n/a |
| X1 | Teams (graph) | ORPHANS | report; teammates are successor evidence | ✅ | ✅ live (graph) | n/a |
| X2 | Goals and projects (graph) | ORPHANS | report | ✅ | — (not collected: no verified graph shape, D-062) | n/a |
| X3 | Assets objects whose User attribute names the person | STALE | report | ✅ | ✅ live | n/a |
| X4 | On-call schedules | BREAKS | checklist | ✅ | n/a | n/a |
| M1 | Tokens, webhooks, integrations | BREAKS | checklist | ✅ | n/a | n/a |
| — | Orphan sweep (deactivated owners site-wide: J1, J3, J7, J8) | — | rescue case | — | ✅ | via the case |
