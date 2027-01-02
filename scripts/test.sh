#!/usr/bin/env bash
# Tries the scripts without GitHub. For apt: makes small packages, picks them
# as apt-pool.sh does, signs with a key made for the test, and lets apt read
# the result from a folder. For Homebrew: writes formulas and casks of made-up
# releases and looks at what they name.
#
#   scripts/test.sh
#
# Needs dpkg-deb, dpkg-scanpackages, gpg, apt-get, zip, unzip and
# ruby. Changes nothing outside a temporary folder.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
t=$(mktemp -d)
trap 'rm -rf "$t"' EXIT
failed=0
check() { if "$@" > /dev/null 2>&1; then echo "ok: $name"; else echo "FAILED: $name"; failed=1; fi; }

# Releases: four versions of one planner, one of the other, and one package
# the checksums do not name.
deb() { # deb TAG PACKAGE VERSION ARCH
  mkdir -p "$t/build/DEBIAN" "$t/files/$1"
  printf 'Package: %s\nVersion: %s\nArchitecture: %s\nMaintainer: test <test@example.org>\nDescription: test\n' "$2" "$3" "$4" > "$t/build/DEBIAN/control"
  dpkg-deb --build --root-owner-group "$t/build" "$t/files/$1/$2_$3_$4.deb" > /dev/null
  printf '%s\t%s\n' "$1" "$2_$3_$4.deb" >> "$t/assets"
}
for v in 0.1.0 0.2.0 0.9.0 0.10.0; do
  for arch in amd64 arm64; do deb "holiday-planner-v$v" holiday-planner "$v" "$arch"; done
