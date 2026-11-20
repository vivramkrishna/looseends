# Verify log

Every `⚠ VERIFY` item from the build plan. None can be answered offline: each needs the dev site (Phase 0 spikes). Record the answer, the date and the raw response file in `test/fixtures/api/` (sanitized).

| Item | Spike | Question | Status | Answer / fixture |
|---|---|---|---|---|
| V3 | S4 | `PUT /rest/api/3/dashboard/bulk/edit` needs `extendAdminPermissions: true`? | open | |
| V4 | S5 | Page owner change: dedicated endpoint, or `PUT /wiki/api/v2/pages/{id}` with body? Does it create a version? | open | |
| J3 | S4 | `GET /rest/api/3/dashboard/search` accepts `accountId`? | open | |
| J4 | S4 | Where a gadget's filter id lives (item properties) | open | |
| J7 | S9 | Project default assignee field (`assigneeType: PROJECT_LEAD`) | open | |
| J8 | S9 | `GET /rest/api/3/component?projectIdsOrKeys=` exists and pages | open | |
| J10 | — | User-picker schema ids (`userpicker`, `multiuserpicker`, team-managed "people") | open | |
| J10 | — | Multi-user field update syntax (`update` remove/add) | open | |
| J12 | — | Permission holder `holder.value` vs `holder.parameter` | open | |
| J14 | S10 | JSM JQL `approver = X AND approval = pending()` | open | |
| J16 | — | Issue security scheme level members endpoint | open | |
| C1 | S5 | v2 page `ownerId` field name | open | |
| C2/C3 | S5 | `PUT/DELETE /wiki/rest/api/content/{id}/restriction/byOperation/{op}/user?accountId=`; read inheritance from ancestors | open | |
| C4 | S6 | `POST /wiki/rest/api/space/{key}/permission` body; delete by permission id | open | |
| C5 | — | Personal space key format (`~accountId`?) | open | |
| C7 | — | `GET /wiki/api/v2/tasks?assigned-to=&status=incomplete` parameter names | open | |
| C9 | — | Whiteboard `ownerId` | open | |
| Users | — | `GET /rest/api/3/user/bulk` max ids per call | open | |
| Eligibility | — | Confluence space permission check endpoint | open | |
| Activity | — | Cost of `assignee was X DURING (-90d, now())` | open | |
| J15 | S12 | Real automation export keys for actor/owner/components; rule URL pattern; current Export menu path | open (parser works on a synthetic sample) | |
| J6 | — | Board URL pattern (company- vs team-managed) | open | |
| §10 | S7 | `app.compatibility` with Confluence optional; one install link | open | |
| §10 | — | `forge lint` on the draft manifest; scope for each write; SQL module shape; issue panel icon and display conditions | open | |
| §10 | S11 | Workflow validator return shape and time limit; `jira:workflowCondition` | open | |
| §14 | — | Forge SQL limits (row size, MEDIUMTEXT, transactions, sequence generation) | open | |
| §16 | S14 | UI Kit: UserPicker, DynamicTable, charts, file input | open | |
| §16.2 | — | JSM internal comment property (`public: false`) | open | |
| §17 | — | `POST /rest/api/3/issue/{key}/notify` | open | |
| §18 | S13 | Demo site users; can an invited (pending) user own a filter / lead a component; `POST /rest/api/3/project` template keys; authenticated share allowed; `DELETE /rest/api/3/project` goes to trash | open | |
| V12 | S2 | Persisted Cypher relationship names (`atlassian_user_owns_confluence_page`, …) before registering | open | |
