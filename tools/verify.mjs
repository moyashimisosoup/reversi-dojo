/* 問題データの検査。アプリ本体の計算と、独立に書いた engine.mjs の両方で確かめる。
   使い方：node tools/verify.mjs          … 数秒（合法性・枚数・完全読み・ふりがな）
           node tools/verify.mjs --full   … 数分（打ち継ぎで2択の正解も判定し直す）
           node tools/verify.mjs --full=4 … Stage 4 だけ（--full=4-2 なら1問だけ） */
import { loadApp } from "./load-app.mjs";
import * as E from "./engine.mjs";
const fullArg = process.argv.find(a => a.startsWith("--full")), full = !!fullArg, only = fullArg?.split("=")[1];
const app = loadApp();
const STAGES = app.get("STAGES"), PATTERNS = app.get("PATTERNS"), REVIEW = app.get("PATTERN_REVIEW"), JOSEKI = app.get("JOSEKI_COURSES");
const LAYERS = ["kids", "normal", "detail"];
let checks = 0; const errors = [];
const ok = (cond, where, what) => { checks++; if (!cond) errors.push(`${where}: ${what}`); };
const P = c => c === "B" ? 1 : -1;
const corners = (b, p) => E.moves(b, p).filter(s => E.CORNERS.includes(s)).map(E.name);

function checkBoard(rows, where) {
  ok(rows.length === 8 && rows.every(r => [...r].length === 8 && /^[·●○]+$/.test(r)), where, "盤の形がおかしい");
  return E.fromRows(rows);
}
/* 文の中の「c4は返し2枚・相手の合法手5か所・開放度3」のような数値を、盤から数え直して照合する */
let numbers = 0;
function checkNumbers(text, b, p, where) {
  for (const m of text.matchAll(/([a-h][1-8])(?:は|を|に)?[^。a-h]{0,14}?返し(\d+)枚(?:・相手の合法手(\d+)か所)?(?:・開放度(\d+))?/g)) {
    const s = E.sq(m[1]);
    if (!E.flips(b, s, p).length) continue;
    const a = E.play(b, s, p); numbers++;
    ok(E.flips(b, s, p).length === +m[2], where, `${m[1]}の返し枚数 ${m[2]}`);
    if (m[3]) ok(E.moves(a, -p).length === +m[3], where, `${m[1]}の相手の合法手 ${m[3]}`);
    if (m[4]) ok(E.openness(b, s, p) === +m[4], where, `${m[1]}の開放度 ${m[4]}`);
  }
}
const textsOf = o => LAYERS.map(l => o?.[l]).filter(Boolean);

/* ---- レッスン ---- */
export function checkStep(st, where) {
  const b = checkBoard(st.board, where), p = P(st.color), empties = E.empties(b);
  const legal = E.moves(b, p).map(E.name);
  for (const c of [st.answer, ...(st.candidates || []), st.trap].filter(Boolean)) ok(legal.includes(c), where, `${c} は合法手ではない`);
  if (st.type === "discover" || st.type === "find") ok(E.CORNERS.includes(E.sq(st.answer)), where, "角を取る問題の答えが角ではない");
  if (st.type === "avoid") {
    const after = E.play(b, E.sq(st.trap), p);
    ok(corners(after, -p).includes(st.replyCorner), where, `${st.trap} のあと、相手が ${st.replyCorner} を取れない`);
    ok(legal.some(c => !corners(E.play(b, E.sq(c), p), -p).length), where, "角を渡さない手がない");
  }
  if (st.type === "compare" || st.type === "tsume") {
    if (empties <= 12) {
      const r = E.rankExact(b, p), val = Object.fromEntries(r.map(x => [x.move, x.v]));
      ok(st.type === "compare" || r[0].move === st.answer, where, `完全読みの最善は ${r[0].move}`);
      ok(st.type === "compare" || r[1].v < r[0].v, where, "最善が1つに決まらない");
      for (const c of st.candidates || []) if (c !== st.answer) ok(val[st.answer] > val[c], where, `${st.answer} が ${c} より良くない`);
      const s = app.get(`solveExact(${JSON.stringify(app.get("parseBoard")(st.board))},"${st.color}")`);
      ok(s.diff === r[0].v, where, `アプリの読み切り ${s.diff} と検証エンジン ${r[0].v} が合わない`);
      if (st.diff !== undefined) ok(st.diff === r[0].v, where, `石差の記載 ${st.diff}（正しくは ${r[0].v}）`);
      if (st.second !== undefined && typeof st.second === "number") ok(st.second === r[1].v, where, `次善の記載 ${st.second}（正しくは ${r[1].v}）`);
    } else {
      ok(st.check?.method === "playout", where, "中盤の2択に、打ち継ぎの記録がない");
      if (st.check) for (const c of st.candidates) if (c !== st.answer) ok(st.check[st.answer] > st.check[c], where, "記録の値で正解が負けている");
    }
  }
  for (const k of ["q", "ok", "ng"]) for (const t of textsOf(st[k])) checkNumbers(t, b, p, `${where} ${k}`);
}
for (const [n, st] of Object.entries(STAGES)) st.steps.forEach((s, i) => checkStep(s, `Stage ${n}-${i + 1}`));

