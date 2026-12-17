# Final submission checklist (human)

In order. Deadline **22 Dec 2026, 12:00 PT** (23 Dec 01:30 IST); target 19 Dec. Each step says who does it.

## 1. Make the repository public (you) · DONE

Checked 14 Dec: `gh repo view` reports PUBLIC; the repo, JUDGES.md and README images return 200 without signing in.

Scanned 14 Dec: no tokens, keys or passwords in any commit or file. The only personal detail is the **commit author
email on all 112 commits** (GitHub shows it once public). Leave it (common), or ask Claude to rewrite the history
first (needs a force push; do it before anyone clones).

GitHub → `vivramkrishna/looseends` → Settings → General → Danger zone → **Change visibility → Public**.
Or, on your yes, Claude runs:

```bash
gh repo edit vivramkrishna/looseends --visibility public --accept-visibility-change-consequences
```

After this, the privacy and support links on the install page and the images in DEVPOST.md work.

## 2. Upload the videos to YouTube (you) · DONE 15 Dec

All four Public with captions and thumbnails: V1 https://youtu.be/IN_x4nMTcKE · V2 https://youtu.be/VxPEugdfaj0 ·
V3 https://youtu.be/oInfJUa896k · V4 https://youtu.be/vqsQG5DssNY (checked signed out with oEmbed; captions show
"Published" in Studio → Subtitles). V1's description lists the other three.

Files are on this machine only (`video/out/`, git-ignored). For each: Visibility as below, "No, it's not made for
kids", Subtitles → Upload file → *With timing* → the `.srt`. Devpost refuses unlisted videos, so **V1 must be Public**.

### V1 · `video/out/v1.mp4` (4:06) · Public · captions `v1.srt` · thumbnail `docs/images/video-thumbnail.jpg`

Title:
```
Loose Ends: see what breaks before someone leaves (Codegeist 2026)
```
Description:
```
When someone leaves, IT deactivates the account and the damage shows up weeks later: filters behind boards and dashboards, subscriptions, the account automation rules run as, pages locked to one person, components that still route work to them.

Loose Ends is an Atlassian Forge app for Jira and Confluence. It finds what would break before the account goes, suggests a successor for each item from real evidence, moves everything with a dry run, read-back and undo, and gates the offboarding ticket until it is ready.

No data leaves Atlassian. No AI model inside.

Source code and judge guide: https://github.com/vivramkrishna/looseends
Codegeist 2026 · Apps for Business Teams

Narration: Kokoro TTS. Background art of the thumbnail: generated with ChatGPT.
```

### V2 · `video/out/v2.mp4` (3:19) · Public or Unlisted · captions `v2.srt`

Title: `Loose Ends: judge walkthrough (install to a blocked ticket)`

Description:
```
Step by step through the judge guide: install, load the demo, open the case, add the gate, try to close the offboarding ticket, then run the live check.

Judge guide: https://github.com/vivramkrishna/looseends/blob/main/docs/JUDGES.md
```

### V3 · `video/out/v3.mp4` (6:23) · Public or Unlisted · captions `v3.srt`

Title: `Loose Ends: every feature (complete guide)`

Description (the timestamps become YouTube chapters; same as `video/out/v3-chapters.txt`):
```
Every feature of Loose Ends, one chapter each. Source: https://github.com/vivramkrishna/looseends

0:00 What Loose Ends does
0:32 Start a case
0:55 The scan and its coverage
1:18 Impact
1:48 Successors
2:14 Plan, dry run, execute, undo
2:46 Automation, checklist and verdict
3:41 Handover runbook
3:52 The deactivation gate
4:24 Where else it shows up
4:38 Orphan sweep
4:54 Team continuity
5:09 Settings, audit and proof
5:49 How it is built
```

### V4 · `video/out/v4.mp4` (3:18) · Public or Unlisted · captions `v4.srt`

Title: `How Loose Ends works: a Forge app from scan to a gate you can't edit open`

Description:
```
How Loose Ends is built, from a scan to a deactivation gate that can't be edited open. One Forge app, everything inside Atlassian, no outside hosts and no AI model.

0:00 One Forge app
0:13 Five entry points, one service
0:36 Resumable scans and coverage
0:56 Teamwork Graph
1:10 A pure engine, tested hard
1:38 Executor: precheck, read back, undo
2:02 Hash-chained audit
2:13 The deactivation gate
2:43 Read-only agents
2:52 Jobs and triggers

Source, benchmark and verify log: https://github.com/vivramkrishna/looseends
```

### V5 · `video/out/v5.mp4` (1:54) · Public · captions `v5.srt` · thumbnail `docs/images/videos/v5.jpg` · **uploaded 17 Dec: https://youtu.be/CyngFkKvd24**

Filmed live on 15 Dec (a test user suspended, then restored; results in docs/VERIFY-LOG.md).

Title: `We suspended a Jira user with nothing checked first. Here is what broke.`

Description:
```
Filmed live on our demo Jira site (15 Dec 2026) with a test account. We suspended Sam's access in Atlassian Administration: one click, no confirmation, nothing checked first.

What happened:
- New Payments API work silently went to the project's default assignee instead of the right person.
- An automation rule running as Sam failed on every new ticket ("the flow actor doesn't have permission").
- The team board kept working, but its filter now has no active owner.

Then we restored Sam and asked Loose Ends first: 4 things found before the click, and no "ready" until the automation export is checked.

Every result, including what didn't break: https://github.com/vivramkrishna/looseends/blob/main/docs/VERIFY-LOG.md
Source, benchmark and guide: https://github.com/vivramkrishna/looseends
```

## 3. Send Claude the URLs (you); Claude swaps them in and pushes · DONE 15 Dec (Devpost URL still to add)

```bash
npx tsx scripts/fill-links.ts v1=https://youtu.be/… v2=https://youtu.be/… v3=https://youtu.be/… v4=https://youtu.be/…
```

This fills README (link and thumbnail), `docs/submission/VIDEOS.md` and every `{{…}}` token in `DEVPOST.md`. After you
create the Devpost project, run it once more with `devpost=https://devpost.com/software/…`.

## 4. Fill the Devpost form (you; Claude can fill it with you in the browser, never presses Submit)

Copy each field from [DEVPOST.md](DEVPOST.md), in its order: project name, elevator pitch, thumbnail
(`docs/images/video-thumbnail-3x2.jpg`), "About the project" story, built with, gallery images, video URL (V1),
repository URL, install link, testing instructions, category **Apps for Business Teams**, **one** bonus prize, the
technology explanation, Forge experience, AI tools.

Only you: personal and eligibility fields (Additional info won't save until all required ones are filled), the bonus
choice, and the final **Submit**.

## 5. Pre-submit check (you, or Claude on your yes)

- Preview page: title, pitch and thumbnail look right.
- The video plays on the Devpost page.
- The install link opens the "Get app" page.
- Gallery images render; README images render on GitHub.
- The repository link opens without signing in.

## Keep it working until 3 Feb 2027

- Don't delete the production app or change its Distribution settings; the install link must keep working.
- northwind-ops is a free developer site: the judge path doesn't depend on it (judges install on their own site).
- If Atlassian's Ecoscanner opens tickets, the dependency fix is in (`npm audit` 0 on 14 Dec, deployed to production as
  noted in PROJECT_STATUS.md); reply text is in PROJECT_STATUS.md.
