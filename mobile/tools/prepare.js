// Run once, from the project folder, right after create-expo-app and unzipping this overlay.
// Removes the template's sample screens (our app/ and src/ replace them) and patches app.json.
const fs = require('fs');
for (const d of ['components', 'hooks', 'constants']) fs.rmSync(d, { recursive: true, force: true });
fs.rmSync('scripts/reset-project.js', { force: true });
const j = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const e = j.expo;
e.name = 'IMPACT Learning Hub';
e.slug = 'impact-learning-hub';
e.scheme = 'impact';
e.orientation = 'portrait';
e.android = { ...(e.android || {}), package: 'com.impactlearninghub.app' };
e.ios = { ...(e.ios || {}), bundleIdentifier: 'com.impactlearninghub.app' };
fs.writeFileSync('app.json', JSON.stringify(j, null, 2));
console.log('Prepared. Now run the npx expo install command from SETUP.md.');
