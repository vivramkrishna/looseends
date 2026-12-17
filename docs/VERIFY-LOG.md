# Verify log

Every `⚠ VERIFY` item from the build plan. None can be answered offline: each needs the dev site (Phase 0 spikes). Record the answer, the date and the raw response file in `test/fixtures/api/` (sanitized).

| Item | Spike | Question | Status | Answer / fixture |
|---|---|---|---|---|
| V3 | S4 | `PUT /rest/api/3/dashboard/bulk/edit` needs `extendAdminPermissions: true`? | answered (21 Nov) | **Yes.** Without `extendAdminPermissions: true` the call returns 200 with `entityErrors["<id>"]: "does not exist or you don't have access"` (both principals) unless the caller owns it; with the flag it works asUser and asApp. Errors come back in `entityErrors` with HTTP 200: check it. |
| V4 | S5 | Page owner change: dedicated endpoint, or `PUT /wiki/api/v2/pages/{id}` with body? Does it create a version? | answered (21 Nov) | `PUT /wiki/api/v2/pages/{id}` with `id, status, title, ownerId, body (storage, current value), version.number+1` changes the owner asUser **and** asApp, also for a page owned by someone else. **It creates a new version** (message shown in history) and sets `lastOwnerId` to the previous owner. No dedicated owner endpoint tried. |
| J3 | S4 | `GET /rest/api/3/dashboard/search` accepts `accountId`? | partly (21 Nov) | `accountId` (and `expand`) are dropped from the echoed `self` URL, so the owner filter is likely ignored. Plan for the fallback (page all dashboards with `expand=owner`, filter locally). Confirm once a non-admin owns a dashboard. |
| J4 | S4 | Where a gadget's filter id lives (item properties) | open | |
| J7 | S9 | Project default assignee field (`assigneeType: PROJECT_LEAD`) | answered (21 Nov) | `GET /rest/api/3/project/{key}` returns `assigneeType: "PROJECT_LEAD"`; `PUT /rest/api/3/project/{key} {leadAccountId}` works asUser and asApp. |
| J8 | S9 | `GET /rest/api/3/component?projectIdsOrKeys=` exists and pages | open | |
| J10 | — | User-picker schema ids (`userpicker`, `multiuserpicker`, team-managed "people") | open | |
| J10 | — | Multi-user field update syntax (`update` remove/add) | open | |
| J12 | — | Permission holder `holder.value` vs `holder.parameter` | answered (21 Nov) | Holder has both `parameter` and `value` (same value), e.g. `{type: projectRole, parameter: "10002", value: "10002"}`. Read `value ?? parameter`. |
| J14 | S10 | JSM JQL `approver = X AND approval = pending()` | answered (21 Nov) | `approver = "<id>" AND approval = pending()` is accepted by `POST /search/jql` (200, empty on this site). |
| J16 | — | Issue security scheme level members endpoint | open | |
| C1 | S5 | v2 page `ownerId` field name | answered (21 Nov) | v2 page has `ownerId`, `authorId` and `lastOwnerId`; same for asUser and asApp. Fixture `confluence-page-v2.json`. |
| C2/C3 | S5 | `PUT/DELETE /wiki/rest/api/content/{id}/restriction/byOperation/{op}/user?accountId=`; read inheritance from ancestors | answered (21 Nov) | Read `byOperation` works for both principals. v1 `content/{id}?expand=ancestors` is **410 Gone**: use v2 `/pages/{id}/ancestors`. **Writes: Confluence refuses any restriction change that leaves the caller out** ("Provided ContentRestrictions evicts current user (you)…"): adding one user via `byOperation/{op}/user` fails when the caller isn't already in the set (asUser and asApp), and a caller can't remove itself. `PUT /wiki/rest/api/content/{id}/restriction` with the full user list **including the caller** works (asUser 200). See D-023. |
| C4 | S6 | `POST /wiki/rest/api/space/{key}/permission` body; delete by permission id | answered (21 Nov) | `POST /wiki/rest/api/space/{key}/permission` fails asApp with 401 "scope does not match" and asUser with NEEDS_AUTHENTICATION even after adding `write:space.permission:confluence`. Plan fallback applies: C4 is ASSIST (deep link to space permissions). |
| C5 | — | Personal space key format (`~accountId`?) | answered (21 Nov) | Personal space key = `~` + accountId with `:` and `-` removed (`712020:6da3…` → `~7120206da3…`). Easier: `GET /wiki/api/v2/spaces?type=personal` and match `spaceOwnerId`. Spaces v2 also return `spaceOwnerId`. |
| C7 | — | `GET /wiki/api/v2/tasks?assigned-to=&status=incomplete` parameter names | partly (21 Nov) | `assigned-to` + `status=incomplete` accepted (200, no tasks on site). Confirm the filter applies once a task exists. |
| C9 | — | Whiteboard `ownerId` | open | |
| Users | — | `GET /rest/api/3/user/bulk` max ids per call | partly (21 Nov) | `user/bulk` accepts `maxResults=50` and pages (`isLast`); max ids per call still untested. |
| Eligibility | — | Confluence space permission check endpoint | open | |
| Activity | — | Cost of `assignee was X DURING (-90d, now())` | answered (21 Nov) | `assignee was "<id>" DURING (-90d, now())` works with `search/approximate-count`: ~270 ms on an empty site. |
| J15 | S12 | Real automation export keys for actor/owner/components; rule URL pattern; current Export menu path | answered (21 Nov) | Real rule JSON (fixture `automation-rule-real.json`, from the internal rule API the export uses): owner = **`authorAccountId`**, actor = `actor {type: ACCOUNT_ID, value}`, assign = component `type: jira.issue.assign`, `value.assignee {type: ID, value}`; user condition = `type: jira.user.condition`, `value.conditions[].criteria[] {type: ID, value}`. The parser classifies all four correctly unchanged (test added). Rule URL `…/jira/settings/automation#/rule/{numericId}` opens the flow. UI (Nov 2026): rules are "flows"; Actor in ••• → Settings, Owner in ••• → Flow details; Save. **Jira has a native "Transfer User"** (Automation → ••• → Transfer User) for actor/owner. "Send customized email" takes addresses or smart values, not users, so an email-address notify never contains the account id (the parser cannot see it; coverage must say so). The Export flows file itself downloads via a `data:` URL and was not captured. |
| J6 | — | Board URL pattern (company- vs team-managed) | open | |
| §10 | S7 | `app.compatibility` with Confluence optional; one install link | answered (21 Nov) | `compatibility: jira required, confluence optional` deploys. CLI needs **two** `forge install` runs (`--product jira`, then `--product confluence`) but they land in **one installation**; `requestConfluence` works from the Jira admin page resolver (asUser and asApp). JUDGES.md: "install, then accept Confluence when asked". |
| §10 | — | `forge lint` on the draft manifest; scope for each write; SQL module shape; issue panel icon and display conditions | partly (21 Nov) | `forge lint` accepts the full draft schema (sql, rovo:agent, action, workflowValidator, scheduledTrigger) once handler files exist; trigger keys must not equal function keys. `sql: [{key, engine: mysql}]` works. **Extra scopes needed**: `read:board-scope:jira-software`, `read:board-scope.admin:jira-software`, `read:project:jira` (agile API), `read:servicedesk-request` (JSM), `read:servicemanagement-insight-objects` (Assets), `read:confluence-content.summary`. Every scope change = major version (`forge deploy --approve MAJOR_VERSION_RULE`, then `forge install --upgrade`). Per-write scopes still open. |
| §10 | S11 | Workflow validator return shape and time limit; `jira:workflowCondition` | answered (21 Nov) | A `jira:workflowValidator` shows up in the new workflow editor under Validate details → "Loose Ends - offboarding is ready" (no configuration). Payload keys: `issue {id, key}`, `modifiedFields`, `context`, `user`, `transition`, `contextToken`. Returning `{result: false, errorMessage}` blocks `POST /issue/{key}/transitions` with **400 `errorMessages: [<our text>]`**; `{result: true}` lets it through (204, 1.4 s end to end). Issue property read asApp works inside the validator. `workflowCondition` untested. |
| §14 | — | Forge SQL limits (row size, MEDIUMTEXT, transactions, sequence generation) | partly (21 Nov) | DDL via `sql.executeDDL`, parameterised insert via `sql.prepare(...).bindParams(...).execute()`, select via `executeRaw`: all work, ~3–95 ms. Limits still open. |
| §16 | S14 | UI Kit: UserPicker, DynamicTable, charts, file input | answered (21 Nov) | UserPicker, DynamicTable, BarChart, Tabs, CodeBlock render. `FilePicker` gives the frontend `{name,size,type,data: base64}`; a 4.3 MB JSON arrived (5.8 M base64 chars). Sending that to a resolver is untested: parse in the frontend (engine is pure) or chunk. **Controlled `Textfield` (`value` prop) drops keystrokes when typing fast**: use uncontrolled fields + functional state updates. |
| §16.2 | — | JSM internal comment property (`public: false`) | open | |
| §17 | — | `POST /rest/api/3/issue/{key}/notify` | open | |
| §18 | S13 | Demo site users; can an invited (pending) user own a filter / lead a component; `POST /rest/api/3/project` template keys; authenticated share allowed; `DELETE /rest/api/3/project` goes to trash | partly (21 Nov) | **Invited (pending) users are `active: true` in Jira** and can own a private filter, a dashboard and a page, and be project lead, component lead and role actor (asUser and asApp). `POST /rest/api/3/project` with `projectTypeKey: software`, `projectTemplateKey: com.pyxis.greenhopper.jira:gh-simplified-kanban-classic`, `assigneeType: PROJECT_LEAD` → 201. Demo-site users, share rules and project delete still open. |
| V12 | S2 | Persisted Cypher relationship names (`atlassian_user_owns_confluence_page`, …) before registering | answered (21 Nov) | `POST /gateway/api/twg/cypher-queries` from the site admin browser session (`credentials: include`) → **201** `{queryKey, version, contentHash, status: active}` for all three queries (keys in `src/forge/twg/queries.ts`). Registration does not reject unknown relationship names, so only a call proves them: `customQuery(queryKey: String!, queryParams: CypherRequestParams, first)` (`CypherRequestParams` is a **scalar**; pass `{userId: <ARI>}`) returns rows as `columns[{key, value {… on CypherQueryResultNode {id}}}]`. `owned-pages` returned 5 page ARIs. **The graph still listed a page as owned 30 minutes after its owner changed**: always confirm ownership with REST `ownerId`. Co-author and teammate rows untested (no co-edits or teams yet). |

