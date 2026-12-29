# IMPACT Learning World for Windows

An installable Windows app (setup wizard, desktop and Start-menu shortcuts, automatic updates) built for large screens, with a design of its own (it is not a stretched copy of the mobile app).
Electron + Vite + React + Supabase, using the same backend as the website and the mobile app.

| Screen | What it does |
|---|---|
| Dashboard | Resume where you paused, week planner (live classes, access end dates), course grid, streak, words to fix |
| Lesson workspace | Outline, Bunny HLS video, lesson notes and quiz, synced timestamped notes (`lesson_notes`), keyboard shortcuts |
| Speak studio | Scenarios, conversation with the AI tutor (`speaking-coach`), typed replies in the Windows app (browser speech recognition in the dev preview), hints, recap, words to fix |
| Live classes | Happening now, upcoming, recordings (`my_live_classes()`) |

```bash
npm ci
npm run dev       # browser preview at http://localhost:5173
npm run app       # build and open the real app window (Electron)
npm run dist:win  # make the installer in release/ (on Windows)
```

Releasing: raise `version` in `package.json` and push. The *Windows installer* workflow builds
`IMPACT-Setup-<version>.exe` and publishes it as GitHub Release `v<version>`; installed PCs download it
in the background and update when the app closes (or on "Restart now").

The installer is not code-signed yet, so Windows SmartScreen shows "Windows protected your PC" the first time:
click **More info → Run anyway**.
