# feduxnet/tap

What a family installs of the planner apps, the holiday planner and the meal planner, comes from here:

| What | Where |
| --- | --- |
| Homebrew formulas and casks | `Formula/` and `Casks/` on the branch `main`. **None yet.** |
| The apt repository | The branch `apt`, written and signed by the workflow [`apt`](.github/workflows/apt.yml). **Not there yet:** it is written when the first packages are released. |
| The files themselves | The releases of [`feduxnet/apps-releases`](https://github.com/feduxnet/apps-releases/releases) |

## apt

**Not yet tried against GitHub.** The scripts are tried by `scripts/test.sh`, which lets `apt` read a signed repository from a folder. Not tried: the workflow on GitHub, and `apt` fetching from GitHub.

The workflow `apt` takes the Debian packages of each planner's three newest versions from the releases of `feduxnet/apps-releases`, so that `apt` can go one version back. A package goes in only if its release's `SHA256SUMS` names it and the checksum fits. The workflow signs the list of packages and writes everything over the branch `apt` as one commit.

It runs when it is started by hand (Actions → apt → Run workflow), or when a release sends it the event `release` (`repository_dispatch`). No release workflow sends that event yet.

On Debian or Ubuntu, once the branch is there:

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

### The signing key

The list of packages is signed with the key in the repository secret `APT_GPG_PRIVATE_KEY`: a private key as `gpg --armor --export-secret-keys` prints it, without a passphrase. Without the secret the workflow fails and leaves the branch as it was: a list nobody signed is not published from a public repository.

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

needs `dpkg-deb`, `dpkg-scanpackages` (package `dpkg-dev`), `gpg` and `apt-get`, and changes nothing outside a temporary folder. The workflow [`check`](.github/workflows/check.yml) runs it on every pull request.