## Phase 0 run 1 (21 Nov 2026, dev site, app 2.x development)

Other answers from the spike console (`src/forge/spikes/`), fixtures in `test/fixtures/api/` (account ids, cloud id and site name replaced):

- **S0**: both the admin (asUser) and the app account (asApp) hold global `ADMINISTER`.
- **S1 Teamwork Graph: works.** `requestTeamworkGraph` asUser returns 200 with data; the curated `Query` type has 36 fields (fixture `twg-query-fields.json`), including `atlassianUserContent` (returned `ConfluencePage` nodes for the admin), `confluencePageContributors` (returned `AtlassianUser`), `atlassianUserAssignedJiraWorkItems`, `atlassianUserInTeams`, `atlassianUserGoalsAndProjects`, `jiraWorkItemComments`, `confluencePageOwners`, `customQuery` and `cypherQuery`. Latency 85–1,300 ms. Teams/goals/assigned were empty because the site has none yet; "non-empty for teams and assigned work" still needs seeded data. Clean-site check: passes (run 4).
- **S3 read**: `filter/search` with `accountId` + `overrideSharePermissions=true` returns 200 asUser and asApp (site has 0 filters). Owner change untested: needs a second user.
- **S8**: a resolver that sleeps 20 s returns (21.5 s wall); 27 s fails with "Task timed out after 25.00 seconds". A loop of 50 calls had 0 failures, 610–1,330 ms per call for a 200 ms task (≈650 ms overhead per step). Keep the 12 s step budget.
- **S10**: JSM service desk list and Assets workspace id (`GET /rest/servicedeskapi/assets/workspace`) work asUser and asApp once the scopes above are added.
- **S6 read**: v2 space permissions list principals of type `user` and **`access-class` (`ALL_PRODUCT_ADMINS`)** (no groups on this site yet): product admins always hold space permissions, so C4 "only administrator" must ignore access classes when counting, and the LOCKS wording should say "only *named* administrator".
- **Site state**: 1 human user, 0 Jira projects/filters/dashboards/boards, 1 global space + 1 personal space with 6 pages. Owner-change spikes (S3, S4, S5, S6, S9 writes) need test accounts and test objects.

## Phase 0 run 2: kill tests (21 Nov 2026)

