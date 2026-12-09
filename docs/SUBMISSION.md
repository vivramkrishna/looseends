# Submission package (Devpost, deadline 19 Dec 2026; buffer to 22 Dec 12:00 PT)

## Texts

Full Devpost draft (story, explanation field, bonus drafts): [submission/DEVPOST.md](submission/DEVPOST.md). The notes below are kept for history.

**First line:** Deactivating someone removes their access. Nothing moves what they were holding. Loose Ends turns people context from the Teamwork Graph, Jira and Confluence into a decision: what breaks when this person leaves, who should own each piece, and are we ready to deactivate?

**Category:** Apps for Business Teams.

**Explanation field:** `jira:adminPage` console → client-driven scan (12 s steps) of 20+ ownership surfaces via Jira and Confluence REST → **Teamwork Graph** persisted Cypher queries for owned pages, co-authors and teammates (REST confirms ownership; labelled fallback) → pure deterministic engine (break modes, severity with reasons, evidence-points successors, verdict) → Forge SQL (cases, plan, hash-chained audit) → approved, dry-run, idempotent writes verified by read-back, with undo → Confluence handover runbook → `jira:workflowValidator` deactivation gate + `jira:issuePanel` on the offboarding ticket → weekly orphan sweep (`scheduledTrigger`) → read-only Rovo agent. Zero egress, no LLM. Benchmark on synthetic orgs with a frozen holdout; live checks on fresh sites.

**Teamwork Graph bonus:** successors come from real collaboration edges (co-authored pages, teammates); the three persisted queries are in the README; the graph never decides ownership alone (it lagged a real owner change by 30+ minutes on our site, so REST confirms); every graph fact carries a chip; without the graph everything still works and says so.

**Rovo / agents bonus:** tried live in Rovo chat on one-atlas-xqoh, 9 Dec 2026 (VERIFY-LOG). MCP from Claude Code checked live on northwind-ops the same day.

**Marketplace bonus:** only after the video is recorded and everything is verified (agreed: Marketplace is the very last step). Until then leave it out.

## Links

- Repository (public): _to add_
- Installation link (developer console → Distribution, production): _to add_
- Video (YouTube, public): _to add_
- Marketplace listing ticket: _only at the very end_

## Final checklist

1. Reset the demo on northwind-ops; record the video (docs/VIDEO-SCRIPT.md).
2. Generate the installation link; install from it on a clean site the same day and run docs/JUDGES.md.
3. Push the repo public; paste links.
4. `git tag v1.0.0` on the submitted commit; after that, critical fixes only, each logged in FAILURES.md.
5. Submit on Devpost.
6. Last: Marketplace listing (listed app id, register the persisted queries for it).
