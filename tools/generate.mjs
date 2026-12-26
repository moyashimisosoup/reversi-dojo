/* 問題の候補を作る。使い方: node tools/generate.mjs <種類> [秒数] [種] > 出力.json
   自己対局の局面から条件に合うものを拾い、読み切りか打ち継ぎで正解を確かめる。
   ここを通っても「候補」であり、載せる前に人が見る（docs/problem-review.md） */
import * as J from "./judge.mjs";
import * as E from "./engine.mjs";
import { loadApp } from "./load-app.mjs";
const [kind, secs = "45", seedArg = "1"] = process.argv.slice(2);
const app = loadApp();
const L = app.get("legalMoves"), A = app.get("applyMove"), init = app.get("initialBoard"), regions = app.get("emptyRegions"), solve = app.get("solveExact");
const rnd = J.rng(+seedArg * 7919 + kind.length * 31 + kind.charCodeAt(0)), t0 = Date.now(), limit = +secs * 1000;
const opp = c => c === "B" ? "W" : "B", nm = m => "abcdefgh"[m.x] + (m.y + 1);
const corner = m => (m.x === 0 || m.x === 7) && (m.y === 0 || m.y === 7);
const givesCorner = (b, c) => L(b, opp(c)).some(corner);
const toStr = b => b.map(r => r.map(c => c || ".").join("")).join("");
const mirror = [([x, y]) => [x, y], ([x, y]) => [7 - x, y], ([x, y]) => [x, 7 - y], ([x, y]) => [7 - x, 7 - y], ([x, y]) => [y, x], ([x, y]) => [7 - y, x], ([x, y]) => [y, 7 - x], ([x, y]) => [7 - y, 7 - x]];
function canon(b) { return mirror.map(f => { const o = Array(64); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const [u, v] = f([x, y]); o[v * 8 + u] = b[y][x] || "."; } return o.join(""); }).sort()[0]; }
const swap = b => b.map(r => r.map(c => c && opp(c)));
const seen = new Set(), found = [], games = new Map();

