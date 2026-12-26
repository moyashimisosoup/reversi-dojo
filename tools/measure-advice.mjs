/* アドバイスとふりかえりの質を測る（数十秒）。乱数の種は固定。
   終盤は、独立に書いた engine.mjs の完全読みと突き合わせる */
import { loadApp } from "./load-app.mjs";
import * as E from "./engine.mjs";
import { rng } from "./judge.mjs";
const app = loadApp(), g = n => app.get(n);
const adv = g("adviceFor"), L = g("legalMoves"), A = g("applyMove"), init = g("initialBoard"), ai = g("chooseAI"), an = g("analyzeMove"), warn = g("cornerWarning");
const rnd = rng(7); app.get("Math").random = rnd;
const opp = c => c === "B" ? "W" : "B", nm = m => "abcdefgh"[m.x] + (m.y + 1);
const toE = b => E.fromRows(b.map(r => r.map(c => c || ".").join("")));
const score = (b, me) => b.flat().reduce((a, x) => a + (x === me ? 1 : x ? -1 : 0), 0);
function play(pickB, pickW, each) {
  let b = init(0), c = "B";
  for (;;) {
    const ms = L(b, c);
    if (!ms.length) { c = opp(c); if (!L(b, c).length) return b; continue; }
    const m = (c === "B" ? pickB : pickW)(b, c, ms); each?.(b, c, ms, m);
    b = A(b, m, c); c = opp(c);
  }
}
const types = Object.keys(g("AI_TYPES")).filter(t => t !== "teacher");
const mix = (p, f) => (b, c, ms) => rnd() < p ? ms[Math.floor(rnd() * ms.length)] : f(b, c);
const end = [], tags = {}, times = []; let falseMiss = 0, bigLeft = 0, reviewed = 0, mism = 0, midMiss = 0, mid = 0, guard = 0, guardZero = 0, moves = 0;
for (let i = 0; i < 40; i++) {
  const pick = mix(.3, i % 2 ? (b, c) => ai(b, c, types[i % 3]) : (b, c) => adv(b, c).move);
  play(pick, pick, (b, c, ms) => {
    const e = b.flat().filter(x => !x).length, t = performance.now(), a = adv(b, c); times.push(performance.now() - t);
    tags[a.tag] = (tags[a.tag] || 0) + 1; moves++;
    const m = ms[Math.floor(rnd() * ms.length)], r = an(b, c, { x: m.x, y: m.y }), w = warn(b, c, m);
    if (w) guard++;
    if (e > 10) { mid++; if (r.type) midMiss++; return; }
    const rk = E.rankExact(toE(b), c === "B" ? 1 : -1), v = x => rk.find(z => z.move === nm(x)).v, real = rk[0].v - v(m);
    if (rk.length > 1) end.push({ loss: rk[0].v - v(a.move), missWin: rk[0].v > 0 && v(a.move) <= 0 });
    reviewed++; if (r.loss !== real) mism++; if (r.type && !real) falseMiss++; if (!r.type && real >= 8) bigLeft++; if (w && !real) guardZero++;
  });
}
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
times.sort((a, b) => a - b);
console.log(`おすすめ手（空き10以下 ${end.length}局面）：最善と一致 ${Math.round(end.filter(e => !e.loss).length / end.length * 100)}%、平均の損 ${avg(end.map(e => e.loss)).toFixed(1)}石、勝ちを逃す ${end.filter(e => e.missWin).length}`);
console.log(`ふりかえり（空き10以下 ${reviewed}手）：石差の不一致 ${mism}、損ゼロなのにミス ${falseMiss}、8石以上の損を見逃し ${bigLeft}`);
console.log(`ふりかえり（中盤）：でたらめな手 ${mid}手のうちミスにした手 ${midMiss}／ガードが出た手 ${guard}（うち損ゼロ ${guardZero}）`);
console.log(`計算時間：中央 ${times[times.length >> 1].toFixed(0)}ms、最大 ${times.at(-1).toFixed(0)}ms（${moves}局面）`);
console.log("理由の内訳：", Object.entries(tags).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v / moves * 100)}%`).join("、"));
const N = 20, adviser = (b, c) => adv(b, c).move;
const match = (f, t, label) => { let w = 0, l = 0, d = 0; for (let i = 0; i < N; i++) { const me = i % 2 ? "W" : "B", foe = (b, c) => ai(b, c, t), b = me === "B" ? play(f, foe) : play(foe, f), s = score(b, me); s > 0 ? w++ : s < 0 ? l++ : d++; } console.log(`${label} 対 ${t}：${w}勝${l}敗${d}分`); };
for (const t of [...types, "teacher"]) match(adviser, t, "おすすめ手どおり");
for (const t of types) match((b, c) => ai(b, c, "teacher"), t, "先生");
