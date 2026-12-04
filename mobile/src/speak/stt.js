import { useCallback, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

// Language codes used by the phone's own speech service
export const STT_LANG = {
  French: 'fr-FR', German: 'de-DE', Chinese: 'zh-CN', Portuguese: 'pt-BR',
  Yoruba: 'yo-NG', Hausa: 'ha-NG', Igbo: 'ig-NG', 'Isoko/Urhobo': 'en-NG',
};
const DENIED = 'Allow the microphone and speech recognition for IMPACT in your phone settings.';

// Live speech to text. Words arrive while the learner is still talking.
export function useLiveSpeech(language) {
  const lang = STT_LANG[language] || 'en-US';
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const st = useRef({ active: false, segs: [], interim: '', opts: {}, startedAt: 0 });
  const combined = () => [...st.current.segs, st.current.interim].filter(Boolean).join(' ').trim();

  const begin = useCallback(() => {
    ExpoSpeechRecognitionModule.start({
      lang, interimResults: true, continuous: false, maxAlternatives: 1,
      androidIntentOptions: { EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 1800 },
    });
  }, [lang]);

  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('result', (e) => {
    const t = e.results?.[0]?.transcript || '';
    if (e.isFinal) { if (t) st.current.segs.push(t); st.current.interim = ''; } else st.current.interim = t;
    const c = combined();
    setText(c);
    if (st.current.active) st.current.opts.onText?.(c);
  });
  useSpeechRecognitionEvent('end', () => {
    const s = st.current;
    setListening(false);
    if (!s.active) return;
    const c = combined();
    if (s.opts.autoRestart && Date.now() - s.startedAt < (s.opts.maxMs || 25000)) {
      setTimeout(() => { if (s.active) { s.interim = ''; try { begin(); } catch (e) { /* ignore */ } } }, 150);
      return;
    }
    s.active = false;
    s.opts.onEnd?.(c, c ? 'speech' : 'silence');
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (['no-speech', 'speech-timeout', 'aborted'].includes(e.error)) return; // 'end' follows
    const s = st.current;
    s.active = false; setListening(false);
    setError(e.error === 'not-allowed' ? DENIED
      : e.error === 'language-not-supported' ? `Your phone's speech service does not support ${language} yet. Open the Google app, then Settings, Voice, and download the language.`
      : e.message || 'Speech recognition stopped. Please try again.');
    s.opts.onEnd?.(combined(), 'error');
  });

  const start = useCallback(async (opts = {}) => {
    setError(null);
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) { setError(DENIED); return false; }
    st.current = { active: true, segs: [], interim: '', opts, startedAt: Date.now() };
    setText('');
    try { begin(); } catch (e) { setError('Could not start listening.'); return false; }
    return true;
  }, [begin]);

  // stops listening and returns everything heard so far
  const stop = useCallback(() => {
    const c = combined();
    st.current.active = false;
    try { ExpoSpeechRecognitionModule.stop(); } catch (e) { /* not running */ }
    setListening(false);
    return c;
  }, []);

  return { start, stop, listening, text, error, setError };
}
