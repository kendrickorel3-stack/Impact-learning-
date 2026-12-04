// Follows the learner's words live: compares what the phone has heard so far with the target sentence.
const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const norm = (s) => s.toLowerCase().replace(/[\u2019\u2018]/g, "'")
  .replace(/[.,!?;:"\u201C\u201D\u00AB\u00BB()\[\]{}\u2026\-\u2013\u2014\u00BF\u00A1\u3002\uFF0C\uFF01\uFF1F\u3001]/g, ' ').replace(/\s+/g, ' ').trim();

function lev(a, b) {
  const m = a.length, n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[m][n];
}
const sim = (a, b) => (a === b ? 1 : strip(a) === strip(b) ? 0.85 : 1 - lev(a, b) / Math.max(a.length, b.length, 1));

// words = the sentence split into display words. Returns a status per word:
// 'correct' | 'close' | 'missed' | 'skip' (punctuation) | null (not reached yet), and the next word to say.
export function liveStatuses(words, heardText, zh = false) {
  const tNorm = words.map((w) => norm(w));
  const idx = tNorm.map((n, i) => (n ? i : -1)).filter((i) => i >= 0);
  const t = idx.map((i) => tNorm[i]);
  const hn = norm(heardText || '');
  const h = zh ? [...hn.replace(/\s+/g, '')] : hn.split(/\s+/).filter(Boolean);
  const n = t.length, m = h.length;
  const statuses = words.map((w, i) => (tNorm[i] ? null : 'skip'));
  if (!n || !m) return { statuses, cursor: 0, complete: false };

  const cost = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++) cost[i][0] = i;
  for (let j = 1; j <= m; j++) cost[0][j] = j;
  const sub = (i, j) => { const s = sim(t[i - 1], h[j - 1]); return s < 0.5 ? 1.4 : 1 - s; };
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    cost[i][j] = Math.min(cost[i - 1][j] + 1, cost[i][j - 1] + 1, cost[i - 1][j - 1] + sub(i, j));
  }
  const map = Array(n).fill(null);
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (Math.abs(cost[i][j] - (cost[i - 1][j - 1] + sub(i, j))) < 1e-9) { map[i - 1] = j - 1; i--; j--; }
    else if (Math.abs(cost[i][j] - (cost[i - 1][j] + 1)) < 1e-9) i--;
    else j--;
  }
  let last = -1;
  const kind = Array(n).fill(null);
  for (let k = 0; k < n; k++) {
    if (map[k] == null) continue;
    const s = sim(t[k], h[map[k]]);
    kind[k] = s >= 0.999 ? 'correct' : s >= 0.7 ? 'close' : 'missed';
    if (s >= 0.7) last = k;
  }
  idx.forEach((di, k) => { if (k <= last) statuses[di] = kind[k] || 'missed'; });
  const nextK = last + 1;
  const cursor = nextK < n ? idx[nextK] : words.length;
  return { statuses, cursor, complete: last >= n - 1 };
}
