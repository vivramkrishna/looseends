# Loose Ends on the Atlassian Marketplace

**Decision (17 Dec 2026): list a free, Jira-only edition.** Atlassian lists Jira + Confluence Forge apps as paid only
("free listings are not supported", [app compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/),
checked 17 Dec), and an app submitted for listing can't be shared by install link, which the judges use. So the listed
app is a second app built from the same code without the Confluence scopes: `npx tsx scripts/edition-jira.ts` writes it
to `editions/jira/` (see the script header). The judges' Jira + Confluence app (`2ac8dcb6…`) and its install link are
untouched.

No code change was needed: every module is a Jira module, and the app already treats a site where it can't reach
Confluence as "no Confluence". The scan marks the Confluence surfaces not applicable with the reason "Confluence isn't
on this site, or Loose Ends isn't installed in it" (`src/forge/collectors/people.ts`), which the verdict counts as
covered (`src/engine/verdict.ts`, property test in `test/engine/plan-verdict.test.ts`); the runbook step points at the
CSV export; the demo skips its Confluence part.

Images are in [`docs/marketplace/`](../marketplace/), rendered by `video/listing/render.mjs` from the Jira-only
screenshots in `docs/evidence/` (no Confluence results on any of them). The number in brackets is the field limit;
every field is within it (character counts checked 17 Dec).

## Listing copy (ready to paste)

**App name** (≤ 60): Loose Ends

**Tagline** (≤ 130): See what breaks in Jira before someone leaves, move it to the right people, and keep the offboarding ticket open until it's safe.

**Highlight 1** · image `shot-1-gate.png`, crop `crop-1-gate-580x330.png`
- Title (≤ 50): The offboarding ticket can't close early
- Summary (≤ 220): A workflow validator refuses Done while the person still holds anything that would break, lock, go dark or misroute. The verdict is read from the app's own storage, so editing the ticket can't fake it.

**Highlight 2** · image `shot-2-successors.png`, crop `crop-2-successors-580x330.png`
- Title (≤ 50): The right successor, with the reason
- Summary (≤ 220): Each filter, dashboard, board, project, component, role and open work item gets a suggested owner from real evidence: shared roles, recent work and teammates. You approve, dry-run, apply and undo.

**Highlight 3** · image `shot-3-team.png`, crop `crop-3-team-580x330.png`
- Title (≤ 50): Check a whole team before anyone leaves
- Summary (≤ 220): Pick a project to see, for its lead, role members and everyone with open work, what would break if they left tomorrow. Nothing is stored per person and nothing is changed.

**More screenshots** (caption ≤ 220 each)
- `shot-4-orphans.png`: The orphan sweep finds filters, dashboards and leads that still belong to people who already left. It runs weekly on its own.

**More details** (≤ 1000):

> Deactivating someone removes their access. It doesn't move what they were holding. Their filters stop working, and so do the boards and dashboards built on them. Projects and components keep routing new work to them, and automation keeps running as them.
>
> Loose Ends reads Jira's ownership surfaces as an admin and reports coverage for each one, so a check it couldn't run never reads as "nothing found". It suggests successors from evidence, moves ownership in one approved batch with a dry run first and a read-back after, and gives the offboarding ticket a READY, NOT READY or CANNOT DETERMINE verdict that a workflow validator enforces. Automation rules can't be changed by apps: Loose Ends reads the export you pick and gives exact fix steps.
>
> A read-only Rovo agent answers "Is Sam ready to be deactivated?" from the same engine. No data leaves Atlassian and no AI model is used.
>
> This edition covers Jira only; it does not read Confluence.

**Release summary** (≤ 80): First release: offboarding impact, successors and a deactivation gate for Jira

**Video:** leave empty. The Codegeist videos also show Confluence, which this edition doesn't include.

**Links**
- Documentation: https://github.com/vivramkrishna/looseends#readme
- Privacy policy: https://github.com/vivramkrishna/looseends/blob/main/docs/PRIVACY.md
- Support: https://github.com/vivramkrishna/looseends/issues
- Security: https://github.com/vivramkrishna/looseends/blob/main/SECURITY.md
- End-user terms: Atlassian's standard customer agreement for Marketplace apps (pick it in the listing form)

**Form choices** (as Plainsight, 12 Dec): release behaviour "Let me control when app is published"; licence
"Commercial – no charge"; supported = Yes; standard (Bonterms) EULA = Yes; stores personal data = Yes (account IDs and
display names of people in a case, until the retention period ends).

## Permissions (for the reviewer's scope question)

