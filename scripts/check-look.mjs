/**
 * TİPİM DENETİMİ — lib/look/look.ts:
 *   1. Katalog: 13 parça, kimlikler benzersiz ve ASCII (sunucu kataloguyla aynı
 *      biçim), renk parçalarında renk, sekmeler her parçayı bir kez gösterir.
 *   2. Çizim: her parçanın her seçeneği ve 300 rastgele tip, her çerçevede
 *      iyi biçimli SVG verir (etiketler kapanır, NaN/undefined yok, clipPath
 *      kimlikleri benzersiz ve yalnız tanımlı kimliklere başvurulur).
 *   3. normalizeLook bilinmeyen alanları varsayılana çeker; randomLook belirlenimci.
 *
 * Çalıştırma: npm run check:look
 */
import * as L from "../lib/look/look.ts";

const fails = [];
const ok = [];
const check = (name, pass, detail) => (pass ? ok : fails).push(`${name}${detail ? ` — ${detail}` : ""}`);

/* 1) katalog */
{
  const keys = Object.keys(L.LOOK_PARTS);
  const bad = [];
  for (const k of keys) {
    const ids = L.LOOK_PARTS[k].map((o) => o.id);
    if (new Set(ids).size !== ids.length) bad.push(`${k}: tekrar`);
    for (const id of ids) if (!/^[a-z0-9_]+$/.test(id)) bad.push(`${k}.${id}: ASCII değil`);
    if (L.isColorPart(k)) for (const o of L.LOOK_PARTS[k]) if (!/^#[0-9A-F]{6}$/i.test(o.color ?? "")) bad.push(`${k}.${o.id}: renk yok`);
  }
  const tabKeys = L.LOOK_TABS.map((t) => t.key);
  if (tabKeys.length !== keys.length || keys.some((k) => !tabKeys.includes(k))) bad.push("sekmeler parçalarla eşleşmiyor");
  for (const k of keys) if (!L.TAB_FRAME[k]) bad.push(`${k}: çerçeve yok`);
  const total = keys.reduce((a, k) => a + L.LOOK_PARTS[k].length, 0);
  check("tipim katalog: 13 parça, benzersiz ASCII kimlik, renkler, sekmeler", keys.length === 13 && !bad.length, bad.length ? bad.join(" · ") : `${total} seçenek`);
}

/* 2) çizim */
function wellFormed(svg) {
  const stack = [];
  const re = /<\/?([a-zA-Z]+)([^>]*?)(\/?)>/g;
  let m;
  while ((m = re.exec(svg))) {
    const [all, name, , self] = m;
    if (all.startsWith("</")) {
      if (stack.pop() !== name) return `kapanış ${name}`;
    } else if (!self) stack.push(name);
  }
  if (stack.length) return `açık kaldı: ${stack.join(",")}`;
  if (/NaN|undefined|Infinity/.test(svg)) return "NaN/undefined";
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((x) => x[1]);
  if (new Set(ids).size !== ids.length) return "çift kimlik";
  for (const r of svg.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(r[1])) return `tanımsız ${r[1]}`;
  return null;
}
{
  const errs = [];
  let n = 0;
  const frames = Object.keys(L.LOOK_FRAMES);
  for (const k of L.LOOK_KEYS)
    for (const o of L.LOOK_PARTS[k])
      for (const fr of frames) {
        const svg = L.lookSvg({ ...L.DEFAULT_LOOK, [k]: o.id }, { uid: `c${n}`, frame: fr });
        n++;
        const e = wellFormed(svg);
        if (e) errs.push(`${k}.${o.id}@${fr}: ${e}`);
      }
  for (let i = 0; i < 300; i++) {
    const svg = L.lookSvg(L.randomLook(`denetim${i}`), { uid: `r${i}` });
    n++;
    const e = wellFormed(svg);
    if (e) errs.push(`rastgele ${i}: ${e}`);
  }
  // ince ayar uçları: her kaydırıcı −10 ve +10, hepsi birden uçta
  for (const a of L.LOOK_ADJ)
    for (const v of [L.ADJ_MIN, L.ADJ_MAX]) {
      const svg = L.lookSvg({ ...L.DEFAULT_LOOK, beard: "dolgun", mustache: "pala", adj: { [a.key]: v } }, { uid: `a${n}` });
      n++;
      const e = wellFormed(svg);
      if (e) errs.push(`adj ${a.key}=${v}: ${e}`);
    }
  for (const v of [L.ADJ_MIN, L.ADJ_MAX]) {
    const adj = Object.fromEntries(L.LOOK_ADJ.map((a) => [a.key, v]));
    const e = wellFormed(L.lookSvg({ ...L.DEFAULT_LOOK, adj }, { uid: `aa${v}` }));
    n++;
    if (e) errs.push(`adj hepsi=${v}: ${e}`);
  }
  check("tipim çizim: her seçenek, her çerçeve, her ince ayar ucu ve 300 rastgele tip iyi biçimli SVG", !errs.length, errs.length ? errs.slice(0, 6).join(" · ") : `${n} çizim`);
}

/* 3) normalize / rastgele */
{
  const n = L.normalizeLook({ face: "kare", hair: "olmayan", hat: "x" });
  const r1 = JSON.stringify(L.randomLook("a")), r2 = JSON.stringify(L.randomLook("a"));
  const varied = new Set(Array.from({ length: 40 }, (_, i) => L.randomLook(`v${i}`).hair)).size;
  check(
    "tipim normalize ve rastgele: bilinmeyen → varsayılan, ince ayar −10…10, aynı tohum aynı tip, çeşitli",
    n.face === "kare" && n.hair === L.DEFAULT_LOOK.hair && !("hat" in n) && r1 === r2 && varied >= 10 &&
      JSON.stringify(L.normalizeLook({ adj: { eyeSize: 40, noseWidth: -3.4, x: 5, mouthWidth: "a", jawWidth: 0 } }).adj) === JSON.stringify({ eyeSize: 10, noseWidth: -3 }),
    `farklı saç ${varied}/40`,
  );
}

for (const s of ok) console.log("✓ " + s);
for (const s of fails) console.log("✗ " + s);
console.log(`\nTipim: ${ok.length} geçti, ${fails.length} kaldı.`);
process.exit(fails.length ? 1 : 0);
