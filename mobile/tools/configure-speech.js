// Run once from the project folder: node tools/configure-speech.js
// Adds the live speech recognition plugin to app.json.
const fs = require('fs');
const j = JSON.parse(fs.readFileSync('app.json', 'utf8'));
const e = j.expo;
e.plugins = e.plugins || [];
const has = (n) => e.plugins.some((p) => (Array.isArray(p) ? p[0] : p) === n);
if (!has('expo-speech-recognition')) {
  e.plugins.push(['expo-speech-recognition', {
    microphonePermission: 'IMPACT uses the microphone so you can practise speaking.',
    speechRecognitionPermission: 'IMPACT uses speech recognition to follow your words while you speak.',
    androidSpeechServicePackages: ['com.google.android.googlequicksearchbox'],
  }]);
}
fs.writeFileSync('app.json', JSON.stringify(j, null, 2));
console.log('Speech recognition plugin added to app.json.');
