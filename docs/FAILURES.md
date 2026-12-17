# Failures

Append-only. Wrong behaviour → root cause → fix → measured effect.

### F-001 (2026-11-20) Well-evidenced successors defaulted to "needs walkthrough"
- **Behaviour:** dev benchmark, REST + GRAPH: "needs walkthrough" precision 0.470 (118/251). 51 C1 rows and 43 J3 rows proposed a walkthrough although the intended successor had a co-author or share tie.
- **Root cause:** the load penalty (−0.5 per item over 10) was part of the points used for confidence, so a busy successor fell below 4 points.
- **Fix:** confidence uses evidence points only; ranking keeps the penalty (D-006).
- **Effect:** dev walkthrough precision 0.470 → 0.682 (118/173); recall unchanged 1.000 (118/118); top-3 unchanged 0.975.

### F-002 (2026-11-20) Report-only blocking findings could not be resolved without skipping the owner move
- **Behaviour:** dev verdict scenarios with everything verified reached READY in only 24 of 1,200 scenarios; 83 cases stayed NOT READY on "dark (medium)".
- **Root cause:** C5 (personal-space page) and J14 (pending approval) had no fix action; only "Keep as is" on the row cleared them, and that also cancels the row's PAGE_OWNER move.
- **Fix:** both get a MANUAL fix action the admin attests (D-007).
- **Effect:** READY scenarios 24 → 492 of 1,200 on dev; verdict safety stayed 1.000.

### F-003 (2026-11-20) Automation "assign" and "notify" hits classified as plain references
- **Behaviour:** unit test on the sample export: rules 910003/910004 came out as `references` instead of `assigns`/`notifies`.
- **Root cause:** the classifier used the nearest `type` key, which was the value wrapper `{type: "ACCOUNT_ID"}` inside the action.
- **Fix:** use the nearest enclosing type that matches assign/notify/condition (D-019).
- **Effect:** sample export yields the 4 expected findings (2 BREAKS, 1 MISROUTES, 1 STALE).

### F-004 (2026-11-20) Severity reasons pointed at facts that may not exist
- **Behaviour:** I-4 property test failed: `R_USED_BY` pointed at `obj:<filter>.usedBy` when the link was only recorded on the dashboard's `uses`; `R_PRIVATE_USED` pointed at an absent `shares`.
- **Fix:** point at the edge that exists (the consumer's `uses`, else the filter's `usedBy`).
- **Effect:** I-4 passes (150 random snapshots) plus a unit test for the `usedBy`-only case.

### F-005 (2026-11-20) Benchmark counted an attested automation check as unsafe READY
- **Behaviour:** dev verdict safety 0.999 (1199/1200).
- **Root cause:** the scenario dropped the automation export, had the admin attest "checked by hand", but the truth still counted the planted rule as unfixed: a dishonest attestation.
- **Fix:** scenarios model honest attestations (D-015); the limitation is stated in BENCHMARK.md. Engine unchanged.
- **Effect:** 1.000 (1200/1200) with 492 READY scenarios.

### F-006 (2026-11-21) Clicking a ProgressTracker stage froze the Jira page
- **Behaviour:** on temp-now, clicking the "Execute" stage in the case stepper hung the page (renderer unresponsive for 30 s+; reload needed).
- **Root cause:** not isolated. Stage `onClick` handlers were the only difference from step buttons, which worked.
- **Fix:** stepper is display-only; a button group switches steps (D-034).
- **Effect:** step switching worked on the next live run (Verdict → Execute → Undo all).

### F-007 (2026-11-21) Read-back of a moved private filter aborted the execute step
- **Behaviour:** first live Execute: "Something went wrong (404 on /rest/api/3/filter/10004)". The owner change had gone through; nothing else ran.
- **Root cause:** after the move, the filter is someone else's private filter, invisible to an admin unless `overrideSharePermissions=true` is passed. The verify read threw, and the runner let a verify exception escape the batch.
- **Fix:** FILTER_OWNER reads pass `overrideSharePermissions=true`; `verifyWithRetry` catches errors so a failing read-back fails that item only. The fake Jira now hides others' private filters like Jira does; a runner test covers a throwing verify.
- **Effect:** the re-run verified item 1 through the idempotent path (no second write) and moved the other 15: 16/16 VERIFIED.

### F-008 (2026-11-21) C4 "sole space admin" never fired on a real site
- **Behaviour:** live check missed C4 LEDEMO although only the admin had been added to the new space.
- **Root cause:** Confluence lists app accounts as space admins (Chat Notifications, Microsoft Teams for Confluence Cloud, and Loose Ends itself). `soleLeaver` counted them as other people.
- **Fix:** sole-holder rules ignore app accounts (D-037); engine test with app admins.
- **Effect:** live re-scan found C4 for LEDEMO, MFS and the personal space; benchmark unchanged (dev recall 1.000 on every surface, verdict safety 1.000, holdout gate passed).

### F-009 (2026-11-21) Confluence task from the demo seed has no assignee
- **Behaviour:** C7 found 0 tasks; `GET /wiki/api/v2/tasks` lists every task on the site with `assignedTo: null`, including the seeded one whose body mentions the leaver.
- **Root cause:** a mention inside a task created through the API does not set the assignee (the editor sets it).
- **Fix:** none in code; the demo no longer expects C7 (D-039). C7 stays for tasks assigned in the editor.
- **Effect:** live check expects 30 rows and finds them all.

