# Loose Ends listing draft

For a Marketplace listing after Codegeist judging. Until then the app is shared by installation link
([JUDGES.md](../JUDGES.md)). Every number below is backed by [BENCHMARK.md](../BENCHMARK.md) (offline) or
[VERIFY-LOG.md](../VERIFY-LOG.md) (live).

**Listing title:** Loose Ends

**Tagline:** Find every loose end before someone leaves.

**Highlights**

- See everything that breaks, locks or goes dark in Jira and Confluence before an account is deactivated, with a reason
  for every row.
- Hand each item to the right person: suggestions come from real collaboration, and every change is dry-run, written and
  read back, with undo.
- Gate the offboarding ticket: a workflow validator refuses "Done" until the case is READY.

## Description

Deactivating someone removes their access. It doesn't move what they were holding. Their filters stop working, and so
do the boards and dashboards built on them. Pages only they could edit lock, spaces only they administered have no
admin, and automation keeps running as them.

Loose Ends reads 20+ ownership surfaces in Jira and Confluence as the admin and reports coverage per surface, so a
check it couldn't run never reads as "nothing found". It ranks successors from evidence (co-authored pages, comments,
shared filters, the Teamwork Graph), moves ownership in one approved batch with a dry run first, publishes a handover
runbook to Confluence, and gives the offboarding ticket a READY / NOT READY / CANNOT DETERMINE verdict that a workflow
validator enforces. The verdict is read from the app's own storage, so editing the ticket can't fake it.

Automation rules can't be changed by apps. Loose Ends reads the admin's automation export in the browser and gives
exact fix steps for every rule that runs as, assigns to or names the person.

A read-only Rovo agent and the same three tools over MCP answer "Is Maya ready to be deactivated?" from the same engine.

**Measured:** on 15 synthetic organisations held back from tuning, Loose Ends found 544 of 544 objects that would block
a safe deactivation; reassigning work items alone found none of them. READY was never returned while something blocking
was open or unchecked (600 of 600 scenarios). The same team wrote the generator and the engine, so read detection
recall as a ceiling. On a live site, the demo's live check finds 30 of 30 planted problems.

## Privacy and security summary

Data stays in the installation's Forge storage; the app declares no external hosts and uses no AI model. It stores
account ids and display names of the people in a case, object titles and URLs, decisions and a hash-chained audit log;
not email addresses, page bodies or comment text. The console, its actions and the Rovo/MCP tools need the *Administer Jira* permission; others see only a ticket's verdict and the handovers planned for them. Cases
are purged after the retention period (default 365 days). Details: [PRIVACY.md](../PRIVACY.md),
[THREAT-MODEL.md](../THREAT-MODEL.md).

**Limits:** board admins, API tokens and on-call schedules stay a checklist; automation is read from an export, not
edited; Free plans can't set page restrictions or project roles, so those items can only be reported there.

## Release fields

| Field | Value |
|---|---|
| Install link | in [JUDGES.md](../JUDGES.md) (shared with anyone, Jira + Confluence) |
| Support contact | https://github.com/vivramkrishna/looseends/issues |
| Privacy policy | https://github.com/vivramkrishna/looseends/blob/main/docs/PRIVACY.md (needs the repo to be public) |
| Stores personal data | Yes (account ids and display names, up to the retention period) |
| Pricing / licence | not set: a licence in the manifest stops link sharing, so add it only when listing |
| Screenshots / video | [docs/evidence/](../evidence/), [VIDEOS.md](VIDEOS.md) |
