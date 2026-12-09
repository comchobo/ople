---
name: refine-prd-md
description: Update the existing PRD.md whenever requirements are added, modified, or deleted, even without a PR; verify alignment before opening a PR that changes PRD.md, may affect product behavior, or changes this verification procedure.
---

Revise the existing `PRD.md` to reflect added, modified, or deleted requirements, keeping it accurate and consistent without touching unrelated content.

## Prepare the change

- Use the requested product behavior as the source of intent. Follow the writing rules and terminology in `PRD.md`; update only affected requirements and their references. Do not document an accidental implementation change as a requirement to make a review pass.
- Pin the target base commit and capture the full candidate, including staged, unstaged, and new files intended for the PR, as a fixed tree or unchanged checkout with a verifiable manifest. Use the merge base of the target and candidate branch for the PR diff. Collect implementation and behavior evidence tied to that candidate. If target-only changes affect the scope, incorporate them into the candidate and verify again.

## Verification loop and PR gate

1. Read `agents/prd-verifier.md` relative to this skill. Launch a fresh general-purpose subagent with the full verifier instructions, the original requested scope, checkout path, exact base and candidate revision (or working-tree snapshot), complete diff, and available evidence. Require the subagent to inspect the actual files.
2. Act on the report. Fix every mismatch in the implementation or PRD according to the requested behavior and obtain missing evidence. Run relevant checks again. Repeat with a fresh reviewer on the updated candidate until it passes. If intent is unclear, required evidence is unavailable, or the review cannot complete, stop and report the blocker; do not open a PR, even as a draft.
3. When a PR is requested, prepare and push the final commit only after the initial verification passes. Immediately before PR creation, launch a **new independent subagent** with the full verifier instructions, the original request and all agreed scope clarifications, the checkout path, the exact remote target base and pushed head SHAs, their merge-base SHA, the full `git diff <merge-base> <head>`, and evidence tied to that head. Inspect the head via Git objects or a clean checkout pinned to that SHA. Do this even if the initial review found no issues. Do not pass prior verdicts or findings. If it does not pass, return to the feedback loop, then repeat the independent final verification on the new revision.
4. Open the PR only after the independent reviewer returns `PASS` for the exact revisions that will be submitted. Recheck the remote base and head refs before creating it; if either has changed, invalidate the approval and verify again before opening the PR. Include the review scope, revisions, verdict, and key evidence in the PR body. A self-review, green test run, or absent/incomplete agent report is not a substitute.
