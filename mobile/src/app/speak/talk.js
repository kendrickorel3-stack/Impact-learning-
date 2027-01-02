import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../supabase';
import { useAuth } from '../../AuthContext';
import { coach } from '../../speak/api';
import { useClip } from '../../speak/audio';
import { useLiveSpeech } from '../../speak/stt';
import MicOrb from '../../speak/MicOrb';
import Karaoke, { activeIndex, splitWords } from '../../speak/Karaoke';
import { PERSONA } from '../../speak/data';
import { Button, Card, H, T } from '../../components/UI';
import ReportSheet from '../../components/ReportSheet';
import { C, F } from '../../theme';

const MOODS = [['friendly', 'Friendly'], ['calm', 'Calm'], ['playful', 'Playful'], ['coach', 'Coach']];
const VOLUMES = [['normal', 'Normal', 1], ['soft', 'Soft', 0.5], ['whisper', 'Whisper', 0.3], ['off', 'Off', 0]];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

const Chip = ({ label, on, onPress }) => (
  <Pressable onPress={onPress} style={{ borderWidth: 1, borderColor: on ? C.blue : C.stone, backgroundColor: on ? '#E3EBFC' : C.white, borderRadius: 3, paddingVertical: 9, paddingHorizontal: 14, marginRight: 8, marginBottom: 8 }}>
    <Text style={{ fontFamily: F.semi, fontSize: 13, color: on ? C.blue : C.ink }}>{label}</Text>
  </Pressable>
);