done
deb meal-planner-v1.0.0 meal-planner 1.0.0 amd64
for d in "$t/files"/*/; do (cd "$d" && sha256sum ./*.deb | sed 's|\./||' > SHA256SUMS && printf '%s\tSHA256SUMS\n' "$(basename "$d")" >> "$t/assets"); done

APT_POOL_ASSETS="$t/assets" APT_POOL_FILES="$t/files" bash "$here/apt-pool.sh" "$t/apt" > /dev/null
name="the three newest versions of each planner are picked, sorted as versions"
check test "$(cd "$t/apt/pool" && ls | tr '\n' ' ')" = "holiday-planner_0.10.0_amd64.deb holiday-planner_0.10.0_arm64.deb holiday-planner_0.2.0_amd64.deb holiday-planner_0.2.0_arm64.deb holiday-planner_0.9.0_amd64.deb holiday-planner_0.9.0_arm64.deb meal-planner_1.0.0_amd64.deb "

echo changed >> "$t/files/meal-planner-v1.0.0/meal-planner_1.0.0_amd64.deb"
name="a package that does not fit its release's checksums stops everything"
check bash -c "! APT_POOL_ASSETS='$t/assets' APT_POOL_FILES='$t/files' bash '$here/apt-pool.sh' '$t/other'"

name="without a key nothing is written"
check bash -c "! bash '$here/apt-repo.sh' '$t/apt' && [ ! -e '$t/apt/dists' ]"

export GNUPGHOME="$t/gnupg"
mkdir -m 700 "$GNUPGHOME"
gpg --batch --quiet --passphrase '' --quick-generate-key 'test apt <apt@example.org>' ed25519 sign never
key=$(gpg --batch --quiet --list-secret-keys --with-colons | awk -F: '$1 == "fpr" && !seen++ { print $10 }')
APT_KEY=$key bash "$here/apt-repo.sh" "$t/apt"

name="the list is signed, and the signature fits"
check gpg --batch --verify "$t/apt/dists/stable/Release.gpg" "$t/apt/dists/stable/Release"
name="the public key lies beside it"
check grep -q 'BEGIN PGP PUBLIC KEY BLOCK' "$t/apt/key.asc"

# apt reads the repository with the public key alone, as a family's machine would.
gpg --batch --dearmor < "$t/apt/key.asc" > "$t/key.gpg"
mkdir -p "$t/root/etc/apt/sources.list.d" "$t/root/var/lib/apt/lists/partial" "$t/root/var/cache/apt/archives/partial" "$t/root/var/lib/dpkg"
touch "$t/root/var/lib/dpkg/status"
echo "deb [arch=amd64 signed-by=$t/key.gpg] file://$t/apt stable main" > "$t/root/etc/apt/sources.list.d/planner.list"
apt() { apt-get -o Dir="$t/root" -o Dir::State::status="$t/root/var/lib/dpkg/status" -o APT::Sandbox::User=root -o Debug::NoLocking=1 "$@"; }
name="apt takes the signed repository"
check apt update -o APT::Update::Error-Mode=any
name="apt sees the newest version of each planner"
check bash -c "apt-cache -o Dir='$t/root' -o Dir::State::status='$t/root/var/lib/dpkg/status' policy holiday-planner | grep -q 'Candidate: 0.10.0'"

echo tampered >> "$t/apt/dists/stable/main/binary-amd64/Packages"
gzip -9 -n -k -f "$t/apt/dists/stable/main/binary-amd64/Packages"
find "$t/root/var/lib/apt/lists" -type f -delete
name="apt refuses a list that was changed after signing"
check bash -c "! apt-get -o Dir='$t/root' -o Dir::State::status='$t/root/var/lib/dpkg/status' -o APT::Sandbox::User=root -o Debug::NoLocking=1 update -o APT::Update::Error-Mode=any"

# --- Homebrew -----------------------------------------------------------------
b="$t/brew-files"
: > "$t/brew-assets"
release() { # release PLANNER VERSION [APP]: a release's files, with the app for the Mac if it is named
  local tag="$1-v$2" target f
  mkdir -p "$b/$tag"
  for target in linux-amd64 linux-arm64 darwin-amd64 darwin-arm64; do echo "$tag $target" > "$b/$tag/$1-$target"; done
  if [ -n "${3:-}" ]; then
    rm -rf "$t/app" && mkdir -p "$t/app/$3" && echo "$tag" > "$t/app/$3/x"
    (cd "$t/app" && zip -qr "$b/$tag/$1-app-mac-arm64.zip" "$3")
  fi
  (cd "$b/$tag" && sha256sum "$1"-* > SHA256SUMS)
  for f in "$b/$tag"/*; do printf '%s\t%s\n' "$tag" "$(basename "$f")" >> "$t/brew-assets"; done
}
brew_sh() { APT_POOL_ASSETS="$t/brew-assets" APT_POOL_FILES="$b" bash "$here/brew.sh" "$1"; }
release holiday-planner 0.9.0 HolidayPlanner.app
release holiday-planner 0.10.0 HolidayPlanner.app

brew_sh "$t/tap" > /dev/null
name="a planner without a release gets no formula and no cask"
check bash -c "[ ! -e '$t/tap/Formula/meal-planner.rb' ] && [ ! -e '$t/tap/Casks/meal-planner-app.rb' ]"
release meal-planner 1.0.0 Essensplaner.app
brew_sh "$t/tap" > /dev/null

for x in holiday-planner:0.10.0:HolidayPlanner.app:HolidayPlanner meal-planner:1.0.0:Essensplaner.app:MealPlanner; do
  IFS=: read -r planner version app class <<< "$x"
  formula="$t/tap/Formula/$planner.rb"; cask="$t/tap/Casks/$planner-app.rb"; tag="$planner-v$version"
  url="https://github.com/feduxnet/apps-releases/releases/download/$tag"
  name="$planner: formula and cask name the newest version"
  check bash -c "grep -qxF '  version \"$version\"' '$formula' && grep -qxF '  version \"$version\"' '$cask' && grep -qxF 'class $class < Formula' '$formula'"
  for target in linux-amd64 linux-arm64 darwin-amd64 darwin-arm64; do
    sum=$(sha256sum "$b/$tag/$planner-$target" | cut -d' ' -f1)
    name="$planner: the formula names $target with its address and checksum"
    check bash -c "grep -A1 -xF '      url \"$url/$planner-$target\"' '$formula' | grep -qxF '      sha256 \"$sum\"'"
  done
  name="$planner: the cask names the app, its address and its checksum"
  sum=$(sha256sum "$b/$tag/$planner-app-mac-arm64.zip" | cut -d' ' -f1)
  check bash -c "grep -qxF '  url \"$url/$planner-app-mac-arm64.zip\"' '$cask' && grep -qxF '  sha256 \"$sum\"' '$cask' && grep -qxF '  app \"$app\"' '$cask'"
  name="$planner: the cask asks for macOS 26 or newer in the form that Homebrew does not call deprecated"
  check test "$(grep 'macos' "$cask")" = "  depends_on macos: :tahoe"
  name="$planner: formula and cask are Ruby"
  check bash -c "ruby -c '$formula' && ruby -c '$cask'"
done

# What the casks remove, read as Homebrew reads them: as Ruby. Prints the names
# of the stanzas, then what zap is told, one "directive value" a line.
cat > "$t/read-cask.rb" <<'RUBY'
class Reader < BasicObject
  attr_reader :stanzas, :zapped
  def initialize = (@stanzas, @zapped = [], [])
  def appdir = "/Applications"
  def zap(**directives)
    @stanzas << :zap
    directives.each { |directive, values| [*values].each { |value| @zapped << "#{directive} #{value}" } }
  end
  def method_missing(name, *, **, &) = @stanzas << name
end
def cask(_token, &)
  reader = Reader.new
  reader.instance_eval(&)
  puts reader.stanzas.uniq.join(" "), reader.zapped
end
load ARGV.fetch(0)
RUBY
for x in holiday-planner:HolidayPlanner meal-planner:MealPlanner; do
  IFS=: read -r planner folder <<< "$x"
  ruby "$t/read-cask.rb" "$t/tap/Casks/$planner-app.rb" > "$t/removes" || true
  support="~/Library/Application Support"; id="net.fedux.apps.$planner"
  name="$planner: the cask has zap and no other stanza that could remove data"
  check test "$(head -n 1 "$t/removes")" = "version sha256 url name desc homepage depends_on app zap caveats"
  name="$planner: zap quits the app and moves to the Trash what the app keeps, and nothing else"
  check test "$(tail -n +2 "$t/removes")" = "quit $id
trash $support/$planner
trash $support/$folder/app.lock
trash $support/$folder/deleting
trash $support/$folder/deleting.json
trash $support/$folder/deleting.json.new
trash $support/$folder/device
trash $support/$folder/server
trash ~/Library/Caches/$id
trash ~/Library/HTTPStorages/$id
trash ~/Library/Preferences/$id.plist
trash ~/Library/Saved Application State/$id.savedState
trash ~/Library/Saved Application State/$id~iosmac.savedState
rmdir $support/$folder"
done
# What a formula does after installing, or what its service runs, read as
# Homebrew reads it: as Ruby. Every other stanza is passed over.
cat > "$t/read-formula.rb" <<'RUBY'
class Steps
  def mkdir_p(path, base:) = puts("mkdir_p #{base}/#{path}")
  def set_permissions(path, mode, base:, recursive: true)
    puts "chmod #{"-R " if recursive}#{mode} #{base}/#{path}"
  end
end
class Service
  def opt_bin = Pathname("opt_bin")
  def run(command) = puts(command.join(" "))
  def method_missing(*) = self
  def respond_to_missing?(*) = true
end
class Formula
  def self.post_install_steps(&) = (Steps.new.instance_eval(&) if ARGV[1] == "post_install")
  def self.service(&) = (Service.new.instance_eval(&) if ARGV[1] == "run")
  def self.test = nil # Ruby has one of its own
  def self.method_missing(*) = nil
  def self.respond_to_missing?(*) = true
end
require "pathname"
load ARGV.fetch(0)
RUBY
hp="$t/tap/Formula/holiday-planner.rb"; mp="$t/tap/Formula/meal-planner.rb"
usual="listen,certificate,certificate-key,insecure-http,data-folder,database,database-password"
for x in "holiday-planner:holiday planner:$usual" "meal-planner:meal planner:$usual,ai-command,recipe-sites"; do
  IFS=: read -r planner words fixed <<< "$x"
  formula="$t/tap/Formula/$planner.rb"
  name="the $words's service starts the server itself and names what an app must not change"
  check test "$(ruby "$t/read-formula.rb" "$formula" run)" = "opt_bin/$planner --read-only-settings $fixed"
  name="the $words's service has no line longer than the 118 characters that brew style allows"
  check test "$(sed -n '/^  service do$/,/^  end$/p' "$formula" | awk '{ n++ } length > 118 { long = 1 } END { print (n > 5 && !long) }')" = 1
  name="the $words's formula writes no settings and knows no variable"
  check bash -c "! grep -qE '(HP|MP)_|\\.env|settings\\.write' '$formula'"
  name="the $words's formula names the command that takes settings from before 0.3.0 over, and the restart after it"
  check bash -c "grep -A3 'before 0\\.3\\.0' '$formula' | grep -A1 -xF '        $planner migrate' | grep -qxF '        brew services restart $planner'"
  # Homebrew takes what lies in a folder along, unless it is told not to.
  name="the $words's formula makes the folders of its settings and its data, for the user alone, and leaves what is in them"
  check test "$(ruby "$t/read-formula.rb" "$formula" post_install)" = "mkdir_p etc/$planner
chmod 0700 etc/$planner
mkdir_p var/$planner
chmod 0700 var/$planner"
done
name="the meal planner's service finds what Homebrew installed, as sbx for the AI"
check grep -qxF '    environment_variables PATH: std_service_path_env' "$mp"
name="the holiday planner's service gets no environment: it starts nothing"
check bash -c "! grep -q 'environment_variables' '$hp'"
name="the meal planner's first settings name its own port, and have it found in the home network"
check grep -qxF '        meal-planner settings set public-address=meals.example.org:8444 listen=:8444 certificate=FILE certificate-key=FILE find-in-home-network=on' "$mp"
name="the holiday planner's first settings leave the port at the usual one, and have it found in the home network"
check grep -qxF '        holiday-planner settings set public-address=packing.example.org:8443 certificate=FILE certificate-key=FILE find-in-home-network=on' "$hp"

cp "$t/tap/Casks/meal-planner-app.rb" "$t/cask.before"
release meal-planner 1.1.0
brew_sh "$t/tap" > /dev/null
name="a release without the app changes the formula and leaves the cask"
check bash -c "grep -qxF '  version \"1.1.0\"' '$t/tap/Formula/meal-planner.rb' && cmp '$t/cask.before' '$t/tap/Casks/meal-planner-app.rb'"

sums="$b/meal-planner-v1.0.0/SHA256SUMS"; zip="$b/meal-planner-v1.0.0/meal-planner-app-mac-arm64.zip"
grep -v darwin-arm64 "$sums" > "$t/sums.short"; cat "$sums" "$sums" > "$t/sums.twice"
name="a release that lacks a file, or names one twice, gives no formula"
check bash -c "! bash '$here/formula.sh' meal-planner 1.0.0 '$t/sums.short' && ! bash '$here/formula.sh' meal-planner 1.0.0 '$t/sums.twice'"
name="a version that is not like 1.2.3 is refused"
check bash -c "! bash '$here/formula.sh' meal-planner '1.0.0\"; system(\"id\")' '$sums' && ! bash '$here/cask.sh' meal-planner v1 '$zip' '$sums'"
cp "$zip" "$t/changed.zip" && echo x >> "$t/changed.zip"
name="an app that does not fit its checksum gives no cask"
check bash -c "! bash '$here/cask.sh' meal-planner 1.0.0 '$t/changed.zip' '$sums'"
cask_of() { # cask_of NAME...: a cask of a file that holds these folders
  rm -rf "$t/app" "$t/odd" && mkdir -p "$t/app" "$t/odd"
  for a in "$@"; do mkdir "$t/app/$a" && echo x > "$t/app/$a/x"; done
  (cd "$t/app" && zip -qr "$t/odd/meal-planner-app-mac-arm64.zip" . && cd "$t/odd" && sha256sum ./*.zip | sed 's|\./||' > SHA256SUMS)
  bash "$here/cask.sh" meal-planner 1.0.0 "$t/odd/meal-planner-app-mac-arm64.zip" "$t/odd/SHA256SUMS"
}
refused() { ! cask_of "$@"; }
name="one app gives a cask"
check cask_of One.app
name="two apps in one file give no cask"
check refused One.app Two.app
name="an app whose name would be read as Ruby gives no cask"
check refused 'bad"; system("id").app'

# A planner before 0.3.0 does not know what the formula's service starts it
# with: its formula stays as it is.
rule() { # rule HOLIDAY-VERSION MEAL-VERSION: brew.sh over a tap where only these are released
  : > "$t/brew-assets"
  release holiday-planner "$1"
  release meal-planner "$2" Essensplaner.app
  brew_sh "$t/rule" > "$t/rule.out" 2> "$t/rule.err"
}
old="$t/rule/Formula/meal-planner.rb"
mkdir -p "$t/rule/Formula"; echo "the formula that is there" > "$old"; cp "$old" "$t/formula.before"
rc=0; rule 0.2.0 0.2.0 || rc=$?
name="a meal planner 0.2.0 leaves the formula that is there byte for byte, and the run says why"
check bash -c "[ $rc = 0 ] && cmp '$t/formula.before' '$old' && grep -q '^meal-planner: .*0\\.3\\.0.*left as it is' '$t/rule.err'"
name="the rest of that run is done: the meal planner's cask"
check grep -qxF '  version "0.2.0"' "$t/rule/Casks/meal-planner-app.rb"
name="a holiday planner 0.2.0 gets no formula that it would not start with either"
check bash -c "[ ! -e '$t/rule/Formula/holiday-planner.rb' ] && grep -q '^holiday-planner: .*0\\.3\\.0.*no formula' '$t/rule.err'"
rm "$old"
rc=0; rule 0.2.0 0.2.10 || rc=$?
name="a meal planner before 0.3.0 with no formula there gets none, and the run says so"
check bash -c "[ $rc = 0 ] && [ ! -e '$old' ] && grep -q '^meal-planner: .*0\\.3\\.0.*no formula' '$t/rule.err'"
for v in 0.3.0 0.10.0; do
  echo "the formula that is there" > "$old"
  rule 0.2.0 "$v"
  name="a meal planner $v gets the new formula"
  check bash -c "grep -qxF '  version \"$v\"' '$old' && grep -q -- '--read-only-settings' '$old'"
done
rule 0.3.0 0.3.0
name="a holiday planner 0.3.0 gets the new formula"
check bash -c "grep -qxF '  version \"0.3.0\"' '$t/rule/Formula/holiday-planner.rb' && grep -q -- '--read-only-settings' '$t/rule/Formula/holiday-planner.rb'"

exit $failed
