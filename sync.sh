#!/data/data/com.termux/files/usr/bin/bash
# Pull the latest IMPACT code from GitHub into Termux and install only what changed.
set -e
BRANCH="${1:-claude/impact-hub-terminal-setup-ugkatn}"
cd "$(dirname "$0")"
before=$(git rev-parse HEAD)
git fetch origin "$BRANCH" && git checkout -q "$BRANCH" && git pull -q --ff-only origin "$BRANCH"
after=$(git rev-parse HEAD)
changed() { [ "$before" != "$after" ] && git diff --name-only "$before" "$after" | grep -q "^$1"; }
for app in mobile desktop; do
  if [ -d "$app" ] && { [ ! -d "$app/node_modules" ] || changed "$app/package-lock.json"; }; then
    echo "Installing $app packages..."; (cd "$app" && npm install --no-audit --no-fund)
  fi
done
echo "Up to date: $(git log -1 --format='%h %s')"
