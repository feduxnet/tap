# feduxnet/tap

English · [Deutsch](README.de.md)

What a family installs of the planner apps, the holiday planner and the meal planner, comes from here.

## Installing

**How to install the planners is in their help, and only there.** The help asks you to sign in with GitHub, with an account that may read the planners' repositories. The packages themselves are public.

| | Holiday planner | Meal planner |
| --- | --- | --- |
| With Homebrew | [Help](https://feduxnet.github.io/holiday-planner-docs/en/getting-started/install-the-server/#macos) | [Help](https://feduxnet.github.io/meal-planner-docs/en/getting-started/install-the-server/#macos) |
| With apt | [Help](https://feduxnet.github.io/holiday-planner-docs/en/server/install-without-container/#apt) | [Help](https://feduxnet.github.io/meal-planner-docs/en/server/install-without-container/#apt) |
| The app on a Mac | [Help](https://feduxnet.github.io/holiday-planner-docs/en/people-and-devices/install-the-mac-app/) | [Help](https://feduxnet.github.io/meal-planner-docs/en/people-and-devices/install-the-mac-app/) |
| Updating and going back | [Help](https://feduxnet.github.io/holiday-planner-docs/en/server/update-and-logs/) | [Help](https://feduxnet.github.io/meal-planner-docs/en/server/update-and-logs/) |
| What changed in each release | [Help](https://feduxnet.github.io/holiday-planner-docs/en/releases/) | [Help](https://feduxnet.github.io/meal-planner-docs/en/releases/) |

## What is here

| What | Where |
| --- | --- |
| Homebrew formulas and casks | `Formula/` and `Casks/` on the branch `main`. |
| The apt repository | The branch `apt`, signed. |
| The files themselves | The releases of [`feduxnet/apps-releases`](https://github.com/feduxnet/apps-releases/releases) |

The workflow [`publish`](.github/workflows/publish.yml) writes both: the branch `apt` at once, the formulas and casks as a pull request from the branch `homebrew`. **Homebrew offers a new version only after that pull request is merged.** Compare its versions and checksums with the release first. Then approve the runs that wait there (*Approve workflows to run*, at the checks): `main` takes the pull request only once the checks in them are green. The workflow `publish` starts the same checks itself, so that you see their result before that, but they do not count for the merge. If the workflow may not open the pull request (Settings → Actions → General → *Allow GitHub Actions to create and approve pull requests*), its run shows a link to do it by hand. A planner's release workflow starts `publish` with the event `release` (`repository_dispatch`) once its files are published. It can also be started by hand (Actions → publish → Run workflow), for instance after a run that failed: it always reads the releases as they are and can run again without harm.

**What was tried:** the workflow ran for the releases `v0.1.2` of both planners, and `apt` read the signed list from GitHub and fetched a package. The scripts are tried by `scripts/test.sh`, with made-up releases. The package of the meal planner was installed with `apt` in a container, taken back a version, updated and removed. Not tried: installing with `brew`, and a Mac.

## Homebrew

This repository is not called `homebrew-tap`, so `brew tap` needs its address: `https://github.com/feduxnet/tap`. `meal-planner` is the server, for macOS and Linux; `meal-planner-app` is the app, for a Mac with Apple silicon. Formula and cask name the checksum of each file, so Homebrew installs only what the release held when they were written. If a release holds no app for the Mac, the cask stays at the version before.

`brew uninstall --zap` also moves the app's data to the Trash, for the user who runs `brew`. With it goes the data of the server that the app itself runs, which may be the only copy there is. Without `--zap` all data stays. Homebrew goes by the cask as it was when the app was installed, so this holds for an app installed from a cask with a `zap` stanza. The list of places is in `scripts/cask.sh`; a new place in the app belongs there too. The data of a server installed on its own is never on it, not even in the folder that a server started by hand shares with the app. Homebrew cannot remove entries in the keychain; as long as the app is not signed by a developer, it has none.

A server looks once an hour whether the formula here names a newer version than its own, and says so in its log and in the settings of the family's apps. Each planner's server knows from where its program lies that it came from Homebrew. So the apps show the right commands. What the setting `updates` does is in the help.

## apt

The job `apt` takes the Debian packages of each planner's three newest versions from the releases of `feduxnet/apps-releases`, so that `apt` can go one version back. A package goes in only if its release's `SHA256SUMS` names it and the checksum fits. The job signs the list of packages and writes everything over the branch `apt` as one commit.

The list is signed with the key whose fingerprint is

```
3738 C9B3 AA3F A499 79E6  E0AF E955 96DC C559 EBD3
```

The help names the same one: compare them, because the key comes over the same way as the packages. GitHub keeps these files for up to five minutes, so a new version can take that long to appear.

### The signing key

The list of packages is signed with the key in the repository secret `APT_GPG_PRIVATE_KEY`: a private key as `gpg --armor --export-secret-keys` prints it, without a passphrase. Without the secret the job fails and leaves the branch as it was: a list nobody signed is not published from a public repository.

Whoever holds this key, or can write to the branch `apt` and to the secret, decides what `apt` installs on every machine that uses this repository. Keep the key nowhere but in the secret.

To replace the key:

```sh
export GNUPGHOME=$(mktemp -d)
gpg --batch --passphrase '' --quick-generate-key 'Planner apps apt (feduxnet/tap)' ed25519 sign never
gpg --list-secret-keys --with-colons | awk -F: '$1 == "fpr" { print $10; exit }'
gpg --armor --export-secret-keys
```

Store what the last command prints as the secret `APT_GPG_PRIVATE_KEY` (Settings → Secrets and variables → Actions), write the fingerprint into this file, its translation and the help of both planners ("Install the server without the container"), delete the folder, and run the workflow. Every machine that uses the repository then has to fetch `key.asc` again.

## Working on it

```sh
scripts/test.sh
```

needs `dpkg-deb`, `dpkg-scanpackages` (package `dpkg-dev`), `gpg`, `apt-get`, `zip`, `unzip` and `ruby`, and changes nothing outside a temporary folder. The workflow [`check`](.github/workflows/check.yml) runs it on every pull request.

`scripts/check-secrets.sh` looks through every commit for keys, tokens and passwords, with Betterleaks and gitleaks. The same workflow runs it. It does not look at the branch `apt`, which the workflow `publish` writes.

Every pull request is held to the definition of done, [`.claude/skills/definition-of-done/SKILL.md`](.claude/skills/definition-of-done/SKILL.md): the workflow `done` reads its text and looks for personal information and secrets, the workflow `issues` looks whether a new issue says enough. What this repository asks for is in [`done.json`](done.json).
