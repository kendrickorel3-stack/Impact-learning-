// IMPACT Learning Hub — Zenith Bank GlobalPay checkout
//
// Hosted checkout through Zenith's GlobalPay gateway, used for
// US-dollar payments so they settle into the company's Zenith USD
// domiciliary account. Naira stays on Flutterwave.
//
// Actions (all need a signed-in learner, except where noted):
//   init    price the course on the server, record a pending payment,
//           ask GlobalPay for a checkout link, return it
//   verify  ask GlobalPay whether that payment succeeded; if so,
//           mark it paid and open the course (idempotent)
//           Admins may verify any payment (manual re-check).
//
// The browser never sees the API key or an amount it could change:
// the price comes from flutterwave-checkout's own `quote` action, so
// coupons and prices follow exactly the same rules for both gateways.
//
// Secrets (set in Supabase → Edge Functions → Secrets):
//   GLOBALPAY_API_KEY   from the GlobalPay merchant dashboard
//   GLOBALPAY_BASE_URL  optional; defaults to the live gateway
//   SITE_URL            optional; defaults to https://impactlearningworld.com
//
// GlobalPay API (from Zenith's published SDK):
//   POST {base}/generate-payment-link   header `apikey`
//        { amount, merchantTransactionReference, redirectUrl,
//          customer: { firstName, lastName, currency, phoneNumber,
//                      emailAddress, paymentFormCustomFields } }
//        → { data: { checkoutUrl, transactionReference } }
//   GET  {base}/query-single-transaction/{transactionReference}
//        → { isSuccessful, data, error, successMessage }

import { createClient } from 'npm:@supabase/supabase-js@2';

const LIVE_BASE = 'https://paygw.globalpay.com.ng/globalpay-paymentgateway/api/paymentgateway';
const API_KEY = Deno.env.get('GLOBALPAY_API_KEY') ?? '';
const BASE = (Deno.env.get('GLOBALPAY_BASE_URL') ?? LIVE_BASE).replace(/\/$/, '');
const SITE = (Deno.env.get('SITE_URL') ?? 'https://impactlearningworld.com').replace(/\/$/, '');
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });

