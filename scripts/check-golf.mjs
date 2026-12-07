/**
 * FUTBOL GOLFÜ DENETİMİ — games/golf.js başsız (Node `vm`, sahte Canvas)
 * çalıştırılır; kurallar ve bölümler SAYIYLA doğrulanır:
 *
 *   1. Bölüm tablosu: JS üreteci (levelSpec) TS ikiziyle
 *      (lib/puzzle/levels/golf.ts) 1..LEVEL_COUNT+20 bölümün hepsinde birebir
 *      aynı; yenilikler vaktinden önce gelmez, tanıtıldığı bölümde görünür;
 *      par 2–6, kupa ve nefes düzeni doğru; zemin soldan sağa ilerler.
 *   2. Oynanabilirlik: kusursuz nişanlı bot (açı × güç ızgarası, açgözlü)
 *      her deliği en çok par+2 şutta bitirir, çoğunu par'da; ölçülü nişan
 *      hatası olan "iyi oyuncu" botu bölümlerin büyük kısmını kazanır.
 *   3. Mekanik: suya düşen top ceza şutuyla eski yerine döner; çok hafif
 *      atış yer değiştirmez; tekrar_vur son vuruşu geri alır; şutlar bitince
 *      fail → continue (+2 şut) / giveUp sözleşmeye uyar; gol yıldızı par'a
 *      göre verilir; fizik belirlenimci (aynı atış = aynı sonuç).
 *
 * Çalıştırma: npm run check:golf   (ayrıntı: -- --verbose)
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

import * as TS from "../lib/puzzle/levels/golf.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const VERBOSE = process.argv.includes("--verbose");
const fails = [];
const ok = [];
const check = (name, pass, detail) => (pass ? ok : fails).push(`${name}${detail ? ` — ${detail}` : ""}`);

/* ── başsız çalışma zamanı ───────────────────────────────────────────────── */

