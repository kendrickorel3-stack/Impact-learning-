import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioModule, RecordingPresets, createAudioPlayer, setAudioModeAsync, useAudioRecorder } from 'expo-audio';

// (kept for older screens) records to a file
export function useRecorder() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const timer = useRef(null);
  const startedAt = useRef(0);
  const start = useCallback(async () => {
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) throw new Error('Allow the microphone so you can practise speaking.');
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    startedAt.current = Date.now(); setSeconds(0); setRecording(true);
    timer.current = setInterval(() => setSeconds(Math.round((Date.now() - startedAt.current) / 1000)), 250);
  }, [recorder]);
  const stop = useCallback(async () => {
    clearInterval(timer.current);
    await recorder.stop(); setRecording(false);
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    return { uri: recorder.uri, seconds: Math.max(1, Math.round((Date.now() - startedAt.current) / 1000)) };
  }, [recorder]);
  useEffect(() => () => clearInterval(timer.current), []);
  return { start, stop, recording, seconds };
}

// Plays one audio url at a time, reports the position (for word highlighting) and can volume-adjust.
export function useClip() {
  const player = useRef(null);
  const waiting = useRef([]);
  const [st, setSt] = useState({ t: 0, d: 0, playing: false });

  const release = useCallback(() => {
    waiting.current.splice(0).forEach((f) => f());
  }, []);

  const stop = useCallback(() => {
    try { player.current?.remove(); } catch (e) { /* already released */ }
    player.current = null;
    setSt({ t: 0, d: 0, playing: false });
    release();
  }, [release]);

  const play = useCallback(async (url, volume = 1) => {
    stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    const p = createAudioPlayer({ uri: url });
    try { p.volume = volume; } catch (e) { /* older versions */ }
    player.current = p;
    p.addListener('playbackStatusUpdate', (s) => {
      setSt({ t: s.currentTime || 0, d: s.duration || 0, playing: !!s.playing && !s.didJustFinish });
      if (s.didJustFinish) release();
    });
    p.play();
  }, [stop, release]);

  // resolves when the clip has finished (or was stopped)
  const playUntilEnd = useCallback((url, volume = 1) => new Promise((resolve) => {
    const timeout = setTimeout(resolve, 120000);
    waiting.current.push(() => { clearTimeout(timeout); resolve(); });
    play(url, volume).catch(() => { clearTimeout(timeout); resolve(); });
  }), [play]);

  useEffect(() => stop, [stop]);
  return { play, playUntilEnd, stop, ...st };
}
