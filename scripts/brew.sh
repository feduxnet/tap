#!/usr/bin/env bash
# Writes the Homebrew formula and cask of each planner's newest release into a
# folder: DIR/Formula/PLANNER.rb and DIR/Casks/PLANNER-app.rb.
#
#   GH_TOKEN=... brew.sh DIR [REPOSITORY]
#
# The releases are those of REPOSITORY (feduxnet/apps-releases) with a tag
# like meal-planner-v1.2.3. A planner without a release is left as it is, and
# so is the cask when the release holds no app for the Mac. So is the meal
# planner's formula for a release before 0.3.0: its service starts the server
# with --read-only-settings, which an older server does not know and stops at.
#
# APT_POOL_ASSETS and APT_POOL_FILES stand in for GitHub in the test, as in
# apt-pool.sh.
set -euo pipefail

if [ $# -lt 1 ]; then echo "usage: brew.sh DIR [REPOSITORY]" >&2; exit 2; fi
dir=$1
repo=${2:-feduxnet/apps-releases}
here=$(cd "$(dirname "$0")" && pwd)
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

for planner in holiday-planner meal-planner; do
  version=$(cut -f1 "$work/assets" | sed -nE "s/^$planner-v([0-9]+\.[0-9]+\.[0-9]+)$/\1/p" | sort -V | tail -n 1)
  if [ -z "$version" ]; then echo "$planner: no release yet"; continue; fi
  tag=$planner-v$version
  mkdir -p "$work/$planner" "$dir/Formula" "$dir/Casks"
  fetch "$tag" SHA256SUMS "$work/$planner"
  formula=yes
  if [ "$planner" = meal-planner ] && [ "$(printf '%s\n' "$version" 0.3.0 | sort -V | head -n 1)" != 0.3.0 ]; then
    formula=
    kept="no formula is written, and there is none"
    [ ! -e "$dir/Formula/$planner.rb" ] || kept="the formula is left as it is"
    echo "$planner: $version is older than 0.3.0, which the formula needs: $kept." >&2
  else
    # Into the work folder first: a script that refuses must not leave half a file.
    bash "$here/formula.sh" "$planner" "$version" "$work/$planner/SHA256SUMS" > "$work/$planner.rb"
  fi
  zip=$planner-app-mac-arm64.zip
  if awk -F'\t' -v t="$tag" -v n="$zip" '$1 == t && $2 == n { found = 1 } END { exit !found }' "$work/assets"; then
    fetch "$tag" "$zip" "$work/$planner"
    bash "$here/cask.sh" "$planner" "$version" "$work/$planner/$zip" "$work/$planner/SHA256SUMS" > "$work/$planner-app.rb"
    cp "$work/$planner-app.rb" "$dir/Casks/"
  else
    echo "::warning::$tag holds no app for the Mac: its cask is left as it is."
  fi
  [ -z "$formula" ] || cp "$work/$planner.rb" "$dir/Formula/"
  echo "$planner: $version"
done
