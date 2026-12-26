# For agents

This repository is what a family installs the planner apps from: Homebrew and apt. Read `README.md` first.

- `Formula/` and `Casks/` are written by `scripts/formula.sh` and `scripts/cask.sh`. Never change them by hand: change the script.
- **How to install is in the planners' help, and only there.** Link to it; describe no steps here. What changes a command there (a name, an address, the key) changes the help too, in German and English.
- Before you hand over: `scripts/test.sh`.

## Faults found on the way

- **Write every fault down** as an issue in the repository it is in, as soon as it is found: what happens, where, how to see it again. Look first whether it is there already.
- **The task comes first,** the faults after it. A fault goes first only if it has a direct effect on the task, for example because it breaks its tests or its CI.
- **The pull request that mends one names it** (`Closes #55`).
