# Threat model

Loose Ends shows what breaks when someone leaves Jira and Confluence, moves ownership to successors, and can block the
deactivation ticket until nothing is left. This page lists what someone could try, what stops it, and the code and
tests behind each control. [PRIVACY.md](PRIVACY.md) covers what is stored.

## Assets and trust boundaries

- **The deactivation gate:** a workflow validator on the offboarding ticket. Anyone who wants the account turned off
  early wants this to say yes.
- **Ownership changes:** reassigning work items, filters, dashboards, boards, components, space admins and page
  restrictions. Moving things to the wrong person is the damage the app could do.
- **Case data:** who owns what, decisions, attestations and the audit log. Stored in this installation's Forge storage
  only.
- **Boundaries:**
  - Console, resolvers, Rovo actions and MCP tools act as the admin using them, so Jira and Confluence enforce that
    admin's own permissions.
  - The weekly orphan sweep and auto-start run as the app.
  - The manifest declares no external hosts and no LLM module.
  - Jira users can write the offboarding ticket's issue properties. The app treats those properties as untrusted.

## Threats and controls

| # | Threat | Control | Code / test |
|---|---|---|---|
| T1 | Open the gate by writing `{"verdict":"READY"}` (or a fake override) into the ticket's `looseends.verdict` property through the REST API | The validator uses the property only to find the case. It decides from the verdict stored in the app's own storage and from an override stored by the app (admin-only, reason required, audited). A property naming an unknown case or another ticket's case blocks. | `src/forge/validator.ts` `trustedGate`; `test/forge/gate.test.ts` "gate trusts the app's own storage…" |
| T2 | Show the hidden transition by tampering with the same property | The workflow condition (a Jira expression) only hides the transition. It cannot read app storage, so the validator (T1) is the control that blocks. | `manifest.yml` `looseends-ready-condition`; gate tests |
| T3 | A non-admin reads who owns what, or runs a scan | Every console resolver is wrapped in `adminOnly` (global *Administer Jira*). The ticket panel shows non-admins only the verdict. Rovo actions and MCP tools check admin first. | `src/forge/guard.ts`, `src/forge/resolvers/index.ts`, `src/forge/rovo-core.ts`; `test/forge/rovo.test.ts` |
| T4 | A successor sees another person's handover | The Incoming handovers page lists only items planned for the signed-in user, and only after the admin announces the case | `src/forge/offboarding.ts`; `test/forge/incoming.test.ts` "shows a successor only their own items…" |
| T5 | Ownership moved without approval, or moved twice | Execute runs only approved items. Each change has an idempotency key, so running twice applies at most once. A dry run comes first. | `src/forge/executor`; `test/forge/executor.test.ts` "refuses items that are not approved", "I-6: running twice…" |
| T6 | A false READY: the gate opens while something would still break | READY needs no unresolved blocking finding and no unchecked surface. Checks the app could not run count as unchecked, never as clean. In the benchmark, READY was never returned while something blocking was open or unchecked (1,200 of 1,200 dev scenarios); verdict safety = 1.00 is a release gate on the frozen holdout. | `src/engine/verdict.ts`; `test/engine/invariants.test.ts`; [BENCHMARK.md](BENCHMARK.md) |
| T7 | An agent's answer overclaims ("nothing could not be checked") | Rovo and MCP answers list checks that failed, were skipped, or were not reached in the quick scan | `src/forge/rovo-core.ts`; `test/forge/rovo.test.ts` |
| T8 | Tamper with the audit trail | Append-only hash chain; **Verify chain** recomputes it. Deleting a case keeps the hashes and blanks only the payloads. | `src/shared/audit.ts`; `test/forge/phase5.test.ts`, `test/engine/invariants.test.ts` |
| T9 | Data leaves Atlassian | No `permissions.external`, no LLM; a test fails the build if either appears | `manifest.yml`; `test/engine/invariants.test.ts` "I-14…" |
| T10 | XSS through page titles, filter names or work item summaries shown in the UI | UI Kit renders text only; no content is rendered as HTML | `src/frontend/**` |
| T11 | Prompt injection through object titles in Rovo or MCP answers | Tools return structured fields, not page bodies. Every agent action is read-only, so the worst outcome is a misleading answer, never a change. | `src/forge/rovo-core.ts`; `manifest.yml` agent prompt |
| T12 | Denial of service: huge sites, slow APIs | Scans run in resumable steps with a time budget. Each step finishes at least one job. Failed jobs retry a limited number of times, then count as unchecked. | `src/forge/steps.ts`; `test/forge/service.test.ts` "every step does at least one job…" |
| T13 | The demo touches real data | The seed creates its own project (LEOPS) and space (LEDEMO), owned by the admin, who becomes the demo leaver. Removal deletes only what the seed created. | `src/forge/seed` |
| T14 | Old case data kept forever | Daily retention purge (default 365 days) works like Delete | `src/forge/triggers.ts`, `src/forge/offboarding.ts` `purgeOldCases` |

## Out of scope / residual risk

- A Jira admin can edit the workflow and remove the validator. The gate protects against people working the ticket, not
  against Jira admins.
- Between an ownership change elsewhere and the next scan, the stored verdict can be out of date. Rescanning refreshes it.
- Automation rule bodies are read in the admin's browser from their own export. The app sees only rule ids, names and
  where the account id appears.
- Rovo and MCP answers come from a quick scan with a 15 s budget when no case exists. They say when it stopped early.

## Dependencies (`npm audit --omit=dev`, 9 Dec 2026)

- Was 12 findings (9 high). After updating `@forge/bridge` to 7.5.0, `@forge/react` to 12.6.1 and `yaml` to 2.9.1, and
  pinning `prosemirror-view` to ^1.42.3 (an `overrides` entry; the XSS advisory GHSA-c8x8-7fp4-3x9w is in its paste
  handling): **0 high, 2 moderate**.
- The 2 moderate (`glob` ≤ 14.0.5, `minimatch` ≤ 11.0.7) come from `@forge/manifest`, which reads the app's own
  manifest at build time. No user input reaches them. Left for Atlassian to update.
