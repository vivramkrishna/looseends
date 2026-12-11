# Loose Ends and the alternatives

What else exists, and what Loose Ends does that it doesn't. Sources: the public READMEs of Codegeist 2026 entries on
GitHub (scan of 8 Dec 2026, the five closest re-read on 11 Dec 2026) and the Atlassian Marketplace (9 Dec 2026). We
compare what each one says it does; we did not install them.

## Codegeist 2026 entries

About 30 public repos in this year's field are about handover, bus factor or shift handoffs. The closest:

| Entry | What it does (from its README) | Different from Loose Ends |
|---|---|---|
| [Bus Factor](https://github.com/Alafedoyinsola/busfactor) | Who knows each component, label or epic from 12 months of Jira activity; risk heatmap; Rovo agent plans handovers | Knowledge risk, before anyone leaves. Nothing about objects that break, no changes made |
| [Handoff Radar](https://github.com/lottolove5131-lang/handoff-radar) | Single-owner knowledge silos; one-click Confluence handoff runbook | Runbook for knowledge. Doesn't find filters, leads, restrictions or automation; doesn't move them |
| [Handover](https://github.com/bhavishyajain545/handover) | Cover plan of in-flight work from the Teamwork Graph, for leave or team change | Temporary cover for work items, not ownership that outlives the account |
| [Standby](https://github.com/himanshu748/standby) | Coverage drill for work at risk during an absence | Absence cover, simulated walkthrough |
| Shift handovers ([baton](https://github.com/mohamed-oda245/baton), [shiftbaton](https://github.com/poong016-wq/shiftbaton) and others) | Shift-to-shift handover notes | A different problem: daily handover, not departure |

None of these READMEs mentions filter or dashboard owners, automation that runs as the person, page restrictions,
sole space admins, moving ownership with a read-back, undo, or a workflow gate on the offboarding ticket.

## Marketplace

| App | What it does (listing) | Different from Loose Ends |
|---|---|---|
| Leaver Guard for Jira (NoeApps, v2.1.0, Sep 2026) | Jira assignments, project leads, filter and dashboard owners, planned departures, successors, preview, verify, history | Jira only. No Confluence (page owners, restrictions only they hold, sole space admins), no automation check, no readiness verdict or gate |
| Atlassian's own screens | Bulk change of filter owners; transfer of a user's assigned issues ([KB](https://support.atlassian.com/jira/kb/bulk-change-of-filter-owners-in-jira-cloud/)) | One surface at a time, by hand, after the fact |

The benchmark compares Loose Ends with these approaches on the same synthetic orgs: "assignee = leaver", a Jira-only
offboarding tool (our model of what such a tool covers, not Leaver Guard itself), and the native admin screens
([BENCHMARK.md](BENCHMARK.md), holdout). The Jira-only model finds 116 of 544 blocking objects; Loose Ends finds 544 of 544.

## What we took from them

Only what adds value: the 3-minute judge path with seeded demo data (common to the strongest entries), and a short
video walkthrough. We did not add a knowledge heatmap or absence cover: those are different products.