/* ---- 定石 ---- */
for (const [k, c] of Object.entries(JOSEKI)) {
  let b = E.fromRows(["········", "········", "········", "···○●···", "···●○···", "········", "········", "········"]), p = 1;
  for (const m of c.moves) { const good = E.flips(b, E.sq(m.coord), p).length > 0; ok(good, `定石 ${k}`, `${m.coord} は合法手ではない`); if (!good) break; b = E.play(b, E.sq(m.coord), p); p = -p; }
}
/* ---- パターン集 ---- */
for (const pt of PATTERNS) {
  const where = `パターン ${pt.key}`; let b = checkBoard(pt.board, where);
  const t = pt.sub.detail + pt.why.detail;
  for (const [re, get] of [[/黒(\d+)枚・白(\d+)枚/, () => [E.count(b, 1), E.count(b, -1)]], [/黒(\d+)か所・白(\d+)か所/, () => [E.moves(b, 1).length, E.moves(b, -1).length]]]) {
    const m = t.match(re); if (m) { numbers++; const g = get(); ok(+m[1] === g[0] && +m[2] === g[1], where, `${m[0]}（正しくは ${g}）`); }
  }
  for (const r of pt.replay || []) { ok(E.flips(b, E.sq(r.coord), P(r.color)).length > 0, where, `再生手 ${r.coord} が打てない`); b = E.play(b, E.sq(r.coord), P(r.color)); }
  const rv = REVIEW[pt.key];
  if (rv) { const b0 = E.fromRows(pt.board); for (const a of rv.answers || [rv.answer]) ok(E.flips(b0, E.sq(a), P(rv.color)).length > 0, where, `復習の答え ${a} が打てない`); checkNumbers(rv.reason.detail, b0, P(rv.color), where + " 復習"); }
}

/* ---- ふりがな ---- */
const grades = app.get("KANJI_GRADES"), all = grades.join("");
ok(all.length === 1026 && new Set(all).size === 1026, "漢字", `配当表は1026字のはず（${all.length}字）`);
ok(grades.map(g => g.length).join() === "80,160,200,202,193,191", "漢字", "学年ごとの字数が配当表と違う");
const ruby = app.get("(t=>{const k=kanjiGrade;kanjiGrade=0;const r=rubyHTML(t);kanjiGrade=k;return r})");
const code = (app.src.slice(app.src.indexOf("const STAGES=")) + app.html.match(/<body[\s\S]*?<script>/)[0]).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/ .*$/gm, "").replace(/^\s*\/\/.*$/gm, "");
const missing = new Set();
for (const lit of code.split(/["`<>\n]|\$\{|\}/)) if (/[一-鿿]/.test(lit)) for (const m of ruby(lit).replace(/<ruby>.*?<\/ruby>/g, "").matchAll(/[一-鿿]/g)) missing.add(m[0]);
ok(!missing.size, "漢字", `読みのない字 ${[...missing].join("")}`);

/* ---- 打ち継ぎ（--full） ---- */
if (full) {
  const { playout, parse } = await import("./judge.mjs");
  for (const [n, st] of Object.entries(STAGES)) for (const [i, s] of st.steps.entries()) {
    if (s.check?.method !== "playout" || (only && !`${n}-${i + 1}`.startsWith(only))) continue;
    const b = parse(s.board), r = Object.fromEntries(s.candidates.map(c => [c, playout(b, s.color, c, s.check.games)]));
    console.log(`Stage ${n}-${i + 1}`, Object.entries(r).map(([c, v]) => `${c}${c === s.answer ? "◎" : ""} ${v.mean}±${v.se} 勝率${v.win}%`).join(" / "));
    for (const c of s.candidates) if (c !== s.answer) ok(r[s.answer].mean - r[c].mean > 2 * Math.hypot(r[s.answer].se, r[c].se), `Stage ${n}-${i + 1}`, "打ち継ぎの差が誤差の範囲を超えない");
    for (const c of s.candidates) ok(Math.abs(r[c].mean - s.check[c]) < 0.05, `Stage ${n}-${i + 1}`, `記録 ${c} ${s.check[c]} が、測り直しの ${r[c].mean} と違う`);
  }
}
console.log(`検査 ${checks}件（うち文中の数値 ${numbers}か所）、誤り ${errors.length}件`);
for (const e of errors) console.log("  NG", e);
process.exit(errors.length ? 1 : 0);
