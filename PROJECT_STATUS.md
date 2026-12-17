# Loose Ends: project status

_Created 2026-11-27 by Claude. Updated 2026-12-17 (V5 public on YouTube; see the first section). Single source of truth for resuming without chat history._

## 17 Dec 2026 (Claude): Marketplace listing, free Jira-only edition (in progress)

Human: list on Marketplace, free, for the extra credit; the Devpost bonus stays Teamwork Graph (17 Dec). Facts: Atlassian lists Jira + Confluence Forge apps as paid
only, and an app submitted for listing can't be shared by link (docs checked 17 Dec), so the listing is a second app.
- [x] `scripts/edition-jira.ts` builds `editions/jira/` (git-ignored): same code, no Confluence scopes, no
  `app.compatibility`, Jira-only Rovo description, own app ID (dummy until registered; saved to `editions/jira.app-id`),
  optional `editions/jira.graph-queries.json` for the listed app's own `teammates` query key (D-028: keys are per app).
  Tests: `test/scripts/edition-jira.test.ts` (6). Full suite 184, tsc clean.
- [x] No code change needed for Jira-only: `people.ts` marks Confluence surfaces not applicable when the probe fails;
  the verdict counts that as covered; the runbook step points at CSV; the seed skips Confluence.
- [x] Listing images `docs/marketplace/` from `video/listing/render.mjs` (Jira-only shots: gate, successors, team,
  orphans; crops kept clear of Confluence text). Listing copy and scope reasons: `docs/submission/MARKETPLACE.md`.
- [x] Human registered and deployed the edition: app **517f52ca-5678-44ed-88cf-7f98f3f227e0** (`editions/jira.app-id`).
  A second registration, 10937b65-246c-4485-a740-ef98d29f2b01, is unused (the human may delete it in the console).
- [x] Claude registered its `teammates` query (key in `editions/jira.graph-queries.json`), deployed development 2.1.0,
  installed on looseends-clean Jira. Seed bug F-017 found and fixed (shared code: it also helps the judges' app).
  Demo loads, live check 18/18, gate blocks (VERIFY-LOG 17 Dec, Jira-only edition). Tests 188; README/site/DEVPOST.md
  updated (the Devpost story itself still says 178).
- [x] Edition production 2.1.0 deployed by the human (17 Dec), with the graph key and F-017.
- [ ] Human: production deploy of the judges' app (the safety check refuses Claude's):
  `cd /home/vivek/Work/code/looseends/editions/jira && npx forge deploy -e production` (edition, with the graph key and
  F-017) and `cd /home/vivek/Work/code/looseends && npx forge deploy -e production` (judges' app, F-017).
- [x] Claude: developer console (as notimportantupdatesonly@, via the account picker; Chrome's default Atlassian
  account is a different one) → app 517f52ca → Distribution: **Sharing with anyone**, Jira, company "Loose Ends",
  support = GitHub issues, privacy = PRIVACY.md, stores personal data Yes (same as the judges' app). Developer Space
  is already public on Marketplace (vendor 397066942); its only open prompt is Forge billing payment details (human
  only, not needed inside the free allowance).
- [!] Marketplace sign-in in Chrome stops on an error page at `marketplace.atlassian.com/SetCST` (tried three ways,
  17 Dec). The human signs in to marketplace.atlassian.com/manage as notimportantupdatesonly@ once; then Claude
  continues.
- [ ] Claude: create the listing from `docs/submission/MARKETPLACE.md` with `docs/marketplace/` images; Privacy &
  Security tab; submit; record the review ticket in MARKETPLACE.md, README and here.
- Devpost: the bonus stays "Best apps with Teamwork Graph integration" (human, 17 Dec). Don't put the Marketplace link
  into Devpost's bonus field.

## 17 Dec 2026 (Claude): V5 public, playlist, end screens

- [x] **V5 is Public**: https://youtu.be/CyngFkKvd24 (watch page: isPrivate false, isUnlisted false, playable). Title and
  description from FINAL-CHECKLIST, custom thumbnail, in the playlist, not made for kids, no paid promotion, altered
  content No, English, Science and technology. End screen imported from V1 (playlist + judge walkthrough). V5 links are
  in README, docs/index.html (V5 card), DEVPOST.md and VIDEOS.md (committed 17 Dec).
- [x] **Public playlist** "Loose Ends · Codegeist 2026": https://www.youtube.com/playlist?list=PLCZxKVZXFdg8 (V1→V5),
  linked from README, VIDEOS.md and the site.
- [x] **End screens** on V1 (playlist + V2), V2 (playlist + V3), V3 (playlist + V4), V4 (playlist + V1), V5 (from V1).
- [x] V5 captions: our own `v5.srt` is the published English track (first cues checked against the file), along with
  YouTube's automatic track.
- [x] Devpost project details saved 17 Dec: V5 link added to the story links line, "175 unit" in the story, V5 as the
  8th try-it link (re-read from the edit page afterwards). Devpost's public page is behind a bot check, so curl cannot
  verify it; check it in a browser.
- [x] **Production 4.9.0 (01:18:28Z) is live on looseends-clean** with both taken-name seed fixes (filters 6f0a0ba,
  dashboard 52a6e1e; 178 tests). The demo loads, the live check finds 18 of 18, and the gate blocked LEOPS2-9 (production
  log 01:20:58Z "gate LEOPS2-9: blocked"). Details in the "later" section below and VERIFY-LOG (3e578a1). 4.6.0 and 4.7.0
  had been built before the fixes: their failures were thrown at seed/index.ts:200, the old plain-name POST.
- [x] Devpost story test count updated to "178 unit" (re-read after save).
- [!] **Still the human's:** Devpost Additional info (submitter type, country, province N/A, organization N/A, bonus
  prize: recommend Best apps with Teamwork Graph integration, two survey ratings, three eligibility boxes) → Save →
  Submit. Next action after that: add nothing; optionally re-check looseends-judge1 production before 21 Dec.

## 17 Dec 2026, later (Claude): 4.6.0 checked on looseends-clean; second seed bug fixed

- [x] Human deployed **4.6.0** to production. Load demo data on looseends-clean production then failed with
  "Filter with same name already exists" (the DEV demo on that site owns the same filter names). Fixed test-first,
  details in docs/VERIFY-LOG.md (17 Dec). 177 tests.
- [x] Human deployed 4.8.0: filters now pass; the dashboard step failed with the same kind of name clash. Fixed the
  same way (shared `withFreeName` helper), all other named objects checked. 178 tests.
- [x] Human deployed **4.9.0**. looseends-clean production: Load demo data completed (LEOPS2, ticket LEOPS2-9), scan
  38 items, **live check 18 of 18**, gate added, moving LEOPS2-9 to Done refused (stays Backlog). See VERIFY-LOG 17 Dec.
- Console URL (production): https://looseends-clean.atlassian.net/jira/settings/apps/2ac8dcb6-c560-47d1-96e2-1e9af0454058/4362ab76-8e5d-4339-8f42-95f968dd68e7
- The site's Jira trial shows "5 days left" (bill 21 Dec).

## 17 Dec 2026 (Claude): V5 uploaded, Public

- [x] **V5 live: https://youtu.be/CyngFkKvd24** (Public, oEmbed confirms). Uploaded `v5-upload.mp4` (the CRF 25 copy,
  8 MB) through Claude in Chrome; the daily limit from 15 Dec had cleared. Title and description from FINAL-CHECKLIST V5
  plus a line pointing at the site; thumbnail `docs/images/videos/v5.jpg`; playlist "Loose Ends · Codegeist 2026"; not
  made for kids; no paid promotion; AI use "No" (the narration voice is synthetic, but none of YouTube's listed cases
  apply); video language English (not set as the channel default).
