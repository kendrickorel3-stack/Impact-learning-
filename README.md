# IMPACT Learning World

Monorepo for the IMPACT Learning Hub clients.

| Folder | What | Status |
|---|---|---|
| `mobile/` | Android/iOS app (Expo SDK 58, Expo Router, Supabase) | Live, being refurbished |
| `desktop/` | PC version: a new design built for large screens, not a stretched phone UI | Planned |

Backend: Supabase (shared with impactlearningworld.com). Only the public anon key lives in the client.

## Termux workflow

First time (reuses the node_modules already installed in ~/impact-app, so only the changed packages download):
```bash
pkg install -y git nodejs-lts
cd ~ && git clone -b claude/impact-hub-terminal-setup-ugkatn https://github.com/kendrickorel3-stack/Impact-learning-.git impact-world
cp -r ~/impact-app/node_modules ~/impact-world/mobile/
cd ~/impact-world/mobile && npm install --no-audit --no-fund
```
On a phone, use `npm install`, not `npm ci`: `npm ci` deletes node_modules and downloads everything again.

Get the latest from GitHub:
```bash
cd ~/impact-world && git fetch origin && git checkout claude/impact-hub-terminal-setup-ugkatn && git pull
cd mobile && npm install --no-audit --no-fund   # only when package-lock.json changed
```

Build an APK (cloud build on EAS, not on the phone):
```bash
cd ~/impact-world/mobile && npx eas-cli@latest build -p android --profile preview
```
