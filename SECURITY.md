# Security policy

Loose Ends is a Forge app for Jira and Confluence Cloud. It runs entirely on Atlassian: no servers of its own, no
external hosts in the manifest, no LLM, and all data in Forge storage scoped to the installation. See
[docs/THREAT-MODEL.md](docs/THREAT-MODEL.md) for what an attacker can try and what stops it, and
[docs/PRIVACY.md](docs/PRIVACY.md) for what is stored and for how long.

## Reporting a vulnerability

Please report security problems privately, not in a public issue: this repository's **Security** tab → **Report a
vulnerability** (private to the maintainer). Include the app version, the steps to reproduce, and what an attacker
gains. You will get an acknowledgement within **3 business days**.

Ordinary bugs and feature requests go to [GitHub Issues](https://github.com/vivramkrishna/looseends/issues).

## Supported versions

Only the latest production version receives fixes. Forge rolls out minor versions to every installation automatically.

## How a reported issue is handled

1. **Triage** (within 3 business days): reproduce it, rate severity with CVSS, and record it privately.
2. **Fix** within the timeframe Atlassian's
   [Marketplace security bug fix policy](https://developer.atlassian.com/platform/marketplace/security-bugfix-policy/)
   sets for that severity, then deploy to production.
3. **Notify** Atlassian and affected customers for critical and high issues.
4. **Credit** the reporter in the release notes, if they want it.

## Security incidents

If data may have been exposed or an unwanted change made (for example, ownership moved without approval):

1. **Contain:** deploy a fix, or turn off the affected feature with a hotfix. Admins can remove the workflow validator
   from the transition at any time.
2. **Assess:** the hash-chained audit log (Audit tab → **Verify chain**) shows every scan, decision, approval, write and
   undo, with who and when; Forge logs show the rest.
3. **Notify** Atlassian and affected customers without undue delay: what happened, what was involved, what to do.
4. **Review:** record the cause and the fix, and add a regression test.

## What the app does to stay safe

- Every screen and action requires the global *Administer Jira* permission (except *Incoming handovers*, which shows
  people only their own items). Reads and writes run as that admin, so Atlassian's own permissions apply.
- Nothing is changed without plan → approve → dry run → execute. Each write is re-checked first (drifted items are
  skipped, never overwritten) and read back afterwards. Undo is available while the person is still active.
- The deactivation gate decides from the app's own storage, so editing the ticket's issue property doesn't open it.
- Cases are confidential until an admin presses Announce; reassignments send no email.
- No outbound network calls and no AI deciding anything. Old cases are purged after the retention period.
- CI runs typecheck, lint, the full test suite and the holdout benchmark gate on every push, with a read-only token and
  actions pinned to commit SHAs.
