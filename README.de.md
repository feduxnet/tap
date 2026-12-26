# feduxnet/tap

[English](README.md) · Deutsch

Was eine Familie von den Planner-Apps installiert, dem Urlaubsplaner und dem Essensplaner, kommt von hier:

| Was | Wo |
| --- | --- |
| Formeln und Casks für Homebrew | `Formula/` und `Casks/` im Branch `main`. |
| Das apt-Repository | Der Branch `apt`, signiert. |
| Die Dateien selbst | Die Releases von [`feduxnet/apps-releases`](https://github.com/feduxnet/apps-releases/releases) |

Der Workflow [`publish`](.github/workflows/publish.yml) schreibt beides: den Branch `apt` sofort, die Formeln und Casks als Pull Request aus dem Branch `homebrew`. **Homebrew bietet eine neue Version erst an, wenn dieser Pull Request gemergt ist.** Vergleiche vorher seine Versionen und Prüfsummen mit dem Release. Seine Prüfungen startet der Workflow `publish` selbst; zeigt GitHub dort trotzdem einen Lauf, der auf eine Freigabe wartet, ist das ein zweiter mit denselben Prüfungen, und du musst nichts tun. Darf der Workflow ihn nicht öffnen (Settings → Actions → General → *Allow GitHub Actions to create and approve pull requests*), zeigt sein Lauf einen Link, um ihn von Hand zu öffnen. Der Release-Workflow eines Planners startet ihn mit dem Ereignis `release` (`repository_dispatch`), sobald seine Dateien veröffentlicht sind. Er lässt sich auch von Hand starten (Actions → publish → Run workflow), zum Beispiel nach einem fehlgeschlagenen Lauf: Er liest die Releases immer so, wie sie sind, und kann ohne Schaden noch einmal laufen.

**Was erprobt ist:** Der Workflow lief für die Releases `v0.1.2` beider Planner, und `apt` las die signierte Liste von GitHub und holte ein Paket. Die Skripte erprobt `scripts/test.sh`, mit erfundenen Releases. Nicht erprobt: das Installieren mit `brew`, und ein Mac.

## Homebrew

```sh
brew tap feduxnet/tap https://github.com/feduxnet/tap
brew install meal-planner
brew install --cask meal-planner-app
```

Dasselbe mit `holiday-planner`. Die Adresse in der ersten Zeile ist nötig: Ohne sie sucht Homebrew nach einem Repository namens `homebrew-tap`. Ein GitHub-Konto oder ein Token brauchst du nicht.

`meal-planner` ist der Server, für macOS und Linux; `meal-planner-app` ist die App, für einen Mac mit Apple-Chip. Formel und Cask nennen die Prüfsumme jeder Datei, Homebrew installiert also nur, was das Release enthielt, als sie geschrieben wurden. Enthält ein Release keine App für den Mac, bleibt der Cask bei der Version davor.

Ein Server sieht einmal in der Stunde nach, ob die Formel hier eine neuere Version nennt als seine eigene, und sagt es in seinem Log und in den Einstellungen der Apps der Familie. Der Dienst der Formel sagt dem Server, dass er von Homebrew kommt (`MP_INSTALL_METHOD=homebrew`, `HP_INSTALL_METHOD=homebrew`), deshalb zeigen die Apps diese beiden Befehle:

```sh
brew upgrade meal-planner
brew services restart meal-planner
```

Mit `MP_UPDATE=auto` (`HP_UPDATE=auto`) in den Einstellungen des Servers führt ein Server von Homebrew das Upgrade selbst aus und startet neu; `off` schaltet das Nachsehen ab. Was jede Einstellung bewirkt, steht in der Anleitung des Planners, `deploy/README.md`, Abschnitt „Updates“. Die Zeile im Dienst kommt mit der ersten Formel, die nach dieser Änderung geschrieben wird; bis dahin gilt ein Server von Homebrew als von Hand eingerichtet, und sein Hinweis nennt keinen Befehl.

## apt

Der Job `apt` nimmt die Debian-Pakete der drei neuesten Versionen jedes Planners aus den Releases von `feduxnet/apps-releases`, damit `apt` eine Version zurückgehen kann. Ein Paket kommt nur hinein, wenn die `SHA256SUMS` seines Releases es nennt und die Prüfsumme stimmt. Der Job signiert die Liste der Pakete und überschreibt den Branch `apt` mit allem als einem Commit.

Unter Debian oder Ubuntu:

```sh
sudo install -d -m 755 /etc/apt/keyrings
curl -fsS https://raw.githubusercontent.com/feduxnet/tap/apt/key.asc | gpg --dearmor | sudo tee /etc/apt/keyrings/planner-apps.gpg > /dev/null
gpg --show-keys /etc/apt/keyrings/planner-apps.gpg
echo 'deb [signed-by=/etc/apt/keyrings/planner-apps.gpg] https://raw.githubusercontent.com/feduxnet/tap/apt stable main' | sudo tee /etc/apt/sources.list.d/planner-apps.list
sudo apt update
```

Vergleiche den Fingerabdruck, den `gpg --show-keys` ausgibt, mit dem hier unten, bevor du weitermachst: Der Schlüssel kommt auf demselben Weg wie die Pakete, also ist der Fingerabdruck das, worauf du vertraust.

```
3738 C9B3 AA3F A499 79E6  E0AF E955 96DC C559 EBD3
```

Sind sie gleich:

```sh
sudo apt install meal-planner
```

Dasselbe mit `holiday-planner`. GitHub hält diese Dateien bis zu fünf Minuten vor, so lange kann es dauern, bis eine neue Version erscheint.

### Der Signaturschlüssel

Die Liste der Pakete wird mit dem Schlüssel im Repository-Secret `APT_GPG_PRIVATE_KEY` signiert: ein privater Schlüssel, wie `gpg --armor --export-secret-keys` ihn ausgibt, ohne Passphrase. Ohne das Secret schlägt der Job fehl und lässt den Branch, wie er war: Eine Liste, die niemand signiert hat, wird nicht aus einem öffentlichen Repository veröffentlicht.

Wer diesen Schlüssel hat oder in den Branch `apt` und in das Secret schreiben kann, entscheidet, was `apt` auf jedem Rechner installiert, der dieses Repository nutzt. Bewahre den Schlüssel nirgends auf als im Secret.

Den Schlüssel ersetzen:

```sh
export GNUPGHOME=$(mktemp -d)
gpg --batch --passphrase '' --quick-generate-key 'Planner apps apt (feduxnet/tap)' ed25519 sign never
gpg --list-secret-keys --with-colons | awk -F: '$1 == "fpr" { print $10; exit }'
gpg --armor --export-secret-keys
```

Speichere, was der letzte Befehl ausgibt, als Secret `APT_GPG_PRIVATE_KEY` (Settings → Secrets and variables → Actions), schreibe den Fingerabdruck in diese Datei, lösche den Ordner und starte den Workflow. Jeder Rechner, der das Repository nutzt, muss danach `key.asc` neu holen.

## Daran arbeiten

```sh
scripts/test.sh
```

braucht `dpkg-deb`, `dpkg-scanpackages` (Paket `dpkg-dev`), `gpg`, `apt-get`, `zip`, `unzip` und `ruby` und ändert nichts außerhalb eines temporären Ordners. Der Workflow [`check`](.github/workflows/check.yml) führt es bei jedem Pull Request aus.

`scripts/check-secrets.sh` durchsucht jeden Commit nach Schlüsseln, Tokens und Passwörtern, mit Betterleaks und gitleaks. Derselbe Workflow führt es aus. Den Branch `apt`, den der Workflow `publish` schreibt, sieht es sich nicht an.

Jeder Pull Request muss die Definition of Done erfüllen, [`.claude/skills/definition-of-done/SKILL.md`](.claude/skills/definition-of-done/SKILL.md): Der Workflow `done` liest seinen Text und sucht nach persönlichen Angaben und Geheimnissen, der Workflow `issues` sieht nach, ob ein neues Issue genug sagt. Was dieses Repository verlangt, steht in [`done.json`](done.json).
