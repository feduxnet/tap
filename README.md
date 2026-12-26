# feduxnet/tap

English · [Deutsch](README.de.md)

What a family installs of the planner apps, the holiday planner and the meal planner, comes from here:

| What | Where |
| --- | --- |
| Homebrew formulas and casks | `Formula/` and `Casks/` on the branch `main`. |
| The apt repository | The branch `apt`, signed. |
| The files themselves | The releases of [`feduxnet/apps-releases`](https://github.com/feduxnet/apps-releases/releases) |

The workflow [`publish`](.github/workflows/publish.yml) writes both: the branch `apt` at once, the formulas and casks as a pull request from the branch `homebrew`. **Homebrew offers a new version only after that pull request is merged.** Compare its versions and checksums with the release first. The workflow `publish` starts its checks itself; if GitHub still shows a run that waits for approval there, it is a second one of the same checks and needs nothing. If the workflow may not open it (Settings → Actions → General → *Allow GitHub Actions to create and approve pull requests*), its run shows a link to open it by hand. A planner's release workflow starts it with the event `release` (`repository_dispatch`) once its files are published. It can also be started by hand (Actions → publish → Run workflow), for instance after a run that failed: it always reads the releases as they are and can run again without harm.

**What was tried:** the workflow ran for the releases `v0.1.2` of both planners, and `apt` read the signed list from GitHub and fetched a package. The scripts are tried by `scripts/test.sh`, with made-up releases. Not tried: installing with `brew`, and a Mac.

## Homebrew

```sh
brew tap feduxnet/tap https://github.com/feduxnet/tap
brew install meal-planner
brew install --cask meal-planner-app
```

The same with `holiday-planner`. The address in the first line is needed: without it Homebrew looks for a repository called `homebrew-tap`. No GitHub account or token is needed.

`meal-planner` is the server, for macOS and Linux; `meal-planner-app` is the app, for a Mac with Apple silicon. Formula and cask name the checksum of each file, so Homebrew installs only what the release held when they were written. If a release holds no app for the Mac, the cask stays at the version before.

A server looks once an hour whether the formula here names a newer version than its own, and says so in its log and in the settings of the family's apps. The formula's service tells the server that it came from Homebrew (`MP_INSTALL_METHOD=homebrew`, `HP_INSTALL_METHOD=homebrew`), so the apps show these two commands:

```sh
brew upgrade meal-planner
brew services restart meal-planner
```

With `MP_UPDATE=auto` (`HP_UPDATE=auto`) in the server's settings, a server from Homebrew runs the upgrade itself and starts anew; `off` stops the look. What each setting does is in the planner's own guide, `deploy/README.md`, "Updates". The line in the service comes with the first formula written after this change; until then a server from Homebrew counts as put in place by hand and its notice names no command.

## apt

The job `apt` takes the Debian packages of each planner's three newest versions from the releases of `feduxnet/apps-releases`, so that `apt` can go one version back. A package goes in only if its release's `SHA256SUMS` names it and the checksum fits. The job signs the list of packages and writes everything over the branch `apt` as one commit.

On Debian or Ubuntu:

```sh
sudo install -d -m 755 /etc/apt/keyrings
curl -fsS https://raw.githubusercontent.com/feduxnet/tap/apt/key.asc | gpg --dearmor | sudo tee /etc/apt/keyrings/planner-apps.gpg > /dev/null
gpg --show-keys /etc/apt/keyrings/planner-apps.gpg
echo 'deb [signed-by=/etc/apt/keyrings/planner-apps.gpg] https://raw.githubusercontent.com/feduxnet/tap/apt stable main' | sudo tee /etc/apt/sources.list.d/planner-apps.list
sudo apt update
```

Compare the fingerprint that `gpg --show-keys` prints with the one below before you go on: the key comes over the same way as the packages, so the fingerprint is what you trust.

```
3738 C9B3 AA3F A499 79E6  E0AF E955 96DC C559 EBD3
```

If they are the same:

```sh
sudo apt install meal-planner
```

The same with `holiday-planner`. GitHub keeps these files for up to five minutes, so a new version can take that long to appear.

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

Store what the last command prints as the secret `APT_GPG_PRIVATE_KEY` (Settings → Secrets and variables → Actions), write the fingerprint into this file, delete the folder, and run the workflow. Every machine that uses the repository then has to fetch `key.asc` again.

## Working on it

```sh
scripts/test.sh
```

needs `dpkg-deb`, `dpkg-scanpackages` (package `dpkg-dev`), `gpg`, `apt-get`, `zip`, `unzip` and `ruby`, and changes nothing outside a temporary folder. The workflow [`check`](.github/workflows/check.yml) runs it on every pull request.

`scripts/check-secrets.sh` looks through every commit for keys, tokens and passwords, with Betterleaks and gitleaks. The same workflow runs it. It does not look at the branch `apt`, which the workflow `publish` writes.

Every pull request is held to the definition of done, [`.claude/skills/definition-of-done/SKILL.md`](.claude/skills/definition-of-done/SKILL.md): the workflow `done` reads its text and looks for personal information and secrets, the workflow `issues` looks whether a new issue says enough. What this repository asks for is in [`done.json`](done.json).