export default function Talk() {
  const { course_id, language, level } = useLocalSearchParams();
  const router = useRouter();
  const { firstName } = useAuth();
  const base = useMemo(() => (course_id ? { course_id } : { language, level }), [course_id, language, level]);
  const persona = PERSONA[language] || 'Tutor';
  const [stage, setStage] = useState('pick'); // pick | chat | recap
  const [pickLevel, setPickLevel] = useState(LEVELS.includes(level) ? level : 'Beginner');
  const [scenarios, setScenarios] = useState(null);
  const [mood, setMood] = useState('friendly');
  const [vol, setVol] = useState('normal');
  const [scene, setScene] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [state, setState] = useState('idle'); // idle | tutor | listening | thinking | paused
  const [liveText, setLiveText] = useState('');
  const [mission, setMission] = useState({ text: '', done: false });
  const [hints, setHints] = useState(null);
  const [recap, setRecap] = useState(null);
  const [err, setErr] = useState(null);
  const [tutorIdx, setTutorIdx] = useState(-1);
  const [reporting, setReporting] = useState(null); // text of the AI reply being reported
  const speech = useLiveSpeech(language);
  const clip = useClip();
  const scroll = useRef(null);
  const alive = useRef(true);
  const refs = useRef({ msgs: [], mood: 'friendly', vol: 'normal', scene: null, mission: { text: '', done: false }, quiet: 0, secs: 0 });
  refs.current.mood = mood; refs.current.vol = vol; refs.current.scene = scene; refs.current.mission = mission;

  useEffect(() => () => { alive.current = false; clip.stop(); speech.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    supabase.from('speaking_prompts').select('id, topic, text, translation, level, position').eq('language', language).eq('kind', 'scenario').eq('active', true).order('position')
      .then(({ data }) => setScenarios(data || []));
  }, [language]);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 120); }, [msgs.length, state, liveText]);

  const volumeOf = () => (VOLUMES.find(([k]) => k === refs.current.vol) || VOLUMES[0])[2];
  const push = (m) => { refs.current.msgs = [...refs.current.msgs, m]; setMsgs(refs.current.msgs); return refs.current.msgs.length - 1; };
  const history = () => JSON.stringify(refs.current.msgs.map((m) => ({ role: m.role, text: m.text })));
  const fields = () => ({ ...base, scenario: refs.current.scene?.text || '', mission: refs.current.mission.text, mood: refs.current.mood, first_name: firstName, history: history() });

  async function speakReply(idx, text) {
    if (!alive.current) return;
    if (refs.current.vol === 'off') return listenTurn();
    setState('tutor'); setTutorIdx(idx);
    try {
      const r = await coach({ action: 'listen', ...base, text, speed: refs.current.vol === 'whisper' ? 'whisper' : 'normal', mood: refs.current.mood });
      if (!alive.current) return;
      await clip.playUntilEnd(r.url, volumeOf());
    } catch (e) { setErr(e.message); }
    if (alive.current && refs.current.state !== 'stopped') listenTurn();
  }

  async function listenTurn() {
    if (!alive.current) return;
    setLiveText(''); setState('listening'); refs.current.secs = 0;
    const t0 = Date.now();
    const ok = await speech.start({
      autoRestart: false,
      onText: (t) => setLiveText(t),
      onEnd: (t, why) => { refs.current.secs = Math.round((Date.now() - t0) / 1000); handleTurn(t, why); },
    });
    if (!ok) setState('paused');
  }

  async function handleTurn(text, why) {
    if (!alive.current) return;
    setLiveText('');
    if (!text) {
      refs.current.quiet += 1;
      if (why !== 'error' && refs.current.quiet < 3) return listenTurn();
      refs.current.quiet = 0; setState('paused'); return;
    }
    refs.current.quiet = 0;
    const you = push({ role: 'you', text });
    setState('thinking');
    try {
      const r = await coach({ action: 'converse_text', ...fields(), text, seconds: Math.max(2, refs.current.secs) });
      if (r.no_speech) { setErr(r.error); return listenTurn(); }
      setMsgs((cur) => { const c = [...cur]; c[you] = { ...c[you], correction: r.correction }; refs.current.msgs = c; return c; });
      const idx = push({ role: 'tutor', text: r.reply, hint: r.english_hint });
      if (r.mission_done && !refs.current.mission.done) setMission((m) => ({ ...m, done: true }));
      await speakReply(idx, r.reply);
    } catch (e) {
      setErr(e.message);
      if (e.limit) { setState('paused'); finishSession(); } else setState('paused');
    }
  }

  async function begin(sc) {
    setScene(sc); refs.current.scene = sc;
    const m = { text: sc.translation || '', done: false };
    setMission(m); refs.current.mission = m;
    refs.current.state = ''; refs.current.msgs = []; setMsgs([]); setErr(null); setStage('chat'); setState('thinking');
    try {
      const r = await coach({ action: 'converse_text', ...fields(), open: true, seconds: 1 });
      const idx = push({ role: 'tutor', text: r.reply, hint: r.english_hint });
      await speakReply(idx, r.reply);
    } catch (e) { setErr(e.message); setState('paused'); }
  }

  function onOrb() {
    if (state === 'listening') { const t = speech.stop(); handleTurn(t, 'speech'); }
    else if (state === 'tutor') { clip.stop(); }   // skip the rest of her reply and talk
    else if (state === 'paused' || state === 'idle') { setErr(null); listenTurn(); }
  }

  // Reporting pauses the conversation; tap the microphone to carry on.
  function startReport(text) {
    refs.current.state = 'stopped';
    clip.stop(); speech.stop(); setState('paused'); setReporting(text);
  }
  function endReport() { refs.current.state = ''; setReporting(null); }
  async function sendReport(reason) {
    const { error } = await supabase.from('ai_reports').insert({ feature: 'speaking', language, reply: String(reporting).slice(0, 2000), reason });
    return !error;
  }

  async function askHint() {
    setHints('loading');
    try { const r = await coach({ action: 'hint', ...fields() }); setHints(r.suggestions || []); }
    catch (e) { setHints(null); setErr(e.message); }
  }
  async function sayHint(text) {
    try { const r = await coach({ action: 'listen', ...base, text, speed: 'slow' }); await clip.play(r.url, 1); } catch (e) { setErr(e.message); }
  }

  async function finishSession() {
    refs.current.state = 'stopped';
    speech.stop(); clip.stop(); setState('idle'); setHints(null);
    setStage('recap'); setRecap('loading');
    if (refs.current.msgs.length < 3) { setRecap(null); return; }
    try { setRecap(await coach({ action: 'recap', ...fields(), mission_done: refs.current.mission.done })); }
    catch (e) { setRecap(null); setErr(e.message); }
  }

  const header = <Stack.Screen options={{ headerShown: true, title: scene ? `${persona}: ${scene.topic}` : 'Conversation', headerTintColor: C.ink, headerStyle: { backgroundColor: C.white } }} />;

  // ---------- choose a place ----------
  if (stage === 'pick') {
    const list = (scenarios || []).filter((s) => s.level === pickLevel);
    return (
      <>
        {header}
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          <H size={22}>Where shall we talk?</H>
          <T soft style={{ marginVertical: 6 }}>{persona} will talk with you in {language}, hands-free. Just speak when she finishes.</T>

          <T bold style={{ marginTop: 10, marginBottom: 6 }}>Her mood</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{MOODS.map(([k, l]) => <Chip key={k} label={l} on={mood === k} onPress={() => setMood(k)} />)}</View>
          <T bold style={{ marginBottom: 6 }}>Her voice</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{VOLUMES.map(([k, l]) => <Chip key={k} label={l} on={vol === k} onPress={() => setVol(k)} />)}</View>
          <T soft style={{ fontSize: 12, marginBottom: 12 }}>Start with Normal. As you get confident, lower her voice to Whisper, then Off, and speak on your own.</T>

          <T bold style={{ marginBottom: 6 }}>Level</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{LEVELS.map((l) => <Chip key={l} label={l} on={pickLevel === l} onPress={() => setPickLevel(l)} />)}</View>

          <Pressable onPress={() => begin({ id: 'free', topic: 'Free talk', text: '', translation: '' })} accessibilityRole="button">
            <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 16, borderLeftWidth: 4, borderLeftColor: C.amber }}>
              <Ionicons name="chatbubbles-outline" size={24} color={C.blue} style={{ marginRight: 12 }} />
              <View style={{ flex: 1 }}><T bold style={{ fontSize: 16 }}>Free talk</T><T soft style={{ fontSize: 12 }}>Chat about anything</T></View>
              <Ionicons name="chevron-forward" size={18} color={C.soft} />
            </Card>
          </Pressable>
          {!scenarios && <ActivityIndicator color={C.blue} style={{ marginTop: 16 }} />}
          {list.map((s) => (
            <Pressable key={s.id} onPress={() => begin(s)} accessibilityRole="button">
              <Card style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
                <Ionicons name="flag-outline" size={22} color={C.blue} style={{ marginRight: 12 }} />
                <View style={{ flex: 1 }}><T bold style={{ fontSize: 16 }}>{s.topic}</T><T soft style={{ fontSize: 12 }}>Mission: {s.translation}</T></View>
                <Ionicons name="chevron-forward" size={18} color={C.soft} />
              </Card>
            </Pressable>
          ))}
        </ScrollView>
      </>
    );
  }

  // ---------- recap ----------
  if (stage === 'recap') {
    return (
      <>
        {header}
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          {recap === 'loading' ? <View style={{ paddingTop: 60 }}><ActivityIndicator color={C.blue} /><T soft style={{ textAlign: 'center', marginTop: 10 }}>{persona} is writing your recap...</T></View>
            : !recap ? <Card><H size={18}>Nice start</H><T soft style={{ marginTop: 4 }}>Talk a little longer next time to get a full recap.</T></Card>
            : (
              <>
                <Card style={{ alignItems: 'center', padding: 18 }}>
                  <View style={{ flexDirection: 'row' }}>{[1, 2, 3, 4, 5].map((n) => <Ionicons key={n} name={n <= recap.score ? 'star' : 'star-outline'} size={28} color={C.amber} />)}</View>
                  <T style={{ marginTop: 10, textAlign: 'center' }}>{recap.summary}</T>
                  {mission.done && <T bold style={{ marginTop: 8, color: '#4C8C1F' }}>Mission complete!</T>}
                </Card>
                {!!recap.good?.length && <Card><T bold>What you did well</T>{recap.good.map((g, k) => <T key={k} style={{ marginTop: 4 }}>{'\u2022'} {g}</T>)}</Card>}
                {!!recap.fixes?.length && <Card bg="#FCEBD3"><T bold>To fix</T>{recap.fixes.map((f, k) => <View key={k} style={{ marginTop: 6 }}><T soft style={{ textDecorationLine: 'line-through' }}>{f.said}</T><T bold>{f.better}</T></View>)}</Card>}
                {!!recap.new_words?.length && <Card><T bold>New words</T>{recap.new_words.map((w, k) => <T key={k} style={{ marginTop: 4 }}><Text style={{ fontFamily: F.bold }}>{w.word}</Text> {'\u2013'} {w.meaning}</T>)}</Card>}
                {!!recap.next_step && <Card bg="#E3EBFC"><T bold>Next step</T><T style={{ marginTop: 4 }}>{recap.next_step}</T></Card>}
              </>
            )}
          {!!err && <Card bg="#FBE9E8" style={{ borderColor: C.red }}><T>{err}</T></Card>}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <View style={{ flex: 1 }}><Button kind="ghost" title="Another place" onPress={() => { refs.current.state = ''; setStage('pick'); setScene(null); setMsgs([]); refs.current.msgs = []; setRecap(null); setErr(null); }} /></View>
            <View style={{ flex: 1 }}><Button title="Done" onPress={() => router.back()} /></View>
          </View>
        </ScrollView>
      </>
    );
  }

  // ---------- live conversation ----------
  const orb = state === 'listening' ? 'listening' : state === 'thinking' ? 'busy' : state === 'tutor' ? 'speaking' : 'idle';
  const status = state === 'listening' ? 'Your turn. Just speak.' : state === 'thinking' ? `${persona} is thinking...` : state === 'tutor' ? 'Tap to skip and speak' : 'Tap the microphone to talk';
  return (
    <>
      {header}
      <View style={{ flex: 1 }}>
        {!!mission.text && (
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: mission.done ? '#E6F3E8' : '#E3EBFC', paddingVertical: 8, paddingHorizontal: 14 }}>
            <Ionicons name={mission.done ? 'checkmark-circle' : 'flag'} size={18} color={mission.done ? '#4C8C1F' : C.blue} />
            <T bold style={{ flex: 1, marginLeft: 8, fontSize: 13 }}>{mission.done ? 'Mission complete! Keep chatting or finish.' : `Mission: ${mission.text}`}</T>
          </View>
        )}
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, paddingBottom: 12 }}>
          {msgs.map((m, k) => {
            if (m.role === 'you') return (
              <View key={k} style={{ alignSelf: 'flex-end', maxWidth: '85%', marginBottom: 10 }}>
                <View style={{ backgroundColor: C.blue, padding: 12, borderRadius: 3 }}><Text style={{ fontFamily: F.body, fontSize: 15, color: C.white }}>{m.text}</Text></View>
                {!!m.correction && (
                  <View style={{ backgroundColor: '#FCEBD3', borderLeftWidth: 3, borderLeftColor: C.amber, padding: 10, marginTop: 4 }}>
                    <T style={{ fontSize: 13 }}>You said: <Text style={{ textDecorationLine: 'line-through' }}>{m.correction.original}</Text></T>
                    <T bold style={{ fontSize: 14 }}>Better: {m.correction.corrected}</T>
                    {!!m.correction.explanation && <T soft style={{ fontSize: 12, marginTop: 2 }}>{m.correction.explanation}</T>}
                  </View>
                )}
              </View>
            );
            const w = splitWords(m.text, language);
            const live = k === tutorIdx && clip.playing;
            return (
              <View key={k} style={{ alignSelf: 'flex-start', maxWidth: '90%', marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
                  <T soft style={{ fontSize: 11, marginRight: 10 }}>{persona} {'\u00B7'} AI</T>
                  <Pressable onPress={() => startReport(m.text)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Report this AI reply"><Ionicons name="flag-outline" size={13} color={C.soft} /></Pressable>
                </View>
                <View style={{ backgroundColor: C.white, borderWidth: 1, borderColor: C.stone, borderLeftWidth: 3, borderLeftColor: C.blue, padding: 12, borderRadius: 3 }}>
                  <Karaoke words={w} active={live ? activeIndex(w, clip.t, clip.d) : -1} size={19} />
                  {!!m.hint && <T soft style={{ fontSize: 12, marginTop: 6 }}>{m.hint}</T>}
                </View>
              </View>
            );
          })}
          {state === 'listening' && (
            <View style={{ alignSelf: 'flex-end', maxWidth: '85%', marginBottom: 10 }}>
              <View style={{ backgroundColor: '#E3EBFC', borderWidth: 1, borderColor: C.blue, borderStyle: 'dashed', padding: 12, borderRadius: 3 }}>
                <Text style={{ fontFamily: F.body, fontSize: 15, color: C.ink, fontStyle: 'italic' }}>{liveText || 'Listening...'}</Text>
              </View>
            </View>
          )}
          {state === 'thinking' && <T soft style={{ marginBottom: 10 }}>{persona} is thinking...</T>}
          {!!(err || speech.error) && <Card bg="#FBE9E8" style={{ borderColor: C.red }}><T>{err || speech.error}</T></Card>}
          {hints && (
            <Card bg="#E3EBFC" style={{ borderColor: C.blue }}>
              <T bold>You could say</T>
              {hints === 'loading' ? <ActivityIndicator color={C.blue} style={{ marginTop: 8 }} /> : hints.map((h, k) => (
                <Pressable key={k} onPress={() => sayHint(h.text)} style={{ paddingVertical: 8 }}>
                  <T bold>{h.text}</T><T soft style={{ fontSize: 12 }}>{h.english}{' \u00B7 tap to hear it'}</T>
                </Pressable>
              ))}
              <Pressable onPress={() => setHints(null)}><T style={{ color: C.blue, fontFamily: F.bold, marginTop: 4 }}>Hide</T></Pressable>
            </Card>
          )}
        </ScrollView>

        <View style={{ backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.stone, paddingTop: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}>
            <Pressable onPress={askHint} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
              <Ionicons name="bulb-outline" size={22} color={C.blue} /><T style={{ fontSize: 12, color: C.blue }}>Help me</T>
            </Pressable>
            <MicOrb state={orb} onPress={onOrb} size={68} label="Microphone" />
            <Pressable onPress={finishSession} accessibilityRole="button" style={{ flex: 1, alignItems: 'center', paddingVertical: 8 }}>
              <Ionicons name="checkmark-done-outline" size={22} color={C.red} /><T style={{ fontSize: 12, color: C.red }}>Finish</T>
            </Pressable>
          </View>
          <T soft style={{ textAlign: 'center', fontSize: 12 }}>{status}</T>
          <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 8 }}>
            <T soft style={{ fontSize: 12, marginRight: 8 }}>Her voice:</T>
            {VOLUMES.map(([k, l]) => (
              <Pressable key={k} onPress={() => { setVol(k); refs.current.vol = k; if (k === 'off') clip.stop(); }} style={{ paddingVertical: 4, paddingHorizontal: 10, marginRight: 4, borderRadius: 3, backgroundColor: vol === k ? '#E3EBFC' : 'transparent' }}>
                <Text style={{ fontFamily: vol === k ? F.bold : F.body, fontSize: 12, color: vol === k ? C.blue : C.soft }}>{l}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
      <ReportSheet visible={!!reporting} title="Report this AI reply" onClose={endReport} send={sendReport} />
    </>
  );
}
