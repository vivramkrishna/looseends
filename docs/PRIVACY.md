# Privacy

**Stored** (in this installation's Forge SQL storage only): account ids and display names of the person leaving and of the people involved (owners, commenters, co-authors, role members, chosen successors); object ids, titles and URLs; page restriction principals; counts; decisions, checklist ticks and attestations with who and when; the hash-chained audit log.

**Not stored:** email addresses, page bodies, issue descriptions, comment text, automation rule bodies. The automation export is read in your browser; only rule ids, names, scope, state and the JSON paths where the account id appears are sent to the app. A page owner change reads the page body only to send it back unchanged and to compare a hash; the body is not kept.

**Zero egress:** the app declares no external hosts and uses no LLM. Nothing leaves Atlassian.

**Who can see what:** the console, its resolvers and every Rovo action require the global *Administer Jira* permission. Two places are open on purpose: the ticket panel shows non-admins only the verdict, and *Incoming handovers* shows each signed-in person only the items planned for them (and lets them accept or decline only those). Reads and writes run as the admin using the app (their own permissions apply); the weekly orphan sweep reads as the app.

**Deleting a case** removes its snapshot, plan, decisions, checklist, attestations and per-case state, clears the person's id from the case record, and replaces the payload of each of its audit entries with `{"purged": true}`. The audit entries' hashes stay, so **Verify chain** still passes. Uninstalling the app deletes all of its data (Forge).

**Confidential by default:** a new case publishes nothing others can see (no runbook page, ticket comment or walkthrough task) until an admin presses **Announce** (audited). Work items are reassigned with `notifyUsers=false`, so reassignment sends no email. Demo cases start announced.

**Retention:** a daily job purges cases older than the retention setting (default 365 days; 0 keeps them), exactly like Delete.

**Successors** see only the items planned for them, and only once the case is announced (Incoming handovers page). Their Accept or Decline (with the reason they type) is stored and audited.

**Assets** answers include a person's email in display values; only the object id, label, type and the attribute name are kept.

**Continuity check** keeps, per person of the chosen project, counts and the three worst item titles; it creates no case and writes nothing. Running it again replaces the previous result.

**Auto-start** (off by default) opens a case, as the app, when a ticket in a configured offboarding project names the person in the configured field. It reads that ticket's project, work type and that field only, and scans nothing.

Otherwise the app writes to Jira and Confluence only when an admin approves a plan and presses Execute, posts a ticket comment, publishes a runbook, loads the demo data, or presses **Add the gate for me** (which adds the validator to the demo project's own workflow and nothing else).
