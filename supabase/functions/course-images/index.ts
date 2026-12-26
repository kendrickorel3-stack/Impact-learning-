// course-images: admin tool for course cover photos from Pixabay.
//   { action: 'search', q }            -> candidate photos
//   { action: 'save', course_id | slug, url } -> copies the photo into storage
//                                         (course-media/thumbnails/<slug>.jpg)
//                                         and sets courses.thumbnail_url
// Pixabay content is free for commercial use; its API terms require
// copying images to our own storage rather than hotlinking.
// Auth: a signed-in admin, or the x-job-token header matching the
// IMAGE_JOB_TOKEN secret (unset = admins only).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const KEY = Deno.env.get('PIXABAY_API_KEY') ?? '';
const JOB_TOKEN = Deno.env.get('IMAGE_JOB_TOKEN') ?? '';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-job-token' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

async function isAllowed(req: Request) {
  if (JOB_TOKEN && req.headers.get('x-job-token') === JOB_TOKEN) return true;
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data } = await db.auth.getUser(jwt);
  if (!data?.user) return false;
  const { data: p } = await db.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
  return p?.role === 'admin';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!(await isAllowed(req))) return json({ error: 'Not allowed.' }, 403);
  if (!KEY) return json({ error: 'PIXABAY_API_KEY is not set.' }, 500);
  const body = await req.json().catch(() => ({}));

  if (body.action === 'search') {
    const p = new URLSearchParams({
      key: KEY, q: String(body.q ?? '').slice(0, 100), image_type: 'photo', orientation: 'horizontal',
      safesearch: 'true', per_page: String(Math.min(Number(body.n) || 8, 20)), min_width: '1200',
    });
    const r = await fetch(`https://pixabay.com/api/?${p}`);
    if (!r.ok) return json({ error: `Pixabay ${r.status}: ${await r.text()}` }, 502);
    const d = await r.json();
    return json({
      total: d.totalHits,
      hits: (d.hits ?? []).map((h: Record<string, unknown>) => ({
        id: h.id, tags: h.tags, preview: h.previewURL, web: h.webformatURL, large: h.largeImageURL, user: h.user, page: h.pageURL,
      })),
    });
  }

  if (body.action === 'save') {
    const url = new URL(String(body.url ?? ''));
    if (url.protocol !== 'https:' || !/(^|\.)pixabay\.com$/.test(url.hostname)) return json({ error: 'Only Pixabay images.' }, 400);
    const { data: course } = await db.from('courses').select('id, slug')
      .eq(body.course_id ? 'id' : 'slug', body.course_id ?? String(body.slug ?? '')).maybeSingle();
    if (!course) return json({ error: 'Course not found.' }, 404);
    const img = await fetch(url);
    if (!img.ok) return json({ error: `Download failed (${img.status}).` }, 502);
    const bytes = new Uint8Array(await img.arrayBuffer());
    const path = `thumbnails/${course.slug}.jpg`;
    const up = await db.storage.from('course-media').upload(path, bytes, { contentType: 'image/jpeg', upsert: true, cacheControl: '604800' });
    if (up.error) return json({ error: up.error.message }, 500);
    const pub = db.storage.from('course-media').getPublicUrl(path).data.publicUrl + `?v=${Date.now().toString(36)}`;
    const { error } = await db.from('courses').update({ thumbnail_url: pub }).eq('id', course.id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, url: pub, bytes: bytes.length });
  }

  return json({ error: 'Unknown action.' }, 400);
});
