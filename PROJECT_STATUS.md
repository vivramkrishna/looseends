# Loose Ends: project status

_Created 2026-11-27 by Claude from the repo docs. No code has changed since 21 Nov (last commit `53d3672`). Single source of truth for resuming without chat history._

## Project Overview
Loose Ends (planned as "Offboarding Impact Scanner") is a Forge app for Codegeist 2026, category Apps for Business Teams. When a person leaves or changes teams, it finds what breaks in Jira, Confluence, JSM Assets and the Teamwork Graph: filters, boards, dashboards and gadgets, subscriptions, schemes, the automation actor, restricted pages, whiteboards and so on. It then plans successors, does a dry run, executes with read-back and undo, and gates the offboarding ticket.

- Submit by 19 Dec 2026 (hard deadline 22 Dec, 12:00 PT).
- Plan: `~/Work/code/codegeist/codegeist-solutions/offboarding impact scanner/plan.md`.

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
6. **Site risk.** The temp-now trial ends 17 Dec, two days before the deadline. Switch it to Free or move the demo.
7. **Name clash** with another entry.
8. **Same category as Plainsight** (Business Teams): the two entries compete with each other. Check the contest rules on multiple entries.
9. **No public repo**, no git remote.

## Pending Work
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
