/**
 * TİPİM DENETİMİ — lib/look/look.ts:
 *   1. Katalog: 13 parça, kimlikler benzersiz ve ASCII (sunucu kataloguyla aynı
 *      biçim), renk parçalarında renk, sekmeler her parçayı bir kez gösterir.
 *   2. Katmanlar: her seçeneğin her ten, yüz ve renk birleşiminde istediği
 *      resim scripts/tipim-manifest.txt listesinde (web sitesinde
 *      /tipim/v1/ altında yayında olanlar) var; listede kullanılmayan yok.
 *   3. normalizeLook bilinmeyen alanları varsayılana çeker; randomLook belirlenimci.
 *
 * Çalıştırma: npm run check:look
 */
import { readFileSync } from "node:fs";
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

/* 2) katmanlar: her seçeneğin her ten/yüz/renk birleşimi yayındaki resim listesinde var */
{
  const have = new Set(
    readFileSync(new URL("./tipim-manifest.txt", import.meta.url), "utf8").split("\n").map((x) => x.trim()).filter(Boolean),
  );
  const need = new Set();
  const P = L.LOOK_PARTS;
  const others = L.LOOK_KEYS.filter((k) => !["face", "skin", "hairColor", "eyeColor"].includes(k));
  const span = Math.max(...others.map((k) => P[k].length));
  for (const face of P.face)
    for (const skin of P.skin)
      for (const hc of P.hairColor)
        for (const ec of P.eyeColor)
          for (let j = 0; j < span; j++) {
            const look = { face: face.id, skin: skin.id, hairColor: hc.id, eyeColor: ec.id };
            for (const k of others) look[k] = P[k][j % P[k].length].id;
            for (const p of L.lookLayers(look)) need.add(p);
          }
  for (let i = 0; i < 300; i++) for (const p of L.lookLayers(L.randomLook(`denetim${i}`))) need.add(p);
  const missing = [...need].filter((p) => !have.has(p));
  const unused = [...have].filter((p) => !need.has(p));
  check(
    "tipim katmanlar: her seçenek ve 300 rastgele tip için resim var, fazlası yok",
    !missing.length && !unused.length,
    missing.length ? `eksik ${missing.length}: ${missing.slice(0, 5).join(", ")}` : unused.length ? `kullanılmayan ${unused.length}: ${unused.slice(0, 5).join(", ")}` : `${need.size} resim`,
  );
  const L0 = L.lookLayers(L.DEFAULT_LOOK);
  check("tipim katmanlar: taban en altta, saç en üstte", L0[0].startsWith("base/") && (L.DEFAULT_LOOK.hair === "kel" || L0.at(-1).startsWith("hair/")));
}

/* 3) normalize / rastgele */
{
  const n = L.normalizeLook({ face: "kare", hair: "olmayan", hat: "x" });
  const r1 = JSON.stringify(L.randomLook("a")), r2 = JSON.stringify(L.randomLook("a"));
  const varied = new Set(Array.from({ length: 40 }, (_, i) => L.randomLook(`v${i}`).hair)).size;
  check(
    "tipim normalize ve rastgele: bilinmeyen → varsayılan, aynı tohum aynı tip, çeşitli",
    n.face === "kare" && n.hair === L.DEFAULT_LOOK.hair && !("hat" in n) && r1 === r2 && varied >= 10,
    `farklı saç ${varied}/40`,
  );
}

for (const s of ok) console.log("✓ " + s);
for (const s of fails) console.log("✗ " + s);
console.log(`\nTipim: ${ok.length} geçti, ${fails.length} kaldı.`);
process.exit(fails.length ? 1 : 0);
