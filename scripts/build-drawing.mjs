/**
 * Not Defteri çizim tuvalini (`webviews/not-cizim.js`) WebView'e verilecek tek
 * HTML'e çevirir: `components/admin/tools/notes/drawing/canvas.generated.ts`.
 *
 *   npm run build:drawing            üretir
 *   npm run check:drawing            üretilmiş dosya kaynakla aynı mı?
 *
 * Kaynak ayrı durur ki tarayıcıda da açılıp denenebilsin (build:games ile aynı düzen).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "components/admin/tools/notes/drawing/canvas.generated.ts");
const code = readFileSync(join(root, "webviews/not-cizim.js"), "utf8").replace(/<\/script/gi, "<\\/script");

const html = `<!doctype html>
<html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<style>
html,body{margin:0;height:100%;overflow:hidden;background:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none}
</style></head><body><canvas id="base"></canvas><canvas id="live"></canvas>
<script>${code}</script></body></html>`;

const out = `/* ÜRETİLMİŞ DOSYA — elle düzenleme. Kaynak: webviews/not-cizim.js, üretim: npm run build:drawing */\nexport const DRAWING_HTML = ${JSON.stringify(html)};\n`;

if (process.argv.includes("--check")) {
  if (readFileSync(OUT, "utf8") !== out) {
    console.error("Çizim tuvali güncel değil: npm run build:drawing çalıştırın.");
    process.exit(1);
  }
  console.log("Çizim tuvali kaynakla aynı.");
} else {
  writeFileSync(OUT, out);
  console.log(`Çizim tuvali yazıldı (${Math.round(out.length / 1024)} KB).`);
}
