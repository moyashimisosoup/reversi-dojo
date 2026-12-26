/* data/problems.json を index.html に入れ、人が見るための一覧 docs/problem-review.md を作る */
import fs from "node:fs";
const at = p => new URL("../" + p, import.meta.url), qs = JSON.parse(fs.readFileSync(at("data/problems.json"), "utf8"));
const slim = ({ check, ...q }) => q;
let html = fs.readFileSync(at("index.html"), "utf8");
const a = "/* PROBLEMS:ここから（tools/embed.mjs が書く） */", z = "/* PROBLEMS:ここまで */";
const i = html.indexOf(a), j = html.indexOf(z); if (i < 0 || j < i) throw new Error("埋め込み場所がない");
html = html.slice(0, i) + a + "\nconst PROBLEMS=[\n" + qs.map(q => JSON.stringify(slim(q))).join(",\n") + "\n];\n" + html.slice(j);
fs.writeFileSync(at("index.html"), html);
const NAME = { corner: "すみを取る（Stage 1）", trap: "すみのとなりは罠（Stage 2）", few: "たくさん取るな（Stage 3）", mobility: "相手の場所を減らせ（Stage 4）", mountain: "山を作る（Stage 6）", parity: "最後に打つ人が得（Stage 7）", tsume6: "つめ・空き6（Stage 8）", tsume8: "つめ・空き8（Stage 8）" };
const v = r => `${r.mean > 0 ? "+" : ""}${r.mean}石（誤差${r.se}・勝率${r.win}%）`;
const judge = q => { const c = q.check;
  if (c.exact) return "読み切りの石差 " + Object.entries(c.exact).slice(0, 4).map(([m, d]) => `${m} ${d > 0 ? "+" : ""}${d}`).join("、");
  if (q.kind === "corner") return `${q.answer} ${v(c.answer)}、次に良い ${c.next.move} ${v(c.next)}`;
  if (q.kind === "trap") return `罠 ${q.trap} ${v(c.trap)}、良い手の例 ${c.best.move} ${v(c.best)}`;
  return q.candidates.map(m => `${m} ${v(c[m])}`).join("、"); };
let md = `# 問題集の確認一覧

\`tools/embed.mjs\` が \`data/problems.json\` から作る。手で直さない。

自動で選んだ問題なので、**人の目での確認はまだ**。見てほしいのは、ねらいの考え方がその局面で自然に伝わるかどうか。
気になる問題は番号を伝えれば外せる。黒は ●、白は ○。石差は手番の側から見た値で、中盤は自作エンジンどうしで続きを打った平均。

`;
for (const k of Object.keys(NAME)) { const list = qs.filter(q => q.kind === k); if (!list.length) continue;
  md += `## ${NAME[k]}　${list.length}問\n\n`;
  for (const q of list) { const b = q.board.replace(/B/g, "●").replace(/W/g, "○").replace(/\./g, "·");
    md += `### ${q.id}\n\n${q.color === "B" ? "黒" : "白"}の番。${q.trap ? `罠は ${q.trap}` : `正解は ${q.answer}`}${q.candidates ? `（候補 ${q.candidates.join("・")}）` : ""}。${judge(q)}\n\n\`\`\`\n  a b c d e f g h\n${[...Array(8)].map((_, y) => y + 1 + " " + [...b.slice(y * 8, y * 8 + 8)].join(" ")).join("\n")}\n\`\`\`\n\n`; } }
fs.writeFileSync(at("docs/problem-review.md"), md.trimEnd() + "\n");
console.log(`${qs.length}問を index.html と docs/problem-review.md に入れました`);
