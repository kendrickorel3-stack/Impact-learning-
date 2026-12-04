# IMPACT Learning World

Monorepo for the IMPACT Learning Hub clients.

| Folder | What | Status |
|---|---|---|
| `mobile/` | Android/iOS app (Expo SDK 58, Expo Router, Supabase) | Live, being refurbished |
| `desktop/` | PC web app: a new design built for large screens (Vite, React, Supabase) | Built |

Backend: Supabase (shared with impactlearningworld.com). Only the public anon key lives in the client.

## Cloud builds (GitHub Actions)

| Workflow | Runs when | Result |
|---|---|---|
| Desktop (PC) build | `desktop/` changes | Builds the PC app and publishes it to GitHub Pages |
| Mobile APK (EAS) | `mobile/` changes | Starts an Android build on Expo (needs the `EXPO_TOKEN` secret) |

## Termux

First time:
```bash
pkg install -y git nodejs-lts
cd ~ && git clone -b claude/impact-hub-terminal-setup-ugkatn https://github.com/kendrickorel3-stack/Impact-learning-.git impact-world
cd impact-world && ./sync.sh
```

Every time after (pulls and installs only changed packages):
```bash
~/impact-world/sync.sh
```
