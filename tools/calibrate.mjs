/* 中盤の見込み（評価値）を石数に直す係数を求める。
   空き11〜12の局面で、4手先の評価値と、最後まで読み切った石差を比べる */
import { loadApp } from "./load-app.mjs";
import * as E from "./engine.mjs";
const app = loadApp();
const rate = app.get("Deep.rate"), L = app.get("legalMoves"), A = app.get("applyMove"), init = app.get("initialBoard");
const K = app.get("EVAL_PER_DISC");
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
let sxx = 0, sxy = 0, n = 0, top = 0, loss = 0; const t0 = Date.now();
while (Date.now() - t0 < 40000) {
  let b = init(0), c = "B";
  for (;;) {
    const ms = L(b, c);
    if (!ms.length) { c = c === "B" ? "W" : "B"; if (!L(b, c).length) break; continue; }
    const e = b.flat().filter(v => !v).length;
    if (e === 12 || e === 11) {
      const rk = E.rankExact(E.fromRows(b.map(r => r.map(v => v || ".").join(""))), c === "B" ? 1 : -1);
      const r = rate(b, c); const ex = new Map(rk.map(m => [m.move, m.v]));
      const nm = m => "abcdefgh"[m.x] + (m.y + 1);
      for (const m of r.moves) { const x = (m.value - r.best) * K, y = ex.get(nm(m)) - ex.get(nm(r.moves[0])); if (x > -600) { sxx += x * x; sxy += x * y; } }
      n++; loss += rk[0].v - ex.get(nm(r.moves[0])); if (rk[0].v === ex.get(nm(r.moves[0]))) top++;
      if (e === 11) break;
    }
    b = A(b, rnd() < .2 ? ms[Math.floor(rnd() * ms.length)] : L(b, c).find(m => { const r0 = rate(b, c).moves[0]; return m.x === r0.x && m.y === r0.y; }), c); c = c === "B" ? "W" : "B";
  }
}
console.log(`局面 ${n}、1石あたりの評価値 ${(sxx / sxy).toFixed(1)}（アプリの設定 ${K}）、最善手の一致 ${(top / n * 100).toFixed(0)}%、平均の損 ${(loss / n).toFixed(1)}石`);