- [x] Links filled: `scripts/fill-links.ts v5=…` (README, VIDEOS.md, DEVPOST.md); V5 card in `docs/index.html`.
- [x] **Captions:** `video/out/v5.srt` uploaded with timing in the subtitle editor and published ("English subtitles
  published"); YouTube's automatic track stays alongside it.
- Still open from 15 Dec: `forge deploy -e production` for the seed fix (human), Devpost Additional info (human), then
  add the V5 link to the Devpost story and try-it links.

## 15 Dec 2026, evening (Claude): "do all of these" pass (V5, Devpost, production checks, seed fix)

Human: "DO ALL OF THESE" (V5 finish + upload, Devpost form, pre-submit check, push, optional items).

**Done:**
- [x] Production deploy at 2026-12-15T01:41Z had the J8 wording fix. `v5-case` re-recorded (the first run was killed
  while encoding; re-encoded from the saved frames with `record/encode.ts v5-case`); `edit/build.ts v5`; rendered
  `video/out/v5.mp4` (1:54). Upload copy (CRF 25, 8 MB, SSIM 0.997 vs the render) in the session scratchpad only.
- [x] **Devpost project created and filled** (draft): https://devpost.com/software/loose-ends-h83unt (manage URL
  `devpost.com/submit-to/31572-…/manage/submissions/1349998-loose-ends`). Overview (name, pitch, thumbnail), Project
  details (story, 15 built-with tags, 7 try-it links, V1 video, 9 gallery images with captions) saved. Additional info
  filled in the human's Chrome tab but **not saved** (Devpost won't save until the human's required fields are in).
- [x] looseends-judge1 production: live check 30/30.
- [x] **Bug found on looseends-clean (production): Load demo data failed** (site has no Components field; the seed's
  filter JQL named `component`). Fixed test-first (`src/forge/seed/index.ts` step 4, `test/forge/seed.test.ts`), 175
  tests. Proved live on looseends-clean's DEV install: seed completes, live check 18/18, gate blocks LEOPS3-9.
  Details in docs/VERIFY-LOG.md (15 Dec, later). Test counts 173→175 in README, index.html, DEVPOST.md.
- [x] Rovo agent and MCP were already checked live on 9 Dec (DEVPOST bonus sections); the old tracker lines are stale.

**Blocked on the human [!]:**
1. **YouTube "Daily upload limit reached"** (other videos went up today). V5 upload needs the channel's one-time phone
   verification (Studio → Settings → Channel → Feature eligibility, or the "Verify" link in the upload dialog) or a 24 h
   wait. Verification also makes description links clickable.
2. **`forge deploy -e production`** for the seed fix (safety check refuses it for Claude). No new scopes.
3. **Devpost Additional info:** submitter type, country, Canada province ("N/A"), organization ("N/A"), bonus prize
   (recommended: Teamwork Graph), two survey ratings, three eligibility checkboxes, then Save; then Submit.

**Next action:** after (1): upload `v5-upload.mp4` (re-make with the ffmpeg line below if the scratchpad is gone),
title/description from FINAL-CHECKLIST V5, captions `video/out/v5.srt`, thumbnail `docs/images/videos/v5.jpg`, Public →
`npx tsx scripts/fill-links.ts v5=… devpost=https://devpost.com/software/loose-ends-h83unt` → V5 card in docs/index.html
→ add the V5 link to the Devpost story and try-it links → push. After (2): re-run Load demo data on looseends-clean
production (it resumes at the filter step) and its live check.
`ffmpeg -i video/out/v5.mp4 -c:v libx264 -preset slow -crf 25 -tune stillimage -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart v5-upload.mp4`

## 15 Dec 2026 (Claude): repo About, landing page, README parity with Plainsight

Human: "keep here in the right install link and also youtube link … see plainsight for reference … readme or docs or
presentation or whatever".
- [x] **GitHub Pages** on (main, `/docs`, `docs/.nojekyll` so Markdown with `{{…}}` tokens isn't run through Jekyll):
  **https://vivramkrishna.github.io/looseends/** = `docs/index.html`, one self-contained page (no outside fonts or
  scripts): Install button (production install link), demo video, how it works, measured numbers (544/544, 24 surfaces,
  48/48 read back, 173 tests), video cards V5/V2/V3/V4, three screenshots, doc links.
- [x] Repo About: website = the Pages URL (GitHub allows one link, so the page carries both install and videos);
  description ends "Install link and videos on the website"; topics + `people-ops`, `atlassian-forge`.
- [x] README top like Plainsight's: Install and YouTube badges, one line "Install · Videos · Try it in 3 minutes · Site",
  a thumbnail table of V2/V5/V3/V4 (V5 uses `{{YOUTUBE_V5}}` until uploaded), `[install-link]` reference at the end;
  tests badge 173. DEVPOST.md "Try it out" + quick links get the site and V5.
- [ ] After V5 upload: `npx tsx scripts/fill-links.ts v5=…` (README, VIDEOS.md, DEVPOST.md) and point the V5 card in
  `docs/index.html` (id `v5`) at the YouTube URL.
- Not done (Plainsight had them): a YouTube playlist; end screens.

## 15 Dec 2026 (Claude): Atlassian account renamed to the real name

