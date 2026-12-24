// Course pricing, copied unchanged from flutterwave-checkout/_shared/flw.ts
// (quoteCourse) so both gateways charge exactly the same amount and apply
// coupons the same way. If you change one, change the other.

import { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

export interface Quote {
  amount: number;
  currency: string;
  free: boolean;
  coupon_ok: boolean;
  coupon_id: string | null;
  message: string;
}

export async function quoteCourse(
  db: SupabaseClient,
  courseId: string,
  couponCode: string | null,
  currency: string,
): Promise<Quote> {
  const cur = /^[A-Z]{3}$/.test(currency) ? currency : 'NGN';

  const { data: course, error } = await db
    .from('courses')
    .select('id, price, price_usd, status')
    .eq('id', courseId)
    .maybeSingle();

  if (error || !course) throw new Error('That course could not be found.');
  if (course.status !== 'published') throw new Error('That course is not open for enrolment.');

  let listPrice: number | null = null;
  if (cur === 'NGN') {
    listPrice = course.price == null ? null : Number(course.price);
  } else if (cur === 'USD') {
    listPrice = course.price_usd == null ? null : Number(course.price_usd);
  } else {
    const { data: row } = await db
      .from('course_prices')
      .select('amount')
      .eq('course_id', courseId)
      .eq('currency', cur)
      .maybeSingle();
    listPrice = row?.amount == null ? null : Number(row.amount);
  }

  if (listPrice === null) {
    throw new Error(cur === 'NGN' ? 'This course has no price set yet.' : `This course cannot be paid for in ${cur}.`);
  }

  let amount = listPrice;
  let couponOk = false;
  let couponId: string | null = null;
  let message = '';

  if (couponCode) {
    const { data: coupon } = await db
      .from('coupons')
      .select('id, code, discount_percent, discount_amount, used_count, usage_limit, expires_at')
      .eq('code', couponCode.trim().toUpperCase())
      .maybeSingle();

    if (!coupon) {
      message = 'That code is not valid.';
    } else if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
      message = 'That code has expired.';
    } else if (coupon.usage_limit != null && Number(coupon.used_count ?? 0) >= Number(coupon.usage_limit)) {
      message = 'That code has already been fully used.';
    } else if (coupon.discount_percent != null) {
      amount = Math.max(0, listPrice - (listPrice * Number(coupon.discount_percent)) / 100);
      couponOk = true;
      couponId = coupon.id;
      message = `${coupon.discount_percent}% off applied.`;
    } else if (coupon.discount_amount != null) {
      if (cur !== 'NGN') {
        message = 'That code can only be used when paying in Naira.';
      } else {
        amount = Math.max(0, listPrice - Number(coupon.discount_amount));
        couponOk = true;
        couponId = coupon.id;
        message = 'Code applied.';
      }
    } else {
      message = 'That code is not valid.';
    }
  }

  amount = cur === 'NGN' ? Math.round(amount) : Math.round(amount * 100) / 100;
  return { amount, currency: cur, free: amount <= 0, coupon_ok: couponOk, coupon_id: couponId, message };
}