function makeCtx() {
  const gradient = { addColorStop() {} };
  const target = {
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    measureText: (text) => ({ width: String(text).length * 7 }),
    getImageData: () => ({ data: [] }),
  };
  return new Proxy(target, {
    get(obj, key) {
      if (key in obj) return obj[key];
      return () => {};
    },
    set(obj, key, value) {
      obj[key] = value;
      return true;
    },
  });
}
function makeCanvas() {
  return { width: 0, height: 0, getContext: () => makeCtx(), addEventListener() {}, setPointerCapture() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
}
const SCRIPTS = ["core.js", "scenery.js", "golf.js"].map((f) => new vm.Script(readFileSync(join(root, "games", f), "utf8"), { filename: f }));

function boot(seed = 1) {
  const canvas = makeCanvas();
  const log = [];
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const M = Object.create(Math);
  M.random = rand;
  const window = { innerWidth: 390, innerHeight: 760, devicePixelRatio: 2, addEventListener() {}, __arenaLog: log };
  const context = {
    window,
    document: { getElementById: () => canvas, createElement: () => makeCanvas(), addEventListener() {}, hidden: false },
    requestAnimationFrame: () => 0,
    performance: { now: () => 0 },
    setTimeout: (fn) => {
      fn();
      return 0;
    },
    Math: M,
    JSON,
    Object,
    Array,
    Number,
    String,
    console,
  };
  context.window.window = context.window;
  vm.createContext(context);
  for (const sc of SCRIPTS) sc.runInContext(context);
  const A = context.window.Arena;
  const g = () => A.game.debug();
  const run = (sec, each) => {
    const dt = 1 / 60;
    for (let i = 0; i < Math.round(sec * 60); i++) {
      A.time += dt;
      A.game.update(dt);
      if (each) each();
      if (i % 20 === 0) {
        A.stepParticles(dt * 20);
        A.game.render(A.ctx, dt * 20);
      }
    }
  };
  const cmd = (c) => context.window.ArenaCmd(c);
  return { A, g, run, log, cmd, rand };
}

const box = boot();
const D = box.g();

/* ── 1) bölüm tablosu ────────────────────────────────────────────────────── */
{
  let diff = 0;
  let first = null;
  for (let n = 1; n <= D.LEVEL_COUNT + 20; n++) {
    const a = JSON.stringify(D.levelSpec(n));
    const b = JSON.stringify(TS.golfLevel(n));
    if (a !== b || D.goalText(D.levelSpec(n)) !== TS.goalText(TS.golfLevel(n))) {
      diff++;
      if (!first) first = n;
    }
  }
  const same = JSON.stringify(D.UNLOCKS) === JSON.stringify(TS.UNLOCKS) && JSON.stringify(D.ZONES) === JSON.stringify(TS.ZONES) && D.LEVEL_COUNT === TS.LEVEL_COUNT;
  let starsSame = true;
  for (let p = 2; p <= 6; p++) for (let s = 1; s <= 10; s++) if (D.starsFor(s, p) !== TS.starsFor(s, p)) starsSame = false;
  check("golf tablo: JS üreteci TS ikiziyle aynı", diff === 0 && same && starsSame, diff ? `${diff} bölüm farklı (ilk ${first})` : `${TS.LEVEL_COUNT}+20 bölüm, ${TS.UNLOCKS.length} yenilik, yıldız kuralı aynı`);
}
{
  const bad = [];
  for (let n = 1; n <= TS.LEVEL_COUNT; n++) {
    const s = TS.golfLevel(n);
    const why = [];
    if (s.par < 2 || s.par > 6) why.push(`par ${s.par}`);
    if (s.maxShots !== s.par + 2) why.push("maxShots");
    if (s.boss !== (n % 10 === 0)) why.push("kupa");
    if (s.breather && s.par !== 2) why.push("nefes par");
    for (const f of s.features) {
      const u = TS.UNLOCKS.find((x) => x.key === f);
      if (!u || u.level > n) why.push(`erken ${f}`);
    }
    const intro = TS.unlockOf(n);
    if (intro && !s.features.includes(intro.key)) why.push(`tanıtılan ${intro.key} yok`);
    for (let i = 1; i < s.ground.length; i++) if (s.ground[i][0] < s.ground[i - 1][0]) why.push("zemin geri gidiyor");
    if (s.mats.length !== s.ground.length - 1) why.push("malzeme sayısı");
    if (!(s.goal.x > 8) || s.goal.x > s.endX) why.push("kale yeri");
    if (JSON.stringify(s).includes("null")) why.push("NaN");
    if (why.length) bad.push(`${n}: ${why.join(", ")}`);
  }
  check("golf tablo: bölümler geçerli, yenilik vaktinde, kupa/nefes düzeni", bad.length === 0, bad.length ? bad.slice(0, 5).join(" · ") : `${TS.LEVEL_COUNT} bölüm`);
}

/* ── 2) oynanabilirlik (bot) ─────────────────────────────────────────────── */

const ANGLES = [2, 7, 13, 19, 25, 31, 37, 43, 49, 55, 61, 67, 73, 79, 84].map((d) => (d * Math.PI) / 180);
const POWERS = [];
for (let p = 0.14; p <= 1.0001; p += 0.043) POWERS.push(Math.min(1, p));

/** Konum puanı (küçük iyi): kaleye yatay uzaklık + alçakta kalma cezası. */
function cost(spec, r) {
  if (r.kind === "goal") return -1e6;
  if (r.kind === "water" || r.kind === "out") return 1e6;
  const gx = spec.goal.x;
  const below = Math.max(0, spec.goal.y - 0.2 - (r.y - D.R));
  return Math.abs(gx - r.x) + below * 3;
}

/**
 * Açgözlü bot: her atışta ızgaradaki en iyi sonucu seçer. noise: nişan
 * hatası (açı sn sapması derece, güç sapması oran) — insan payı.
 */
function solve(spec, noise, rand) {
  const W = D.buildWorld(spec);
  let pos = { x: 0, y: D.R };
  let t = 0;
  let shots = 0;
  const gauss = () => {
    const u = Math.max(1e-9, rand()), v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  while (shots < spec.maxShots + 4) {
    let best = null;
    for (const a of ANGLES) {
      for (const p of POWERS) {
        const r = D.simulate(W, pos, a, p, t);
        const c = cost(spec, r);
        if (!best || c < best.c) best = { a, p, c };
      }
    }
    let a = best.a;
    let p = best.p;
    if (noise) {
      a += (gauss() * noise.angle * Math.PI) / 180;
      p = Math.min(1, Math.max(0.06, p * (1 + gauss() * noise.power)));
    }
    const r = D.simulate(W, pos, a, p, t);
    shots++;
    if (r.kind === "goal") return shots;
    if (r.kind === "water" || r.kind === "out") {
      shots++;
      t = r.t + 1;
      continue;
    }
    pos = { x: r.x, y: r.y };
    t = r.t + 1;
  }
  return Infinity;
}

{
  const t0 = Date.now();
  const res = [];
  for (let n = 1; n <= TS.LEVEL_COUNT; n++) {
    const s = TS.golfLevel(n);
    res.push({ n, par: s.par, max: s.maxShots, shots: solve(s, null, null) });
  }
  const unsolved = res.filter((r) => r.shots > r.max);
  const atPar = res.filter((r) => r.shots <= r.par).length;
  const under = res.filter((r) => r.shots < r.par).length;
  if (VERBOSE) console.log(res.map((r) => `${r.n}:${r.shots}/${r.par}`).join(" "));
  check(
    "golf bot: her delik en çok par+2 şutta biter",
    unsolved.length === 0,
    unsolved.length ? `${unsolved.length} delik bitmedi: ${unsolved.slice(0, 8).map((r) => `${r.n} (${r.shots}/${r.par})`).join(", ")}` : `150 delik · ${((Date.now() - t0) / 1000).toFixed(1)} sn`,
  );
  check("golf bot: kusursuz nişan deliklerin çoğunu par'da bitirir", atPar / res.length >= 0.85, `par ve altı ${atPar}/${res.length} · par altı ${under}`);

  // İnsan payı: ±2° açı, ±%3 güç hatası; 3 farklı tohum, deliğin en az birinde kazanır.
  let rs = 7;
  const rand = () => {
    rs = (rs * 16807) % 2147483647;
    return rs / 2147483647;
  };
  let won = 0;
  let total = 0;
  const lost = [];
  for (let n = 1; n <= TS.LEVEL_COUNT; n += 3) {
    const s = TS.golfLevel(n);
    total++;
    const shots = solve(s, { angle: 2, power: 0.03 }, rand);
    if (shots <= s.maxShots) won++;
    else lost.push(n);
  }
  check("golf bot: nişan hatalı iyi oyuncu deliklerin çoğunu kazanır", won / total >= 0.8, `${won}/${total} kazandı${lost.length ? ` · kaybettiği: ${lost.slice(0, 10).join(", ")}` : ""}`);
}

/* ── 3) mekanik ──────────────────────────────────────────────────────────── */
{
  // belirlenimcilik
  const s = TS.golfLevel(37);
  const W = D.buildWorld(s);
  const a = D.simulate(W, { x: 0, y: D.R }, 0.7, 0.8, 0);
  const b = D.simulate(D.buildWorld(s), { x: 0, y: D.R }, 0.7, 0.8, 0);
  check("golf fizik: aynı atış aynı sonuç", a.kind === b.kind && a.x === b.x && a.y === b.y, `${a.kind} @ ${a.x.toFixed(2)}`);
}
{
  // akış: bölüm 9 (su tanıtımı) — suya düşen top ceza ile döner
  const B = boot(3);
  B.cmd({ type: "config", levelMode: true, level: 9, boosters: [] });
  B.A.game.start();
  B.run(0.4);
  B.g().act.skip();
  B.run(0.1);
  const d = B.g();
  const s = d.LV;
  const W = d.buildWorld(s);
  // suya düşen atışı ızgarada ara
  let wet = null;
  for (const deg of [10, 20, 30, 40, 50, 60]) {
    for (let p = 0.2; p <= 1; p += 0.02) {
      const r = d.simulate(W, d.ball, (deg * Math.PI) / 180, p, d.lvTime);
      if (r.kind === "water") {
        wet = { a: (deg * Math.PI) / 180, p };
        break;
      }
    }
    if (wet) break;
  }
  let pass = false;
  let detail = "suya düşen atış bulunamadı";
  if (wet) {
    const x0 = d.ball.x;
    B.g().act.kick(wet.a, wet.p);
    B.run(6);
    const e = B.g();
    pass = e.state === "aim" && e.lvl.shots === 2 && e.lvl.penalties === 1 && Math.abs(e.ball.x - x0) < 1e-6;
    detail = `durum ${e.state}, şut ${e.lvl.shots}, ceza ${e.lvl.penalties}, top x ${e.ball.x.toFixed(2)}`;
  }
  check("golf mekanik: suya düşen top 1 ceza şutuyla eski yerine döner", pass, detail);
}
{
  // çok hafif çekme vuruş sayılmaz; tekrar_vur son vuruşu geri alır
  const B = boot(5);
  B.cmd({ type: "config", levelMode: true, level: 4, boosters: [] });
  B.A.game.start();
  B.run(0.3);
  B.g().act.skip();
  B.run(0.1);
  const tiny = B.g().act.kick(0.5, 0.03);
  B.g().act.kick(0.6, 0.55);
  B.run(8);
  const mid = B.g();
  const moved = mid.ball.x > 3 && mid.lvl.shots === 1 && mid.state === "aim";
  const undoMsgs = B.log.filter((m) => m.type === "undoState");
  B.cmd({ type: "booster", key: "tekrar_vur" });
  B.run(0.2);
  const back = B.g();
  check(
    "golf mekanik: hafif çekme sayılmaz, tekrar_vur son vuruşu geri alır",
    tiny === false && moved && back.lvl.shots === 0 && Math.abs(back.ball.x) < 1e-6 && back.state === "aim" && undoMsgs.some((m) => m.can === true),
    `ilk vuruş ${mid.ball.x.toFixed(1)} m · geri alınca şut ${back.lvl.shots}, x ${back.ball.x.toFixed(2)}`,
  );
}
{
  // şutlar biter → fail; continue +2; giveUp → over won 0
  const B = boot(9);
  B.cmd({ type: "config", levelMode: true, level: 1, boosters: [] });
  B.A.game.start();
  B.run(0.3);
  B.g().act.skip();
  B.run(0.1);
  const max = B.g().lvl.maxShots;
  for (let i = 0; i < max; i++) {
    // geriye, duvara doğru küçük atış: kaleye gitmez
    B.g().act.kick(Math.PI * 0.95, 0.12);
    B.run(5);
  }
  const fail = B.log.find((m) => m.type === "fail");
  const st1 = B.g().state;
  B.cmd({ type: "continue" });
  B.run(0.1);
  const after = B.g();
  const contOk = after.state === "aim" && after.lvl.maxShots === max + 2;
  for (let i = 0; i < 2; i++) {
    B.g().act.kick(Math.PI * 0.95, 0.12);
    B.run(5);
  }
  const over = B.log.find((m) => m.type === "over");
  check(
    "golf akış: şut bitince fail, continue +2 şut, ikinci kez bitince kayıp",
    Boolean(fail && fail.canContinue) && st1 === "fail" && contOk && over && over.stats.won === 0 && over.stats.stars === 0,
    `fail ${Boolean(fail)} · devam ${contOk} · over ${over ? JSON.stringify(over.stats) : "yok"}`,
  );
}
{
  // gol: bölüm 1'i botun bulduğu atışlarla bitir; yıldız par'a göre
  const B = boot(11);
  B.cmd({ type: "config", levelMode: true, level: 1, boosters: [] });
  B.A.game.start();
  B.run(0.3);
  B.g().act.skip();
  B.run(0.1);
  for (let k = 0; k < 6 && !B.log.find((m) => m.type === "over"); k++) {
    const d = B.g();
    if (d.state !== "aim") {
      B.run(1);
      continue;
    }
    const W = d.buildWorld(d.LV);
    let best = null;
    for (const a of ANGLES)
      for (const p of POWERS) {
        const r = d.simulate(W, { x: d.ball.x, y: d.ball.y }, a, p, d.lvTime);
        const c = cost(d.LV, r);
        if (!best || c < best.c) best = { a, p, c };
      }
    d.act.kick(best.a, best.p);
    B.run(8);
  }
  const over = B.log.find((m) => m.type === "over");
  const info = B.log.find((m) => m.type === "levelInfo");
  check(
    "golf akış: gol → over (kazanç, yıldız par'a göre), levelInfo gönderilir",
    Boolean(over && over.stats.won === 1 && over.stats.stars === TS.starsFor(over.stats.shots, over.stats.par) && info && info.goal === TS.goalText(TS.golfLevel(1))),
    over ? `şut ${over.stats.shots}/par ${over.stats.par} → ${over.stats.stars}★, skor ${over.score}` : "bitmedi",
  );
}
{
  // bütün mekânlar hatasız çizilir (her mekândan bir bölüm, gece dahil)
  let err = null;
  try {
    for (const n of [1, 21, 41, 61, 81, 101, 121, 141, 30, 38]) {
      const B = boot(n);
      B.cmd({ type: "config", levelMode: true, level: n, boosters: ["durbun"] });
      B.A.game.start();
      B.run(3);
      B.g().act.kick(0.8, 0.6);
      B.run(3);
    }
  } catch (e) {
    err = e;
  }
  check("golf çizim: altı mekân + gece hatasız döner", !err, err ? String(err.stack || err).slice(0, 300) : "10 bölüm");
}

/* ── rapor ───────────────────────────────────────────────────────────────── */

for (const line of ok) console.log(`✓ ${line}`);
for (const line of fails) console.log(`✗ ${line}`);
console.log(`\nFutbol Golfü: ${ok.length} geçti, ${fails.length} kaldı.`);
process.exit(fails.length ? 1 : 0);
