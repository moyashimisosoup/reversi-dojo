/* index.html の <script> を、DOM なしの環境で読み込むための入れ物。
   画面の部品はすべて空の代役に置き換え、データと計算だけを取り出す */
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function blank() {
  const fn = function () {};
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => "";
      if (k === Symbol.iterator) return [][Symbol.iterator].bind([]);
      if (k === "length") return 0;
      if (k === "forEach") return () => {};
      if (k === "nextNode") return () => false;
      return blank();
    },
    set: () => true,
    apply: () => blank(),
    construct: () => blank()
  });
}

export function loadApp(saved = {}) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const src = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
  const mem = new Map(Object.entries(saved));
  const ctx = vm.createContext({
    console, performance,
    document: blank(), window: blank(), navigator: {}, MutationObserver: blank(),
    NodeFilter: {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    localStorage: { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) },
    setTimeout: () => 0, clearTimeout() {}, requestAnimationFrame: () => 0,
    addEventListener() {}
  });
  vm.runInContext(src, ctx, { filename: "index.html" });
  return { get: expr => vm.runInContext(expr, ctx), html, src, mem };
}
