# Human to-do

Things only a person can do. The builder can't log in, create accounts, publish or submit.

| When | Task | Status |
|---|---|---|
| Now | Install the Forge CLI (`npm i -g @forge/cli`), `forge login` with a scoped API token, then `forge register` in this repo to replace the placeholder app id in `manifest.yml`. | done 21 Nov |
| Now | Create a public GitHub repo for this app (judges read it) and push `main`. | open |
| Day 1 | Request a **Marketplace partner account** (approval 3–7 business days). | open |
| Day 1 | Check the name "Loose Ends" (Marketplace, trademarks, GitHub, other 2026 entries). Fallbacks: Clean Exit, Exit Ledger, Last Day. Change `PRODUCT_NAME` in `src/shared/brand.ts` only. | open |
| Before 17 Dec | **temp-now's Standard trial ends 17 Dec 2026** (no payment method): switch Jira/Confluence to Free or the dev site is deactivated before the 19 Dec deadline. | open |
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
| Phase 6 | Two install swaps; Marketplace listing (listed app id; register persisted queries for it too); re-scan rivals. | open |
| Phase 7 | Record and upload the video; submit on Devpost by 19 Dec 2026. | open |