async function gp(path: string, init: RequestInit = {}) {
  const res = await fetch(`${BASE}/${path}`, {
    ...init,
    headers: { apikey: API_KEY, 'Content-Type': 'application/json', language: 'en', ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  return { ok: res.ok, status: res.status, body };
}

/** Same price, same coupon rules as the naira checkout. */
async function quote(auth: string, course_id: string, coupon_code: string | null, currency: string) {
  const res = await fetch(`${SB_URL}/functions/v1/flutterwave-checkout`, {
    method: 'POST',
    headers: { Authorization: auth, apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'quote', course_id, coupon_code, currency }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || 'Could not price this course.');
  return body as { amount: number; currency: string; free?: boolean; coupon_ok?: boolean };
}

/** Looks for an amount / currency anywhere in GlobalPay's answer so we
 *  can double-check them; GlobalPay's field names are not documented
 *  publicly, so absence is tolerated (the amount was fixed by us when
 *  the link was created and cannot be changed by the payer). */
function findField(obj: any, names: string[]): any {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const [k, v] of Object.entries(obj)) {
    if (names.includes(k.toLowerCase()) && (typeof v === 'number' || typeof v === 'string')) return v;
  }
  for (const v of Object.values(obj)) {
    const hit = findField(v, names);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

async function activate(payment: any) {
  // Only the first caller flips pending → paid; later calls see it done.
  const { data: flipped } = await admin.from('payments')
    .update({ status: 'paid' }).eq('id', payment.id).eq('status', 'pending').select('id');

  const { data: course } = await admin.from('courses')
    .select('id, slug, category_slug, access_days').eq('id', payment.course_id).single();

  if (flipped?.length) {
    const expires_at = course?.access_days
      ? new Date(Date.now() + course.access_days * 86400000).toISOString()
      : null;
    const { error } = await admin.from('enrollments').upsert(
      { learner_id: payment.learner_id, course_id: payment.course_id, status: 'active', expires_at },
      { onConflict: 'learner_id,course_id' },
    );
    if (error) {
      // Put it back so the next verify retries the enrolment.
      await admin.from('payments').update({ status: 'pending' }).eq('id', payment.id);
      throw new Error('Paid, but the enrolment could not be saved yet: ' + error.message);
    }
  }
  return course;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const auth = req.headers.get('Authorization') ?? '';
  const { data: { user } } = await createClient(SB_URL, ANON, { global: { headers: { Authorization: auth } } }).auth.getUser();
  if (!user) return json({ error: 'Sign in first.' }, 401);

  let body: any = {};
  try { body = await req.json(); } catch { /* empty */ }
  const action = body.action;

  if (!API_KEY) {
    return json({ status: 'stub', message: 'Zenith GlobalPay is not switched on yet.' });
  }

  // ---------------------------------------------------------- init
  if (action === 'init') {
    const course_id = String(body.course_id || '');
    const currency = body.currency === 'NGN' ? 'NGN' : 'USD';
    if (!course_id) return json({ error: 'course_id is required' }, 400);

    let q;
    try { q = await quote(auth, course_id, body.coupon_code || null, currency); }
    catch (e) { return json({ error: (e as Error).message }, 400); }
    if (q.free || !(Number(q.amount) > 0)) return json({ error: 'This course is free: no payment needed.' }, 400);

    const { data: profile } = await admin.from('profiles')
      .select('full_name, phone').eq('id', user.id).maybeSingle();
    const parts = String(profile?.full_name || user.user_metadata?.full_name || 'IMPACT Learner').trim().split(/\s+/);
    const firstName = parts[0] || 'IMPACT';
    const lastName = parts.slice(1).join(' ') || 'Learner';

    const reference = `IMPACT-GP-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const amount = Number(q.amount);

    const { data: payment, error: insErr } = await admin.from('payments').insert({
      tx_ref: reference, provider: 'globalpay', amount, currency: q.currency || currency,
      status: 'pending', learner_id: user.id, course_id,
    }).select('id').single();
    if (insErr) return json({ error: 'Could not start the payment: ' + insErr.message }, 500);

    const redirectUrl = `${SITE}/payment-return.html?gateway=globalpay&tx_ref=${encodeURIComponent(reference)}`;
    const r = await gp('generate-payment-link', {
      method: 'POST',
      body: JSON.stringify({
        amount,
        merchantTransactionReference: reference,
        redirectUrl,
        customer: {
          firstName, lastName,
          currency: q.currency || currency,
          phoneNumber: profile?.phone || '',
          emailAddress: user.email,
          paymentFormCustomFields: [{ name: 'Course', value: course_id }],
        },
      }),
    });

    const link = r.body?.data?.checkoutUrl;
    const gatewayRef = r.body?.data?.transactionReference;
    if (!r.ok || !link || !gatewayRef) {
      await admin.from('payments').update({ status: 'failed' }).eq('id', payment.id);
      console.error('globalpay init failed', r.status, JSON.stringify(r.body).slice(0, 500));
      return json({ error: r.body?.error || r.body?.message || 'Zenith GlobalPay could not open checkout. Please try again.' }, 502);
    }
    await admin.from('payments').update({ gateway_ref: gatewayRef }).eq('id', payment.id);
    return json({ status: 'ok', link, reference });
  }

  // -------------------------------------------------------- verify
  if (action === 'verify') {
    const reference = String(body.reference || '');
    const { data: payment } = await admin.from('payments')
      .select('id, tx_ref, gateway_ref, amount, currency, status, learner_id, course_id, provider')
      .eq('tx_ref', reference).maybeSingle();
    if (!payment || payment.provider !== 'globalpay') return json({ status: 'failed', message: 'Unknown payment reference.' }, 404);

    if (payment.learner_id !== user.id) {
      const { data: me } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
      if (me?.role !== 'admin') return json({ message: 'This payment belongs to a different account.' }, 403);
    }

    if (payment.status === 'paid') {
      const course = await activate(payment);
      return json({ status: 'success', course });
    }
    if (!payment.gateway_ref) return json({ status: 'failed', message: 'Checkout was never opened.' });

    const r = await gp(`query-single-transaction/${encodeURIComponent(payment.gateway_ref)}`, { method: 'GET' });
    if (!r.ok) return json({ status: 'pending' });

    if (r.body?.isSuccessful !== true) {
      // GlobalPay answers isSuccessful:false both for "not paid yet" and
      // "declined"; keep it pending so a late success still lands.
      return json({ status: 'pending', message: r.body?.error || r.body?.successMessage || null });
    }

    const paidAmount = findField(r.body.data, ['amount', 'transactionamount']);
    const paidCurrency = findField(r.body.data, ['currency', 'transactioncurrency']);
    if ((paidAmount !== undefined && Math.abs(Number(paidAmount) - Number(payment.amount)) > 0.009) ||
        (paidCurrency !== undefined && String(paidCurrency).toUpperCase() !== String(payment.currency).toUpperCase())) {
      console.error('globalpay mismatch', payment.tx_ref, paidAmount, paidCurrency);
      return json({ status: 'amount_mismatch', message: 'The amount paid does not match this course.' });
    }

    try {
      const course = await activate(payment);
      return json({ status: 'success', course });
    } catch (e) {
      return json({ status: 'pending', message: (e as Error).message });
    }
  }

  return json({ error: 'Unknown action' }, 400);
});