No remote hosts: the manifest declares no `permissions.external` and no `llm` module, so nothing leaves Atlassian.

| Scopes | Why |
|---|---|
| `storage:app` | Cases, plan, settings and the hash-chained audit log (Forge SQL and key-value storage) |
| `read:jira-user` | Names and status of the person leaving and of suggested successors |
| `read:jira-work` | Filters, dashboards and gadgets, open work items, user fields, approvals; the offboarding ticket's verdict |
| `write:jira-work` | Approved moves: filter and dashboard owners, work item assignees and user fields; ticket comments after Announce |
| `manage:jira-project`, `read:project:jira` | Project leads, component leads and project role members: read them, and move them in an approved plan |
| `manage:jira-configuration` | Read workflows for the gate, and "Add the gate for me" on the demo project's own workflow |
| `read:board-scope:jira-software`, `read:board-scope.admin:jira-software` | Boards and their filters and admins (the agile API refuses without them) |
| `write:board-scope:jira-software` | Demo data only: create the demo board |
| `read:servicedesk-request`, `read:servicemanagement-insight-objects`, `read:cmdb-object:jira`, `read:cmdb-schema:jira`, `read:cmdb-attribute:jira` | Jira Service Management approvals and Assets objects owned by the person (skipped where JSM isn't installed) |
| `read:graph:user:atlassian`, `read:graph:team:atlassian`, `read:graph:issue:jira`, `read:graph:issue-comment:jira`, `read:graph:issue-status:jira`, `read:graph:goal:atlassian`, `read:graph:project:atlassian` | Teamwork Graph: teammates as successor evidence (the persisted `teammates` query, registered for this app ID) |

## Privacy and security tab (suggested answers)

- Data storage: only in Forge storage on Atlassian, scoped to the installation. Uninstalling deletes it.
- Data sent outside Atlassian: none. No third parties, no AI model.
- What is stored: account IDs and display names of the people in a case, object titles and URLs, decisions and a
  hash-chained audit log; not email addresses or comment text. Cases are purged after the retention period
  (default 365 days). See [PRIVACY.md](../PRIVACY.md).
- Who can use it: the console, its actions and the Rovo agent need *Administer Jira*; others see only a ticket's
  verdict and the handovers planned for them.
- Data residency: follows Jira's, because all data is in Forge storage.
- Security policy: [SECURITY.md](../../SECURITY.md).

## Publishing checklist

1. [x] **Partner (vendor) account**: "Vivek Ramakrishna Apps" (developer space `96692ac8-b377-440e-b0f8-2544340cffa4`,
   made for Plainsight, 12 Dec).
2. [x] **Build the edition**: `npx tsx scripts/edition-jira.ts` (17 Dec; tests in `test/scripts/edition-jira.test.ts`).
3. [ ] **Register it** (human: accepts Atlassian's terms): `cd editions/jira && npx forge register "Loose Ends" -s
   96692ac8-b377-440e-b0f8-2544340cffa4`. Then rerun the build script so the new ID is saved to `editions/jira.app-id`;
   commit that file.
4. [ ] **Deploy it** (human): `cd editions/jira && npx forge deploy -e production`.
5. [ ] **Graph query** for the new app ID: register `teammates` (Cypher in README → Teamwork Graph) with
   `POST /gateway/api/twg/cypher-queries` from a site admin's browser, save `{ "teammates": "<key>" }` to
   `editions/jira.graph-queries.json`, rebuild and redeploy. Until then the edition says "Graph unavailable" and
   suggests successors from Jira history only.
6. [ ] **Sharing**: developer console → the new app → Distribution → Edit → **Sharing** (not "within organization"),
   Jira only, privacy URL above.
7. [ ] **Create the listing**: Manage partner account → Create listing → pick the new app (NOT `2ac8dcb6…`) → paste
   the copy above, upload the images, add the links.
8. [ ] **Privacy and Security tab**: the answers above.
9. [ ] **Submit**: record the review ticket link here, in DEVPOST.md and in Devpost's Marketplace bonus field.
10. [ ] Ticket's required actions (security questionnaire; partner verification is shared with Plainsight's vendor).
11. [ ] **Publish** (human, after approval): release behaviour is manual.

Review ticket: {{TBD}} · Listing URL: {{TBD}}

## Limits to state honestly

Jira only: no Confluence pages, spaces, restrictions or tasks (the judges' edition has them). Board admins, API tokens
and on-call schedules stay a checklist; automation is read from an export, not edited; Free plans can't set project
roles, so those items can only be reported there.
