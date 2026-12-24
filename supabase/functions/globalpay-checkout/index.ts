// ============================================================
// Edge Function: globalpay-checkout (Zenith Bank GlobalPay)
// ------------------------------------------------------------
// US-dollar payments through Zenith's GlobalPay gateway, so they
// settle in the company's Zenith USD domiciliary account. Naira
// stays on Flutterwave (flutterwave-checkout).
//
//   init   { course_id, coupon_code?, currency? } -> hosted link
//   verify { reference }  (the learner who paid, or an admin)
//
// Same rules as flutterwave-checkout: the learner comes from the
// JWT, the price is recomputed from the database (shared
// quoteCourse), a pending row is written before the link is handed
// out, and activation is idempotent.
//
// GlobalPay has no webhook we can rely on, so verify is called by
// the return page, by the course page (closed-tab recovery), and by
// admins from Admin -> Payments.
//
// Secrets: GLOBALPAY_API_KEY (required to switch it on)
//          GLOBALPAY_BASE_URL (optional; test gateway while testing)
//          SITE_ORIGIN        (optional)
//
// GlobalPay API (from Zenith's published SDK):
//   POST {base}/generate-payment-link   header `apikey`
//     { amount, merchantTransactionReference, redirectUrl,
//       customer: { firstName, lastName, currency, phoneNumber,
//                   emailAddress, paymentFormCustomFields } }
//     -> { data: { checkoutUrl, transactionReference } }
//   GET  {base}/query-single-transaction/{transactionReference}
//     -> { isSuccessful, data, error, successMessage }
// ============================================================

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { quoteCourse } from './_shared/pricing.ts';

const LIVE_BASE = 'https://paygw.globalpay.com.ng/globalpay-paymentgateway/api/paymentgateway';
const SITE_ORIGIN = (Deno.env.get('SITE_ORIGIN') ?? 'https://impactlearningworld.com').replace(/\/$/, '');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function adminClient() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
}

