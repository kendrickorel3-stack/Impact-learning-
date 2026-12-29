# IMPACT Learning World

Monorepo for the IMPACT Learning World clients.

| Folder | What | Status |
|---|---|---|
| `mobile/` | Android/iOS app (Expo SDK 58, Expo Router, Supabase) | Live, being refurbished |
| `desktop/` | Windows app with a setup-wizard installer: its own large-screen design (Electron, React, Supabase) | Built |

Backend: Supabase (shared with impactlearningworld.com). Only the public anon key lives in the client.

## Cloud builds (GitHub Actions)

| Workflow | Runs when | Result |
|---|---|---|
| Windows installer | `desktop/` changes | Builds `IMPACT-Setup-<version>.exe` on Windows; a new version in `desktop/package.json` becomes a GitHub Release, and installed PCs auto-update from it |
| Mobile APK (EAS) | `mobile/` changes | Starts an Android build on Expo (needs the `EXPO_TOKEN` secret) |

PC download: https://github.com/kendrickorel3-stack/Impact-learning-/releases/latest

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
