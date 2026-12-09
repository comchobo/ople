---
name: verify-design
description: Verify DESIGN.md compliance before finalizing changes to UI, styles, interactions, visible output or the design contract. Also use for an explicit design audit.
---

Identify the PR base and the revision under review, including staged, unstaged and new files. Trace shared styles, data and components to the screens they affect. For a full audit include every implemented screen; for a DESIGN.md change include all consumers of the changed rules.

Collect reproducible evidence from the Compose dev app: routes, fixture/state, viewport, actions, measurements, screenshots and relevant behavior-test results. Attach UI screenshots to the PR body. Use synthetic content, not credentials or personal recordings.

Delegate to a fresh read-only general-purpose agent with `agents/reviewer.md` (relative to this skill), the task, base, full change set and evidence. Give it access to the checkout and artifacts. Do not substitute the implementer's self-review.

Fix violations, obtain missing evidence and repeat with a fresh reviewer on the final revision. Only report compliance after PASS. If blocked, report the missing verification and how to complete it. Include the review scope, verdict and evidence in the PR.
