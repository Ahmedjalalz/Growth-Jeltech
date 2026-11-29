---
description: Start the next unchecked task from IMPLEMENTATION_PLAN.md safely
---

1. Read `AGENTS.md` and `IMPLEMENTATION_PLAN.md`.
2. Find the first unchecked task (or the task id I give you). State its id and goal.
3. Write a short plan: files to change, tables to add, risks, and what needs my approval.
4. Stop and wait for my approval before changing anything that touches auth, RLS, migrations, budgets, or dependencies.
5. Implement, then run typecheck, lint and tests; fix failures.
6. For UI work, check it in the browser and show a screenshot.
7. Tick the task, add one line to the Progress log, update the Decisions log if needed, and summarise in plain language what I should review.
