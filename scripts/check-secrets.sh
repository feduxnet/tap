#!/usr/bin/env bash
# Looks for secrets (keys, tokens, passwords) in every commit that led to the
# one checked out, with two scanners: Betterleaks, which also reads commit
# messages and merges, and gitleaks. It fails if either finds something, or
# cannot do its work.
#
#   scripts/check-secrets.sh
#   scripts/check-secrets.sh --text   what comes in on standard input instead,
#                                     such as the text of a pull request
#
# Found something real? Revoke it first: taking it out of the files leaves it
# in the history. A made-up value goes on two lists, with a word on what it is:
#
#   .betterleaksignore   the value's fingerprint, from "betterleaks fingerprint"
#   .gitleaks.toml       a pattern that fits only that value
#
# This file is the same in every repository of the planner apps: a change here
# is carried to the others. To raise a version, take the checksums from the
# release's own list.
set -euo pipefail

betterleaks_version=2.0.3
gitleaks_version=8.30.1

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64)
    platform=linux_x64
    betterleaks_sum=08300905d9c526a19712779ba05084a734ed9fdcc633da72a8ec4a708a6ba2ac
    gitleaks_sum=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
  Linux-aarch64 | Linux-arm64)
    platform=linux_arm64
    betterleaks_sum=8790663ed57553f56aa8b750773c745fc900a5bf88055a224317fea37f096927
    gitleaks_sum=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080 ;;
  Darwin-arm64)
    platform=darwin_arm64
    betterleaks_sum=66b4ee570aeb0a8183503c89f39c5f619a526756ddc07ceaf67e7903754b7fce
    gitleaks_sum=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
  *) echo "no scanner is set down here for $(uname -s) on $(uname -m)" >&2; exit 1 ;;
esac

cd "$(git rev-parse --show-toplevel)"
text=false
case "${1:-}" in
  --text) text=true ;;
  "") ;;
  *) echo "usage: scripts/check-secrets.sh [--text]" >&2; exit 2 ;;
esac
if [ "$text" = false ] && [ "$(git rev-parse --is-shallow-repository)" = true ]; then
  echo "the history is cut off, so it cannot be checked: git fetch --unshallow (in CI: fetch-depth: 0)" >&2
  exit 1
fi

tools="$(mktemp -d)"
trap 'rm -rf "$tools"' EXIT

# fetch <name> <version> <checksum>: the release's file, only if it is the one named here.
fetch() {
  curl -fsSL --retry 3 -o "$tools/$1.tar.gz" \
    "https://github.com/$1/$1/releases/download/v$2/$1_$2_$platform.tar.gz"
  if command -v sha256sum >/dev/null; then
    echo "$3  $tools/$1.tar.gz" | sha256sum -c - >/dev/null
  else
    echo "$3  $tools/$1.tar.gz" | shasum -a 256 -c - >/dev/null
  fi || { echo "$1 $2 is not the file whose checksum is written here" >&2; exit 1; }
  tar -xzf "$tools/$1.tar.gz" -C "$tools" "$1"
}
fetch betterleaks "$betterleaks_version" "$betterleaks_sum"
fetch gitleaks "$gitleaks_version" "$gitleaks_sum"

# What is found is never printed (--redact): the logs of a public repository are public.
failed=0

if [ "$text" = true ]; then cat > "$tools/text"; fi

echo "== Betterleaks $betterleaks_version"
ignore=()
if [ -f .betterleaksignore ]; then ignore=(--ignore-file .betterleaksignore); fi
if [ "$text" = true ]; then
  "$tools/betterleaks" stdin --redact --no-banner --no-color ${ignore[@]+"${ignore[@]}"} < "$tools/text" || failed=1
else
  "$tools/betterleaks" git . --revision HEAD --include merges,commit-messages \
    --redact --no-banner --no-color ${ignore[@]+"${ignore[@]}"} || failed=1
fi

echo "== gitleaks $gitleaks_version"
config=()
if [ -f .gitleaks.toml ]; then config=(--config .gitleaks.toml); fi
if [ "$text" = true ]; then
  "$tools/gitleaks" stdin --redact --verbose --no-banner --no-color ${config[@]+"${config[@]}"} < "$tools/text" || failed=1
else
  "$tools/gitleaks" git . --log-opts="--full-history HEAD" \
    --redact --verbose --no-banner --no-color ${config[@]+"${config[@]}"} || failed=1
fi

if [ "$failed" != 0 ]; then
  echo "A secret was found, or a scanner failed: see above. What to do is at the top of scripts/check-secrets.sh." >&2
  exit 1
fi
echo "no secrets found"
