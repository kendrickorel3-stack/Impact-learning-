// Run once from the project folder: node tools/configure.js
// Adds the notification, update and video settings to app.json and eas.json.
const fs = require('fs');
const j = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const e = j.expo;
e.version = e.version || '1.0.0';
e.runtimeVersion = { policy: 'appVersion' }; // no fingerprint step, friendlier to a low-memory phone
e.plugins = e.plugins || [];
const has = (n) => e.plugins.some((p) => (Array.isArray(p) ? p[0] : p) === n);
if (!has('expo-notifications')) e.plugins.push(['expo-notifications', { color: '#1855D6', defaultChannel: 'default' }]);
if (!has('expo-video')) e.plugins.push('expo-video');
e.android = e.android || {};
if (fs.existsSync('google-services.json')) e.android.googleServicesFile = './google-services.json';
fs.writeFileSync('app.json', JSON.stringify(j, null, 2));

const eas = JSON.parse(fs.readFileSync('eas.json', 'utf8'));
eas.build = eas.build || {};
eas.build.preview = { ...(eas.build.preview || {}), channel: 'preview' };
eas.build.production = { ...(eas.build.production || {}), channel: 'production' };
fs.writeFileSync('eas.json', JSON.stringify(eas, null, 2));
console.log('app.json and eas.json updated.' + (fs.existsSync('google-services.json') ? '' : ' (google-services.json not found yet: push notifications on Android need it.)'));
