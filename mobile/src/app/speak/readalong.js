import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { supabase } from '../../supabase';
import { coach } from '../../speak/api';
import { useClip } from '../../speak/audio';
import { liveStatuses } from '../../speak/align';
import { useLiveSpeech } from '../../speak/stt';
import MicOrb from '../../speak/MicOrb';
import Karaoke, { activeIndex, cleanWord, splitWords } from '../../speak/Karaoke';
import { Button, Card, T } from '../../components/UI';
import { C, F } from '../../theme';

const ORDER = { Beginner: 1, Intermediate: 2, Advanced: 3 };
const GUIDES = [['off', 'Off'], ['whisper', 'Whisper'], ['normal', 'Normal']];

export default function ReadAlong() {
  const { course_id, language, level } = useLocalSearchParams();
  const base = useMemo(() => (course_id ? { course_id } : { language, level }), [course_id, language, level]);
  const zh = language === 'Chinese';
  const [prompts, setPrompts] = useState(null);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState('ready'); // ready | listening | checking | result
  const [live, setLive] = useState({ statuses: null, cursor: 0 });
  const [heardLive, setHeardLive] = useState('');
  const [result, setResult] = useState(null);
  const [reveal, setReveal] = useState(0);
  const [guide, setGuide] = useState('off');
  const [err, setErr] = useState(null);
  const speech = useLiveSpeech(language);
  const clip = useClip();
  const finishing = useRef(false);
  const startedAt = useRef(0);
  const doneTimer = useRef(null);

  useEffect(() => {
    supabase.from('speaking_prompts').select('id, text, translation, topic, level, position')
      .eq('language', language).eq('kind', 'sentence').eq('active', true).then(({ data }) => {
        const list = (data || []).sort((a, b) => (ORDER[a.level] - ORDER[b.level]) || (a.position - b.position));
        const mine = list.filter((p) => p.level === level);
        setPrompts(mine.length ? mine : list);
      });
    return () => { clearTimeout(doneTimer.current); };
  }, [language, level]);

  const p = prompts?.[i];
  const words = useMemo(() => (p ? splitWords(p.text, language) : []), [p, language]);

  useEffect(() => {
    if (phase !== 'result' || !result) return undefined;
    setReveal(0);
    const n = result.words.length;
    let k = 0;
    const id = setInterval(() => { k += 1; setReveal(k); if (k >= n) clearInterval(id); }, 110);
    return () => clearInterval(id);
  }, [phase, result]);

  async function listen(text, speed = 'normal', volume = 1) {
    try { setErr(null); const r = await coach({ action: 'listen', ...base, text, speed }); await clip.play(r.url, volume); }
    catch (e) { setErr(e.message); }
  }

  async function finish(textOverride) {
    if (finishing.current) return;
    finishing.current = true;
    clearTimeout(doneTimer.current);
    const stopped = speech.stop();
    const heard = (textOverride || stopped || '').trim();
    clip.stop();
    if (!heard) { setErr('I could not hear you. Move a little closer and try again.'); setPhase('ready'); finishing.current = false; return; }
    setPhase('checking');
    try {
      const secs = Math.max(2, Math.round((Date.now() - startedAt.current) / 1000));
      const r = await coach({ action: 'readalong_text', ...base, target: p.text, heard, seconds: secs });
      if (r.no_speech) { setErr(r.error); setPhase('ready'); } else { setResult(r); setPhase('result'); }
    } catch (e) { setErr(e.message); setPhase('ready'); }
    finishing.current = false;
  }

  async function begin() {
    setErr(null); setResult(null); setHeardLive(''); setLive({ statuses: null, cursor: 0 });
    finishing.current = false; startedAt.current = Date.now();
    clip.stop();
    const ok = await speech.start({
      autoRestart: true, maxMs: 30000,
      onText: (t) => {
        setHeardLive(t);
        const s = liveStatuses(words, t, zh);
        setLive({ statuses: s.statuses, cursor: s.cursor });
        clearTimeout(doneTimer.current);
        if (s.complete) doneTimer.current = setTimeout(() => finish(t), 800);
      },
      onEnd: (t) => finish(t),
    });
    if (!ok) return;
    setPhase('listening');
    if (guide !== 'off') {
      // a soft voice that reads along while you speak (works best with earphones)
      coach({ action: 'listen', ...base, text: p.text, speed: guide === 'whisper' ? 'whisper' : 'normal' })
        .then((r) => clip.play(r.url, guide === 'whisper' ? 0.35 : 0.6)).catch(() => {});
    }
  }

  const onMic = () => { if (phase === 'listening') finish(); else if (phase === 'ready') begin(); };
  const next = () => { setResult(null); setPhase('ready'); setErr(null); setLive({ statuses: null, cursor: 0 }); setHeardLive(''); clip.stop(); setI((x) => x + 1); };
  const again = () => { setResult(null); setPhase('ready'); setErr(null); setLive({ statuses: null, cursor: 0 }); setHeardLive(''); };

  const header = <Stack.Screen options={{ headerShown: true, title: 'Read along', headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />;
  if (!prompts) return <>{header}<View style={{ flex: 1 }} /></>;
  if (!p) return <>{header}<ScrollView contentContainerStyle={{ padding: 16 }}><Card><T bold>{i > 0 ? 'Well done! You finished all the sentences for now.' : 'No sentences are ready for this level yet.'}</T></Card></ScrollView></>;

  const showResult = phase === 'result' && result;
  const statuses = showResult ? result.words.map((w, k) => (k < reveal ? w.status : null)) : phase === 'listening' ? live.statuses : null;
  const guided = guide !== 'off' && clip.playing && phase === 'listening';
  const active = showResult ? (reveal < result.words.length ? reveal : -1)
    : guided ? activeIndex(words, clip.t, clip.d)
    : phase === 'listening' ? live.cursor : clip.playing ? activeIndex(words, clip.t, clip.d) : -1;
  const err2 = err || speech.error;

  return (
    <>
      {header}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
          <T soft>Sentence {i + 1} of {prompts.length}</T>
          {!!p.topic && <T soft>{p.topic}</T>}
        </View>

        <Card style={{ padding: 18 }}>
          <Karaoke words={words} active={active} statuses={statuses} onWordPress={(w) => listen(cleanWord(w), 'slow')} />
          {!!p.translation && <T soft style={{ marginTop: 10 }}>{p.translation}</T>}
          <T soft style={{ fontSize: 12, marginTop: 8 }}>Tap any word to hear it slowly.</T>
        </Card>

        {phase === 'listening' && (
          <Card bg="#E3EBFC" style={{ borderColor: C.blue }}>
            <T soft style={{ fontSize: 12 }}>I can hear you:</T>
            <T bold style={{ fontSize: 16, minHeight: 24 }}>{heardLive || '...'}</T>
          </Card>
        )}

        {phase !== 'listening' && !showResult && (
          <>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 8 }}>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Listen" onPress={() => listen(p.text, 'normal')} /></View>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Slowly" onPress={() => listen(p.text, 'slow')} /></View>
            </View>
            <T soft style={{ fontSize: 12, marginBottom: 6 }}>Guide voice while you speak (use earphones):</T>
            <View style={{ flexDirection: 'row', marginBottom: 6 }}>
              {GUIDES.map(([k, l]) => (
                <Pressable key={k} onPress={() => setGuide(k)} style={{ borderWidth: 1, borderColor: guide === k ? C.blue : C.stone, backgroundColor: guide === k ? '#E3EBFC' : C.white, borderRadius: 3, paddingVertical: 8, paddingHorizontal: 14, marginRight: 8 }}>
                  <Text style={{ fontFamily: F.semi, fontSize: 13, color: guide === k ? C.blue : C.ink }}>{l}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {!!err2 && <Card bg="#FBE9E8" style={{ borderColor: C.red }}><T>{err2}</T></Card>}

        {showResult ? (
          <>
            <Card style={{ alignItems: 'center', padding: 18 }}>
              <Text style={{ fontFamily: F.display, fontSize: 48, color: result.score >= 80 ? '#4C8C1F' : result.score >= 50 ? '#C26A00' : C.red }}>{result.score}%</Text>
              <T soft>{result.score >= 90 ? 'Excellent!' : result.score >= 70 ? 'Good job, nearly there' : 'Keep going, you are improving'}</T>
              <T style={{ marginTop: 10, textAlign: 'center' }}>{result.tip}</T>
              <T soft style={{ fontSize: 12, marginTop: 10, textAlign: 'center' }}>I heard: {result.heard}</T>
            </Card>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Button kind="ghost" title="Try again" onPress={again} /></View>
              <View style={{ flex: 1 }}><Button title={i + 1 < prompts.length ? 'Next sentence' : 'Finish'} onPress={next} /></View>
            </View>
          </>
        ) : (
          <View style={{ alignItems: 'center', marginTop: 10 }}>
            <MicOrb state={phase === 'listening' ? 'listening' : phase === 'checking' ? 'busy' : 'idle'} onPress={phase === 'checking' ? undefined : onMic} label={phase === 'listening' ? 'Stop' : 'Start speaking'} />
            <T soft style={{ marginTop: 4, textAlign: 'center' }}>
              {phase === 'listening' ? 'Say the sentence. Your words light up as you speak.' : phase === 'checking' ? 'Checking your words...' : 'Tap the microphone and say the sentence'}
            </T>
          </View>
        )}
      </ScrollView>
    </>
  );
}