async function gp(path: string, init: RequestInit = {}) {
  const base = (Deno.env.get('GLOBALPAY_BASE_URL') ?? LIVE_BASE).replace(/\/$/, '');
  const res = await fetch(`${base}/${path}`, {
    ...init,
    headers: {
      apikey: Deno.env.get('GLOBALPAY_API_KEY') ?? '',
      'Content-Type': 'application/json',
      language: 'en',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
  return { ok: res.ok, status: res.status, body };
}

/** GlobalPay's response fields are not publicly documented, so look
 *  for an amount / currency anywhere in it to double-check. Absence is
 *  tolerated: the amount was fixed by this server when the link was
 *  made and the payer cannot change it. */
function findField(obj: any, names: string[]): any {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const [k, v] of Object.entries(obj)) {
    if (names.includes(k.toLowerCase()) && (typeof v === 'number' || typeof v === 'string') && v !== '') return v;
  }
  for (const v of Object.values(obj)) {
    const hit = findField(v, names);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

function newReference(): string {
  return `IMPACT-GP-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

async function courseInfo(db: ReturnType<typeof adminClient>, courseId: string) {
  const { data } = await db.from('courses').select('slug, category_slug, access_days').eq('id', courseId).maybeSingle();
  return data ?? null;
}

/** Mirrors activateEnrolment in flutterwave-checkout. Safe to run
 *  more than once: only the call that flips pending -> paid opens
 *  access and counts the coupon. */
async function activate(db: ReturnType<typeof adminClient>, row: any, channel: string | null) {
  const { data: flipped } = await db.from('payments')
    .update({ status: 'paid', paid_at: new Date().toISOString(), channel })
    .eq('id', row.id).eq('status', 'pending').select('id');
  if (!flipped?.length) return; // someone else already did it

  const course = await courseInfo(db, row.course_id);
  const expiresAt = course?.access_days
    ? new Date(Date.now() + Number(course.access_days) * 86400000).toISOString()
    : null;

  const { data: enrolment } = await db.from('enrollments')
    .select('id').eq('course_id', row.course_id).eq('learner_id', row.learner_id).maybeSingle();
  const { error } = enrolment
    ? await db.from('enrollments').update({ status: 'active', expires_at: expiresAt }).eq('id', enrolment.id)
    : await db.from('enrollments').insert({ course_id: row.course_id, learner_id: row.learner_id, status: 'active', expires_at: expiresAt });
  if (error) {
    // Put the payment back so the next verify retries the enrolment.
    await db.from('payments').update({ status: 'pending', paid_at: null }).eq('id', row.id);
    throw new Error('Payment confirmed, but the enrolment could not be saved yet. Please try again.');
  }

  if (row.coupon_code) {
    try {
      const { data: c } = await db.from('coupons').select('id').eq('code', row.coupon_code).maybeSingle();
      if (c?.id) await db.rpc('increment_coupon_use', { p_coupon_id: c.id });
    } catch { /* advisory counter; never fail a paid enrolment over it */ }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const userClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } },
    );
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Please sign in and try again.' }, 401);

    const db = adminClient();
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');

    // Switched off is a normal state: course.js falls back to Flutterwave.
    if (!Deno.env.get('GLOBALPAY_API_KEY')) {
      return json({ status: 'stub', message: 'Zenith GlobalPay is not switched on yet.' });
    }

    // ================= init =================
    if (action === 'init') {
      const courseId = String(body.course_id || '');
      const couponCode = body.coupon_code ?? null;
      const q = await quoteCourse(db, courseId, couponCode, String(body.currency || 'USD'));
      if (q.free) return json({ status: 'free', message: 'This course costs nothing — no payment is needed.' });

      const { data: course } = await db.from('courses').select('id, title').eq('id', courseId).maybeSingle();
      if (!course) return json({ error: 'That course could not be found.' }, 400);

      const { data: profile } = await db.from('profiles').select('full_name, phone').eq('id', user.id).maybeSingle();
      const parts = String(profile?.full_name || 'IMPACT Learner').trim().split(/\s+/);

      // Same housekeeping as Flutterwave: drop this learner's own
      // abandoned attempts at this course once no checkout could be open.
      await db.from('payments').delete()
        .eq('learner_id', user.id).eq('course_id', courseId).eq('status', 'pending')
        .eq('provider', 'globalpay').is('provider_tx_id', null)
        .lt('created_at', new Date(Date.now() - 30 * 60000).toISOString());

      const reference = newReference();
      const { error: pendErr } = await db.from('payments').insert({
        tx_ref: reference,
        provider: 'globalpay',
        learner_id: user.id,
        course_id: course.id,
        amount: q.amount,
        currency: q.currency,
        status: 'pending',
        coupon_code: q.coupon_ok ? couponCode : null,
      });
      if (pendErr) {
        console.error('init: could not record pending payment', pendErr);
        return json({ error: 'Could not start the payment. Please try again.' }, 500);
      }

      const r = await gp('generate-payment-link', {
        method: 'POST',
        body: JSON.stringify({
          amount: q.amount,
          merchantTransactionReference: reference,
          redirectUrl: `${SITE_ORIGIN}/payment-return.html?gateway=globalpay&tx_ref=${encodeURIComponent(reference)}`,
          customer: {
            firstName: parts[0] || 'IMPACT',
            lastName: parts.slice(1).join(' ') || 'Learner',
            currency: q.currency,
            phoneNumber: profile?.phone || '',
            emailAddress: user.email ?? '',
            paymentFormCustomFields: [{ name: 'Course', value: course.title }],
          },
        }),
      });

      const link = r.body?.data?.checkoutUrl;
      const gatewayRef = r.body?.data?.transactionReference;
      if (!r.ok || !link || !gatewayRef) {
        await db.from('payments').delete().eq('tx_ref', reference).eq('status', 'pending');
        console.error('globalpay init failed', r.status, JSON.stringify(r.body).slice(0, 500));
        return json({ error: r.body?.error || r.body?.message || 'Zenith GlobalPay could not open checkout. Please try again.' }, 502);
      }

      // GlobalPay's own reference is what we query it by later.
      await db.from('payments').update({ provider_tx_id: String(gatewayRef) }).eq('tx_ref', reference);
      return json({ status: 'ok', link, reference, amount: q.amount, currency: q.currency });
    }

    // ================= verify =================
    if (action === 'verify') {
      const reference = String(body.reference || '');
      if (!reference) return json({ status: 'error', message: 'No payment reference supplied.' }, 400);

      const { data: row } = await db.from('payments')
        .select('id, status, provider, provider_tx_id, amount, currency, course_id, learner_id, coupon_code')
        .eq('tx_ref', reference).maybeSingle();
      if (!row || row.provider !== 'globalpay') return json({ status: 'error', message: 'Unknown payment reference.' }, 404);

      if (row.learner_id !== user.id) {
        const { data: me } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
        if (me?.role !== 'admin') return json({ status: 'error', message: 'This payment belongs to another account.' }, 403);
      }

      if (row.status === 'paid') return json({ status: 'success', course: await courseInfo(db, row.course_id) });
      if (row.status !== 'pending') return json({ status: 'failed' });
      if (!row.provider_tx_id) return json({ status: 'failed', message: 'Checkout was never opened.' });

      const r = await gp(`query-single-transaction/${encodeURIComponent(row.provider_tx_id)}`, { method: 'GET' });
      if (!r.ok) return json({ status: 'pending' });

      // isSuccessful:false covers both "not paid yet" and "declined".
      // Stay pending so a late success still lands.
      if (r.body?.isSuccessful !== true) {
        return json({ status: 'pending', message: r.body?.error || r.body?.successMessage || null });
      }

      const paidAmount = findField(r.body.data, ['amount', 'transactionamount', 'amountpaid']);
      const paidCurrency = findField(r.body.data, ['currency', 'transactioncurrency', 'currencycode']);
      const amountBad = paidAmount !== undefined && Number(paidAmount) + 0.009 < Number(row.amount);
      const currencyBad = paidCurrency !== undefined && /^[A-Za-z]{3}$/.test(String(paidCurrency))
        && String(paidCurrency).toUpperCase() !== String(row.currency).toUpperCase();
      if (amountBad || currencyBad) {
        console.error('globalpay mismatch', reference, paidAmount, paidCurrency, JSON.stringify(r.body).slice(0, 500));
        await db.from('payments').update({ status: 'failed' }).eq('id', row.id).eq('status', 'pending');
        return json({
          status: 'amount_mismatch',
          message: 'The amount paid does not match this course. Nothing has been unlocked — please contact us and we will sort it out.',
        });
      }

      const channel = findField(r.body.data, ['paymentmethod', 'channel', 'paymentchannel']);
      await activate(db, row, channel ? String(channel).slice(0, 40) : 'globalpay');
      return json({ status: 'success', course: await courseInfo(db, row.course_id) });
    }

    return json({ error: 'Unknown action.' }, 400);
  } catch (err) {
    console.error('globalpay-checkout error:', err);
    return json({ error: err instanceof Error ? err.message : 'Something went wrong.' }, 400);
  }
});
