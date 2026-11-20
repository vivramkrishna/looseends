# Ownership surfaces

Status per surface. "Engine" = finding rule, severity and fix in the pure engine (tested, benchmarked). "Collector" and "Executor" = Forge code that reads and writes the live site (Phase 2+, after the spikes).

| ID | Surface | Break mode | Fix | Engine | Collector | Executor |
|---|---|---|---|---|---|---|
| J1 | Filters owned | ORPHANS / DARK | AUTO filter owner | ✅ | — | — |
| J2 | Filter subscriptions | BREAKS | REPORT | ✅ | — | — |
| J3 | Dashboards owned | ORPHANS | AUTO dashboard owner | ✅ | — | — |
| J4 | Others' dashboards reading the leaver's private filters | BREAKS | AUTO via J1 | ✅ | — | — |
| J5 | Boards on the leaver's filters | ORPHANS | AUTO via J1 | ✅ | — | — |
| J6 | Board administrators | LOCKS | MANUAL checklist | ✅ (checklist) | n/a (no API) | n/a |
| J7 | Project lead | MISROUTES / ORPHANS | AUTO | ✅ | — | — |
| J8 | Component lead | MISROUTES / ORPHANS | AUTO | ✅ | — | — |
| J9 | Open work items | KNOWLEDGE / ORPHANS | AUTO assignee | ✅ | — | — |
| J10 | User-picker fields | STALE | AUTO field | ✅ | — | — |
| J11 | Sole project role member | LOCKS | AUTO add role actor | ✅ | — | — |
| J12 | Sole permission grant | LOCKS | ASSIST (manual step) | ✅ | — | — |
| J13 | Others' filters whose JQL names the leaver | STALE | REPORT | ✅ | — | — |
| J14 | Pending approvals | BREAKS | AUTO via approver field, else MANUAL | ✅ | — | — |
| J15 | Automation rules (from the admin's export) | BREAKS / ORPHANS / MISROUTES / STALE | MANUAL with exact steps | ✅ parser + rules | upload UI — | n/a (apps can't edit rules) |
| J16 | Security / notification schemes | — | — | P2 | — | — |
| J17 | Workflow rules naming the user | — | — | out of scope (no read path) | — | — |
| C1 | Pages owned | ORPHANS | AUTO page owner | ✅ | — | — |
| C2 | Edit-locked to the leaver | LOCKS | AUTO add to restriction | ✅ | — | — |
| C3 | View-locked to the leaver | DARK | AUTO add to restriction | ✅ | — | — |
| C4 | Sole space admin | LOCKS | ASSIST → AUTO if S6 | ✅ | — | — |
| C5 | Personal-space runbooks | DARK | MANUAL (move page) | ✅ | — | — |
| C6 | Sole-author pages | KNOWLEDGE | walkthrough task | ✅ | — | — |
| C7 | Confluence tasks | STALE | REPORT | ✅ | — | — |
| C8 | Pages mentioning the leaver | STALE | REPORT | ✅ | — | — |
| C9 | Whiteboards / databases | ORPHANS | REPORT | P2 | — | — |
| X1 | Sole-member teams (graph) | ORPHANS | REPORT | ✅ | — | — |
| X2 | Goals and projects (graph) | ORPHANS | REPORT | ✅ | — | — |
| X3 | Assets objects | ORPHANS / STALE | REPORT | P2 | — | — |
| X4 | On-call schedules | BREAKS | MANUAL checklist | ✅ (checklist) | n/a | n/a |
| M1 | Tokens, webhooks, integrations | BREAKS | MANUAL checklist | ✅ (checklist) | n/a | n/a |
