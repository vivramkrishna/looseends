# Privacy

**Stored** (in this installation's Forge storage only): account ids and display names of the leaver and the people involved; object ids, titles and URLs; restriction principals; counts; decisions; the audit log.

**Not stored:** email addresses, page bodies, issue descriptions, comment text, automation rule bodies (only rule ids, names and the JSON paths where the account id appears). The automation export is read in the browser and never stored.

**Zero egress:** the app declares no external hosts and uses no LLM. Nothing leaves Atlassian.

**Retention:** cases and snapshots are kept 365 days by default (configurable), then snapshots are purged; the case summary and audit stay. **Purge case** deletes everything for a case except audit entries, whose payload is replaced by `{purged: true}` (the hash chain still verifies). Uninstalling deletes all data.

**Confidential mode** (on by default): no comments, notifications, tasks or acceptance requests until the admin presses **Announce**.
