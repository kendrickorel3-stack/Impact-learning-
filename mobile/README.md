# IMPACT Learning World: mobile

Expo SDK 58 · Expo Router (`src/app/`) · Supabase · native Speak module (STT, read-along, talk).

```bash
npm ci
npx expo start         # dev server
npm run doctor         # dependency/config health
npm run build:apk      # EAS preview APK
```

Layout: `src/app` holds the screens/routes, `src/components` holds the UI, `src/speak` holds the speaking-practice engine, and `src/data.js` holds the Supabase queries.
Site pages (courses, checkout, admin) open in `WebPage` with the session passed through the URL hash.
