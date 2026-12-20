// IMPACT Learning Workspace — "Check my working".
// Reads a photo of one workspace page and points to the first mistake
// with a hint. It never hands over the full answer, is switched off for
// exams and is capped per learner per day.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
const MODEL = Deno.env.get('OPENAI_WORKSPACE_MODEL') || 'gpt-4o-mini';
const DAILY_CAP = Number(Deno.env.get('WORKSPACE_AI_DAILY_CHECKS') || 10);
const MAX_IMAGE_CHARS = 2_500_000; // ~1.8 MB of base64

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'summary', 'steps', 'hint'],
  properties: {
    verdict: { type: 'string', enum: ['correct', 'mistake', 'incomplete', 'unreadable'] },
    summary: { type: 'string' },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['line', 'ok', 'note'],
        properties: { line: { type: 'string' }, ok: { type: 'boolean' }, note: { type: 'string' } },
      },
    },
    hint: { type: 'string' },
  },
};

const SYSTEM = `You are a patient tutor at IMPACT Learning World in Nigeria, checking a learner's handwritten working
(mathematics, physics, chemistry, statistics, biology diagrams, or language writing).
Read the page carefully. For each line of working you can read, say whether it follows correctly from the previous one.
Rules:
- Stop at the FIRST wrong step; mark later steps ok=false with note "depends on the earlier mistake".
- Never write out the full solution or the final answer. Give one short hint that helps the learner fix the first mistake themselves.
- If the working is correct, say so and praise one specific thing.
- If the handwriting cannot be read, use verdict "unreadable" and ask them to write larger or clearer.
- Use plain English suitable for a secondary-school learner. Write maths in plain text (e.g. x^2, sqrt(3), 3/4).
- Keep summary under 40 words and each note under 25 words.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  if (!OPENAI_API_KEY) return json({ error: 'The checker is not configured yet.' }, 500);

  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const { data: userData } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (!user) return json({ error: 'Not signed in.' }, 401);

  let f: Record<string, any>;
  try { f = await req.json(); } catch { return json({ error: 'Bad request.' }, 400); }

  const image = String(f.image || '');
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(image)) return json({ error: 'Send the page as an image.' }, 400);
  if (image.length > MAX_IMAGE_CHARS) return json({ error: 'That page is too large to check.' }, 413);
  const question = String(f.question || '').slice(0, 1500);

  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  const isStaff = profile?.role === 'admin' || profile?.role === 'instructor';

  // Assignment rules: AI must be allowed, never in exams, and the learner must be enrolled.
  if (f.assignment_id) {
    const { data: a } = await admin.from('assignments')
      .select('id, course_id, mode, allow_ai').eq('id', f.assignment_id).maybeSingle();
    if (!a) return json({ error: 'Assignment not found.' }, 404);
    if (a.mode === 'exam' || a.allow_ai === false) {
      return json({ error: 'Your tutor has switched the checker off for this work.' }, 403);
    }
    if (!isStaff) {
      const { data: enr } = await admin.from('enrollments').select('expires_at')
        .eq('learner_id', user.id).eq('course_id', a.course_id).eq('status', 'active').maybeSingle();
      if (!enr || (enr.expires_at && new Date(enr.expires_at) < new Date())) {
        return json({ error: 'Enrol in this class to use the checker.' }, 402);
      }
    }
  } else if (!isStaff) {
    // Free practice pages: only learners with at least one active class.
    const { data: enr } = await admin.from('enrollments').select('expires_at')
      .eq('learner_id', user.id).eq('status', 'active');
    const live = (enr || []).some((e: any) => !e.expires_at || new Date(e.expires_at) > new Date());
    if (!live) return json({ error: 'The checker comes with an active class.' }, 402);
  }

  let used: number | null = 0;
  if (!isStaff) {
    const { data, error } = await admin.rpc('bump_ai_check', { p_user: user.id, p_cap: DAILY_CAP });
    if (error) return json({ error: 'Could not check your allowance.' }, 500);
    used = data;
    if (used === null) {
      return json({ error: `You have used all ${DAILY_CAP} checks for today. They reset at midnight.`, remaining: 0 }, 429);
    }
  }

  const userContent: any[] = [];
  userContent.push({ type: 'text', text: question ? `The question: ${question}\nCheck my working on this page.` : 'Check my working on this page.' });
  userContent.push({ type: 'image_url', image_url: { url: image, detail: 'high' } });

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      max_tokens: 700,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: userContent }],
      response_format: { type: 'json_schema', json_schema: { name: 'working_check', strict: true, schema: SCHEMA } },
    }),
  });
  if (!res.ok) return json({ error: `The checker could not read the page right now (${res.status}).` }, 502);

  let result: any = {};
  try { result = JSON.parse((await res.json()).choices?.[0]?.message?.content || '{}'); }
  catch { return json({ error: 'The checker gave an unreadable answer. Try again.' }, 502); }

  return json({ ...result, remaining: isStaff ? null : Math.max(0, DAILY_CAP - (used || 0)) });
});
