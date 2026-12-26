/* 中盤の手の良し悪しを、続きを何局も最後まで打って確かめる。
   続きはアプリの先読みエンジンで打ち、最善から2石以内の手をくじ引きで選ぶ（同じ進行ばかりにしないため）。
   くじの種は固定なので、何度実行しても同じ結果になる */
import { loadApp } from "./load-app.mjs";
const app = loadApp();
export const rate = app.get("Deep.rate"), L = app.get("legalMoves"), A = app.get("applyMove");
export const parse = rows => rows.map(r => [...r].map(ch => ch === "●" || ch === "B" ? "B" : ch === "○" || ch === "W" ? "W" : null));
const opp = c => c === "B" ? "W" : "B";
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const at = (board, color, c) => L(board, color).find(m => m.x === "abcdefgh".indexOf(c[0]) && m.y === +c[1] - 1);
/* move を打った後の最終石差（打った側から見た平均）と標準誤差 */
export function playout(board, color, move, games = 24, seed = 1, depth = 4) {
  const rnd = rng(seed), out = [];
  for (let g = 0; g < games; g++) {
    let b = A(board, at(board, color, move), color), c = opp(color);
    for (;;) {
      if (!L(b, c).length) { c = opp(c); if (!L(b, c).length) break; }
      const r = rate(b, c, depth, 10);
      if (r.exact) { // ここからは読み切りの値がそのまま結果になる
        out.push(c === color ? r.best : -r.best); b = null; break;
      }
      const pool = r.moves.filter(m => r.best - m.value <= 2);
      const pick = pool[Math.floor(rnd() * pool.length)];
      b = A(b, L(b, c).find(m => m.x === pick.x && m.y === pick.y), c); c = opp(c);
    }
    if (b) out.push(b.flat().reduce((a, v) => a + (v === color ? 1 : v ? -1 : 0), 0));
  }
  const mean = out.reduce((a, v) => a + v, 0) / out.length;
  const se = Math.sqrt(out.reduce((a, v) => a + (v - mean) ** 2, 0) / out.length / out.length);
  return { mean: +mean.toFixed(1), se: +se.toFixed(1), win: Math.round(out.filter(v => v > 0).length / out.length * 100) };
}
