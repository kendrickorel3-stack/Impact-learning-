# IMPACT Desktop (PC)

A desktop web app built for large screens, with a design of its own (it is not a stretched copy of the mobile app).
Vite + React + Supabase, using the same backend as the website and the mobile app.

| Screen | What it does |
|---|---|
| Dashboard | Resume where you paused, week planner (live classes, access end dates), course grid, streak, words to fix |
| Lesson workspace | Outline, Bunny HLS video, lesson notes and quiz, synced timestamped notes (`lesson_notes`), keyboard shortcuts |
| Speak studio | Scenarios, conversation with the AI tutor (`speaking-coach`), browser speech recognition or typing, hints, recap, words to fix |
| Live classes | Happening now, upcoming, recordings (`my_live_classes()`) |

```bash
npm ci
npm run dev      # http://localhost:5173
npm run build    # static files in dist/
```
Microphone input uses the browser's speech recognition (Chrome or Edge). Other browsers can type replies.