Human: "change the name from Maya Patel to Vivek Ramakrishna in Atlassian". Done on id.atlassian.com → Profile and
visibility: **Full name and Public name are now "Vivek Ramakrishna"** (both confirmed by Atlassian's "You've updated…"
messages and still showing after a page reload). This was the recommendation from 14 Dec (the Marketplace install page
shows "By <account name> (<company>)", and partner verification checks a real identity).
Knock-on effects (nothing changed for these yet):
- Products pick the new name up after a short delay (on 9 Dec, Jira `/myself` took about 15 min).
- The northwind-ops demo case (LEOPS-9) shows the new name after a rescan ("If Vivek Ramakrishna were deactivated
  today…"). Videos already recorded keep "Maya Patel". Any new recording of the owner's case shows the real name.
- Docs and scripts that say "Maya Patel" (README, DEVPOST.md, video/scripts/v1, v3, v5, shots JSON, VERIFY-LOG) describe
  the recorded demo persona; they were left as they are. The owner's personal space on LEDEMO is still named "Maya Patel".

## 15 Dec 2026, later (Claude): V5 filmed live; one wording bug fixed, waiting on a production deploy

Human: "Yes, do V5" (deactivate a test user on northwind-ops and film what breaks).

**Done:**
- [x] Set-up on northwind-ops as Maya: filter "Sam's open payments work" (10037) owned by **Sam Rivera** behind
  "Payments team board" (36); component "Payments API" (10035) led by Sam, default assignee = lead; automation flow
  "Auto-triage new payment work" (actor Sam, LEOPS, enabled). Script: `video/record/v5-setup.ts`.
- [x] Filmed (`video/record/scenes/v5.ts`, run via `record/run.ts`): before-rule, before-ticket, suspend, ticket-after,
  rule-ticket-after, audit-after, board-after, restore, case. Sam is **restored** (active) now.
- [x] Real results in `docs/VERIFY-LOG.md` (V5 section). Short version: new Payments API work silently goes to Leo
  (project default); the rule fails on every new ticket ("flow actor doesn't have permission…"); the board still works;
  Loose Ends finds 4 (filter, board, component, open ticket) and says CANNOT DETERMINE until the automation export is
  uploaded. The draft's "can't undo" claim was false and is dropped.
- [x] Recording kit blurs email-shaped text on every page (`video/record/kit.ts` BLUR_EMAILS_JS); checked on the admin
  page frames.
- [x] Script rewritten to the filmed results (`video/scripts/v5-without-loose-ends.md`), shots `video/edit/shots/v5.json`,
  voice `public/voice/v5.json`, timeline built (1:54). V5 registered in `edit/build.ts` and `remotion/Root.tsx`.
- [x] **Bug fixed:** the J8 (component lead) row said "New work keeps going to Sam Rivera". Filmed: Jira falls back to
  the project default instead. `src/engine/explain.ts` (+2 tests, README break-mode line). Not deployed yet.

**Blocked on the human [!]:** `forge deploy -e production` (the safety check refuses it for Claude, as on 14 Dec). No new
scopes, so installs update in place. **Update 15 Dec (pending-work check):** `forge deploy list` shows a production
deploy at 2026-12-15T01:41Z, two minutes after the fix commit (01:39Z), so this blocker looks cleared; the rescan in the
next action confirms it (the J8 row should say new work goes to the project default).

**Next action (after the deploy):** `cd video && LE_SCENE_LIMIT_S=600 npx tsx record/run.ts v5-case` (reopens Sam's case
and rescans, so the row shows the new sentence) → `npx tsx edit/build.ts v5` → `npx remotion render remotion/index.ts V5
out/v5.mp4 --concurrency=2` → thumbnail (`Thumbnail` with `tag: 'LIVE TEST'`) → upload Public with captions (human picks
the mp4 in YouTube's dialog) → `npx tsx scripts/fill-links.ts v5=…` → VIDEOS.md / FINAL-CHECKLIST → push. Then the
Devpost step below.

Pitfalls learned: Admin "Suspend access" and "Restore access" act **with no confirmation dialog**; Automation import
resets the actor to "Automation for Jira"; the shared `dismissNoise` clicks any "Close" button, which closes the
automation editor and its audit-log panel; named zooms on full-width boxes do nothing (`frameBox` pads 1.5×).

## 15 Dec 2026 (Claude): V1–V4 on YouTube, links filled

**Exact state:** all four videos are **Public** on the human's channel (human's yes on 15 Dec: "everything should be
public for devpost"): **V1** https://youtu.be/IN_x4nMTcKE · **V2** https://youtu.be/VxPEugdfaj0 · **V3**
https://youtu.be/oInfJUa896k · **V4** https://youtu.be/vqsQG5DssNY. Confirmed public signed out via oEmbed; English
`.srt` captions show "Published" on each video's Subtitles page. Titles/descriptions from FINAL-CHECKLIST (V3/V4 with
chapters); not made for kids, no paid promotion, altered content No, English, Science and technology. V1 description
got a "More videos" block. Description links are plain text until the channel does YouTube's one-off phone
verification (Studio → Settings → Channel → Feature eligibility; human only).

How it was done (for next time): the human picked the four mp4s in YouTube's upload dialog (the Chrome extension's
`file_upload` caps a call at 10 MB, and only reads session folders, so captions and thumbnails were copied to the session
scratchpad first; a localhost fetch from the Studio page is held by Chrome's local-network permission, which we didn't
grant). Captions: subtitle editor → ⋮ → Upload file → With timing → hand the `.srt` to the hidden `captions-file-loader`
input (don't click Continue: it opens the native picker).

New thumbnails `docs/images/videos/v2.jpg`, `v3.jpg`, `v4.jpg` (1920×1080) from `video/remotion/Thumbnail.tsx`, which now
takes optional props `tag`, `line1`, `line2`, `sub` (no props = V1's thumbnail, byte-identical). Repo: `fill-links.ts`
run for v1–v4 (README, VIDEOS.md, DEVPOST.md); README links V2–V4; JUDGES.md "Prefer to watch first?" line; VIDEOS.md
and FINAL-CHECKLIST steps 2–3 marked done.

**Next action:** Devpost (FINAL-CHECKLIST step 4): create/fill the project from DEVPOST.md (Claude can fill it in the
human's Chrome; the human fills personal/eligibility fields, picks the one bonus prize and presses Submit), then
`npx tsx scripts/fill-links.ts devpost=https://devpost.com/software/…` and push. Optional: V5 needs a yes to deactivate
a test user on northwind-ops.

## 14 Dec 2026, evening (Claude): repo public confirmed, V4 built

**Exact state:** repo `vivramkrishna/looseends` is **PUBLIC** (checked with `gh repo view`; repo page, JUDGES.md and README
images return 200 signed out), so checklist step 1 is done. YouTube Studio (read 14 Dec evening): **no Loose Ends video
uploaded yet**; the channel has only Plainsight's five and older unrelated videos.

Done:
- **V4 "How Loose Ends is built" rendered**: `video/out/v4.mp4` + `v4.srt` (3:18, 18 scenes, Kokoro voice). No new
  recording: diagram stills with a spotlight per scene (new zoom in `video/remotion/Clip.tsx` `Still`: fits the box,
  scale capped at 2×, dims the rest, accent outline; shot field `size` in `edit/types.ts`), real code inserts
  (steps.ts 99–117, engine/index.ts 60–70, executor/runner.ts 70–74, shared/audit.ts 37–49, validator.ts 30–44), the
  Cypher queries as a wrapped terminal card (README lines are too long for the code view), the 9 Dec tamper and MCP
  cards, and takes guide-open-case (coverage), benchmark-tab (table), execute (done). v4-11 uses the audit.ts code,
  not the audit-tab take. V4 registered in `edit/build.ts` and `remotion/Root.tsx`; shots in `video/edit/shots/v4.json`.
  Script header no longer says DRAFT. Numbers checked: 544/544 and 600/600 (README/BENCHMARK), 24 surfaces,
  `STEP_BUDGET_MS = 12_000`, tamper test VERIFY-LOG "Gate tamper check (9 Dec)".
- Docs: V4 row + chapters in `docs/submission/VIDEOS.md`; V4 title/description/chapters in FINAL-CHECKLIST (step 1
  marked done); `{{YOUTUBE_V4}}` in DEVPOST (link list + story header); README mentions the architecture video.
  `scripts/fill-links.ts` already accepts `v4=`.

**Next action:** upload V1–V4 to YouTube (V1 Public; titles/descriptions in FINAL-CHECKLIST step 2), then
`npx tsx scripts/fill-links.ts v1=… v2=… v3=… v4=…` and push; then Devpost (step 4). V5 still needs the human's yes to
deactivate a test user on northwind-ops.

## 14 Dec 2026, latest (Claude): final-submission pass (no live-site checks, by the human's instruction)

**Exact state:** `main` pushed; CI green on `44e93dc`. **Production 4.4.0 deployed 14 Dec by the human** (security overrides);
all three production installs Up-to-date (VERIFY-LOG). Nothing in this pass was checked live on a site.

Done and pushed:
- **Security** (`a611be8`): `package.json` overrides css-what ^8.1.0, glob ^14.0.6, domutils ^4.1.0 (CVE-2026-145165,
  same as Plainsight's Ecoscanner tickets); vitest 4 → 5.1.2 (dev only; tinypool critical, @vitest/mocker). `npm audit`
  → **0** (all deps, not only prod). Proof nothing loads cheerio/`@forge/manifest` at runtime: `grep` of `src/` finds
  neither; `@forge/bridge` and `@forge/api` reference `@forge/manifest` only in `.d.ts` files.
- **Link filler** (`3d3b69a`, 3 tests): `npx tsx scripts/fill-links.ts v1=… v2=… v3=… devpost=…` fills
  `<!--link:KEY-->…<!--/link-->` markers (README, VIDEOS.md), `{{YOUTUBE_V1}}`-style tokens (DEVPOST.md) and points the
  README thumbnail at V1. Re-runnable. 171 tests.
- **Docs** (`39722b8`, `bb70481`, `f124ead`): PRIVACY/README access lines exact (ticket panel + Incoming handovers are
  the two non-admin places; "Add the gate for me" listed as a write); surface codes (X2, J2, J16, X3, C9) out of README
  limits; DEVPOST adds V2/V3 links, labels the graph numbers as our synthetic holdout and adds the 21 Nov live graph
  evidence; new `docs/submission/FINAL-CHECKLIST.md` (repo public, YouTube titles/descriptions, URL swap, Devpost, checks).
- **Scripts** (`62a195e`): `video/scripts/v4-architecture.md` (18 scenes, ~3:00, no new recording needed; code line
  refs checked) and `v5-without-loose-ends.md` (needs a test-user deactivation on the human's yes). Neither built.
- Install link: identical in README, JUDGES.md, DEVPOST.md and `video/raw/install-link.txt`.
- History scan: no secrets; the commit author email is on all 112 commits (shown once public; human's call).
- Gates on `f124ead`: 171 tests, typecheck, lint, bench, bench:holdout ("release gate passed"), forge lint clean, 0 broken links in 26 files.

Found, not changed:
- YouTube Studio (human's screenshot, 14 Dec): drafts v2 2:56, v3 8:57, v4 3:16, v5 3:38 are **Plainsight's** videos,
  not Loose Ends'. No Loose Ends video is uploaded.
- "Maya Patel" account name: Plainsight's install page shows "By Maya Patel (Plainsight)", i.e. account name + the
  Distribution company field, so Loose Ends' page most likely reads "By Maya Patel (Loose Ends)" (not opened: no live checks).
  Recommendation to the human: rename the account back to the real name (Atlassian account → Profile). Cost: the
  northwind demo case shows the real name after a rescan; recorded videos are unaffected; judges' own sites use their
  own names. Reason: Marketplace partner verification (Plainsight) checks a real identity.

**Ecoscanner reply text** (if AMS tickets arrive for Loose Ends):
> Fixed. The affected packages (css-what, glob, domutils and minimatch) come in only through @forge/manifest and cheerio, which the app uses for types at build time; neither is loaded at runtime. We have pinned patched versions with npm overrides (css-what 8.1.0, glob 14.0.9, domutils 4.1.2), `npm audit` reports 0 vulnerabilities, and the fixed build is deployed to production.

**Next action (human):** FINAL-CHECKLIST.md steps
1–5 (repo public, upload V1–V3, send URLs, Devpost). Claude then runs `scripts/fill-links.ts` and pushes. Optional:
OK to build V4 (no live recording), yes/no on V5.

## Plainsight parity plan (9 Dec, human: "everything I gave Plainsight, run on this too")

Source: every message the human sent in the Plainsight sessions (`~/.claude/projects/-home-vivek-Work-code-plainsight/*.jsonl`) plus `plainsight/PROJECT_STATUS.md` and `plainsight/docs/superpowers/specs/2026-12-08-demo-videos-judge-experience-design.md`. The original Loose Ends brief was itself written from those prompts (9 Dec 07:27), so most of it is already covered. What Plainsight got and Loose Ends still lacks, in build order:

- [x] P1 **Name refresh on scan** (commit 3e49423, deployed, verified live: "If Maya Patel were deactivated today, 36 things…"): `startScan` re-reads the leaver's display name (`src/forge/service.ts`; tests in `test/forge/service.test.ts` "leaver name"). Needed so the demo case shows "Maya Patel" after the profile rename. Also "Saved: <label>." wording.
- [x] P2 **Judge guide in the app** — commits 9f9e38e (+8d8775d manifest), deployed, live 4 of 5 steps PASS (VERIFY-LOG "Judge guide live"); step 4 Rovo BLOCKED on northwind (Rovo is off on free dev sites; VERIFY-LOG "Rovo on northwind-ops"). Layout fix 2a8e19d deployed. 9 Dec (human's yes): dev build installed on **one-atlas-xqoh (Jira only)**; agent answered live (PASS), but its quick scan hid unreached checks → fixed in `rovo-core.ts` (uncommitted, tested). MCP tools **Enabled** on northwind; `looseends` MCP server added to Claude Code (local scope, looseends folder), waiting for the human's `/mcp` sign-in. Rovo guide step now optional (`guideComplete`, uncommitted). Re-asked after deploy (scan completed; 0 in Jira). Found the agent hid skipped Confluence checks → fixed (uncommitted, 152 tests). **Loose Ends uninstalled from one-atlas-xqoh.** Confluence-skip fix committed (72caa6e) + deployed to development; northwind live check 30/30 after deploy. MCP **PASS** from Claude Code (`get-departure-impact_development`, 36 = console). Caller-neutral `next` wording fixed (uncommitted, 153 tests). Next: commit + deploy that (needs yes); then P2b auto-add gate. `src/forge/guide.ts` (pure `judgeGuide`, `rovoPrompt`; tests `test/forge/guide.test.ts`), facts in `app.init` (`guideFor` in `resolvers/index.ts`), markers `guide:gate` (validator, best-effort, 700 ms cap), `guide:rovo` (Rovo action success), `guide:check` (live check). Card "Try Loose Ends in 3 minutes" + "Set up for your team" (`FirstRun` in `src/frontend/console/index.tsx`; shared `loadDemo`). `docs/JUDGES.md` rewritten to the same 5 steps. Same batch: `app.rovo` block (forge lint warning: required for rovo:mcp deploys from **5 Jan 2027**, i.e. during judging), agent prompt drops "(0 critical)", manifest header comment. After deploy: walk all 5 steps live on northwind and log.
- [ ] P2b **Seed adds the gate to the LEOPS workflow** so judges skip the workflow editor (step 3 currently explains it). LEOPS is company-managed (`gh-simplified-kanban-classic`), app has `manage:jira-configuration`. Research the Forge validator rule shape for `POST /rest/api/3/workflows/update` and try it live before building. Original plan text (Plainsight J1): turn the getting-started card into "Try Loose Ends in 3 minutes" with live done/next states: load demo → open demo case (headline) → try to close LEOPS-9 (gate blocks) → ask the Rovo agent (copyable prompt) → Run live check (N of N). Same steps and wording in `docs/JUDGES.md` (27 lines today) and video V2.
- [ ] P3 **Production-readiness static audit + fix all** (Plainsight 8 Dec prompt): leftover demo/debug code, stale comments (manifest header "Phase 4"), TODOs, hardcoded values, unused files/deps, docs accuracy, security; report verified issues vs concerns.
- [ ] P4 **CI hardening** (Plainsight `ci.yml`): `permissions: contents: read`, actions pinned to SHAs (checkout `3d3c42e5…` v7.0.1, setup-node `8fccf151…` v7.2.0), `timeout-minutes`, run typecheck/lint/test/bench:holdout.
- [ ] P5 **docs/THREAT-MODEL.md** (Plainsight has one): who can call which resolver, asUser vs asApp writes, executor undo, audit hash chain, retention/purge, data kept.
- [ ] P6 **docs/evidence/** screenshots behind VERIFY-LOG claims (headline, gate toast, panel, runbook).
- [ ] P7 **README** in the 72hours shape (Overview, Problem, What makes it different, Judging criteria, Screenshots, What it does, Try it, Architecture = `docs/architecture.drawio.svg` only, Results, Run locally, Known limitations, Docs, What's next, Licence) with video/Marketplace placeholders.
- [ ] P8 **Videos** reusing `plainsight/video` (Playwright record kit, Kokoro drafts / ElevenLabs finals, Remotion, burned-in captions + .srt). Scripts first (table: scene, narration, action, caption, zoom, duration), self-critique, Codex review, human review. V1 submission (~3 min), V2 judge walkthrough (= guide), V3 feature guide, V4 architecture, **V5 "without Loose Ends"**: deactivate a test user on northwind with no app and film what actually breaks (filter subscription, automation actor, locked page, component lead). V5 needs the human's yes (it deactivates a user).
- [ ] P9 **Production deploy + install link + install on northwind** (human's yes) before recording, so the title loses "(Development)".
- [ ] P10 Rivals (codegeist `github_research`, 8 Dec): 20+ handover/bus-factor entries, all about work items/knowledge; none covers admin config that breaks. Positioning holds. Borrow only: a short teaser GIF at the top of the README (baton-forge has one). No new features needed for parity.

## 9 Dec 2026 session (Claude): state check and urgent risks
The human's brief (9 Dec) runs Steps 1–8: understand → urgent risks → feature inventory + live test plan → prove unproven claims → code review → README + draw.io diagram → five videos (V1–V5, reuse `~/Work/code/plainsight/video`) → submission prep (Marketplace last). Steps 1–2 done in chat; **waiting for the human's decisions** (name, site plan) before Step 3.

- **Health (9 Dec, start):** `npm test` 127/127 pass, `npm run typecheck` clean. Working tree clean; Forge CLI 16.0.0.
- **Step 3 progress (9 Dec, uncommitted, not deployed):**
  - `docs/MANUAL-TESTS.md` rewritten as the feature inventory + live test plan (24 features: before/after, live steps, data, status) + "first run on an existing site".
  - Gap fixes, test-first (140 tests pass; typecheck, lint, bench, bench:holdout + release gate pass):
    1. Headline and verdict text drop "(0 critical)"; role-change grammar "1 thing … needs" (`src/engine/explain.ts`, `verdict.ts`; `test/engine/explain.test.ts`).
    2. LOCKS wording per surface: C4 "is the only named space admin", J11 "is the only member" (was "locked to X only" for everything).
    3. Engine headline adds `byTier` (objects at their highest tier, sums to the headline) and `blocking` (objects the gate waits for) (`src/engine/index.ts`, `src/shared/types.ts`). The severity donut uses `byTier` (was 44 findings vs a headline of 36).
    4. Issue panel line = `panelSummary()`: "36 flagged · 9 block deactivation · …" (zero counts dropped), the same count as the gate message.
    5. Settings: leaver field is a **dropdown of user-picker fields** (`svc.userFieldOptions()`, resolver `settings.userFields`, shared `isUserPickerField` in `collectors/jira.ts`), with a how-to when none exist; saved values show as values (not placeholders); "… saved." confirmation.
    6. Getting-started card: new step "Orphan sweep tab: Run sweep now" (`init.sweepRan`).
    7. Scan step text: "in Jira and Confluence".
  - Committed (43f9c8f engine wording/counts, 046cc4d settings + card, a14cbcd docs), deployed development 9.3.0, **checked live on northwind-ops: all PASS** (VERIFY-LOG "Step 3 fixes live"). Settings now also has walkthrough task project = LEOPS.
  - Small snag left: the save message reads "<label> saved." → change to "Saved: <label>." in the next UI batch.
  - 9 Dec: human said "Yes, rename it": the test account's Full name and Public name are now **Maya Patel** (id.atlassian.com, done by Claude). Jira `/myself` returned "Maya Patel" about 15 min later. The demo case still shows "abcd z" until P1 is deployed and the case is rescanned.
  - **Next:** human decisions (name; accept 3 invites). Then Step 4: Rovo agent + MCP on northwind first (no install on one-atlas-xqoh without asking), workflow condition, auto-start with the real field, execute/undo with real successors.
- **Site plans (read in admin.atlassian.com, 9 Dec, read-only):**
  - temp-now: Jira Standard, Confluence Standard, Service Collection (JSM) Standard, all next bill **17 Dec 2026** (estimate USD 18.64 for JSM, USD 0.00 shown for Jira and Confluence); Rovo entitlement "Free" (chat not usable).
  - looseends-judge1: Jira Standard next bill **21 Dec**, Confluence **Standard** (not Free as the 21 Nov notes said) next bill 5 Jan 2027.
  - looseends-clean: Jira Standard next bill **21 Dec**.
  - plainsight-dev (free Cloud Developer Bundle site): Jira and Confluence Standard with no bill date of their own.
- **Free plan facts (Atlassian docs, 9 Dec):** Confluence Free has no page restrictions (existing ones stay, new ones can't be set); Jira Free freezes permission schemes, project roles and issue security. So on Free, Loose Ends can't seed or fix locked/hidden pages (C2/C3) or role/permission items (J11/J12). Unpaid trials: site deactivated, data deleted ~15 days later.
- **Rules (official rules page, read 9 Dec):** multiple submissions allowed if "unique and substantially different"; one submission can win one grand prize + one bonus; no per-entrant cap on grand prizes; one participation prize per entrant; Atlassian may move a project to another category. **Judging period 5 Jan – 3 Feb 2027**: the install link must keep working until then. Deadline 22 Dec 12:00 PT (= 23 Dec 01:30 IST).
- **Forge demo sites:** one per developer (~90 days). Ours is `one-atlas-xqoh` (Plainsight's, recording now): ask before installing there. Plainsight proved external MCP works on an undistributed dev app after admin → Connected apps → Tools → Enable tools (plainsight V-189/V-190).
- **Name research (9 Dec):** candidates checked against the 8 Dec Codegeist repo list (1,152 repos), GitHub name search and the Marketplace API: see "Name decision" under Pending Work.
- **New rivals:** Marketplace **Leaver Guard for Jira** (NoeApps, v2.1.0, Sep 2026: assignments, leads, filter/dashboard owners, planned departures, successors, preview, verify, history) is Jira-only and not in our notes. Codegeist 8 Dec scan adds handover/bus-factor entries incl. `seunghyeon1004/handover` (Jira + Confluence, Rovo + MCP + Teamwork Graph) and `lottolove5131-lang/handoff-radar` (Confluence handoff runbooks). None covers admin-owned config, execute/undo or the gate.

## Project Overview
Loose Ends (planned as "Offboarding Impact Scanner") is a Forge app for Codegeist 2026, category Apps for Business Teams. When a person leaves or changes teams, it finds what breaks in Jira, Confluence, JSM Assets and the Teamwork Graph: filters, boards, dashboards and gadgets, subscriptions, schemes, the automation actor, restricted pages, whiteboards and so on. It then plans successors, does a dry run, executes with read-back and undo, and gates the offboarding ticket.

- Submit by 19 Dec 2026 (hard deadline 22 Dec, 12:00 PT).
- Plan: `~/Work/code/codegeist/codegeist-solutions/offboarding impact scanner/plan.md`.

## Demo site (from 9 Dec): northwind-ops.atlassian.net
- Free Cloud Developer Bundle (Jira, Confluence, JSM Standard). Org id `25189cb1-1c67-4da1-a219-97579d915044`.
- Development app installed (Jira + Confluence, installation `e5eff23f-5483-4b41-85b6-a81924c4e261`). Console: `/jira/settings/apps/2ac8dcb6-c560-47d1-96e2-1e9af0454058/e5eff23f-5483-4b41-85b6-a81924c4e261`.
- Demo loaded: project **LEOPS**, space **LEDEMO**, ticket **LEOPS-9**; scan headline 36 (all surfaces complete).
- "Person leaving" field `customfield_10046`; Settings: offboarding project LEOPS, runbook space LEDEMO; auto-start off.
- Validator on LEOPS "Done" (41): blocks in the UI. Issue panel renders.
- Users invited: `+maya`, `+priya`, `+leo` (pending until the human accepts in Gmail).
- Not yet on this site: Assets test schema (X3) and a whiteboard (C9); workflow condition; production install.

## Research & Findings
- Decisions: `docs/DECISIONS.md` (D-001…D-064). Failures: `docs/FAILURES.md`. Platform facts: `docs/VERIFY-LOG.md`. Benchmark: `docs/BENCHMARK.md`.
- Rival recheck, 21 Nov: `codegeist/codegeist-solutions/offboarding impact scanner/rival-recheck-2026-11-21.md`.
- GitHub recheck, 27 Nov: `codegeist/github_research/codegeist-2026-github-update-2026-11-27.md`.
  - New handover/leave apps: Standby, Relay, Baton. All of them work on *assigned work items*. None covers admin-owned configuration, execute/undo or the gate, so the positioning holds.
  - **Name clash:** [VexorHQ/loose-ends](https://github.com/VexorHQ/loose-ends) (created 19 Nov) is another Codegeist entry called "Loose Ends" (unanswered questions in Jira comments).
- Rovo route found on the Plainsight project: free dev sites don't expose Rovo chat, but a Forge **demo site** does (`forge site provision`, then `forge install --demo-site`). Plainsight uses `one-atlas-xqoh.atlassian.net`, active until 2027-02-20. The same route can test the Loose Ends agent and MCP.

## Task Tracker
- [x] Phases 0–3: Jira slice, Confluence + Teamwork Graph. Live check 30/30 on temp-now.
- [x] Phase 4: gate (blocked at 400, passed at 204 when READY) and automation upload.
- [x] Phase 5: orphan sweep, Rovo agent + actions, Benchmark tab, purge, simulated successor.
- [x] Phase 6 builder work: confidential mode, JUDGES.md run on looseends-clean (5 snags fixed), load check (331 objects in 30 s).
- [x] Phase 7 docs. P1 (J2, J4, auto-start, retention, Incoming handovers, workflow condition) and P2 (MCP, X3 Assets, J12 AUTO, J16, C9, continuity map, role change) built.
- [x] Production 4.0.0 deployed by the human. Live check 30/30 on looseends-judge1.
- [ ] Rovo agent tried in Rovo chat. Not done: Rovo is off on temp-now. Use a demo site instead.
- [ ] MCP server tried from a client.
- [ ] Jira issue panel rendering. Blocked by the onboarding survey on temp-now (the human must answer it).
- [ ] Newcomer JUDGES.md test on a clean site *with Confluence*; second fresh production site.
- [ ] Stopwatch manual baseline; admin interviews; vote counts.
- [ ] Name decision (clash above).
- [ ] Public GitHub repo; install link; video.
- [ ] Marketplace (very last, after the video and the user's full verification).

## Implementation Details
- Forge app, id `2ac8dcb6-…`.
- Console: `jira:adminPage`, client-driven scan in 12 s steps.
- Store: Forge SQL.
- Teamwork Graph: persisted Cypher queries.
- Executor and guard have no Forge imports (D-013, D-029); only `src/forge/platform.ts` touches `@forge/api` / `@forge/sql`.
- Commands: `npm test`, `npm run typecheck`, `npm run lint`, `npm run bench`, `npm run bench:holdout` (gate; frozen `bench/HOLDOUT.lock`).
- Sites:
  - dev `temp-now.atlassian.net` (demo project LEOPS2 / LEDEMO2; Standard trial **ends 17 Dec**);
  - `looseends-clean` (Jira only);
  - `looseends-judge1` (Jira + Confluence, production).

## Current drawbacks
1. **Agents and MCP bonus unproven live.** Rovo chat has never run the agent, and SUBMISSION.md says not to claim it until it has. MCP has not been tried from a client either.
2. **Benchmark is self-authored.** The same team wrote the generator and the engine, so recall mostly shows the engine follows its own rules. Attestations are modelled as honest (D-015), and the human stopwatch baseline is missing.
3. **Coverage limits.**
   - X2 (Atlassian Home goals and projects) is not collected (D-062).
   - Private dashboards shared with nobody are invisible to admins (D-031).
   - The space-admin fix is manual.
   - The app never grants space access itself (D-012).
   - The Teamwork Graph lagged a real owner change by 30+ minutes, so REST confirms owners.
4. **Unchecked UI.** The issue panel rendering hasn't been seen (survey blocker). looseends-clean wasn't re-checked after the 4.0.0 upgrade.
5. **Demo site leftovers.**
   - Auto-start points at a stand-in field (`customfield_10041`).
   - LELOAD load data is still on temp-now.
   - The validator is not yet on the LEOPS2 workflow.
6. **Site risk.** Every Loose Ends site is on a Standard trial: temp-now ends 17 Dec, looseends-clean and looseends-judge1 (Jira) 21 Dec. Free plans break the demo (no page restrictions, frozen roles/permissions). Recommendation (9 Dec): move the demo to a free Cloud Developer site; human to decide.
7. **Name clash** with another entry (VexorHQ/loose-ends). Options researched 9 Dec; human to decide.
8. **Same category as Plainsight** (Business Teams): allowed (substantially different); they compete for the same three places but are scored separately. No change needed.
9. **No public repo**, no git remote.

## Pending Work
0. **Waiting on the human (9 Dec):** (a) **DONE 10 Dec: keep "Loose Ends" (D-069).** Was: pick a name: Keyholder (recommended), Clean Exit, Exit Ledger, Last Day, Offboard Ready (avoid "Leaver…" and "Handover/Handoff/Baton/Relay", taken); then rename user-visible strings only (brand.ts, manifest titles/names, Rovo agent, docs), keep internal keys (`looseends-*` module keys, `looseends.verdict`, labels) unless decided otherwise. (b) site plan: **decided 9 Dec: new free Cloud Developer Bundle site** (signup page, read 9 Dec: "standard versions of Jira Software, Jira Service Management, and Confluence, which are free forever", advanced permissions, 5 users; Atlassian may delete dev sites without notice). temp-now is left to lapse on 17 Dec (no payment, no switch to Free). The human creates the site (neutral name, not tied to the product name); then Claude: `forge install` (development, Jira then Confluence), Load demo data, real "Person leaving" user field, validator + condition on the demo workflow (human clicks, Claude guides), re-create the Assets schema + whiteboard, invite +maya/+priya (ask first). Then Step 3 (feature inventory + live test plan).
1. Install the development app on a Forge demo site with Rovo. Ask the agent the two HUMAN-TODO questions, try MCP, and record both in VERIFY-LOG.
2. Decide the name.
3. Human: answer the Jira survey on temp-now and check the panel; switch the temp-now plan before 17 Dec; do the stopwatch baseline.
4. Reset the demo, add the validator to LEOPS2, record the video, and create the public repo + install link.
5. Marketplace last.

## Important Context
- Production deploys are the user's to run.
- Live writes go to demo objects only.
- Never tune on `bench/orgs/holdout`.
- No AI attribution in commits.
- Human-only steps are in `docs/HUMAN-TODO.md`.

## Submission sprint (9 Dec 2026, evening): exact state

Human asked: "compare with Plainsight, I plan to submit soon; take the pending list and loop until done". Fork session
(Loose Ends Codegeist submission (fork)) did the comparison; it stopped, the original session continues.

- [x] MCP from Claude Code: all 3 tools listed; wording fix a5534a6 deployed and seen live. Test users Leo Park,
      Priya Shah, Sam Rivera accepted (active on northwind).
- [x] CI: already in `.github/workflows/ci.yml` (the fork's "ci.yml in docs/" was wrong). Hardened: read-only token,
      SHA-pinned checkout/setup-node (same SHAs as Plainsight), timeout, concurrency, `npm run bench` added.
      **[!] Blocked: the repo has no git remote**, so CI has never run. Needs the human to create the GitHub repo.
- [x] Security fix (uncommitted): **gate bypass**. Anyone who can edit the ticket could PUT `{"verdict":"READY"}` into
      `looseends.verdict` and pass the validator. `trustedGate` (src/forge/validator.ts) now takes verdict + override
      from app storage; property is only a case pointer; case must belong to this ticket. 4 tests in gate.test.ts.
      Needs dev deploy + live tamper check (PUT the property on LEOPS-9, try "Deactivate", expect block) before the
      README "live check pending" note can go.
- [x] Dependencies (uncommitted): @forge/bridge 7.5.0, @forge/react 12.6.1, yaml 2.9.1, override prosemirror-view
      ^1.42.3. npm audit --omit=dev: 12 (9 high) → 2 moderate (build-time glob/minimatch in @forge/manifest).
- [x] docs/THREAT-MODEL.md (T1–T14 + residual + dependency audit), docs/architecture.drawio.svg (editable; generator
      kept only in scratchpad, edit the SVG in draw.io), README: architecture, MCP row, threat-model link, CI note.
- [x] docs/submission/DEVPOST.md (story, explanation, Teamwork Graph / Rovo / MCP bonus drafts; links {{TBD}}).
- [ ] Evidence screenshots (docs/evidence/): not done; take them during video recording.
- [ ] Production deploy + install link: needs the human's yes. Name decided: **Loose Ends** (D-069).
- [ ] Videos V1 (submission) + V2 (judge walkthrough): scripts to the human first; reuse Plainsight's record kit.
- [ ] P2b (seed auto-adds the gate): deferred; the guide explains how.

All gates green on the uncommitted tree: 157 tests, typecheck, lint, bench, bench:holdout.
Committed b00ff0b..2d7e07c, deployed to development; **live tamper check PASS** (forged READY + override on LEOPS-9 → Done refused 400, property restored).
**Next action:** human creates the GitHub repo + picks the name → production deploy (needs yes) → install link → video scripts V1/V2.

## 10 Dec 2026: name kept, video scripts, production plan

- Name: **Loose Ends** (D-069, human 10 Dec). HUMAN-TODO name row and invites row closed.
- Video scripts in Plainsight's table format (id · narration · screen · caption · zoom · sec), ready for its kit:
  `video/scripts/v1-submission.md` (≈3:44) and `video/scripts/v2-judge-walkthrough.md` (≈3:31, mirrors JUDGES.md).
  **Waiting for the human's review before recording.** Old `docs/VIDEO-SCRIPT.md` (21 Nov) is superseded.
- GitHub: `gh` is signed in as vivramkrishna, so Claude can create the repo; needs the human's yes (private first,
  public only on the human's yes before submission).
- **Production plan** (needs the human's explicit yes; nothing done yet):
  1. `forge deploy -e production` → 5.0.0 (major: new scopes since 4.0.0 on 21 Nov: Assets cmdb-*, Confluence
     whiteboard/database/label/hierarchical-content, delete:page, plus `app.rovo`, `rovo:agent`, `rovo:mcp`).
  2. `forge install --upgrade -e production` on looseends-clean and looseends-judge1 (both on 4.0.0 today).
  3. `forge install -e production` on northwind-ops (Jira, then Confluence) for recording; dev install stays
     (dev and prod coexist, VERIFY-LOG 21 Nov).
  4. Developer console → Distribution → enable sharing → copy the install link into JUDGES.md, README, DEVPOST.md.
  5. Fresh-install check from the link on looseends-judge1 (or a new site): JUDGES.md 3-minute path end to end; log it.
- Then: record V1/V2 with Plainsight's kit (copy `video/record`, `video/remotion`, `video/voice` into this repo;
  never edit Plainsight), evidence screenshots into `docs/evidence/`.
**Done 10 Dec (human's yes):** commits pushed to private `github.com/vivramkrishna/looseends` (CI green after tracking
bench/results/latest.json); production **4.1.0** deployed (minor, existing installs up to date); production installed on
northwind-ops (Jira + Confluence), console loads.
**Next action:** human gives the Distribution form values (company, support contact, privacy policy URL, personal-data
answer) → enable "Sharing with anyone" → install link into JUDGES.md/README/DEVPOST → fresh-install check. Then
record V1/V2 (after the human's script review).

## 10 Dec 2026 (evening, forked session that owns all Loose Ends work): cleanup, sharing, recording

Human (verbatim gist): "compare with plainsight … we dont have videos … be proactive complete all the gaps including
the video recodings … different docs readme production ready … remove any names like test dev in main … yes from all
from my side".

Done:
- [x] **P3 static cleanup** (local commits 63bed7e, efa3a50, cbb7bbd; **not pushed**, the push was refused by the
  session's safety check, so the human must push or allow it): plan-file references and test-site names removed from
  code comments and docs; `docs/manifest.target.yml` and `docs/VIDEO-SCRIPT.md` deleted. Deps checked by hand (all 6
  runtime deps are imported).
- [x] **P9 sharing**: Distribution "Sharing with anyone" (company "Loose Ends", support = GitHub issues, privacy =
  GitHub docs/PRIVACY.md, personal data: Yes). Install link (Jira + Confluence) in `docs/JUDGES.md`,
  `docs/submission/DEVPOST.md` and `video/raw/install-link.txt` (gitignored). Checked: the link opens the app page.
  **The privacy/support URLs only work once the repo is public (human's call; author email is in commit metadata).**
- [x] `docs/submission/MARKETPLACE.md` (listing draft, claims from BENCHMARK/VERIFY-LOG only).
- [x] `docs/images/hero.jpg`: ChatGPT illustration (no text/logos), source `~/Downloads/Connecting the Dots at Work.png`.
- [x] Video kit copied from Plainsight into `video/` (record/edit/voice/remotion; node_modules hard-linked), rebranded
  (title-card mark, Thumbnail.tsx = hero + "Someone leaves. What breaks?", no Plainsight diagram). New:
  `video/record/scenes/app.ts` (all scenes), `record/encode.ts` + `LE_DEFER_ENCODE=1` (keep frames, encode later, used
  while Plainsight's render held ~11 GB), `LE_SCENE_LIMIT_S`, `record/svg2png.ts` (architecture still →
  `video/public/architecture.png`). Chrome profile `~/.looseends-video/profile`, CDP port 9334.
- [x] Recording site reset (VERIFY-LOG "Recording-site reset …"): dev install removed, dev demo removed, trashed
  LEOPS deleted; production demo loaded (LEOPS-9, LEDEMO). Personal space "abcd z" renamed "Maya Patel".
- [x] Demo-site collaborators so successor suggestions have real evidence (logged in VERIFY-LOG): Priya Shah + Leo
  Park in LEOPS role `atlassian-member-role`; filter "LEOPS open payments" shared with Sam Rivera; LEOPS-10
  (Payments) assigned to Priya, LEOPS-11 (Onboarding) to Leo. Headline still 36.
- [x] Takes recorded (frames in `video/raw/frames/<scene>`, events in `video/public/clips/<scene>.json`, **not
  encoded yet**): install-listing, console-card, guide-load-demo (trim to ~40 s, the case opens itself at ~34 s),
  guide-open-case (36, on-call row, coverage), workflow-validator, guide-gate (toast "9 item(s)… 3 check(s) not done"),
  guide-card-ticks, guide-live-check (30 of 30), ax-1166 (484 votes), ticket-panel (CANNOT DETERMINE · 36 flagged ·
  9 block), benchmark-tab, successors (suggestions MEDIUM·4 with reasons; bulk by space), plan-dryrun (48 changes, all
  ready). execute: recording.

Findings:
- New workflow editor: a rule added in the editor is a draft until **Update workflow** ("Workflow updated" toast).
- Successors: "Use suggestion" is the default (no decision stored); the bulk "Apply to N rows without a decision" also
  overrides suggested rows, so scope it by project/space. Load spreading moved the Payments items to Leo once Priya
  received the bulk rows (engine behaviour, say so in narration rather than "Priya for Payments").
- Ticket panel is opened from the issue's "View app actions" button (new issue view), not shown by default.

More done (same evening): execute (46 of 48 "moved and checked"; 2 × "Add space admin" failed with the by-hand
instruction), handover (runbook published to LEDEMO), verdict (sample export 5 rules / 4 name Maya → re-export fixed;
checklist N/A "Demo: Maya is not really leaving"; coverage attested "Demo hidden page: covered by the live check (30 of
30)"; Re-check → NOT READY, 1 item: Loose Ends Demo locks), remove-demo-hover. Evidence screenshots in
`docs/evidence/` (12), thumbnail `docs/images/video-thumbnail.jpg`, README hero + Try it + Screenshots,
`docs/submission/VIDEOS.md`, shot lists `video/edit/shots/v1.json` + `v2.json`, narration fixed to the takes
(v1-07/09/11/12/17/18/22, v2-06/21). Gates green (157 tests, lint, typecheck, bench, holdout gate). Local commits
b59eccb, 608e7fc, a9c3176 (+ the three cleanup commits) **not pushed**. Clips encoding + Kokoro voice running.

11 Dec 2026: Claude did the former human steps at the user's request: `git push` (works) and Priya Shah as space
admin of LEDEMO and SD through the Confluence UI (works). Recorded `ready` (Retry failed → both rows moved and checked →
Re-check → READY: 48 moved and checked, 3 not needed) and `gate-ready` (LEOPS-9 → Done allowed). Logged in VERIFY-LOG
"READY and the gate opening". Evidence verdict-ready.png, gate-done.png. Timelines: V1 4.09 min, V2 3.30 min, no
missing takes. Pushed be3779d. The demo case on northwind is now closed READY (reload demo data to show the block).

Render: the first V1 render died while a Redline render ran at the same time (machine out of memory, swap full).
A queued job renders V1 then V2 once no other `bin/remotion render` runs; logs in the session scratchpad.
Pitfall: a wait loop using `ps aux | grep -c '[r]emotion render'` matches its own bash command line and waits forever;
use `pgrep -f "bin/[r]emotion render"`.

Next action: when out/v1.mp4 and out/v2.mp4 exist → check frames (contact sheet), fix, fill lengths in
docs/submission/VIDEOS.md → commit + push. Upload to YouTube (V1 public) needs the user's account; then put the links
in VIDEOS.md, README and DEVPOST.md. Before submitting: make the GitHub repo public (privacy/support URLs).
## 11 Dec 2026 (late morning): gate button live, draw.io diagram, README parity, V3 started

Done and pushed (8d5b8ac, 8bbda0c, 7df147f, c05f49a, 4f6c491):
- [x] **"Add the gate for me"** (judge guide step 3; `src/forge/gate-setup.ts`, resolver `guide.addGate`, D-070).
  Deployed to production as **4.2.0** and checked live (VERIFY-LOG "Add the gate for me"): validator removed by
  REST → button → validator back on Done only (workflow v5) → LEOPS-9 In Progress → Done allowed (case READY).
  Not live-checked: the refusal for shared workflows (offline tests only). Evidence `docs/evidence/add-gate.png`.
- [x] **Architecture diagram in draw.io**: source `docs/architecture.drawio`, `docs/architecture.drawio.svg` (diagram
  embedded, editable), PNG in `docs/images/architecture.png` and `video/public/architecture.png` (video/public is
  gitignored). Export: `drawio -x -f png -s 2 -b 24 -o out.png docs/architecture.drawio --no-sandbox --disable-gpu`; SVG with
  `-f svg -e`. ARCHITECTURE.md now shows it (mermaid removed) and lists gate-setup.ts.
- [x] **README** in Plainsight's shape: badges, video thumbnail, "What makes this different" (4), "How it meets the
  judging criteria" + bonus table (Teamwork Graph, Agents, MCP), "Docs in this repo", "What's next". All numbers come from
  BENCHMARK/VERIFY-LOG. JUDGES.md step 3 now says press the button first.
- [x] **V1 rendered**: `video/out/v1.mp4` 4:06 (245.7 s), contact sheet checked, new diagram in it.
- [x] V2 step 3 (v2-12) now shows the button (take `add-gate`, re-voiced); V2 re-render running (out/v2.mp4).
- [x] **V3 feature guide**: script `video/scripts/v3-feature-guide.md` (14 chapters, 34 scenes), shots
  `video/edit/shots/v3.json`, registered in Root.tsx/build.ts, Kokoro voice done (5.4 min narration).

In progress / next:
- [ ] Record the V3-only takes once no render runs: `cd video && LE_DEFER_ENCODE=1 npx tsx record/run.ts new-case-form
  orphan-sweep continuity settings-tab audit-tab` → `npx tsx record/encode.ts <names>` → check markers vs v3.json
  (settings markers are generated from labels) → `npx tsx edit/build.ts v3` → render V3 → contact sheet.
- [ ] VIDEOS.md: fill lengths (V1 4:06; V2/V3 after render), add V3 with chapters (`out/v3-chapters.txt`).
- [ ] YouTube upload (needs the user's YouTube sign-in) and Devpost; repo public (the user's call).

## 13 Dec 2026: Plainsight gap pass, V3 takes, Devpost draft

Human: "loop over yourself and check whats still pending, take reference from plainsight and complete everything".

Done and pushed (b0f007b, e852b74, a12ae68, e38b35b):
- [x] V3 takes recorded on production: new-case-form, orphan-sweep (0 owners: the site has no deactivated owner;
  narration says "comes back clean"), continuity (LEOPS 3 of 3 would leave something), settings-tab, audit-tab.
  v3.json/v3 script match them; V3 timeline builds (6.39 min, 34 scenes).
- [x] **Bug fixed:** the Audit tab's raw-JSON details widened the page (sideways scroll). Now `auditDetails()` in
  `src/shared/audit-text.ts` (browser-safe; `src/shared/audit.ts` imports node:crypto and can't be bundled into the
  console). Test `test/forge/audit-details.test.ts` (168 tests). Deployed to production 13 Dec.
- [x] Gap pass against Plainsight: `SECURITY.md`; `docs/submission/DEVPOST.md` rewritten paste-ready field by field
  (pitch, thumbnail, built-with, gallery order, story, testing steps, technology explanation, category answer, Forge
  experience, AI tools, three bonus write-ups; recommended single bonus: **Teamwork Graph**, the human chooses);
  `docs/images/video-thumbnail-3x2.jpg` (1500×1000); README Overview table, test badge 168, 4 new screenshots, docs list
  with SECURITY.md and build records; HUMAN-TODO marked historical; GitHub topics added (gh).
- [x] VERIFY-LOG "V3 takes … (13 Dec 2026)".
- [x] Renders done and checked with contact sheets (14 Dec): `video/out/v1.mp4` 4:06, `v2.mp4` 3:19 (Add the gate
  scene in), `v3.mp4` 6:23 (14 chapters, `v3-chapters.txt`), each with an `.srt`. Lengths and V3 chapters are in
  docs/submission/VIDEOS.md.

Left for the human (only they can):
- Make the repo public (author email is in commit metadata; Plainsight's human did this for Plainsight). Until then
  the app's privacy/support links, README links on Devpost and raw.githubusercontent images don't resolve.
- YouTube upload of V1 (public, `v1.srt` captions, thumbnail) and V2/V3; then replace `{{YOUTUBE}}` in DEVPOST.md and
  "coming soon" in README/VIDEOS.md.
- Devpost form (bonus choice, personal fields, eligibility boxes).

**Exact state (14 Dec):** everything Claude can do is done and pushed. Code, docs, three videos, Devpost draft.
**Recommended next action (human):** make the repo public, upload V1 (public) + V2/V3 to YouTube with the `.srt`
files and `docs/images/video-thumbnail.jpg`, then tell Claude the URLs: Claude replaces `{{YOUTUBE}}` in
docs/submission/DEVPOST.md and "coming soon" in README.md/VIDEOS.md, and helps fill the Devpost form.

## 14 Dec 2026: pre-submission cross-check (repo, docs, tests; not the live site)

Human: "cross check everything, not the live website: docs, tests, updates, fixes, anything to improve, before the
final submission". Result, all pushed (77e481a, 8303efd, 47571db):

- Gates: 168 tests, typecheck, lint, bench, holdout release gate, video tsc, `forge lint`: all pass. CI green on main.
- Links: 0 broken relative links or anchors in 24 tracked Markdown files; 30 external links return 200.
- Numbers: test counts, 24 surfaces, 36/9, 48, 30 of 30, 484/214, 544/2,143/1,452/600, 28 things, 331 objects: all
  match VERIFY-LOG or BENCHMARK. "20+ surfaces" → "24" in README and MARKETPLACE (V1 video caption still says 20+).
- Fixed: stale validator header comment (it said the gate reads the issue property; it reads app storage), stale
  "VERIFY spike S12" in the automation parser (keys were checked against a real rule 21 Nov), internal plan codes in
  comments, ARCHITECTURE (Continuity tab, gate row, condition is display-only), diagram/DEVPOST said auto-start is
  scheduled (it is the issue-created trigger; the diagram box is now "Jobs and triggers"; the rendered videos keep the
  old "Scheduled jobs" label, acceptable), MANUAL-TESTS statuses (Rovo/MCP were "open", both live 9 Dec; gate button,
  continuity, sweep, audit 11–13 Dec), FAILURES F-015/F-016, package.json repository/homepage/bugs, add-gate.png 4K →
  1920.
- Checked, no change needed: secrets/personal emails in tracked files and history (none), .gitignore, `skill.md` vs
  manifest inputs, admin checks (only panel.view, incoming.view, incoming.respond are open; respond refuses rows not
  planned for the caller), codespell (0).
- Coverage (one-off, not added to the repo): engine/service/collectors/executor 88–100%; 0% only for UI files,
  resolvers glue, seed, triggers and sql.ts (thin I/O; covered by live checks).
- Not done (by request): a fresh-site run of the judge path on a brand-new site with the current production build.
  The last full fresh-site run was 21 Nov; the button and steps were checked live on northwind 11 Dec.

Next action: unchanged. Human: repo public, YouTube uploads, Devpost form (see the 13 Dec section).

## 17 Dec 2026: install link for the submission form
- [x] Submission form's "installation link" field: use the link already in `video/raw/install-link.txt`
  (same as README.md, docs/JUDGES.md). Re-opened it today in the built-in browser: shows "Loose Ends, By Vivek
  Ramakrishna (Loose Ends)", Get app, Jira + Confluence. No new link needed.
