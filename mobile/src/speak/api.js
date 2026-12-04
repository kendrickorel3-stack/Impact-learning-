import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config';
import { supabase } from '../supabase';

const URL = `${SUPABASE_URL}/functions/v1/speaking-coach`;
const OFFLINE = 'No connection. Check your internet and try again.';

// Sends a recording the old way. XMLHttpRequest is used because it understands {uri, name, type} file parts.
function upload(headers, fields, uri) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    Object.entries(fields).forEach(([k, v]) => { if (v != null) fd.append(k, String(v)); });
    fd.append('audio', { uri, name: 'speech.m4a', type: 'audio/m4a' });
    const x = new XMLHttpRequest();
    x.open('POST', URL);
    Object.entries(headers).forEach(([k, v]) => x.setRequestHeader(k, v));
    x.timeout = 60000;
    x.onload = () => resolve({ status: x.status, text: x.responseText });
    x.onerror = () => reject(new Error(OFFLINE));
    x.ontimeout = () => reject(new Error(OFFLINE));
    x.send(fd);
  });
}

// Calls the speaking-coach server function.
export async function coach(fields, audioUri) {
  const { data } = await supabase.auth.getSession();
  const headers = { Authorization: `Bearer ${data.session?.access_token}`, apikey: SUPABASE_ANON_KEY };
  let status, text;
  try {
    if (audioUri) ({ status, text } = await upload(headers, fields, audioUri));
    else {
      const res = await fetch(URL, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(fields) });
      status = res.status; text = await res.text();
    }
  } catch (e) { throw new Error(e.message === OFFLINE ? OFFLINE : OFFLINE); }
  let json = {};
  try { json = JSON.parse(text); } catch (e) { /* not json */ }
  if (status < 200 || status >= 300) {
    const err = new Error(json.error || 'Something went wrong. Please try again.');
    err.limit = !!json.limit; err.unsupported = !!json.unsupported; err.status = status;
    throw err;
  }
  return json;
}
