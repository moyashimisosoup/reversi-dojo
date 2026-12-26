/* 検証用のエンジン。アプリ本体の計算とは別に書いてあり、互いの答え合わせに使う。
   盤は 10x10 の番兵つき配列。1=黒、-1=白、0=空き、2=枠の外 */
const D = [1, -1, 10, -10, 11, 9, -9, -11];
export const SQ = [];
for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) SQ.push((y + 1) * 10 + x + 1);
export const name = s => "abcdefgh"[s % 10 - 1] + (Math.floor(s / 10));
export const sq = c => (+c[1]) * 10 + "abcdefgh".indexOf(c[0]) + 1;
export const CORNERS = [11, 18, 81, 88];

export function fromRows(rows) {
  const b = new Int8Array(100).fill(2);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { b[(y + 1) * 10 + x + 1] = ch === "●" || ch === "B" ? 1 : ch === "○" || ch === "W" ? -1 : 0; }));
  return b;
}
export function flips(b, s, p) {
  const out = [];
  if (b[s] !== 0) return out;
  for (const d of D) {
    let q = s + d, n = 0;
    while (b[q] === -p) { q += d; n++; }
    if (n && b[q] === p) for (let k = 1; k <= n; k++) out.push(s + d * k);
  }
  return out;
}
export const moves = (b, p) => SQ.filter(s => flips(b, s, p).length);
export function play(b, s, p) {
  const f = flips(b, s, p), c = b.slice();
  c[s] = p; for (const q of f) c[q] = p;
  return c;
}
export const diff = b => { let d = 0; for (const s of SQ) d += b[s]; return d; };
export const count = (b, p) => SQ.reduce((a, s) => a + (b[s] === p), 0);
export const empties = b => count(b, 0);
/* 開放度（正式定義）：返した石ごとに、まわりの空きマスを重ねて数える */
export function openness(b, s, p) {
  const f = flips(b, s, p), c = play(b, s, p);
  return f.reduce((a, q) => a + D.filter(d => c[q + d] === 0).length, 0);
}
/* 同じ空きマスは1回だけ数える、子ども向けの数え方 */
export function openCells(b, s, p) {
  const f = flips(b, s, p), c = play(b, s, p), set = new Set();
  for (const q of f) for (const d of D) if (c[q + d] === 0) set.add(q + d);
  return set.size;
}

/* ---- 探索（置いて戻す方式） ---- */
const W = new Int16Array(100);
[[120, -25, 12, 5, 5, 12, -25, 120], [-25, -45, -4, -4, -4, -4, -45, -25], [12, -4, 3, 1, 1, 3, -4, 12], [5, -4, 1, 0, 0, 1, -4, 5]]
  .forEach((r, y) => r.forEach((v, x) => { W[(y + 1) * 10 + x + 1] = v; W[(8 - y) * 10 + x + 1] = v; }));
function flipCount(b, s, p) {
  for (const d of D) { let q = s + d; if (b[q] !== -p) continue; while (b[q] === -p) q += d; if (b[q] === p) return true; }
  return false;
}
function doMove(b, s, p, st) {
  let n = 0;
  for (const d of D) {
    let q = s + d; if (b[q] !== -p) continue;
    while (b[q] === -p) q += d;
    if (b[q] === p) for (q -= d; q !== s; q -= d) { b[q] = p; st.push(q); n++; }
  }
  if (n) b[s] = p;
  return n;
}
function undo(b, s, p, n, st) { while (n--) b[st.pop()] = -p; b[s] = 0; }

export function evaluate(b, p) {
  let pos = 0, my = 0, op = 0, fr = 0;
  for (const s of SQ) {
    const c = b[s];
    if (c) {
      let w = W[s];
      if (w < 0) { // 角が埋まれば、となりの減点は消える
        const x = s % 10 < 5 ? 1 : 8, y = s < 50 ? 1 : 8, k = b[y * 10 + x];
        if (k) w = k === c ? 15 : 0;
      }
      pos += c * p * w;
      for (const d of D) if (b[s + d] === 0) { fr += c * p; break; }
    } else { if (flipCount(b, s, p)) my++; if (flipCount(b, s, -p)) op++; }
  }
  return pos + 9 * (my - op) - 4 * fr + (my + op ? 60 * (my - op) / (my + op) : 0);
}
export let nodes = 0;
function ab(b, p, depth, a, z, passed, st) {
  nodes++;
  if (depth === 0) return evaluate(b, p);
  const ms = [];
  for (const s of SQ) if (b[s] === 0 && flipCount(b, s, p)) ms.push(s);
  if (!ms.length) {
    if (passed) return diff(b) * p * 1000;
    return -ab(b, -p, depth, -z, -a, true, st);
  }
  if (depth > 2) {
    const sc = new Map();
    for (const s of ms) { const n = doMove(b, s, p, st); let m = 0; for (const q of SQ) if (b[q] === 0 && flipCount(b, q, -p)) m++; undo(b, s, p, n, st); sc.set(s, W[s] * 2 - m * 8); }
    ms.sort((x, y) => sc.get(y) - sc.get(x));
  } else ms.sort((x, y) => W[y] - W[x]);
  let best = -1e9;
  for (const s of ms) {
    const n = doMove(b, s, p, st);
    const v = -ab(b, -p, depth - 1, -z, -a, false, st);
    undo(b, s, p, n, st);
    if (v > best) best = v;
    if (v > a) a = v;
    if (a >= z) break;
  }
  return best;
}
/* 全部の合法手を depth 手読みで採点（手番から見た評価。石差ではない） */
export function rank(b0, p, depth) {
  const b = b0.slice();
  return moves(b, p).map(s => { const c = play(b, s, p); return { move: name(s), v: Math.round(-ab(c, -p, depth - 1, -1e9, 1e9, false, [])) }; })
    .sort((x, y) => y.v - x.v);
}
/* 完全読み。手番 p から見た最終石差 */
export function exact(b0, p, a = -64, z = 64) {
  const b = b0.slice(), st = [];
  function go(p, a, z, passed) {
    nodes++;
    const ms = [];
    let e = 0;
    for (const s of SQ) if (b[s] === 0) { e++; if (flipCount(b, s, p)) ms.push(s); }
    if (!ms.length) return passed || !e ? diff(b) * p : -go(-p, -z, -a, true);
    if (e > 5) {
      const sc = new Map();
      for (const s of ms) { const n = doMove(b, s, p, st); let m = 0; for (const q of SQ) if (b[q] === 0 && flipCount(b, q, -p)) m++; undo(b, s, p, n, st); sc.set(s, m * 10 - W[s] / 4); }
      ms.sort((x, y) => sc.get(x) - sc.get(y));
    }
    let best = -99;
    for (const s of ms) {
      const n = doMove(b, s, p, st); const v = -go(-p, -z, -a, false); undo(b, s, p, n, st);
      if (v > best) best = v; if (v > a) a = v; if (a >= z) break;
    }
    return best;
  }
  return go(p, a, z, false);
}
export const rankExact = (b, p) => moves(b, p).map(s => ({ move: name(s), v: -exact(play(b, s, p), -p) })).sort((x, y) => y.v - x.v);