### F-010 (2026-11-21) Demo seed fails on a brand-new site: the admin loses access to the new project
- **Behaviour:** on looseends-clean, "Load demo data" created LEOPS and 5 work items, then every create answered 403 "You do not have permission to create issues in this project" (later 400 "Field 'assignee' cannot be set"). The admin's own browser session hit the same.
- **Root cause:** on a fresh site the new project's Administrators role was empty; a few seconds after creation the default permission scheme applied and the creator lost Browse projects. temp-now had a group in that role, which hid the problem.
- **Fix:** the seeder adds the admin to the Administrators role right after creating the project, and retries refused creates (D-054). Adding the admin by hand restored Browse at once.
- **Effect:** seeding finished; live check 18 of 18 on the Jira-only clean site.

### F-011 (2026-11-21) Retrying the demo seed duplicated work items
- **Behaviour:** after F-010's failure, "Continue loading demo data" created LEOPS-7/8/9 as copies of items already made.
- **Root cause:** seed state was saved after a whole pass of three items, so items created before a failure in the same pass were not recorded.
- **Fix:** save after every created object (D-054).
- **Effect:** no duplicates on the next run; removal tracks every object.

### F-012 (2026-11-21) Remove, then Load demo data, failed for 60 days
- **Behaviour:** after Remove demo data, Load demo data stopped: "A project with that name already exists. Project 'Loose Ends Demo Ops' uses this project key."
- **Root cause:** a removed project sits in Jira's trash for 60 days and keeps its key and name.
- **Fix:** the seeder tries LEOPS, LEOPS2, … (and the same for the space) and records the key it used (D-061).
- **Effect:** reload on temp-now created LEOPS2; live check 30 of 30.

### F-013 (2026-11-21) Remove demo data stopped at a 403 on a work item
- **Behaviour:** "You do not have permission to delete issues in this project" on LEOPS-9, after a live test had moved the project lead to Maya.
- **Root cause:** removal deleted objects one by one and treated any refusal as fatal, although deleting the project removes its work items anyway.
- **Fix:** refusals on work items, components and boards are skipped when the project is still to be removed; other refused objects are listed for deletion by hand (D-061).
- **Effect:** removal finished; the project went to the trash.

### F-014 (2026-11-21) Confluence errors read "[object Object]"
- **Behaviour:** undo of a page owner change said "404 on /wiki/api/v2/pages/1048578: [object Object]".
- **Root cause:** Confluence v2 returns `errors` as a list of objects; the error text joined them as strings.
- **Fix:** use each error's `detail`, `title`, `message` or `code`.
- **Effect:** test `http error text`; message now "…: Page 1 was not found".

### F-015 (2026-12-13) Audit tab scrolled the page sideways

- **Behaviour:** the Details column printed each payload as raw JSON with no spaces; long payloads (scan coverage,
  item hashes) could not wrap, so the table grew wider than the page and the admin page scrolled sideways.
- **Root cause:** `JSON.stringify(payload)` straight into the cell.
- **Fix:** `auditDetails()` (`src/shared/audit-text.ts`): `key: value · key: value`, spaces after commas, capped at 300.
- **Effect:** test `test/forge/audit-details.test.ts`; re-recorded live 13 Dec, the table fits.

### F-016 (2026-12-13) Deploy failed: node:crypto in the console bundle

- **Behaviour:** `forge deploy` stopped with "Reading from node:crypto is not handled by plugins".
- **Root cause:** the first version of `auditDetails()` lived in `src/shared/audit.ts`, which hashes with
  `node:crypto`; importing it from the console pulled that into the browser bundle.
- **Fix:** moved it to its own module with no imports; the console imports only types from `audit.ts`.
- **Effect:** deploy passed the same day. Rule kept: browser code imports types only from modules that use Node APIs.

### F-017 (2026-12-17) Demo seed failed on the Jira-only listed app: Jira not settled yet
- **Behaviour:** on looseends-clean (development install of the Jira-only edition, app 517f52ca), Load demo data
  stopped with 400 "You must have the browse project permission to view this project" on the board lookup right after
  the project was made. Continue loading then made four work items and stopped with 404 "Issue does not exist or you do
  not have permission to see it" on the comment for LEOPS4-4, and the next call hit Forge's 25 s limit.
- **Root cause:** Jira lags just after a create: the creator's new Administrators role and a new work item take a few
  seconds to become visible. The same calls answered 200 from the admin's browser moments later. The item step also
  posted a comment before recording the item, and did not watch the clock between items, so retries pushed one call
  past 25 s.
- **Fix:** the board lookup and comments retry those two answers (2 s, then 4 s); an item is recorded before its
  comment, and a comment that didn't post is posted first on the next call; the item step stops when the call has
  used its 10 s budget. Test-first: 4 tests failed with the live errors.
- **Effect:** after removing the half-made demo, Load demo data finished in one go; live check 18 of 18; the gate
  blocked LEOPS5-9.
