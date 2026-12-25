#!/usr/bin/env bash
# Makes a signed apt repository of the Debian packages in a folder. Run by the
# workflow "publish", which publishes the folder as the branch "apt".
#
#   APT_KEY=FINGERPRINT apt-repo.sh DIR
#
# DIR/pool holds the .deb files. The script writes DIR/dists/stable beside it:
# the list of packages for each architecture and the Release file that names
# their checksums. It signs the Release file (InRelease, Release.gpg) with the
# key that gpg holds under the name in APT_KEY, and writes the public key to
# DIR/key.asc. Without a key it stops: this repository is public, and a list
# nobody signed is not published.
set -euo pipefail

if [ $# -ne 1 ] || [ ! -d "$1/pool" ]; then echo "usage: APT_KEY=FINGERPRINT apt-repo.sh DIR (with DIR/pool/*.deb)" >&2; exit 2; fi
if [ -z "${APT_KEY:-}" ]; then echo "apt-repo.sh: APT_KEY is not set: nothing is written." >&2; exit 1; fi
cd "$1"
ls pool/*.deb > /dev/null 2>&1 || { echo "apt-repo.sh: no package in $1/pool" >&2; exit 1; }
gpg=${APT_GPG:-gpg}

rm -rf dists key.asc
archs="amd64 arm64"
for arch in $archs; do
  dir=dists/stable/main/binary-$arch
  mkdir -p "$dir"
  dpkg-scanpackages --arch "$arch" --multiversion pool > "$dir/Packages" 2> /dev/null
  gzip -9 -n -k "$dir/Packages"
done

sums() { # sums COMMAND: the lines of one kind of checksum for the Release file
  local f
  (cd dists/stable && for f in main/binary-*/Packages*; do
    printf ' %s %s %s\n' "$($1 "$f" | cut -d' ' -f1)" "$(wc -c < "$f" | tr -d ' ')" "$f"
  done)
}
{
  echo "Origin: feduxnet/tap"
  echo "Label: Planner apps"
  echo "Suite: stable"
  echo "Codename: stable"
  echo "Architectures: $archs"
  echo "Components: main"
  echo "Date: $(LC_ALL=C date -u '+%a, %d %b %Y %H:%M:%S UTC')"
  echo "SHA256:"
  sums sha256sum
} > dists/stable/Release

"$gpg" --batch --yes --local-user "$APT_KEY" --clearsign --output dists/stable/InRelease dists/stable/Release
"$gpg" --batch --yes --local-user "$APT_KEY" --armor --detach-sign --output dists/stable/Release.gpg dists/stable/Release
"$gpg" --batch --armor --export "$APT_KEY" > key.asc
