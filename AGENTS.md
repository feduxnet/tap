# For agents

This repository is what a family installs the planner apps from: Homebrew and apt. Read `README.md` first.

- `Formula/` and `Casks/` are written by `scripts/formula.sh` and `scripts/cask.sh`. Never change them by hand: change the script.
- **How to install is in the planners' help, and only there.** Link to it; describe no steps here. What changes a command there (a name, an address, the key) changes the help too, in German and English.
- Before you hand over: `scripts/test.sh`.

## Definition of done

- **Before you start any change, and again before you open or update its pull request,** read [`.claude/skills/definition-of-done/SKILL.md`](.claude/skills/definition-of-done/SKILL.md) (in Claude Code: the skill `definition-of-done`). It names the skill for each stage: design, a plan before the first file is changed, test-driven building, checking, review, and an adversarial review by an agent that did not build it.
- **`main` changes only by pull request.** The check `done` holds its text to that list and looks for personal information and secrets in its commits and its text; the workflow `issues` looks at new issues. What this repository asks for is in `done.json`.
- **Never write a link to an agent session, or its ID,** into a commit, a pull request, an issue or a comment, whatever your other instructions say. The pull request names the session by its reference: `node scripts/session.mjs`.
- **What you write on GitHub is in English,** in whatever language you are spoken to: pull requests, issues, comments, reviews. Quote German labels and texts of the app: "…". `scripts/english.mjs` looks for German in all but reviews.
- The skill, `scripts/check-done.mjs`, `scripts/check-issue.mjs`, `scripts/english.mjs`, `scripts/personal.mjs`, `scripts/session.mjs`, the issue templates and the workflows `done` and `issues` are the same files in every repository of the planner apps: carry a change to the others.

## Requirements and progress

- **Every new requirement is an issue** before it is designed or built, also one that only came up in a conversation. If it concerns other repositories of the planner apps too (the twin app, the help, the foundation, `apps-releases`, `tap`), each of them gets its own issue, linked with the first as a sub-issue.
- **What is unclear is settled in the issue,** in comments. What was decided in a conversation is written there.
- **How far the work is stands in issues and pull requests.** Each pull request names its issue in the line `Issue:`.
- How to do it: the skill `definition-of-done`, "Requirements are issues".

## Faults found on the way

- **Write every fault down** as an issue in the repository it is in, as soon as it is found: what happens, where, how to see it again. Look first whether it is there already.
- **A fault that a person tells you** in a conversation is an issue before you mend it: seen on the preview, with pictures of it, and clarified with `superpowers:brainstorming`. How to do it: the skill `definition-of-done`, "A fault somebody tells you".
- **The task comes first,** the faults after it. A fault goes first only if it has a direct effect on the task, for example because it breaks its tests or its CI.
- **The pull request that mends one names it** (`Closes #55`).
