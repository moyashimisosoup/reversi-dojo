/* 問題集に入れる問題を選ぶ。使い方: node tools/curate.mjs 候補1.json 候補2.json ...
   generate.mjs の候補から、差のはっきりしたものだけを残し、重なりを除いて data/problems.json に書く */
import fs from "node:fs";
import { loadApp } from "./load-app.mjs";
const app = loadApp(), canon = app.get("canonBoard");
const LIMIT = { corner: 16, trap: 24, few: 16, mobility: 16, mountain: 8, parity: 20, tsume6: 16, tsume8: 16 };
const used = new Set(Object.values(app.get("STAGES")).flatMap(s => s.steps.map(p => canon(app.get("boardToString")(app.get("parseBoard")(p.board))))));
const gap = q => {
  const c = q.check;
  if (c.exact) return 99;                                     // 読み切りは generate の条件のまま
  const [a, b] = q.kind === "corner" ? [c.answer, c.next] : q.kind === "trap" ? [c.best, c.trap] : [c[q.answer], c[q.candidates.find(x => x !== q.answer)]];
  const d = a.mean - b.mean;
  return d >= 12 && d >= 3 * Math.hypot(a.se, b.se) && b.win <= 80 && a.win >= 50 ? d : 0;
};
const out = {}, report = {};
for (const f of process.argv.slice(2)) for (const q of JSON.parse(fs.readFileSync(f, "utf8"))) {
  const r = report[q.kind] ||= { 候補: 0, 差が小さい: 0, 重なり: 0 }; r.候補++;
  if (!gap(q)) { r.差が小さい++; continue; }
  const k = canon(q.board); if (used.has(k)) { r.重なり++; continue; } used.add(k);
  (out[q.kind] ||= []).push(q);
}
for (const k in out) out[k] = out[k].slice(0, LIMIT[k]);
let n = 0; for (const k of Object.keys(LIMIT)) for (const [i, q] of (out[k] || []).entries()) { q.id = `${k}-${i + 1}`; n++; }
fs.writeFileSync(new URL("../data/problems.json", import.meta.url), "[\n" + Object.keys(LIMIT).flatMap(k => out[k] || []).map(q => JSON.stringify(q)).join(",\n") + "\n]\n");
console.log(report, Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])), `合計 ${n}問`);
