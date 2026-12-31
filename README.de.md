# feduxnet/tap

[English](README.md) · Deutsch

Was eine Familie von den Planner-Apps installiert, dem Urlaubsplaner und dem Essensplaner, kommt von hier.

## Installieren

**Wie man die Planer installiert, steht in ihrer Hilfe, und nur dort.** Die Hilfe verlangt eine Anmeldung bei GitHub, mit einem Konto, das die Repositories der Planer lesen darf. Die Pakete selbst sind öffentlich.

| | Urlaubsplaner | Essensplaner |
| --- | --- | --- |
| Mit Homebrew | [Hilfe](https://feduxnet.github.io/holiday-planner-docs/getting-started/install-the-server/#macos) | [Hilfe](https://feduxnet.github.io/meal-planner-docs/getting-started/install-the-server/#macos) |
| Mit apt | [Hilfe](https://feduxnet.github.io/holiday-planner-docs/server/install-without-container/#apt) | [Hilfe](https://feduxnet.github.io/meal-planner-docs/server/install-without-container/#apt) |
| Die App auf einem Mac | [Hilfe](https://feduxnet.github.io/holiday-planner-docs/people-and-devices/install-the-mac-app/) | [Hilfe](https://feduxnet.github.io/meal-planner-docs/people-and-devices/install-the-mac-app/) |
| Aktualisieren und zurückgehen | [Hilfe](https://feduxnet.github.io/holiday-planner-docs/server/update-and-logs/) | [Hilfe](https://feduxnet.github.io/meal-planner-docs/server/update-and-logs/) |
| Was sich in jedem Release geändert hat | [Hilfe](https://feduxnet.github.io/holiday-planner-docs/releases/) | [Hilfe](https://feduxnet.github.io/meal-planner-docs/releases/) |

## Was hier liegt

| Was | Wo |
| --- | --- |
| Formeln und Casks für Homebrew | `Formula/` und `Casks/` im Branch `main`. |
| Das apt-Repository | Der Branch `apt`, signiert. |
| Die Dateien selbst | Die Releases von [`feduxnet/apps-releases`](https://github.com/feduxnet/apps-releases/releases) |

Der Workflow [`publish`](.github/workflows/publish.yml) schreibt beides: den Branch `apt` sofort, die Formeln und Casks als Pull Request aus dem Branch `homebrew`. **Homebrew bietet eine neue Version erst an, wenn dieser Pull Request gemergt ist.** Vergleiche vorher seine Versionen und Prüfsummen mit dem Release. Gib dann die Läufe frei, die dort warten (*Approve workflows to run*, bei den Prüfungen): `main` nimmt den Pull Request erst an, wenn die Prüfungen darin grün sind. Der Workflow `publish` startet dieselben Prüfungen auch selbst, damit du ihr Ergebnis schon vorher siehst, für den Merge zählen sie aber nicht. Darf der Workflow den Pull Request nicht öffnen (Settings → Actions → General → *Allow GitHub Actions to create and approve pull requests*), zeigt sein Lauf einen Link, um das von Hand zu tun. Der Release-Workflow eines Planners startet `publish` mit dem Ereignis `release` (`repository_dispatch`), sobald seine Dateien veröffentlicht sind. Er lässt sich auch von Hand starten (Actions → publish → Run workflow), zum Beispiel nach einem fehlgeschlagenen Lauf: Er liest die Releases immer so, wie sie sind, und kann ohne Schaden noch einmal laufen.

**Was erprobt ist:** Der Workflow lief für die Releases `v0.1.2` beider Planner, und `apt` las die signierte Liste von GitHub und holte ein Paket. Die Skripte erprobt `scripts/test.sh`, mit erfundenen Releases. Das Paket des Essensplaners wurde in einem Container mit `apt` installiert, um eine Version zurückgesetzt, aktualisiert und entfernt. Nicht erprobt: das Installieren mit `brew`, und ein Mac.

## Homebrew

Dieses Repository heißt nicht `homebrew-tap`, deshalb braucht `brew tap` seine Adresse: `https://github.com/feduxnet/tap`. `meal-planner` ist der Server, für macOS und Linux; `meal-planner-app` ist die App, für einen Mac mit Apple-Chip. Formel und Cask nennen die Prüfsumme jeder Datei, Homebrew installiert also nur, was das Release enthielt, als sie geschrieben wurden. Enthält ein Release keine App für den Mac, bleibt der Cask bei der Version davor.

`brew uninstall --zap` legt auch die Daten der App in den Papierkorb, für den Benutzer, der `brew` ausführt. Dazu gehören die Daten des Servers, den die App selbst betreibt; sie können die einzigen sein, die es gibt. Ohne `--zap` bleiben alle Daten da. Homebrew richtet sich nach dem Cask, wie er beim Installieren der App war; das gilt also für eine App aus einem Cask mit dem Abschnitt `zap`. Die Liste der Orte steht in `scripts/cask.sh`; ein neuer Ort in der App gehört auch dorthin. Die Daten eines eigens installierten Servers stehen nie darauf, auch nicht in dem Ordner, den sich ein von Hand gestarteter Server mit der App teilt. Einträge im Schlüsselbund kann Homebrew nicht entfernen; solange die App nicht von einem Entwickler signiert ist, hat sie keine.

Ein Server sieht einmal in der Stunde nach, ob die Formel hier eine neuere Version nennt als seine eigene, und sagt es in seinem Log und in den Einstellungen der Apps der Familie. Der Server jedes Planners erkennt daran, wo sein Programm liegt, dass er von Homebrew kommt. Deshalb zeigen die Apps die richtigen Befehle. Was die Einstellung `updates` bewirkt, steht in der Hilfe.

## apt

Der Job `apt` nimmt die Debian-Pakete der drei neuesten Versionen jedes Planners aus den Releases von `feduxnet/apps-releases`, damit `apt` eine Version zurückgehen kann. Ein Paket kommt nur hinein, wenn die `SHA256SUMS` seines Releases es nennt und die Prüfsumme stimmt. Der Job signiert die Liste der Pakete und überschreibt den Branch `apt` mit allem als einem Commit.

Die Liste ist mit dem Schlüssel signiert, dessen Fingerabdruck so lautet:

```
3738 C9B3 AA3F A499 79E6  E0AF E955 96DC C559 EBD3
```

Die Hilfe nennt denselben: Vergleiche sie, denn der Schlüssel kommt auf demselben Weg wie die Pakete. GitHub hält diese Dateien bis zu fünf Minuten vor, so lange kann es dauern, bis eine neue Version erscheint.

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

Speichere, was der letzte Befehl ausgibt, als Secret `APT_GPG_PRIVATE_KEY` (Settings → Secrets and variables → Actions), schreibe den Fingerabdruck in diese Datei, ihre Übersetzung und die Hilfe beider Planer („Den Server ohne Container installieren“), lösche den Ordner und starte den Workflow. Jeder Rechner, der das Repository nutzt, muss danach `key.asc` neu holen.

## Daran arbeiten

```sh
scripts/test.sh
```

braucht `dpkg-deb`, `dpkg-scanpackages` (Paket `dpkg-dev`), `gpg`, `apt-get`, `zip`, `unzip` und `ruby` und ändert nichts außerhalb eines temporären Ordners. Der Workflow [`check`](.github/workflows/check.yml) führt es bei jedem Pull Request aus.

`scripts/check-secrets.sh` durchsucht jeden Commit nach Schlüsseln, Tokens und Passwörtern, mit Betterleaks und gitleaks. Derselbe Workflow führt es aus. Den Branch `apt`, den der Workflow `publish` schreibt, sieht es sich nicht an.

Jeder Pull Request muss die Definition of Done erfüllen, [`.claude/skills/definition-of-done/SKILL.md`](.claude/skills/definition-of-done/SKILL.md): Der Workflow `done` liest seinen Text und sucht nach persönlichen Angaben und Geheimnissen, der Workflow `issues` sieht nach, ob ein neues Issue genug sagt. Was dieses Repository verlangt, steht in [`done.json`](done.json).
