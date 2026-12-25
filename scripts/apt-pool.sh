#!/usr/bin/env bash
# Fetches the Debian packages the apt repository holds: for each planner the
# packages of its three newest versions, so that apt can go one back.
#
#   GH_TOKEN=... apt-pool.sh DIR [REPOSITORY]
#
# It reads the releases of REPOSITORY (feduxnet/apps-releases) and writes the
# packages to DIR/pool. A package goes in only if the SHA256SUMS file of its
# release names it and the checksum fits. Which release a package belongs to
# is read from the package's name, not from the release's tag.
#
# APT_POOL_ASSETS names a file to read in place of asking GitHub, for the
# test: lines of "tag<TAB>name", with the files in APT_POOL_FILES/TAG/.
set -euo pipefail

if [ $# -lt 1 ]; then echo "usage: apt-pool.sh DIR [REPOSITORY]" >&2; exit 2; fi
dir=$1
repo=${2:-feduxnet/apps-releases}
packages="holiday-planner meal-planner"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

if [ -n "${APT_POOL_ASSETS:-}" ]; then
  cp "$APT_POOL_ASSETS" "$work/assets"
else
  gh api "repos/$repo/releases?per_page=100" \
    --jq '.[] | select((.draft or .prerelease) | not) | .tag_name as $t | .assets[] | [$t, .name] | @tsv' > "$work/assets"
fi

fetch() { # fetch TAG NAME TO: one file of a release
  if [ -n "${APT_POOL_FILES:-}" ]; then
    cp "$APT_POOL_FILES/$1/$2" "$3/"
  else
    gh release download "$1" --repo "$repo" --dir "$3" --pattern "$2"
  fi
}

mkdir -p "$dir/pool"
for package in $packages; do
  pattern="^${package}_[0-9]+\.[0-9]+\.[0-9]+_(amd64|arm64)\.deb$"
  cut -f2 "$work/assets" | grep -E "$pattern" | cut -d_ -f2 | sort -V -u | tail -n 3 > "$work/versions" || true
  while read -r version; do
    awk -F'\t' -v p="${package}_${version}_" 'index($2, p) == 1 && $2 ~ /_(amd64|arm64)\.deb$/' "$work/assets" > "$work/wanted"
    while IFS=$'\t' read -r tag name; do
      mkdir -p "$work/$tag"
      [ -f "$work/$tag/SHA256SUMS" ] || fetch "$tag" SHA256SUMS "$work/$tag"
      fetch "$tag" "$name" "$work/$tag"
      # Only a package the release's checksums name goes into the repository.
      (cd "$work/$tag" && grep -E "  ${name//./\\.}$" SHA256SUMS | sha256sum --check --strict --quiet) \
        || { echo "apt-pool.sh: $name of $tag does not fit the release's SHA256SUMS" >&2; exit 1; }
      [ ! -e "$dir/pool/$name" ] || { echo "apt-pool.sh: $name is in two releases" >&2; exit 1; }
      cp "$work/$tag/$name" "$dir/pool/"
      echo "$name ($tag)"
    done < "$work/wanted"
  done < "$work/versions"
done
