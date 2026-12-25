// send-email: delivers queued rows from public.email_outbox through Resend.
//
// Called once a minute by pg_cron (header x-cron-token, checked against a
// Vault secret) while anything is queued, or by an admin ("Send now").
//
// Secrets: RESEND_API_KEY (required to send), EMAIL_FROM (e.g.
// "IMPACT Learning World <hello@impactlearningworld.com>"; the domain must
// be verified in Resend). Until RESEND_API_KEY is set, nothing is sent
// and emails wait in the queue.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const FROM = Deno.env.get('EMAIL_FROM') ?? 'IMPACT Learning World <hello@impactlearningworld.com>';
const MAX_AGE_HOURS = 48; // older queued mail (e.g. from before set-up) is dropped, not sent late

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-token',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Row = { id: number; to_email: string; subject: string; html: string; created_at: string };

async function resend(path: string, body: unknown) {
  const r = await fetch(`https://api.resend.com${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await r.text();
  return { ok: r.ok, status: r.status, text };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

  // Who is calling: the cron job, or a signed-in admin.
  const token = req.headers.get('x-cron-token');
  let allowed = false;
  if (token) {
    const { data } = await db.rpc('email_token_ok', { p_token: token });
    allowed = data === true;
  } else {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: u } = await db.auth.getUser(jwt);
    if (u?.user) {
      const { data: p } = await db.from('profiles').select('role').eq('id', u.user.id).maybeSingle();
      allowed = p?.role === 'admin';
    }
  }
  if (!allowed) return json({ error: 'Not allowed.' }, 403);

  if (!RESEND_KEY) return json({ status: 'stub', note: 'RESEND_API_KEY is not set yet; emails stay queued.' });

  const { data: settings } = await db.from('site_settings').select('contact_email').limit(1).maybeSingle();
  const replyTo = settings?.contact_email || undefined;

  let sent = 0, failed = 0, expired = 0;
  for (let round = 0; round < 4; round++) {
    const { data: rows, error } = await db.rpc('claim_email_batch', { p_limit: 50 });
    if (error) return json({ error: error.message }, 500);
    const batch = (rows ?? []) as Row[];
    if (!batch.length) break;

    const cutoff = Date.now() - MAX_AGE_HOURS * 3600e3;
    const stale = batch.filter((r) => new Date(r.created_at).getTime() < cutoff);
    const fresh = batch.filter((r) => new Date(r.created_at).getTime() >= cutoff);
    if (stale.length) {
      await db.from('email_outbox').update({ status: 'failed', error: 'expired before sending' })
        .in('id', stale.map((r) => r.id));
      expired += stale.length;
    }
    if (!fresh.length) continue;

    const msg = (r: Row) => ({ from: FROM, to: [r.to_email], subject: r.subject, html: r.html, reply_to: replyTo });
    const res = await resend('/emails/batch', fresh.map(msg));
    if (res.ok) {
      await db.rpc('finish_email', { p_ids: fresh.map((r) => r.id), p_ok: true });
      sent += fresh.length;
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      // Bad key or unverified sender: put everything back and stop.
      await db.rpc('finish_email', { p_ids: fresh.map((r) => r.id), p_ok: false, p_error: `Resend ${res.status}: ${res.text}` });
      return json({ error: `Resend refused the request (${res.status}). Check RESEND_API_KEY and EMAIL_FROM.`, detail: res.text }, 502);
    }
    // Batch rejected (often one bad address): send one by one so the rest go out.
    for (const r of fresh) {
      const one = await resend('/emails', msg(r));
      await db.rpc('finish_email', { p_ids: [r.id], p_ok: one.ok, p_error: one.ok ? null : `Resend ${one.status}: ${one.text}` });
      one.ok ? sent++ : failed++;
      await new Promise((ok) => setTimeout(ok, 250)); // stay under Resend's rate limit
    }
  }
  return json({ status: 'ok', sent, failed, expired });
});