function info(b, c, m) {
  const after = A(b, m, c), e = E.fromRows(b.map(r => r.map(v => v || ".").join(""))), p = c === "B" ? 1 : -1, s = E.sq(nm(m));
  return { m, c: nm(m), flips: m.flips.length, opp: L(after, opp(c)).length, gives: givesCorner(after, c), open: E.openness(e, s, p) };
}
function add(q, b, color) {
  if (found.some(f => f.game === gameNo)) return;           // 同じ対局から似た局面を2つ取らない
  found.push({ ...q, color, board: toStr(b), game: gameNo });
}
const checks = {
  /* 角が1つだけ取れて、それが最善。ほかに多く返せる手もある */
  corner(b, c, e) {
    if (e < 16 || e > 44) return;
    const ms = L(b, c), cs = ms.filter(corner); if (cs.length !== 1 || ms.length < 5) return;
    if (!ms.some(m => !corner(m) && m.flips.length >= cs[0].flips.length + 2)) return;
    const r = J.rate(b, c); if (!corner(r.moves[0]) || r.moves[0].value - r.moves[1].value < 4) return;
    if (!quick(b, c, nm(cs[0]), nm(r.moves[1]), 6)) return;
    const p = J.playout(b, c, nm(cs[0]), 16), q = J.playout(b, c, nm(r.moves[1]), 16);
    if (p.mean - q.mean < 8) return;
    add({ answer: nm(cs[0]), check: { answer: p, next: { move: nm(r.moves[1]), ...q } } }, b, c);
  },
  /* 角のとなりに、多く返せる罠が1つだけある。ほかの手はどれも角を渡さない */
  trap(b, c, e) {
    if (e < 24 || e > 48 || givesCorner(b, c)) return;
    const is = L(b, c).map(m => info(b, c, m)), bad = is.filter(i => i.gives);
    if (bad.length !== 1 || is.length < 5 || is.length > 12 || bad[0].flips < 2) return;
    const { x, y } = bad[0].m; if (corner({ x, y })) return;
    const near = [[0, 0], [7, 0], [0, 7], [7, 7]].find(([cx, cy]) => !b[cy][cx] && Math.abs(cx - x) <= 1 && Math.abs(cy - y) <= 1); if (!near) return;
    const r = J.rate(b, c), v = r.moves.find(m => nm(m) === bad[0].c).value; if (r.best - v < 6) return;
    if (!quick(b, c, nm(r.moves[0]), bad[0].c, 10)) return;
    const p = J.playout(b, c, nm(r.moves[0]), 16), q = J.playout(b, c, bad[0].c, 16); if (p.mean - q.mean < 12) return;
    const reply = L(A(b, bad[0].m, c), opp(c)).find(corner); if (reply.x !== near[0] || reply.y !== near[1]) return;
    add({ trap: bad[0].c, replyCorner: nm(reply), check: { best: { move: nm(r.moves[0]), ...p }, trap: q } }, b, c);
  },
  /* 少なく返す手と、たくさん返す手 */
  few(b, c, e) { if (e < 32 || e > 50) return; pair(b, c, (g, w) => g.flips <= 2 && w.flips >= 4 && w.flips - g.flips >= 3 && w.open - g.open >= 4 && w.opp - g.opp >= 3); },
  /* 相手の場所を減らす手。残った場所に角が入っていないこと */
  mobility(b, c, e) { if (e < 20 || e > 48) return; pair(b, c, (g, w) => g.opp <= 3 && w.opp - g.opp >= 4 && w.flips >= g.flips); },
  /* 角のとなりでも、辺が6枚つながる「山」なら置いてよい */
  mountain(b, c, e) {
    if (e < 13 || e > 46) return;
    for (const m of L(b, c)) {
      const edge = [["y", 0], ["y", 7], ["x", 0], ["x", 7]].find(([k, v]) => m[k] === v); if (!edge || corner(m)) continue;
      const pos = edge[0] === "y" ? m.x : m.y; if (pos !== 1 && pos !== 6) continue;
      const after = A(b, m, c), cell = i => edge[0] === "y" ? after[edge[1]][i] : after[i][edge[1]];
      if (cell(0) || cell(7) || ![1, 2, 3, 4, 5, 6].every(i => cell(i) === c) || givesCorner(after, c)) continue;
      const g = info(b, c, m), r = J.rate(b, c), val = n => r.moves.find(q => nm(q) === n).value;
      if (r.best - val(g.c) > 1) continue;
      const w = L(b, c).filter(q => nm(q) !== g.c && q.flips.length >= g.flips + 1 && val(g.c) - val(nm(q)) >= 5).map(q => info(b, c, q)).sort((p, q) => q.flips - p.flips)[0];
      if (w) judge(b, c, g, w);
    }
  },
  /* 奇数の空きから打つと勝ち、偶数の空きから打つと勝てない（読み切り） */
  parity(b, c, e) {
    if (e !== 8 && e !== 9) return;
    if (c === "W") { b = swap(b); c = "B"; }
    const r = J.rate(b, c); if (r.moves.length < 4 || r.best < 4) return;
    const size = new Map(); for (const g of regions(b)) for (const [x, y] of g) size.set(x + "," + y, g.length);
    const best = r.moves[0]; if (size.get(best.x + "," + best.y) % 2 === 0 || corner(best) && r.moves.filter(corner).length > 1) return;
    if (best.value - r.moves[1].value < 4) return;
    const fl = m => L(b, c).find(q => q.x === m.x && q.y === m.y).flips.length;
    const last = m => { const l = [{ color: c }, ...solve(A(b, L(b, c).find(q => q.x === m.x && q.y === m.y), c), opp(c)).line].filter(s => !s.pass); return l[l.length - 1].color; };
    const w = r.moves.find(m => m.value <= 0 && size.get(m.x + "," + m.y) % 2 === 0 && fl(m) > fl(best) && last(m) === "W"); if (!w || last(best) !== "B") return;
    add({ candidates: [nm(best), nm(w)].sort(), answer: nm(best), check: { exact: { [nm(best)]: best.value, [nm(w)]: w.value } } }, b, c);
  },
  tsume6(b, c, e) { tsume(b, c, e, 6); }, tsume8(b, c, e) { tsume(b, c, e, 8); }
};
function tsume(b, c, e, n) {
  if (e !== n) return; if (c === "W") { b = swap(b); c = "B"; }
  const r = J.rate(b, c); if (r.moves.length < 4 || r.moves[0].value - r.moves[1].value < 4) return;
  if (Math.abs(r.best) > 30 || r.best <= 0 || r.moves[1].value > 0) return;   // 正解だけが勝ちになる局面にしぼる
  const s = solve(b, "B"); if (s.line[0].coord !== nm(r.moves[0])) return;
  add({ answer: nm(r.moves[0]), diff: r.best, second: { coord: nm(r.moves[1]), diff: r.moves[1].value }, final: s.final, check: { exact: Object.fromEntries(r.moves.map(m => [nm(m), m.value])) } }, b, c);
}
function pair(b, c, ok) {
  if (givesCorner(b, c) || L(b, c).some(corner)) return;     // 角がからむ局面は、別の考え方が混ざるので使わない
  const is = L(b, c).map(m => info(b, c, m)).filter(i => !i.gives); if (is.length < 4) return;
  const r = J.rate(b, c), val = n => r.moves.find(q => nm(q) === n).value;
  for (const g of is) { if (r.best - val(g.c) > 1) continue;
    const w = is.filter(w => w !== g && ok(g, w) && val(g.c) - val(w.c) >= 5).sort((p, q) => q.flips - p.flips)[0];
    if (w) { judge(b, c, g, w); return; } }
}
/* 浅い読みで先にふるい、残ったものだけ本番の読みで確かめる */
const quick = (b, c, x, y, d) => J.playout(b, c, x, 8, 2, 2).mean - J.playout(b, c, y, 8, 2, 2).mean >= d;
function judge(b, c, g, w) {
  if (!quick(b, c, g.c, w.c, 10)) return;
  const p = J.playout(b, c, g.c, 24), q = J.playout(b, c, w.c, 24);
  if (p.mean - q.mean < 12 || p.mean - q.mean < 3 * Math.hypot(p.se, q.se) || p.win < 50) return;
  add({ candidates: [g.c, w.c].sort(), answer: g.c, check: { [g.c]: p, [w.c]: q } }, b, c);
}
let gameNo = 0, tried = 0;
while (Date.now() - t0 < limit && found.length < 40) {
  gameNo++;
  let b = init(0), c = "B"; const noise = [.15, .3, .5][gameNo % 3];
  for (;;) {
    const ms = L(b, c); if (!ms.length) { c = opp(c); if (!L(b, c).length) break; continue; }
    if (Date.now() - t0 > limit) break;
    const k = canon(b) + c; if (!seen.has(k)) { seen.add(k); tried++; checks[kind](b, c, b.flat().filter(v => !v).length); }
    let m = ms[Math.floor(rnd() * ms.length)];
    if (rnd() > noise) { const s = ms.map(q => { const i = info(b, c, q); return { q, v: (corner(q) ? 200 : 0) - (i.gives ? 90 : 0) - i.opp * 4 - i.open * 2 + rnd() * 6 }; }).sort((p, q) => q.v - p.v); m = s[0].q; }
    b = A(b, m, c); c = opp(c);
  }
}
console.error(`${kind}: ${gameNo}局 ${tried}局面 → 候補 ${found.length}問 (${Math.round((Date.now() - t0) / 1000)}秒)`);
console.log(JSON.stringify(found.map(({ game, ...q }) => ({ kind, ...q }))));
