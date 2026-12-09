---
name: verify-prd-alignment
description: Verify PRD alignment immediately before opening a pull request or updating its commits or target branch.
---

Start with a clean, committed tree. Fetch the intended PR base; record its branch name, the full HEAD SHA, and `git merge-base <base-ref> HEAD`.

Give a fresh general-purpose agent the task requirements, both commit IDs, repository access, and the full [reviewer instructions](agents/reviewer.md). Require a read-only review. If unavailable, blocked, or incomplete, stop before publishing.

Resolve each mismatch against the intended requirements. Use `refine-prd-md` only for intentional requirement changes; otherwise correct the implementation or tests. Repeat on the final diff with a fresh reviewer.

On PASS, include the reviewer's mapping and verification results (or concrete no-impact rationale) under `## PRD 정합성` in the PR body. Add three standalone lines: `PRD-Verdict: PASS`, `PRD-Head: <full HEAD SHA>` and `PRD-Base: <target branch name>`. Recheck HEAD, target and clean status before publishing. Refresh the report on subsequent updates.
