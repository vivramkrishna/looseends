# Manual tests (dev site, before each production deploy)

Not runnable yet: needs the Forge layer (Phase 2+).

1. Load demo data → progress completes; demo case opens on Impact.
2. Headline count equals the expected count in `seed:state.expected`; live check shows "Found N of N".
3. Successors: every blocking row has a decision; override one with the UserPicker.
4. Approve → Dry run: grants listed before the moves they enable, "widens access" warnings shown.
5. Execute: every row ends VERIFIED, SKIPPED (with reason) or FAILED (with reason).
6. Change one filter owner by hand, re-run Execute on it → SKIPPED "changed by someone else".
7. Undo all → owners back to the leaver; read-back confirms.
8. Publish runbook → page exists in the chosen space with label `looseends-handover`; re-publish updates the same page.
9. Automation: upload the sample → 4 rules found; re-upload with one rule fixed → that rule shows "verified by re-export".
10. Verdict: NOT READY → READY after execution and checklist; gate blocks then allows the transition.
11. Audit → Verify chain: "Chain intact".
12. Remove demo data → only seeded ids removed; pages in trash.
