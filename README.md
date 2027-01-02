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

### Two Android versions from one codebase

| EAS profile | For | Payments |
|---|---|---|
| `preview` | APK downloaded from our own site | Flutterwave checkout in the web viewer |
| `production` | Google Play (`.aab`) | None: no prices, checkout or renewal. Google bans outside payment for digital courses, so students pay on the website and study in the app |

The switch is `PLAY` in `mobile/src/config.js` (set by `EXPO_PUBLIC_STORE=play` in `mobile/eas.json`); it also opens website pages with `store=play`, which hides prices there.

The app ID is `com.impactlearningworld.app`. Its signing key was created by Expo on the first build and is kept there (impact_hub account). Google Play only accepts updates signed with the same key, so never delete it.

For the Google Play file: Actions > Mobile APK (EAS cloud build) > Run workflow > `production`.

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
