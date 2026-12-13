# Human to-do

> **Historical build record.** This was the human to-do list during the build (21 Nov – 9 Dec 2026). It is not the
> current state: see [PROJECT_STATUS.md](../PROJECT_STATUS.md).

Things only a person can do. The builder can't log in, create accounts, publish or submit.

| When | Task | Status |
|---|---|---|
| Now | Install the Forge CLI (`npm i -g @forge/cli`), `forge login` with a scoped API token, then `forge register` in this repo to replace the placeholder app id in `manifest.yml`. | done 21 Nov |
| Now | Create a public GitHub repo for this app (judges read it) and push `main`. | open |
| Day 1 | Request a **Marketplace partner account** (approval 3–7 business days). | open |
| Day 1 | Check the name "Loose Ends" (Marketplace, trademarks, GitHub, other 2026 entries). Fallbacks: Clean Exit, Exit Ledger, Last Day. Change `PRODUCT_NAME` in `src/shared/brand.ts` only. | **decided 10 Dec: keep Loose Ends** (D-069) |
| Before 17 Dec | **temp-now's Standard trial ends 17 Dec 2026** (no payment method): switch Jira/Confluence to Free or the dev site is deactivated before the 19 Dec deadline. | decided 9 Dec: let temp-now lapse (Free would remove page restrictions and freeze roles/permissions); the demo moves to a new free developer site (next row) |
| 9 Dec | Create a free **Cloud Developer Bundle** site (http://go.atlassian.com/cloud-dev) with the Atlassian account that owns the Forge app; neutral site name; answer Jira's onboarding survey once; tell Claude the URL. | done 9 Dec: **northwind-ops.atlassian.net** (dev app installed, demo loaded, Person leaving field, validator on LEOPS Done, +maya/+priya/+leo invited) |
| 9 Dec | Accept the three invites in Gmail (`+maya`, `+priya`, `+leo`) and give each a display name (suggested: Maya Patel, Priya Shah, Leo Park), so successors show names, not email prefixes, in the app and the videos. | done 9 Dec: Leo Park, Priya Shah, Sam Rivera (the owner account is Maya Patel) |
| Day 1 | Dev site with Jira, Confluence, JSM and Rovo; a clean second site; a `forge site provision` demo site. | clean second site done (`looseends-clean`, Jira only, Standard trial); JSM/Rovo and demo site open |
| Day 1 | (2 of 4 done 21 Nov by the builder: invited `+maya`/`+priya` aliases; accept the invites in Gmail to give them names and log in as them for real activity.) Create **4 test accounts** on the dev site (email aliases) and generate real activity as them: comment on issues, co-edit pages, join 2 teams. Needed for the video and spikes S3/S5. | open |
| Now | Dev site: temp-now.atlassian.net (Jira, Confluence, JSM, Assets). App installed in development, 21 Nov. | done 21 Nov |
| Phase 0 | Register the persisted Cypher queries from the browser console (plan §15.3) for the dev app id. | done 21 Nov (builder, via your browser session) |
| Phase 0 | S12: create 3 automation rules (actor / assign / notify a test user), export all rules, give the file to the builder. | mostly done 21 Nov: the builder made one flow covering actor/owner/assign/condition and read it via the rule API. Still useful: download one real "Export flows" file into the repo to confirm the wrapper shape. |
| Phase 0 | Current vote counts for AX-1166, ACCESS-720, JRACLOUD-84848, JRACLOUD-47656 for the README and video. | open |
| Phase 0 | Ask 2–3 Jira admins: "Would this have saved you time last time someone left? What did you miss?" | open |
| Phase 2 | Run `forge deploy -e production` once, then `forge install --site looseends-clean.atlassian.net --product jira -e production` (early install-path check; the builder's sandbox refused the production deploy). | done 21 Nov (deploy by the human, install by the builder) |
| Phase 4 | Add the validator to the demo offboarding workflow on the dev site (for the video). | done 21 Nov for LESP and LEOPS (builder) |
| Phase 4 | Answer Jira's "What kind of work do you do?" survey once on temp-now (it blocks every work item page), then open LEOPS-9 and check the Loose Ends panel renders (status, counts, buttons). | open |
| Phase 5 | Stopwatch the manual baseline once (plan §19.3). | open |
| Phase 5 | Turn on Rovo for the temp-now org (admin.atlassian.com → Rovo, if the plan allows), then ask the *Loose Ends* agent "What breaks if I leave on Friday?" and "Is the offboarding for LEOPS-9 ready?". | open |
| Phase 5 | "Done when" check: someone who has never seen the app follows docs/JUDGES.md on a clean site with Confluence and reaches the headline + the locked page unlocked in under 3 minutes. (looseends-clean has no Confluence.) | open |
| Before the video | Reset the demo on temp-now: **Remove demo data**, then **Load demo data**, so everything starts owned by you again. Re-add the validator to the new project's workflow. | reset done 21 Nov by the builder (new demo project **LEOPS2**, ticket LEOPS2-9; live check 30/30). Still open: add the validator (and, if wanted, the condition) to the LEOPS2 workflow |
| Phase 6 | ~~`forge deploy -e production`~~ (done 21 Nov: version 3.0.0, looseends-clean upgraded, console loads with all tabs). Install the production app on **two fresh demo sites with Confluence** (1 of 2 done 21 Nov by the builder: looseends-judge1, live check 30/30; still needed: a second site, ideally run by someone new to the app) (e.g. `forge site provision` or new free sites) and follow docs/JUDGES.md exactly; tell the builder every snag. (The builder ran it on looseends-clean, Jira only, development install: passes after fixes.) | open |
| Phase 6 | Two install swaps on the Codegeist developer forum thread. | open |
| Phase 6 | Clean up the load-check data on temp-now when no longer needed: project LELOAD (200 items), filters "Load check filter 1–70", dashboards "Load check dashboard 1–30" (all owned by Maya). | open |
| Phase 6 | Re-scan rivals. | done 21 Nov (builder); notes kept outside this repo |
| P1 run | Sign in as Maya (`+maya`), open Jira → Apps → **Incoming handovers** and Accept / Decline an item an admin planned for her in an **announced** case; check the admin sees "declined" on the Successors row. | open |
| P1 run | Add the workflow condition *Loose Ends - offboarding is ready* to a transition and check it hides until READY. | open |
| P1 run | Create one filter subscription for a group (filter → Details → New subscription) owned by the demo leaver, scan, and check a J2 finding appears. | open |
| P1 run | Auto-start test leftovers on temp-now: settings point at `customfield_10041` ("Incident manager") as a stand-in leaver field with auto-start on for LEOPS2; work item LEOPS2-10 and an auto-started case for Maya. Create a real "Person leaving" user field (or turn auto-start off) before the video. | open |
| P2 run | Production needs a deploy with new scopes (Assets, whiteboards, databases): `forge deploy -e production --approve MAJOR_VERSION_RULE`, then `forge install --upgrade` on each production site (admins re-consent). | done 21 Nov (4.0.0, both sites upgraded; judge1 checked: live check 30/30) |
| P2 run | Test objects on temp-now: Assets schema **LEASSET** (Laptop "Demo laptop LE-001" owned by you) and the whiteboard "Payments architecture sketch" in LEDEMO. Keep them for the video (they show X3 and C9) or delete them. | open |
| P2 run | Try a role-change case from the UI (New case → "They are moving teams"), and the MCP server from an MCP client once Rovo is on. | open |
| **Very last** | Marketplace listing (listed app id; register the persisted graph queries for it too). **Only after the video is recorded and you have verified everything.** | on hold by decision |
| Phase 7 | Record and upload the video; submit on Devpost by 19 Dec 2026. | open |
