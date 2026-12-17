# Loose Ends videos

All videos in one playlist: https://www.youtube.com/playlist?list=PLCZxKVZXFdg8

V1 is the Codegeist submission video. V2 follows the judge path step by step. V3 covers every feature, one chapter
each. V4 shows how it is built. V1–V3 were recorded live on the demo site
`northwind-ops` with the **production** install (10–11 Dec 2026, [VERIFY-LOG](../VERIFY-LOG.md) "Recording-site reset,
sharing, V2 takes") and edited with the pipeline in [`video/`](../../video/): Playwright over Chrome DevTools for the
takes, Kokoro (local) for the narration voice, Remotion for the cut, burned-in captions plus an `.srt`.

Two scenes are terminal cards, not recordings: the MCP answer from Claude Code and the forged-verdict check. Both show
the real output logged on 9 Dec 2026 (VERIFY-LOG "MCP from Claude Code" and "Gate tamper check") and say so on screen.
Rovo chat is not available on free developer sites, so the Rovo step is a card.

## The submission video

| | |
|---|---|
| **V1 · Loose Ends in 4 minutes** | 4:06 (Codegeist limit: under 5:00) |
| YouTube | <!--link:v1-->[youtu.be/IN_x4nMTcKE](https://youtu.be/IN_x4nMTcKE)<!--/link--> |
| Thumbnail | [`docs/images/video-thumbnail.jpg`](../images/video-thumbnail.jpg): background [`docs/images/hero.jpg`](../images/hero.jpg) was generated with ChatGPT (no text or logos in it); the title is set by `video/remotion/Thumbnail.tsx` |
| Script | [`video/scripts/v1-submission.md`](../../video/scripts/v1-submission.md) |
| Local file | `video/out/v1.mp4` + `v1.srt` (git-ignored; rebuild with the commands below) |

What it shows, in order: the problem (deactivation removes access, not what the person held) and Atlassian's own
tracker (AX-1166, 484 votes) → the ticket panel (36 flagged, 9 block) → impact, reasons and coverage → successors from
evidence → plan, dry run, execute with read-back → automation from an export → the Confluence runbook → the gate
refusing "Done" and a forged verdict → READY and the ticket closing → MCP → architecture → the holdout benchmark and the
live check (30 of 30) → limits.

## Supporting videos

| Video | Length | For | Script | YouTube |
|---|---|---|---|---|
| V2 · Judge walkthrough | 3:19 | Judges following [JUDGES.md](../JUDGES.md) | [v2-judge-walkthrough.md](../../video/scripts/v2-judge-walkthrough.md) | <!--link:v2-->[youtu.be/VxPEugdfaj0](https://youtu.be/VxPEugdfaj0)<!--/link--> |
| V3 · Complete feature guide | 6:23 | Admins evaluating Loose Ends; judges who want depth (14 chapters: start a case, scan and coverage, impact, successors, plan and execute, automation and verdict, runbook, the gate, ticket panel and agents, orphan sweep, team continuity, settings and audit, how it is built) | [v3-feature-guide.md](../../video/scripts/v3-feature-guide.md) | <!--link:v3-->[youtu.be/oInfJUa896k](https://youtu.be/oInfJUa896k)<!--/link--> |
| V4 · How Loose Ends is built | 3:18 | Judges scoring technical implementation; developers (one service, resumable scan, Teamwork Graph, pure engine and benchmark, executor precheck and read-back, hash-chained audit, a gate that trusts app storage, read-only agents, jobs) | [v4-architecture.md](../../video/scripts/v4-architecture.md) | <!--link:v4-->[youtu.be/vqsQG5DssNY](https://youtu.be/vqsQG5DssNY)<!--/link--> |
| V5 · Without Loose Ends (live test) | 1:54 | Anyone asking "is this a real problem?": a test user suspended on a live site with nothing checked first, what broke and what didn't, then the same person through Loose Ends | [v5-without-loose-ends.md](../../video/scripts/v5-without-loose-ends.md) | <!--link:v5-->[youtu.be/CyngFkKvd24](https://youtu.be/CyngFkKvd24)<!--/link--> |

V3 chapters (paste into the YouTube description):

```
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

V4 was built on 14 Dec 2026 with no new recording: the architecture diagram with a spotlight per scene, real code
from this repository (line numbers on screen), the 9 Dec terminal cards and takes from 10–13 Dec.

V4 chapters:

```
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
```

All four are on YouTube as **Public** (15 Dec 2026; Devpost refuses unlisted videos), each with English `.srt`
captions and a thumbnail (V1: `docs/images/video-thumbnail.jpg`; V2–V4: `docs/images/videos/v2–v4.jpg`, made by
`video/remotion/Thumbnail.tsx` with props `tag`, `line1`, `line2`, `sub`). Upload V1 as **public** (Codegeist rule); V2 can be public or unlisted. Upload each `.srt` as English captions.

## Rebuild a video

From `video/`, one heavy job at a time on a 14 GB machine:

```bash
npx tsx record/run.ts <scene>          # record a take (Chrome with the demo-site sign-in, CDP port 9334)
uv run voice/tts.py scripts/v1-submission.md
npx tsx edit/build.ts v1               # timeline + out/v1.srt
npx remotion render remotion/index.ts V1 out/v1.mp4 --concurrency=2
npx remotion still remotion/index.ts Thumbnail out/thumbnail.png
```

Scenes live in `video/record/scenes/app.ts`; shots per scene in `video/edit/shots/v1.json`, `v2.json` and `v3.json`.
`edit/build.ts v3` also writes `out/v3-chapters.txt` for the YouTube description.
