// delete-account: a student deletes their own account for good.
//
// Needs the student's session AND their password, so a phone left
// unlocked is not enough. Tutor and admin accounts are refused: courses,
// marks and withdrawals hang off them, so the office handles those.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only.' }, 405);

  const db = createClient(URL_, SERVICE_KEY, opts);
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: u } = await db.auth.getUser(jwt);
  const user = u?.user;
  if (!user?.email) return json({ error: 'Sign in first.' }, 401);

  const body = await req.json().catch(() => ({}));
  if (body?.confirm !== 'DELETE' || typeof body?.password !== 'string' || !body.password) {
    return json({ error: 'Type DELETE and your password to continue.' }, 400);
  }

  const { data: profile } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'learner') {
    return json({ error: 'Tutor and admin accounts are closed by our office. Email info@impactlearningworld.com and we will do it within 30 days.', code: 'staff' }, 403);
  }

  const check = await createClient(URL_, ANON_KEY, opts).auth.signInWithPassword({ email: user.email, password: body.password });
  if (check.error || check.data.user?.id !== user.id) {
    const limited = check.error?.status === 429;
    return json({ error: limited ? 'Too many tries. Please wait a few minutes.' : 'That password is not correct.' }, limited ? 429 : 400);
  }

  // Files live outside the database, so list them first and remove them
  // only once the account itself is gone.
  const files: Record<string, string[]> = {};
  const walk = async (bucket: string, dir: string, depth = 0): Promise<void> => {
    const { data, error } = await db.storage.from(bucket).list(dir, { limit: 1000 });
    if (error) throw error;
    for (const f of data ?? []) {
      const path = `${dir}/${f.name}`;
      if (f.id) (files[bucket] ??= []).push(path);
      else if (depth < 4) await walk(bucket, path, depth + 1);
    }
  };
  try {
    await walk('avatars', user.id);
    await walk('submissions', user.id);
    await walk('speaking-audio', `tmp/${user.id}`);
    // Marked work is filed under the submission, not the student.
    const { data: subs, error: subErr } = await db.from('assignment_submissions').select('id').eq('learner_id', user.id);
    if (subErr) throw subErr;
    for (const s of subs ?? []) await walk('submissions', `marked/${s.id}`);
  } catch (e) {
    console.error('list files', e);
    return json({ error: 'Could not delete the account just now. Nothing was removed. Please try again.' }, 500);
  }

  const { error } = await db.rpc('purge_student_account', { p_user: user.id });
  if (error) {
    console.error('purge', error.message);
    return json({ error: 'Could not delete the account just now. Nothing was removed. Please try again.' }, 500);
  }
  for (const [bucket, paths] of Object.entries(files)) {
    const r = await db.storage.from(bucket).remove(paths);
    if (r.error) console.error('leftover files', bucket, paths.length, r.error.message);
  }
  return json({ status: 'deleted' });
});