Test accounts: two invited users (Gmail `+maya` / `+priya` aliases of the admin's address), Jira + Confluence access. Test objects (created by the admin): filter 10000 (private), dashboard 10001, project LESP + component 10000, page 1114114 in space MFS.

| Write | asUser (admin) | asApp |
|---|---|---|
| Filter owner, someone else's **private** filter (`PUT /filter/{id}/owner`) | 204 ✅ | 204 ✅ |
| Dashboard owner, someone else's, with `extendAdminPermissions` | 200, no entityErrors ✅ | ✅ |
| Dashboard owner, without the flag | entityErrors "does not exist or no access" ❌ | ❌ |
| Page owner, someone else's page (v2 PUT) | 200 ✅ (new version) | 200 ✅ |
| Project lead / component lead | 200 ✅ | 200 ✅ |
| Project role actor add / remove | 200 / 204 ✅ | 200 / 204 ✅ |
| Add one user to a page restriction the caller isn't in | 400 "evicts current user" ❌ | 400 ❌ |
| Add one user to a page restriction the caller is in | — | 200 ✅ |
| Replace the page restriction with a list that includes the caller | 200 ✅ | (not run) |
| Caller removes itself from a restriction | — | 400 ❌ |
| Add space admin (v1) | NEEDS_AUTHENTICATION ❌ | 401 scope ❌ |

**Kill test (§25): passes.** Part 1 (filters) works for both principals. Part 2 (pages) works for owner change; restriction add works only by also adding the caller (D-023).

## Phase 0 run 3: S2, S11, S12 (21 Nov 2026)

- **S2 passes**: persisted Cypher registered and callable from the app (see V12). Graph ownership lags REST by at least 30 min.
- **S11 passes**: the validator blocks Done with our message until `looseends.verdict = READY` (see §10 S11). Test issue LESP-1 is now Done.
- **S12 answered** from the rule API (see J15); parser unchanged. Test flow "LE spike: assign to Maya" is saved **disabled** (owner and actor Maya, assigns to Maya, condition reporter = Maya).

## Phase 0 run 4: clean second site (21 Nov 2026)

Site `looseends-clean.atlassian.net` (cloudId 6e49417b-8330-4596-9ac7-0f26831cb530), created fresh from the signup page: **Jira only, no Confluence**, Standard trial, no data.

- **Clean install passes**: `forge install --product jira -e development` succeeded; the admin page loads. Confluence-optional compatibility holds (the installer only suggests a Confluence install).
- **S0**: admin and app both have ADMINISTER.
- **S1 passes**: schema introspection, `atlassianUserAssignedJiraWorkItems` and `atlassianUserContent` return 200 (empty, as expected on a new site).
- **Persisted queries are app-wide**: the `teammates` key registered on temp-now returns 200 here; a made-up key returns `QUERY_NOT_FOUND`. No per-site registration step at install (D-028).

## Phase 2 run: Jira vertical slice on temp-now (21 Nov 2026)

- **Forge SQL**: the 9 migrations run on first call through `migrationRunner`; `MEDIUMTEXT`, `ON DUPLICATE KEY UPDATE … VALUES()`, multi-row inserts and `IF()` in the lock upsert all work.
- **Seeding (§18.2 items 1–8, 18)**: `POST /rest/api/3/project` (simplified kanban) also creates a board + board filter owned by the creator; components, 8 issues with priority/due date/comments, 3 filters (`project`, private, `authenticated` shares), `POST /rest/agile/1.0/board` (needs `write:board-scope:jira-software`), dashboard shared with `authenticated` all succeed asUser. `delete:board-scope:jira-software` is **not a valid scope** (lint).
- **Scan**: all 10 jobs complete; live check **18 of 18** expected demo objects found, plus 2 pre-existing objects the admin owns (reported as "not seeded").
- **J11**: 0 of 6 roles sole-held: the LEOPS Administrators role also has a group, so seed item 16 does not produce a finding on this site.
- **Execute** (successor Maya, invited user): 16 writes (4 filter owners, 1 dashboard owner, 1 project lead, 2 component leads, 8 assignees) all **VERIFIED** by read-back after F-007's fix; verify scan found none of them left; **Undo all** restored all 16 (UNDONE after a fresh read), and the live check found 18 of 18 again.
- **Filter read-back**: `GET /rest/api/3/filter/{id}` of someone else's private filter is 404 for an admin unless `overrideSharePermissions=true` (F-007).
- **Production install path**: `forge deploy -e production` (app version 2.0.0) and `forge install -e production` on looseends-clean succeed; the production console loads there ("No cases yet": first resolver call + SQL migrations work in the production environment). Development and production installs coexist on one site (two admin pages: "Loose Ends" and "Loose Ends DEV").
- **Not done**: "Remove demo data" (left in place on temp-now for Phase 3 and the video); demo seeding on the Jira-only clean site (kept clean for the Phase 6 install swaps).

## Phase 3 run: Confluence + Teamwork Graph on temp-now (21 Nov 2026)

- **Seed v2** (resumed the v1 Jira seed): v1 `POST /wiki/rest/api/space` (LEDEMO; also creates a "Loose Ends Demo Home" page owned by the creator), v2 `POST /wiki/api/v2/pages` with `parentId`, v1 labels, v1 `PUT …/restriction` (update only; read + update) all succeed asUser with the existing scopes plus `read:label:confluence`, `read:hierarchical-content:confluence`, `delete:page:confluence`.
- **Graph**: `customQuery` on the three persisted queries works for this app; owned pages came back (graph chips on 13 pages). No teams on the site, so X1 = 0.
- **Scan**: C1 14 owned of 15 candidates, C2 2, C3 1, C4 3 sole-admin spaces (after F-008), C6 5 checked, C8 2 candidates. Live check **30 of 30** expected rows after F-008 (29/30 before).
- **Space admins (v2 permissions)**: every space also lists app accounts as admins (F-008); the deep link `/wiki/spaces/{key}/settings/permissions` redirects to Space settings → Users, where "Add people and agents" with role Admin works.
- **Tasks**: v2 tasks `assigned-to` accepted, but API-created tasks have `assignedTo: null` (F-009).
- **Execute** (successor Maya): 28 writes, 27 VERIFIED directly (8 page owners with body unchanged and a new version, 3 restriction adds, 17 Jira); SPACE_ADMIN_ADD FAILED "Not done yet" by design, then VERIFIED after adding Maya by hand and **Retry failed**.
- **Verify scan**: none of the moved objects is left; the two mention pages (now owned by Maya) show as C8 STALE, as designed.
- **Runbook**: "Handover: abcd z (2026-11-21)" published in LEDEMO with label `looseends-handover`; the "What moved" table lists the verified changes.
- **Undo** (Confluence): restriction add and page owner on "On-call rota" both UNDONE after a fresh read (the admin stays in the restriction).
- **Headline**: the demo case showed 34 objects on temp-now (27 demo objects incl. the space home page, plus the admin's own sample pages, personal space and Phase 0 LESP objects).

## Phase 4 run: automation, gate, collectors on temp-now (21 Nov 2026)

- **Validator on the demo workflow**: added "Loose Ends - offboarding is ready" to LEOPS's global "Any → Done" transition (id 41) in the new workflow editor (Validate details → Marketplace rules → Loose Ends → Add → Update workflow).
- **Gate blocks**: `POST /rest/api/3/issue/LEOPS-9/transitions {id: 41}` → **400** `errorMessages: ["Loose Ends: not ready to deactivate abcd z: 1 item(s) still break, lock, go dark or misroute, 1 check(s) not done. Open the Loose Ends panel on this ticket."]`; status stays Backlog.
- **Sample automation export**: "Use the sample export" → 5 rules read, **4 findings** (2 × BREAKS actor, MISROUTES assigns, STALE notifies) with per-rule steps and the Transfer User hint. "Sample re-export after fixing" → "4 reference(s) fixed (verified by re-export)".
- **READY**: redo of the two undone "On-call rota" items + a walkthrough task (VERIFIED), automation re-export, checklist requirement switched off for the test → "Ready: 29 moved and checked, 9 kept as is".
- **Gate lets it through**: property `{verdict: READY, open: 0, unchecked: 0}` → transition **204**, LEOPS-9 Done. Then: LEOPS-9 back to Backlog, checklist requirement back on, property re-published as NOT_READY.
- **New collectors**: J12 177 grants scanned, J13 6 filters, J14 0 (JSM present, accepted), J10 partial only because of JSM's "Approvers" field (D-046, fixed after the run).
- **Not checked live**: the issue panel's rendering. Jira redirects every work item page to a "What kind of work do you do?" onboarding survey for this account, which only the human should answer.

## Phase 5 run on temp-now (21 Nov 2026)

- **Migration v010** (`ALTER TABLE cases ADD COLUMN mode`) applied on first call after deploy.
- **Orphan sweep** from the tab: 6 filters, 2 dashboards, 2 projects, 3 components checked in 2 s; 0 deactivated owners (the site has none; the deactivated-owner path is covered by `test/forge/sweep.test.ts`). The weekly scheduled run has not fired yet.
- **Benchmark tab** renders the bundled holdout results; **live check** reads "Found 2 of 30 expected demo objects; 28 more were already moved by this case (verified)" after D-052.
- **Audit chain**: intact, 112 entries. Timings in docs/BENCHMARK.md (Live timings).
- **Rovo**: the agent and actions deploy (lint clean), but Rovo is not enabled on temp-now (no Rovo or chat entry in Jira or Confluence), so the agent was not tried in chat. Enabling Rovo is an org admin setting.

## Phase 6 run (21 Nov 2026)

- **Fresh-site run of docs/JUDGES.md** on looseends-clean (Jira only, development install upgraded): console loads; Load demo data hit F-010/F-011 (fixed); scan 24 items, Confluence surfaces "not on this site", J11 LOCKS on the demo Administrators role; simulated successor → plan 22, dry run 22 ready, Execute 22 SKIPPED "dry run only", nothing written; sample automation export → 4 rules; live check **18 of 18**; Remove demo data removed every recorded object and the project (trash). Snags fixed: date placeholder ("2/18/1993" looked pre-filled), runbook step on a site without Confluence, Audit tab refresh.
- **Load check** on temp-now: a leaver (Maya) with a led project, 200 open work items, 70 filters (half shared), 30 shared dashboards plus the earlier demo objects: **331 objects, 329 findings, scan 30 s** (08:19:58 → 08:20:28), every surface complete. Load data: project LELOAD (Maya lead, 200 items labelled `looseends-load`), filters "Load check filter 1–70", dashboards "Load check dashboard 1–30", all owned by Maya.
- **Production install on two fresh demo sites**: not done (production deploys and new sites are the human's; see HUMAN-TODO).
- **Production 3.0.0** deployed by the human (major version: new scopes); `forge install --upgrade -e production` on looseends-clean succeeded; the production console loads there with every tab (migrations through v010 ran on the production database).
- **Clean install 1 of 2 (production 3.0.0, Jira + Confluence)**: looseends-judge1.atlassian.net (created by the human; Confluence Free added by the builder). `forge install` for Jira and Confluence succeeded; Load demo data finished in one pass (F-010/F-011 fixes hold: no 403, no duplicates); scan headline **"28 things would break, lock or go dark"** with On-call rota (edit-locked) first, graph chips, every surface complete; live check **30 of 30**. Demo data left in place.

## P1 completion run on temp-now (21 Nov 2026, development 7.12.x)

- **J4 probe.** `POST /rest/api/3/dashboard/{id}/gadget` with the gadget `uri` (the `moduleKey` form is refused: "not present in the directory"). An unconfigured gadget has no item properties; after setting its preferences, `GET …/items/{itemId}/properties/config` returns `{"filterId": "filter-10005", "isConfigured": "true", …}`. Writing `config` directly (pie chart: `projectOrFilterId: "filter-10005"`) shows up in the gadget's preferences, so the seeder sets it that way. Probe dashboard deleted.
- **J2.** `filter/search?expand=subscriptions` returns `subscriptions: []` (array) on every filter; `filter/{id}?expand=subscriptions` wraps it in `items`. The site has no subscriptions (no API to create one; the UI is behind the onboarding survey), so the group-subscription shape is from the API reference, not seen live.
- **Workflow condition expression** (`POST /rest/api/3/expression/evaluate`, LEOPS-9 with verdict NOT_READY): the condition is `false`; `issue.properties['looseends.verdict'].verdict == 'NOT_READY'` is `true`, `.override != null` is `false`, `.name` is "abcd z". (`/expression/eval` answers 410.) Adding the condition in a workflow is not done (workflow editor not driven).
- **Demo reset.** Undo all on the old demo case (Jira moves undone; Confluence undos 404 because the first removal attempt had already deleted those pages, F-013), Remove demo data, Load demo data → project **LEOPS2**, ticket LEOPS2-9 (F-012). Seed v3 adds a "Filter results" gadget on "My triage (private)" to "Exec overview".
- **Scan** of the new demo case: dashboard gadgets **1 found of 32**, "My triage (private)" now **DARK** ("visible to abcd z only"); J2 0 of 77 filters; headline 40 (includes leftovers LESP and LELOAD from earlier tests). **Live check 30 of 30.**
- **Settings**: offboarding project LEOPS2, leaver field `customfield_10041` ("Incident manager", a stand-in user field), auto-start on. A new LEOPS2 work item naming Maya in that field → `forge logs`: `auto-start LEOPS2-10: created`.
- **Incoming handovers** page (`/jira/apps/…`) renders for the admin with the empty state. A populated page needs a second real user signed in (HUMAN-TODO).
- **Not run live:** the daily retention trigger (unit-tested), Accept/Decline as a second user, the first-run card's graph step (Test the graph not pressed).

## P2 run on temp-now (21 Nov 2026, development 8.0.0 → 9.0.x)

- **MCP**: `rovo:mcp` lints and deploys; not tried from an MCP client (Rovo is off on temp-now).
- **X3 Assets spike (S10)**: workspace from `/rest/servicedeskapi/assets/workspace`; 6 template schemas, 0 objects; hardware types link to a "People" object type (text username), no User attribute. A test schema **LEASSET** (type Laptop, attribute Owner of type User) with one object "Demo laptop LE-001" owned by the admin: AQL `"Owner" = "<accountId>"` and `Owner = <accountId>` both return it; `objectSchemaId = …` filters did not. Answers carry `displayValue` "Name (email)". The object page `/jira/assets/object/1` opens. Scan of the demo case after the 8.0.0 install upgrade: **X3 complete, 1 / 1**.
- **J12 grant shape**: on a throwaway permission scheme (created and deleted): `POST /permissionscheme/{id}/permission` with `holder {type: user, value}` → 400 "null is not a valid account ID"; with `holder {type: user, parameter}` → 201. No grant to a single person exists on temp-now, so Execute was not run live (fake-site test covers grant, read-back and undo).
- **J16**: `notificationscheme?expand=all` (1 scheme, only role-type recipients) and `issuesecurityschemes/level/member` (none) answer 200; scan: J16 complete, 0 of 1.
- **C9**: CQL `type=whiteboard` / `type in (whiteboard,database) AND creator=…` accepted. A test whiteboard "Payments architecture sketch" in LEDEMO (v2 POST) has `ownerId`; scan: **C9 complete, 1 / 1**.
- **Continuity** tab on LEOPS2: first run listed 12 "people", 11 of them apps from the add-ons access role (fixed: bulk user check, skip that role); second run: 1 person, 4 break/lock/dark items, 24 flagged, **partial** (the admin's full scan takes ~50 s, the per-person budget is 18 s).
- **Role change**: unit-tested only; not created through the UI live.
- **Benchmark** after D-064: holdout verdict safety 600/600 (259 READY), successor top-3 1,452/1,481 (was 1,454: J12 rows now need a successor and are scored).

## Production 4.0.0 (21 Nov 2026)

- Deployed by the human with `--approve MAJOR_VERSION_RULE`; `forge install --upgrade` (Jira) by the human on looseends-clean and looseends-judge1 (new scopes: cmdb object/schema/attribute, whiteboard, database). On looseends-clean the CLI also suggested a Confluence install; that site has no Confluence, so it does not apply.
- **looseends-judge1** (Jira + Confluence): console loads with the Continuity tab and the getting-started card; "Continue loading demo data" upgraded the seed to v3 (gadget added on the demo dashboard). Re-scan: headline 28; **J4 1 / 2 dashboards**, "My triage (private)" DARK; J2 0 / 4, J16 0 / 1, C9 0 / 0, X3 0 / 0 ("no Assets attribute holds a person"), all complete. **Live check 30 of 30.**
- looseends-clean was not re-checked in the browser after the upgrade.

## New demo site northwind-ops (9 Dec 2026, development 9.x)

Site `northwind-ops.atlassian.net`: free Cloud Developer Bundle (Jira, Confluence, JSM Standard, "free forever"), created 9 Dec by the human; replaces temp-now (trial ends 17 Dec, left to lapse).

- **Install:** `forge install -e development` for Jira, then Confluence: both succeed; one installation, as before.
- **First open:** console loads with the getting-started card and "No cases yet" (SQL migrations ran on first call).
- **Load demo data:** ~45 s, one pass, no errors; opens the demo case (ticket **LEOPS-9**, project **LEOPS**, space **LEDEMO**: plain keys on a fresh site).
- **Scan:** ~50 s. Every surface **complete** (24 rows, 0 not fully checked). Headline **"If abcd z were deactivated today, 36 things would break, lock or go dark (0 critical)"**: LOCKS 6, DARK 2, MISROUTES 2, ORPHANS 21, KNOWLEDGE 13; 44 findings in the severity chart. On-call rota (C2 LOCKS, 65) is the first row; graph chips present (Teamwork Graph worked with no extra step on this site).
- **What the fresh site adds beyond the demo objects:** the signup-created space "Software Development" (C4 sole admin, C1/C6 home page) and the admin's personal space (C4). Correct findings, but they inflate the headline from the demo's own set.
- **UI snags seen (for the Step 3/5 review):** "(0 critical)" in the headline; chart total (44) differs from the headline (36) with the label "Total value"; C4 rows reuse the page wording "locked to X only"; the "Scan" step header is a full-width blue bar that looks like a second button; the HR-12 placeholder reads like a value; the scan text says "in Jira" although Confluence is scanned too.
- **Leaver field:** custom field **"Person leaving"** (User Picker, single) = `customfield_10046`, added to the Default, LEOPS Kanban Bug and LEOPS Kanban Default Issue screens. Console Settings: offboarding project `LEOPS`, leaver field `customfield_10046`, runbook space `LEDEMO`; the getting-started card ticks step 3 after a reload (settings persisted). Auto-start left **off** for now. Snag: the Save buttons give no "Saved" feedback.
- **Test users:** invited `+maya`, `+priya`, `+leo` aliases (Jira, Confluence, JSM roles from the invite dialog; group confluence-users). Admin → Users shows 4 users, all "Invited" (display names are the email prefixes until the invites are accepted).
- **Gate (validator) on LEOPS:** new workflow editor → Text → transition **Done (41)** → Validate details → "Loose Ends - offboarding is ready" (no configuration) → Add → Update workflow: "Workflow updated".
- **Issue panel renders (first live sight, previously blocked by the onboarding survey on temp-now):** LEOPS-9 → apps button → Loose Ends: "abcd z · CANNOT DETERMINE · 36 object(s) flagged · 0 moved and checked · 0 to do · 0 by hand", "automation rules not checked: upload the automation export or attest that you checked them", buttons **Open in Loose Ends** and **Post summary as comment**. No survey on this site.
- **Gate blocks in the Jira UI:** status menu → Done → toast **"Transition failed. Loose Ends: not ready to deactivate abcd z: 9 item(s) still break, lock, go dark or misroute, 1 check(s) not done. Open the Loose Ends panel on this ticket."**; status stays Backlog. (Snag: the panel says "36 flagged · 0 to do" while the gate says 9 still break: different counts with no link between them.)

## Step 3 fixes live on northwind-ops (9 Dec 2026, development 9.3.0, commits 43f9c8f + 046cc4d)

- PASS: Getting-started card shows the new step "Orphan sweep tab: Run sweep now, to see what people who already left still own" (step 3, not done yet).
- PASS: Settings shows saved values as values (LEOPS, LEDEMO, 365). The leaver field is a dropdown showing "Person leaving (customfield_10046)".
- PASS: Saving "Project for walkthrough tasks" = LEOPS shows a green message. Snag: it reads "Project for walkthrough tasks when a case has no ticket saved." (label + "saved"); better "Saved: …".
- PASS: Demo case headline: "If abcd z were deactivated today, 36 things would break, lock or go dark." (no "(0 critical)").
- PASS: Severity donut "Severity (each thing counted once)" totals 36, matching the headline (was 44). "Total value" in the donut centre is the Forge DonutChart's own label.
- PASS: C4 rows read "Loose Ends Demo: abcd z is the only named space admin. Nobody else can change its permissions after deactivation."; J11 "Administrators role in LEOPS: abcd z is the only member. …"; C2 still "locked to abcd z only".
  - Note: the personal space is titled with the person's name, so its row reads "abcd z: abcd z is the only named space admin". True but awkward; acceptable.
- PASS: Issue panel on LEOPS-9: "36 flagged · 9 block deactivation". This is the same 9 the gate toast gives ("9 item(s) still break, lock, go dark or misroute").
- Not re-checked here: scan-step text "in Jira and Confluence" (shown only before a scan; covered by code review).

## Demo leaver renamed (9 Dec 2026, northwind-ops)

- Human approved. The test account's Full name and Public name were changed to "Maya Patel" at id.atlassian.com. Jira `/rest/api/3/myself` on northwind-ops returned "Maya Patel" about 15 minutes later (it still said "abcd z" right after the change).
- The demo case kept "abcd z": the case stores the name when it is created. Fix: the scan start re-reads the name (P1, tested, not deployed yet).

## Name refresh live (9 Dec 2026, northwind-ops, development after 3e49423)

- PASS: Demo case → Scan → "Scan again". After the scan the case header reads "Maya Patel" and the headline is "If Maya Patel were deactivated today, 36 things would break, lock or go dark." (LOCKS 6, DARK 2, MISROUTES 2, ORPHANS 21, KNOWLEDGE 13; donut 36).
- PASS: the Scan step text reads "We read what … owns, leads or is assigned in Jira and Confluence, …".

## Judge guide live (9 Dec 2026, northwind-ops, development after 9f9e38e + 8d8775d)

- PASS: Cases tab shows "Try Loose Ends in 3 minutes" with steps 1–2 done, step 3 "Try to close LEOPS-9" highlighted, names "Maya Patel", and the Rovo question "Is Maya Patel ready to be deactivated? What would break?" in a code block.
- PASS: LEOPS-9 → Done: toast "Transition failed. Loose Ends: not ready to deactivate Maya Patel: 9 item(s) still break, lock, go dark or misroute, 1 check(s) not done. Open the Loose Ends panel on this ticket." Status stays Backlog. Back on the card, step 3 shows **done** (the validator's marker works).
- PASS: "Run live check" from the card → step 5 **done**, "Last run: 30 of 30 planted problems found."
- Demo tidy for videos: LEOPS-9 title changed by hand to "Offboard: Maya Patel" and Person leaving set to Maya Patel (the seed wrote the old name).
- NOT RUN: step 4 (Rovo). No Rovo button in Jira or Confluence on northwind. Admin → AI and Rovo shows Rovo access on for all apps, 0 usage. home.atlassian.com/o/<org>/chat redirected to www.atlassian.com/software/rovo ("Hey Maya … Ask Rovo") with a banner "Usage-based billing started December 3, 2026". Stopped: which site it would use and whether it spends credits is the human's call.
- Snags (fixed in code after this check, not yet deployed): on long steps the step label wrapped onto its own line; the Rovo question appeared twice (in the text and in the code block).

## Rovo on northwind-ops (9 Dec 2026): not available

- Human approved asking the agent one question. Layout fix 2a8e19d deployed first.
- BLOCKED: Rovo chat does not exist on this site. Atlassian Home for northwind-ops lists Jira, Confluence, Bitbucket, JSM, Assets, Customer Service Management, Teams, Insights and Administration, with no Rovo. Jira and Confluence have no Rovo button. home.atlassian.com/o/<org>/chat redirects to the public Rovo product page ("Try Rovo"). Admin → AI and Rovo shows access on for all apps and 0 usage. Plainsight saw the same on free developer sites (its VERIFY-LOG V-167: "Rovo is disabled on this site") and proved its agent only on the Forge demo site one-atlas-xqoh (V-170–V-172).
- Not pressed: "Try Rovo" (starts an activation flow; usage-based billing banner "started December 3, 2026").
- Not tried: external MCP. Plainsight's path (V-189–V-191): admin.atlassian.com → Apps → Sites → <site> → Connected apps → <app> → Details → Tools → "Enable tools", then `claude mcp add --transport http looseends https://mcp.atlassian.com/forge/2ac8dcb6-c560-47d1-96e2-1e9af0454058` and the human's OAuth sign-in. Enabling tools changes an org setting: needs the human's yes.

## Rovo agent on one-atlas-xqoh + MCP enabled on northwind-ops (9 Dec 2026)

- Human approved both. `forge install --site one-atlas-xqoh.atlassian.net --product jira -e development` (Jira only, to stay out of Plainsight's Confluence recordings).
- **PASS (agent live):** one-atlas Jira → Rovo chat → agent picker → search "Loose" → **Loose Ends** listed. Asked "Is Maya Patel ready to be deactivated? What would break?". Trace: "Analyzing: Reviewing your question" → "Invoking tool: Get departure impact". Reply: "If Maya Patel left today, 0 things would break, lock or go dark." + empty table + "What could not be checked: None." + "Next step: Open the case in Loose Ends to approve and move ownership." No "(0 critical)" (prompt fix 8d8775d works).
- **FAIL found → fixed in code (not deployed):** the "0 … None" answer is not trustworthy. The Rovo quick scan gets one 15 s step; when it stops early it returned `partial: true` but an **empty** `notChecked`, so checks never reached were silently missing. Reproduced offline (test "a quick scan cut short says so…" failed: 0 not-checked). Fix: `analysisFor` lists unfinished scan jobs and `departureImpact` adds them to `notChecked` as "not reached" (`src/forge/rovo-core.ts`). Re-ask on one-atlas after deploy.
- **PASS (MCP exposure):** admin.atlassian.com → northwind-ops site → Site settings → Connected apps → Loose Ends (DEV) → Details → Tools → **Enable tools** → confirm. Now "Expose tools to MCP-compatible apps: Enabled".
- Claude Code: `claude mcp add --scope local --transport http looseends https://mcp.atlassian.com/forge/2ac8dcb6-c560-47d1-96e2-1e9af0454058` in `~/Work/code/looseends` → "! Needs authentication". Waiting for the human's OAuth sign-in (`/mcp`).
- Follow-up (offline): the new test was flaky in the full suite. With a 0 ms budget, a scan step could return before doing any job (the budget was checked before the first job), so the quick scan sometimes had no person and returned an error. Fix: `runScanStep` always runs at least one job per step (`src/forge/steps.ts`; test "every step does at least one job…" in `test/forge/service.test.ts`). 151 tests pass on two full runs.

## Rovo re-ask after deploy (9 Dec 2026, one-atlas-xqoh)

- Deployed 7b2da5c..f6d6a9a to development. New Rovo chat → Loose Ends agent → "Is Maya Patel ready to be deactivated? What would break?".
- **PARTIAL:** reply "If Maya Patel left today, 0 things would break, lock or go dark." + empty table + "What could not be checked: Nothing (full scan completed)." So the quick scan did finish this time, and the 0 is real for **Jira** on one-atlas (Maya Patel owns nothing there).
- **FAIL found → fixed in code (not deployed):** the install there was Jira only, so the Confluence probe failed and all 8 Confluence checks were marked "skipped, not applicable" and hidden. "Nothing (full scan completed)" was therefore an overclaim. Fix: the reason now says "Confluence isn't on this site, or Loose Ends isn't installed in it" (`src/forge/collectors/people.ts`), and the agent lists skipped checks in "not checked" too (`src/forge/rovo-core.ts`; test "Confluence that could not be read…"). Not re-checked live: Loose Ends is now uninstalled from one-atlas.
- Cleanup: `forge uninstall -i e18569b1-… --non-interactive` → "Uninstalled from the development environment in Jira on one-atlas-xqoh.atlassian.net"; `forge install list` shows no one-atlas install.
- MCP: `claude mcp list` still "! Needs authentication" (waiting for the human's `/mcp` sign-in).

## Confluence-skip fix deployed (9 Dec 2026, northwind-ops)

- Deployed 72caa6e (first `forge deploy` timed out after 30 s on Atlassian's side; the retry deployed). northwind install: Jira + Confluence, Up-to-date.
- **PASS (smoke, no regression):** Loose Ends console → Demo data → **Live check** → "Found 30 of 30 expected demo objects" (Jira and Confluence items). The table appeared only after the click, so this is a fresh run.
- **Not verified live:** the new "Confluence isn't on this site, or Loose Ends isn't installed in it" text and its listing in the Rovo answer. That needs a Jira-only install with Rovo (one-atlas-xqoh); the app was uninstalled there on purpose. Backed by the offline test only.

## MCP from Claude Code (9 Dec 2026, northwind-ops)

- Human did the OAuth sign-in (`/mcp` → looseends → Authenticate → northwind-ops). `claude mcp list` → "looseends: https://mcp.atlassian.com/forge/2ac8dcb6-… (HTTP) - ✔ Connected".
- **PASS:** headless `claude -p` in `~/Work/code/looseends`, allowed tools `mcp__looseends` only, asked for the departure impact of "Maya Patel". It called **`get-departure-impact_development`** (the dev environment adds the `_development` suffix) and got `{"person":"Maya Patel","active":true,"source":"case","partial":false,"headline":"If Maya Patel were deactivated today, 36 things would break, lock or go dark.","total":36,"critical":0, top: 15 rows with links, "notChecked":[]}`. The 36 matches the console. Nothing was changed.
- **PARTIAL:** the run did not print the full tool list (it went straight to the call), so only this one tool is confirmed over MCP.
- **Wording bug → fixed in code (not deployed):** `next` said "Rovo cannot change anything." even to an MCP client. Now "Open the case in Loose Ends to approve and move ownership. This tool is read-only: it changed nothing." (`src/forge/rovo-core.ts`; test "the next step reads right for any caller…"). 153 tests pass.
- `suggestedSuccessor` is null on every row: northwind has only one human account until the +priya/+leo/+maya invites are accepted.
- **PASS (after deploy a5534a6):** headless `claude -p` again listed all three tools (`get-case-status_development`, `get-departure-impact_development`, `suggest-successor_development`) and the departure impact for Maya Patel returned 36, `partial: false`, `notChecked: []`, next "Open the case in Loose Ends to approve and move ownership. This tool is read-only: it changed nothing."
- Test users now on northwind-ops (Jira user search, active): Maya Patel (the owner account), Leo Park, Priya Shah, Sam Rivera. The human accepted the three invites.

## Gate tamper check (9 Dec 2026, northwind-ops, after deploy b00ff0b..2d7e07c)

- Before: LEOPS-9 in Backlog; `looseends.verdict` = `{verdict: CANNOT_DETERMINE, caseId: 63afdbdc-…, open: 9, unchecked: 1}`.
- Attack, as the signed-in admin through Jira REST in the browser: PUT the property with `verdict: READY`, counts 0 and
  a forged `override {by: attacker, reason: "trust me"}` → 200; read back READY.
- **PASS:** POST transition 41 "Done" → **400** `"Loose Ends: not ready to deactivate Maya Patel: verdict is cannot
  determine. Open the Loose Ends panel on this ticket."`; status after: Backlog. The validator took the verdict from
  app storage and ignored the forged override.
- Restored the original property (200; reads CANNOT_DETERMINE again).
- Note: the counts in the message come from the property, so a tampered property can make the message less specific
  ("verdict is cannot determine" instead of "9 item(s)…"). It cannot open the gate.

## Production 4.1.0 + GitHub (10 Dec 2026)

- GitHub: private repo `vivramkrishna/looseends` created with `gh` and pushed (human's yes). Before pushing: no
  tokens or keys in tracked files or history; the only email in history is the author's git commit metadata.
- **FAIL → fixed:** first CI run on GitHub (48535500045) failed at typecheck: `src/frontend/console/index.tsx` imports
  `bench/results/latest.json`, which `.gitignore` excluded, so a fresh clone could not build. Now tracked
  (`!bench/results/latest.json`); a fresh local clone typechecks. **PASS:** CI run 48536259677 green (1 min 0 s).
- `forge deploy -e production` → **4.1.0** (minor: no new scopes since 4.0.0, so the plan's "5.0.0" estimate was
  wrong). looseends-clean and looseends-judge1 show "Up-to-date" (major 4), so no `--upgrade` was needed.
- `forge install -e production` on northwind-ops: Jira, then Confluence, both succeeded. **PASS:** production console
  loads (Jira settings → Apps shows "Loose Ends" and "Loose Ends DEV"); the card "Try Loose Ends in 3 minutes" starts at
  step 1 with the Rovo step marked "optional". Demo data not loaded in production yet (it would create LEOPS2/LEDEMO2
  next to the development demo).
- **Install link: not created yet.** Developer console → Distribution → Edit requires public vendor details
  (Company/Department*, Customer support contact*, Privacy policy*, Terms of service, "Does your app store personal
  data?"*). Waiting for the human's answers; the editor was cancelled with nothing saved (status still "Not sharing").

## Recording-site reset, sharing, V2 takes (10 Dec 2026, northwind-ops, production 4.1.0)

- Site reset before recording: development install removed from northwind-ops (Jira and Confluence); development demo
  data removed with **Remove demo data**; the trashed demo project deleted permanently, so LEOPS and LEDEMO were free
  again (`validProjectKey` → LEOPS; space LEDEMO 404). Only the production install remains.
- Developer console → Distribution: **Sharing with anyone** saved (company "Loose Ends", support = GitHub issues,
  privacy = docs/PRIVACY.md on GitHub, stores personal data: Yes). **PASS:** the installation link (Jira + Confluence)
  opens the app's page with "Get app", "For Jira, Confluence" and the permission list. Not used to install anywhere new.
- The site's personal space "abcd z" (the account's own, named before the account was renamed) renamed to "Maya Patel"
  through Confluence REST (200), so it reads correctly in the impact table.
- Production, on camera (Playwright over CDP, `video/record/scenes/app.ts`):
  - **PASS:** Load demo data finished in about 34 s and opened the case; ticket key LEOPS-9.
  - **PASS:** scan → "If Maya Patel were deactivated today, 36 things would break, lock or go dark." (LOCKS 6, DARK 2,
    MISROUTES 2, ORPHANS 21, KNOWLEDGE 13); coverage "3 not fully checked" (C1, C2, C3 partial: 1 page found by the
    graph is restricted from the admin). Rescan gave the same 36.
  - **PASS:** validator added in the workflow editor (Done transition → Validate details → "Loose Ends - offboarding is
    ready" → Add → Update workflow → "Workflow updated"). REST read-back: the LEOPS workflow's Done transition has
    exactly one validator, `…/4362ab76…/static/looseends-ready-gate` (production).
  - **PASS:** LEOPS-9 Backlog → Done → "Transition failed. Loose Ends: not ready to deactivate Maya Patel: 9 item(s)
    still break, lock, go dark or misroute, 3 check(s) not done. Open the Loose Ends panel on this ticket." Status
    stayed Backlog; the card then showed step 3 "done" without a reload of the ticket.
  - **PASS:** Run live check → "Last run: 30 of 30 planted problems found." The card turned green.
  - Note: a failed earlier take of the validator scene had left the rule saved; it was deleted in the editor (Update
    workflow → "Workflow updated") and re-added on camera, ending with one validator.
- Demo-site collaborators, so the successor step has evidence to show (Jira REST as the admin): Priya Shah and Leo
  Park added to LEOPS role `atlassian-member-role` (200); filter "LEOPS open payments" shared with Sam Rivera (201);
  LEOPS-10 "Reconcile failed card payments" (Payments, assigned Priya) and LEOPS-11 "Update the new-starter
  checklist" (Onboarding, assigned Leo) created (201). Rescan: still 36.
- **PASS:** successor suggestions with reasons: Payments (LEOPS) component lead → Priya Shah **MEDIUM · 4** "member of
  a role in LEOPS (2); 1 recent items in LEOPS (1); 1 recent items in this component (1)"; Onboarding → Leo Park
  MEDIUM · 4; filters → LOW · 3. Rows with nobody else involved say "No evidence for anyone yet."
- Decisions: three unscoped filters/dashboard → Priya one by one; personal space → Not needed ("Personal space:
  archived with the account"); LEDEMO and SD → Priya in bulk. **PASS:** Build plan → "48 change(s) in the plan"
  (12 × Move page owner, 8 × Reassign work item, 14 × Walkthrough task, 4 × Move filter owner, 3 × Add to page
  restriction, 2 × Add space admin, 2 × Change component lead, 1 × project lead, 1 × project role, 1 × dashboard,
  3 × Not needed). Load spreading gave the Payments items to Leo Park after Priya got the bulk rows.
- **PASS:** Approve plan → Run dry run → every row "ready" (space-admin and restriction rows flagged "widens access").
- **PARTIAL:** Execute (48 changes, about 72 s): every row "moved and checked" with Undo, except the two "Add space
  admin" rows (Loose Ends Demo, Software Development) → **failed** with "Not done yet: add them as space admin in Space
  settings → Permissions (link on the row), then press Retry failed." (apps can't add space admins; the row says what
  to do). Granting it from Claude's session was refused by the session's safety check, so it waits for the human.
- **PASS:** Announce, then Publish runbook to LEDEMO → "Handover: Maya Patel (2026-12-10)" in Confluence with the
  readiness, "What moved" (From → To) table.
- **PASS:** Verdict step: "Use the sample export (demo)" → "5 rule(s) read, 4 name Maya Patel" with fix steps (e.g.
  "Auto-triage new payment incidents" BREAKS: change the actor to Automation for Jira); the sample re-export →
  "reference(s) fixed (verified by re-export)". Checklist items (API tokens/integrations, on-call schedules) set N/A
  with the note "Demo: Maya is not really leaving" (true: she is the demo leaver and the site owner). Partial coverage
  rows (C1–C3: one page found by the graph is restricted from the admin) attested "Demo hidden page: covered by the
  live check (30 of 30)". Re-check now → **NOT READY: 1 item(s) still break… Loose Ends Demo: locks (high)** (the
  space-admin row above).

## READY and the gate opening (11 Dec 2026, northwind-ops, production 4.1.0)

- Human-side step (done by Claude in the browser at the user's request): Confluence → Loose Ends Demo and Software
  Development → Space settings → Users → Add people → Priya Shah, role Admin → Save → "Access added" in both.
- **PASS:** Execute step → Retry failed → the two "Add space admin" rows now read **moved and checked** (the read-back
  finds Priya as admin). Verdict → Re-check now → **READY: 48 moved and checked, 0 kept as is, 3 not needed.**
  (21 of 24 surfaces scanned completely; the 3 partial ones were attested on 10 Dec.)
- **PASS:** LEOPS-9 ticket panel: "Maya Patel READY · 20 flagged · nothing blocks deactivation · 48 moved and checked".
  Change status → Done → status **Done**, no "Transition failed" (the same validator blocked it on 10 Dec).
- Evidence: `docs/evidence/verdict-ready.png`, `docs/evidence/gate-done.png`. Recorded as the `ready` and `gate-ready`
  takes for V1 scene 17 / V2 scene 20.
- Note: the demo case is now closed READY. To show the blocked gate again, Remove demo data then Load demo data.

## "Add the gate for me" (11 Dec 2026, northwind-ops, production 4.2.0)

- Set-up: removed the Loose Ends validator from the Done transition of "Software Simplified Workflow for Project LEOPS
  (1)" through `POST /rest/api/3/workflows/update` (as Maya, the site admin), so the workflow had no gate.
- **PASS:** Console → Cases → "Try Loose Ends in 3 minutes" step 3 → **Add the gate for me** → the step reads
  *The gate is on "Software Simplified Workflow for Project LEOPS (1)"*. A fresh read of the workflow (version 5) shows
  `forge:expression-validator` with key `…/4362ab76-…/static/looseends-ready-gate` on **Done** only; the other
  transitions are unchanged. Recorded as the `add-gate` take.
- **PASS:** the re-added gate evaluates: LEOPS-9 → In Progress (204) → Done (204) with the case READY.
- Not checked live: the refusal when the workflow scheme serves other projects or another scheme uses the workflow
  (only offline tests; northwind has no shared demo workflow). The blocked case was last checked live on 10 Dec with the
  same validator.

## V3 takes: orphan sweep, continuity, settings, audit (13 Dec 2026, northwind-ops, production; the audit fix deployed the same day)

- **PASS (no orphans):** Orphan sweep → Run sweep now → "0 object(s) owned by 0 deactivated account(s)". Checked: 4
  filters, 2 dashboards, 1 project lead, 2 component leads. The site has no deactivated owner, so the rescue path was
  not shown live.
- **PASS:** Continuity → `LEOPS` → Check the team → "LEOPS: 3 of 3 people checked · 3 of 3 would leave something
  broken, locked, dark or misrouted if they left tomorrow" (Leo Park 3 blocking / 18 flagged, Maya Patel 1 / 20,
  Priya Shah 1 / 16). Took about 60 s for three people. No case was created.
- **PASS:** Audit → Verify chain → "Chain intact (108 entries)".
- **Bug found and fixed:** the Audit tab's Details column printed raw JSON with no spaces, so long payloads widened the
  table and the page scrolled sideways. Now `key: value · key: value` that wraps (`src/shared/audit-text.ts`, test
  `test/forge/audit-details.test.ts`). Deployed to production (13 Dec) and re-recorded: the table fits the page.
- Settings tab and the New case form shown as they are (no changes saved).
- Evidence: `docs/evidence/orphan-sweep.png`, `team-continuity.png`, `audit-chain.png`, `settings.png`, `new-case.png`.

## Security-fix deploy (14 Dec 2026, production 4.4.0, commit 44e93dc)

- `forge deploy -e production` (run by the human): forge lint clean, **Deployed 4.4.0**. The CLI reported the version
  eligible for the Runs on Atlassian program.
- `forge install list -e production`: northwind-ops, looseends-judge1 and looseends-clean (Jira + Confluence) all
  **Up-to-date** on major version 4, so no new scopes and no re-consent.
- What changed: dependency overrides only (css-what 8.1.0, glob 14.0.9, domutils 4.1.2; `npm audit` 0). App code is
  unchanged since the 13 Dec Audit-tab fix.
- **Not checked live** (human's instruction for this pass): the app was not opened on any site after this deploy.

## V5 "Without Loose Ends": what suspending a user actually did (15 Dec 2026, northwind-ops, filmed)

Test account **Sam Rivera** (invited, owns nothing real). Set-up as Maya (site admin), `video/record/v5-setup.ts` plus
the Automation import:
- Filter "Sam's open payments work" (id 10037, shared with LEOPS), owner moved to Sam; board "Payments team board"
  (id 36) built on it.
- Component "Payments API" (LEOPS, id 10035): lead Sam, default assignee = component lead.
- Automation flow "Auto-triage new payment work" (LEOPS only, enabled): work item created + reporter is Leo → assign to
  Priya. Imported from JSON; **the import resets the actor to "Automation for Jira"** even with "Import flow owners"
  ticked, so the actor was set to Sam afterwards (Edit → ••• → Settings → Actor → Update flow).
- **Not set up:** the Confluence page only Sam can edit. Confluence refuses a restriction that leaves out the admin who
  sets it (400 "Must include yourself in user sections"), so it can't be staged without signing in as Sam. The
  dashboard gadget and the daily filter subscription in the draft were not set up either.

Before (Sam active): LEOPS-26 (component Payments API) → **assigned to Sam**; LEOPS-27 (reported by Leo) → **assigned
to Priya** by the rule (audit log: Success).

Suspend: Atlassian Administration → Directory → Users → Sam Rivera → ••• → **Suspend access**. **There is no
confirmation dialog** and no warning about anything Sam holds; the page says "Suspended … They can't access your apps".
Jira then reports Sam `active: false`.
- Incident: while probing the menu I clicked Suspend access expecting a dialog; Sam was suspended off camera and restored
  ("Restore access", also no dialog) within a minute, before any after-test. The filmed suspend is the second one.
- Frames: the admin page shows the user's email; the recording kit now blurs any email-shaped text on the page
  (`video/record/kit.ts`, BLUR_EMAILS_JS). Checked on the first and last frames of `v5-suspend`.

After (Sam suspended):
- **MISROUTES, silently:** LEOPS-28 (Payments API) → **Leo Park**, the project's default assignee. The component API
  now reports `realAssigneeType: PROJECT_DEFAULT`, `isAssigneeTypeValid: false`. No message anywhere.
- **BREAKS, silently:** LEOPS-29 (reported by Leo) stays with **Leo Park** instead of going to Priya. The rule's audit
  log: "Some errors", "The flow actor doesn't have permission to view the event that triggered this flow". It fails on
  every new work item (both after-tickets logged it).
- **Did not break:** the Payments team board loads and its filter still runs (owner shown inactive, `owner.active:
  false`).
- Assigning LEOPS-28 to Sam is refused: 400 "User '…' cannot be assigned issues."
- **Draft claim dropped:** the draft said Jira refuses to make a deactivated account the owner of anything ("can't
  undo"). False: Jira still accepted the suspended Sam as lead of a new component (temp component, deleted at once).

Restore, then Loose Ends (production 4.4.0): new case for Sam → scan → "If Sam Rivera were deactivated today, 4 things
would break, lock or go dark": filter (J1 ORPHANS), board on it (J5 ORPHANS), Payments API (J8 MISROUTES), LEOPS-26
(J9 KNOWLEDGE). Verdict **CANNOT DETERMINE** (automation not checked: needs the export, which is uploaded on the
Verdict step, after Execute).
- The rule's JSON from the internal rule API the export uses (`GET …/pro/rest/GLOBAL/rule/{uuid}`, from the rule page;
  saved as `video/raw/automation-export-northwind.json`, not committed): `parseAutomationExport` reads 1 rule and it
  names Sam. The Export flows wizard itself still hands the file over as a browser download that Playwright doesn't
  see (no download event), as on 21 Nov.
- **Bug found and fixed (wording):** the J8 row said "New work keeps going to Sam Rivera". Filmed: Jira doesn't do that,
  it falls back to the project default. `src/engine/explain.ts` now says new work "stops reaching {name} and silently
  falls back to the project's default assignee" for J8, and "goes to someone else, or to nobody" for other MISROUTES
  rows; the README break-mode line matches. Tests: `test/engine/explain.test.ts` (2 new, 173 pass). **Needs a
  production deploy** before the V5 Loose Ends scene is re-recorded.

## 15 Dec 2026 (later): production re-checks, V5 case re-recorded, a fresh-site seed bug fixed

- **V5 case scene re-recorded on production** (deploy 2026-12-15T01:41Z, after the J8 wording fix). The J8 row now
  reads "After deactivation, new work stops reaching Sam Rivera and silently falls back to the project's default
  assignee." V5 rendered (1:54, 1920×1080).
- **looseends-judge1** (production, Jira + Confluence): console loads; **live check 30 of 30**.
- **looseends-clean** (production, Jira only, no demo data since its last removal): **Load demo data failed**:
  `400 on /rest/api/3/filter: Field 'component' does not exist or you do not have permission to view it.`
  Root cause: this site has **no Components field at all** (`GET /rest/api/3/field` lists no `components`; the
  project's components exist via `/project/{key}/components`, but JQL can't name them, and new work items came out
  with no component). judge1 and northwind-ops both list `components` (clause `component`). The seed's "LEOPS open
  payments" filter used `component = Payments`, so Jira refused it and the seed stopped at the filter step.
  A judge on such a site would have been stuck at step 2 of the guide.
- **Fix** (`src/forge/seed/index.ts`, step 4): read `/rest/api/3/field` first; with no Components field the filter
  matches `summary ~ "payment*"` instead, and the seed log says so. Test-first: `test/forge/seed.test.ts` (2 tests;
  the no-Components one failed with the same 400 before the fix). 175 tests pass, typecheck and lint clean.
- **Proved live on the same site** (development deploy, DEV install upgraded to the latest major): Load demo data
  completes (project LEOPS3); scan headline "33 things would break, lock or go dark"; **live check 18 of 18**;
  "Add the gate for me" → moving LEOPS3-9 to Done is refused: "Loose Ends: not ready to deactivate Vivek Ramakrishna:
  7 item(s) still break, lock, go dark or misroute, 1 check(s) not done." The production install on looseends-clean
  stays stuck at the filter step until production is deployed; then "Load demo data" resumes there.

## 17 Dec 2026: V5 published, playlist and end screens

- V5 https://youtu.be/CyngFkKvd24: watch page reports isPrivate false, isUnlisted false, playability OK; oEmbed 200
  signed out. Custom captions track matches `video/out/v5.srt`.
- End screens on V1–V5 (each: the public playlist plus the next video). Playlist
  https://www.youtube.com/playlist?list=PLCZxKVZXFdg8 holds V1–V5.
- Devpost project details re-read after save: V5 in the story and links, "175 unit" in the story.
- Not re-checked: production still runs the 15 Dec 01:41Z deploy, which does not have the Components-field seed fix
  (it needs `forge deploy -e production` by the human).

## 17 Dec 2026: production 4.6.0 on looseends-clean, a second seed failure

- The human deployed **4.6.0** to production (the no-Components filter fix). On looseends-clean's production install,
  Load demo data resumed at the filter step and failed again, differently:
  `400 on /rest/api/3/filter: Filter with same name already exists.`
- Root cause: Jira filter names are **unique per owner**. The DEV install's demo on the same site (15 Dec, project
  LEOPS3) already owns "LEOPS open payments", so the production demo can't use the name. A judge hits the same thing
  whenever an earlier demo's filters are still around. Second gap in the same step: it saved state only after all
  three filters, so a failure on the second or third left the earlier ones out of the case log (Remove demo data
  would not find them) and a retry tried to create them again.
- **Fix** (`src/forge/seed/index.ts`, step 4): a taken name retries as "<name> (<project key>)", then with a number;
  `st.filters` stays keyed by the plain name, so the board, gadget and live check are unchanged; filters already made
  are skipped on a retry; state is saved after each filter. Test-first: 2 tests in `test/forge/seed.test.ts` failed
  with the live error before the fix. 177 tests pass, typecheck and lint clean.
- Production **4.8.0** (human): the three filters went through (the payments one under a new name), then the next
  step failed the same way: `400 on /rest/api/3/dashboard: Dashboard with same name already exists.` Dashboard names
  are unique per owner too. Every other named object was checked: the project and space already retry with a new key,
  components and pages live inside the new project or space, and Jira allows duplicate board names.
- **Fix:** one helper (`withFreeName`) now names both the filters and the "Exec overview" dashboard; a retry after a
  gadget failure no longer makes a second dashboard. Test-first (the dashboard test failed with the live error).
  178 tests pass, typecheck and lint clean. Needs another production deploy; then Load demo data resumes at the
  dashboard step.
- Production **4.9.0** (human). On looseends-clean's production install, Load demo data **completed** (resumed at the
  dashboard step; project LEOPS2, offboarding ticket LEOPS2-9). Scan headline: "If Vivek Ramakrishna were deactivated
  today, 38 things would break, lock or go dark" (LOCKS 2, DARK 2, MISROUTES 4, ORPHANS 14, KNOWLEDGE 16; more than
  the DEV demo's 33 because the same person owns both demos). **Live check 18 of 18.** "Add the gate for me" put the
  gate on the LEOPS2 workflow; moving LEOPS2-9 to Done through the REST API was refused with 400: "Loose Ends: not
  ready to deactivate Vivek Ramakrishna: 8 item(s) still break, lock, go dark or misroute, 1 check(s) not done."
  The ticket stayed in Backlog. The judge path (docs/JUDGES.md steps 1–3 and 5) now works on a Jira-only site that
  already holds another demo.

## 17 Dec 2026: the Jira-only edition (Marketplace app 517f52ca) on looseends-clean

- Registered by the human (app `517f52ca-5678-44ed-88cf-7f98f3f227e0`, developer space "Vivek Ramakrishna Apps");
  its own `teammates` persisted query registered by Claude (201, key in `editions/jira.graph-queries.json`).
- Development install on looseends-clean Jira. The first Load demo data failed twice (F-017); fixed test-first,
  redeployed development 2.1.0, removed the half-made LEOPS4 demo with Remove demo data.
- Fresh Load demo data finished in one go (LEOPS5, ticket LEOPS5-9; Confluence skipped). Scan: "57 things would
  break, lock or go dark" (counts LEOPS2/LEOPS3 demos of the other copies on the same site, same owner). Coverage:
  every Confluence check "not on this site", 0 not fully checked; "Teamwork Graph: used for co-authors and teams".
  Verdict at scan time CANNOT DETERMINE for the automation check (J15), as designed.
- **Live check 18 of 18.** "Add the gate for me" put the gate on the LEOPS5 workflow; moving LEOPS5-9 to Done through
  the REST API was refused with 400 ("12 item(s) still break, lock, go dark or misroute, 1 check(s) not done"); the
  ticket stayed in Backlog.
- 188 tests pass, tsc clean.
