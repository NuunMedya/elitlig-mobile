/**
 * FUTBOL GOLFÜ DENETİMİ — games/golf.js başsız (Node `vm`, sahte Canvas,
 * three.js YOK: oyun mantığı ve fizik çalışır, sahne çizilmez) çalıştırılır;
 * kurallar ve bölümler SAYIYLA doğrulanır:
 *
 *   1. Bölüm tablosu: JS üreteci (levelSpec) TS ikiziyle
 *      (lib/puzzle/levels/golf.ts) 1..LEVEL_COUNT+20 bölümün hepsinde birebir
 *      aynı; yenilikler vaktinden önce gelmez, tanıtıldığı bölümde görünür;
 *      par 2–6, kupa ve nefes düzeni doğru; engeller tee'yi ve deliği kapatmaz.
 *   2. Oynanabilirlik: kusursuz nişanlı bot (yön × temas × güç taraması,
 *      küçük hatalara dayanıklı seçim) her deliği şut hakkı içinde bitirir,
 *      çoğunu par'da; ölçülü nişan hatası olan "iyi oyuncu" botu bölümlerin
 *      büyük kısmını kazanır.
 *   3. Mekanik: suya düşen top ceza şutuyla eski yerine döner; çok hafif
 *      atış sayılmaz; tekrar_vur son vuruşu geri alır; duvar dibindeki top
 *      serbest bırakılır; dürbün yolu topun duracağı yere kadar uzatır; şutlar
 *      bitince fail → continue (+2 şut) / giveUp sözleşmeye uyar; delik yıldızı
 *      par'a göre verilir; fizik belirlenimci (aynı atış = aynı sonuç).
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
    Float32Array,
    Uint8Array,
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
  const same = JSON.stringify(D.UNLOCKS) === JSON.stringify(TS.UNLOCKS) && JSON.stringify(D.ZONES) === JSON.stringify(TS.ZONES) && D.LEVEL_COUNT === TS.LEVEL_COUNT && D.GREEN_R === TS.GREEN_R;
  let starsSame = true;
  for (let p = 2; p <= 6; p++) for (let s = 1; s <= 10; s++) if (D.starsFor(s, p) !== TS.starsFor(s, p)) starsSame = false;
  check("golf tablo: JS üreteci TS ikiziyle aynı", diff === 0 && same && starsSame, diff ? `${diff} bölüm farklı (ilk ${first})` : `${TS.LEVEL_COUNT}+20 bölüm, ${TS.UNLOCKS.length} yenilik, yıldız kuralı aynı`);
}
{
  const bad = [];
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  for (let n = 1; n <= TS.LEVEL_COUNT; n++) {
    const s = TS.golfLevel(n);
    const why = [];
    if (s.par < 2 || s.par > 6) why.push(`par ${s.par}`);
    if (s.maxShots !== s.par + (n > 40 && !s.breather && !s.features.includes("ada") ? 1 : 2)) why.push("maxShots");
    if (s.boss !== (n % 10 === 0)) why.push("kupa");
    if (s.breather && s.par !== 2) why.push("nefes par");
    for (const f of s.features) {
      const u = TS.UNLOCKS.find((x) => x.key === f);
      if (!u || u.level > n) why.push(`erken ${f}`);
    }
    const intro = TS.unlockOf(n);
    if (intro && !s.features.includes(intro.key)) why.push(`tanıtılan ${intro.key} yok`);
    const last = s.path[s.path.length - 1];
    if (last[0] !== s.hole.x || last[1] !== s.hole.z) why.push("delik yolun sonunda değil");
    for (let i = 1; i < s.path.length; i++) if (Math.hypot(s.path[i][0] - s.path[i - 1][0], s.path[i][1] - s.path[i - 1][1]) < 10) why.push("kısa yol parçası");
    const tee = { x: 0, z: 0 };
    const goal = { x: s.hole.x, z: s.hole.z };
    for (const w of s.walls) if (dist(w, tee) < 8 || dist(w, goal) < 9) why.push("duvar tee/delik dibinde");
    for (const m of s.movers) if (dist(m, tee) < 8 || dist(m, goal) < 9) why.push("bariyer tee/delik dibinde");
    for (const p of s.ponds) if (!p.isl && (dist(p, tee) < Math.max(p.rx, p.rz) + 2 || dist(p, goal) < 8)) why.push("gölet tee/delik üstünde");
    for (const t of s.trees) if (dist(t, tee) < 3 || dist(t, goal) < 3) why.push("ağaç tee/delik dibinde");
    for (const r of s.ramps) if (dist(r, tee) < 8 || dist(r, goal) < 9) why.push("rampa tee/delik dibinde");
    for (const p of s.pads) if (dist(p, tee) < 5 || dist(p, goal) < 9) why.push("yay tee/delik dibinde");
    for (const df of s.defs) if (dist(df, tee) < 8 || dist(df, goal) < 9) why.push("baraj tee/delik dibinde");
    for (const b of s.boosts) if (dist(b, tee) < 5 || dist(b, goal) < 8) why.push("hız şeridi tee/delik dibinde");
    for (const a of s.arms) if (dist(a, tee) < a.len + 4 || dist(a, goal) < a.len + 7) why.push("dönen kol tee/delik dibinde");
    if (s.tilt && (s.tilt < 0.02 || s.tilt > 0.08)) why.push("eğim");
    if (JSON.stringify(s).includes("null")) why.push("NaN");
    if (why.length) bad.push(`${n}: ${[...new Set(why)].join(", ")}`);
  }
  check("golf tablo: bölümler geçerli, yenilik vaktinde, engeller tee ve delikten uzak", bad.length === 0, bad.length ? bad.slice(0, 5).join(" · ") : `${TS.LEVEL_COUNT} bölüm`);
}

/* ── 2) oynanabilirlik (bot) ─────────────────────────────────────────────── */

/** Konum puanı (küçük iyi, metre): delik −20, ceza = yerinde kalmak + 25. */
function cost(W, pos, r) {
  if (r.kind === "hole") return -20;
  if (r.kind === "water" || r.kind === "out") return D.remaining(W, pos.x, pos.z) + 25;
  return D.remaining(W, r.x, r.z);
}

/**
 * Bot vuruşu: hedefler (delik, yolun 25/45/65 m ilerisi) × temas (yerden,
 * düz, aşırtma) × güç taraması; deliğe 30 m'den yakınken ayrıca yerden ince
 * güçlü "putt" taraması; en iyinin çevresinde ince tarama; son olarak ilk 10
 * aday küçük nişan hatalarıyla da denenir ve ortalaması en iyi olan seçilir
 * (insanın seçeceği "güvenli" vuruş).
 */
function bestShot(W, pos, t) {
  const h = W.hole;
  const a = D.along(W, pos.x, pos.z);
  const dh = Math.hypot(h.x - pos.x, h.z - pos.z);
  const targets = [[h.x, h.z]];
  for (const ahead of [25, 45, 65]) {
    if (a.s + ahead < W.total - 4) {
      const P = D.pointAtS(W, a.s + ahead);
      targets.push([P.x, P.z]);
    }
  }
  const all = [];
  const run = (sh) => {
    const r = D.simulate(W, pos, sh, t);
    all.push({ sh, c: cost(W, pos, r), r });
  };
  for (const [tx, tz] of targets) {
    const yaw = Math.atan2(tx - pos.x, -(tz - pos.z));
    for (const loft of [0, 0.5, 1]) for (let p = 0.03; p <= 1.001; p += 0.07) run({ yaw, power: Math.min(1, p), loft, curl: 0 });
  }
  if (dh < 30) {
    const yaw0 = Math.atan2(h.x - pos.x, -(h.z - pos.z));
    for (let dy = -0.08; dy <= 0.0801; dy += 0.02) for (let p = 0.004; p <= 0.42; p += 0.008) run({ yaw: yaw0 + dy, power: p, loft: 0, curl: 0 });
  }
  all.sort((x, y) => x.c - y.c);
  const b0 = all[0].sh;
  for (const dy of [-0.03, -0.015, -0.006, 0, 0.006, 0.015, 0.03])
    for (const dp of [-0.03, -0.015, -0.006, -0.002, 0, 0.002, 0.006, 0.015, 0.03])
      for (const dl of b0.loft === 0 ? [0] : [-0.15, 0, 0.15]) run({ yaw: b0.yaw + dy, power: Math.max(0.004, Math.min(1, b0.power + dp)), loft: Math.max(0, Math.min(1, b0.loft + dl)), curl: 0 });
  all.sort((x, y) => x.c - y.c);
  let best = null;
  for (const o of all.slice(0, 12)) {
    let s = o.c;
    for (const [dy, dp] of [
      [0.02, 0],
      [-0.02, 0],
      [0, 0.03],
      [0, -0.03],
    ]) {
      const r = D.simulate(W, pos, { ...o.sh, yaw: o.sh.yaw + dy, power: Math.max(0.004, Math.min(1, o.sh.power * (1 + dp))) }, t);
      s += cost(W, pos, r);
    }
    s /= 5;
    if (!best || s < best.avg) best = { ...o, avg: s };
  }
  return best;
}

/** Deliği oyna; noise: nişan hatası (yön derece, güç oranı). Dönüş: şut sayısı. */
function solve(spec, noise, rand) {
  const W = D.buildWorld(spec);
  let pos = { x: 0, z: 0 };
  let t = 0;
  let shots = 0;
  const gauss = () => {
    const u = Math.max(1e-9, rand()), v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  while (shots < spec.maxShots + 4) {
    let sh = bestShot(W, pos, t).sh;
    if (noise) sh = { ...sh, yaw: sh.yaw + (gauss() * noise.yaw * Math.PI) / 180, power: Math.min(1, Math.max(0.01, sh.power * (1 + gauss() * noise.power))) };
    const r = D.simulate(W, pos, sh, t);
    shots++;
    if (r.kind === "hole") return shots;
    if (r.kind === "water" || r.kind === "out") {
      shots++;
      t = r.t + 1;
      continue;
    }
    pos = { x: r.x, z: r.z };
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
  const ace = res.filter((r) => r.shots === 1).length;
  if (VERBOSE) console.log(res.map((r) => `${r.n}:${r.shots}/${r.par}`).join(" "));
  check(
    "golf bot: her delik şut hakkı içinde biter",
    unsolved.length === 0,
    unsolved.length ? `${unsolved.length} delik bitmedi: ${unsolved.slice(0, 8).map((r) => `${r.n} (${r.shots}/${r.par})`).join(", ")}` : `150 delik · ${((Date.now() - t0) / 1000).toFixed(1)} sn`,
  );
  check("golf bot: kusursuz nişan deliklerin çoğunu par'da bitirir", atPar / res.length >= 0.85, `par ve altı ${atPar}/${res.length} · tek vuruşta delik ${ace}`);

  // İnsan payı: ±2° yön, ±%4 güç hatası; her bölüm. Zorluk eğrisi: erken
  // bölümler rahat kazanılır, kazanma oranı bölümle belirgin düşer.
  let rs = 7;
  const rand = () => {
    rs = (rs * 16807) % 2147483647;
    return rs / 2147483647;
  };
  const bands = [[1, 20], [21, 50], [51, 100], [101, TS.LEVEL_COUNT]];
  const rate = bands.map(() => [0, 0]);
  const lost = [];
  for (let n = 1; n <= TS.LEVEL_COUNT; n += 2) {
    const s = TS.golfLevel(n);
    const b = bands.findIndex(([a, z]) => n >= a && n <= z);
    const shots = solve(s, { yaw: 2, power: 0.04 }, rand);
    rate[b][1]++;
    if (shots <= s.maxShots) rate[b][0]++;
    else lost.push(n);
  }
  const pct = rate.map(([w, t]) => Math.round((100 * w) / t));
  if (VERBOSE) console.log("kaybettiği:", lost.join(", "));
  check(
    "golf adalet: iyi oyuncu erken bölümleri rahat kazanır, oran bölümle düşer (erken ≥%85, sonda %35–75)",
    pct[0] >= 85 && pct[1] >= 70 && pct[3] >= 35 && pct[3] <= 75 && pct[3] < pct[0] - 10,
    bands.map(([a, z], i) => `${a}–${z}: %${pct[i]}`).join(" · "),
  );
}

/* ── 3) mekanik ──────────────────────────────────────────────────────────── */

const SHOT = { yaw: 0.05, power: 0.8, loft: 0.5, curl: 0.4 };
{
  const s = TS.golfLevel(1);
  const a = D.simulate(D.buildWorld(s), { x: 0, z: 0 }, SHOT, 0);
  const b = D.simulate(D.buildWorld(s), { x: 0, z: 0 }, SHOT, 0);
  const c = D.simulate(D.buildWorld(s), { x: 0, z: 0 }, { ...SHOT, curl: -0.4 }, 0);
  check(
    "golf fizik: aynı atış aynı sonuç, falso topu döndürür",
    a.kind === b.kind && a.x === b.x && a.z === b.z && c.x < a.x - 1,
    `${a.kind} @ (${a.x.toFixed(2)}, ${a.z.toFixed(2)}) · ters falso x ${c.x.toFixed(2)}`,
  );
}
function startAt(B, level, boosters = []) {
  B.cmd({ type: "config", levelMode: true, level, boosters });
  B.A.game.start();
  B.run(0.3);
  B.g().act.skip();
  B.run(0.1);
  return B.g();
}
/** Vuruşun bitmesini (nişan, fail ya da over) bekle. */
function flyUntilAim(B, max = 40) {
  B.run(0.6);
  for (let i = 0; i < max && B.g().state !== "aim" && B.g().state !== "fail" && B.g().state !== "over"; i++) B.run(1);
}
{
  // bölüm 6 (gölet tanıtımı) — suya düşen top ceza ile döner
  const B = boot(3);
  const d = startAt(B, 6);
  const W = d.World;
  const p = W.LV.ponds[0];
  let wet = null;
  const yaw = Math.atan2(p.x, -p.z);
  for (const loft of [0.5, 0.8, 0.2]) {
    for (let pw = 0.1; pw <= 1 && !wet; pw += 0.02) if (d.simulate(W, d.ball, { yaw, power: pw, loft, curl: 0 }, d.lvTime + d.KICK_DELAY).kind === "water") wet = { yaw, pw, loft };
    if (wet) break;
  }
  let pass = false;
  let detail = "suya düşen atış bulunamadı";
  if (wet) {
    d.act.kick(wet.yaw, wet.pw, wet.loft, 0);
    flyUntilAim(B);
    const e = B.g();
    pass = e.state === "aim" && e.lvl.shots === 2 && e.lvl.penalties === 1 && Math.hypot(e.ball.x, e.ball.z) < 1e-6;
    detail = `durum ${e.state}, şut ${e.lvl.shots}, ceza ${e.lvl.penalties}, top (${e.ball.x.toFixed(2)}, ${e.ball.z.toFixed(2)})`;
  }
  check("golf mekanik: suya düşen top 1 ceza şutuyla eski yerine döner", pass, detail);
}
{
  // çok hafif çekme vuruş sayılmaz; tekrar_vur son vuruşu geri alır
  const B = boot(5);
  const d = startAt(B, 3);
  const tiny = d.act.kick(0, 0.01, 0.4, 0);
  B.g().act.kick(0, 0.45, 0.4, 0);
  flyUntilAim(B);
  const mid = B.g();
  const moved = Math.hypot(mid.ball.x, mid.ball.z) > 8 && mid.lvl.shots === 1 && mid.state === "aim";
  const undoMsgs = B.log.filter((m) => m.type === "undoState");
  B.cmd({ type: "booster", key: "tekrar_vur" });
  B.run(0.2);
  const back = B.g();
  check(
    "golf mekanik: hafif çekme sayılmaz, tekrar_vur son vuruşu geri alır",
    tiny === false && moved && back.lvl.shots === 0 && Math.hypot(back.ball.x, back.ball.z) < 1e-6 && back.state === "aim" && undoMsgs.some((m) => m.can === true),
    `ilk vuruş ${Math.hypot(mid.ball.x, mid.ball.z).toFixed(1)} m · geri alınca şut ${back.lvl.shots}`,
  );
}
{
  // duvar dibinde duran top serbest bırakılır (vuruş olanaklı yere)
  const s = TS.golfLevel(4);
  const W = D.buildWorld(s);
  const w = s.walls[0];
  const fx = Math.sin(w.yaw), fz = -Math.cos(w.yaw);
  const x = w.x - fx * 0.4, z = w.z - fz * 0.4;
  const rel = D.reliefSpot(W, x, z);
  const free = rel && D.reliefSpot(W, rel.x, rel.z) === null;
  const before = rel && (rel.x - w.x) * fx + (rel.z - w.z) * fz < 0;
  check("golf mekanik: duvar dibindeki top serbest bırakılır, geldiği tarafa", Boolean(rel && free && before), rel ? `(${rel.x.toFixed(1)}, ${rel.z.toFixed(1)}) · duvardan ${Math.hypot(rel.x - x, rel.z - z).toFixed(1)} m` : "yok");
}
{
  // dürbün: nişan yolu topun duracağı yere kadar; yoksa uçuşun bir kısmı
  const A1 = boot(13);
  startAt(A1, 3, []);
  A1.g().act.pull(0.6, 0);
  const p1 = A1.g().preview;
  const B1 = boot(13);
  startAt(B1, 3, ["durbun"]);
  B1.g().act.pull(0.6, 0);
  const p2 = B1.g().preview;
  check(
    "golf dürbün: jokersiz nişan yolu yalnız ilk 5 m, dürbünle topun duracağı yere uzar",
    Boolean(p1 && p2 && !p1.full && !p1.end && !p1.land && p2.full && p2.end && p2.pts.length > p1.pts.length * 4 && p1.pts.every((q) => Math.hypot(q[0] - A1.g().ball.x, q[2] - A1.g().ball.z) <= 5.6)),
    p1 && p2 ? `dürbünsüz ${p1.pts.length} nokta · dürbünle ${p2.pts.length} nokta` : "önizleme yok",
  );
}
{
  // şutlar biter → fail; continue +2; ikinci kez bitince kayıp
  const B = boot(9);
  startAt(B, 1);
  const max = B.g().lvl.maxShots;
  const weak = () => {
    B.g().act.kick(Math.PI, 0.05, 0.3, 0); // geriye, kısacık
    flyUntilAim(B);
  };
  for (let i = 0; i < max; i++) weak();
  const fail = B.log.find((m) => m.type === "fail");
  const st1 = B.g().state;
  B.cmd({ type: "continue" });
  B.run(0.1);
  const after = B.g();
  const contOk = after.state === "aim" && after.lvl.maxShots === max + 2;
  for (let i = 0; i < 2; i++) weak();
  const over = B.log.find((m) => m.type === "over");
  check(
    "golf akış: şut bitince fail, continue +2 şut, ikinci kez bitince kayıp",
    Boolean(fail && fail.canContinue) && st1 === "fail" && contOk && over && over.stats.won === 0 && over.stats.stars === 0,
    `fail ${Boolean(fail)} · devam ${contOk} · over ${over ? JSON.stringify(over.stats) : "yok"}`,
  );
}
{
  // delik: bölüm 1'i botun bulduğu vuruşlarla oyunda bitir; yıldız par'a göre
  const B = boot(11);
  startAt(B, 1);
  for (let k = 0; k < 6 && !B.log.find((m) => m.type === "over"); k++) {
    const d = B.g();
    if (d.state !== "aim") {
      B.run(1);
      continue;
    }
    const best = bestShot(d.World, { x: d.ball.x, z: d.ball.z }, d.lvTime + d.KICK_DELAY).sh;
    d.act.kick(best.yaw, best.power, best.loft, best.curl);
    flyUntilAim(B);
    B.run(4);
  }
  const over = B.log.find((m) => m.type === "over");
  const info = B.log.find((m) => m.type === "levelInfo");
  check(
    "golf akış: delik → over (kazanç, yıldız par'a göre), levelInfo gönderilir",
    Boolean(over && over.stats.won === 1 && over.stats.stars === TS.starsFor(over.stats.shots, over.stats.par) && info && info.goal === TS.goalText(TS.golfLevel(1))),
    over ? `şut ${over.stats.shots}/par ${over.stats.par} → ${over.stats.stars}★, skor ${over.score}` : "bitmedi",
  );
}
{
  // dokunmatik: üstte kaydırma nişanı döndürür, altta geri çekip bırakmak vurur
  const B = boot(17);
  const d0 = startAt(B, 2);
  const y0 = d0.aimYaw;
  B.A.game.down({ x: 150, y: 200 });
  B.A.game.move({ x: 230, y: 200 });
  B.A.game.up({ x: 230, y: 200 });
  const turned = B.g().aimYaw - y0;
  B.A.game.down({ x: 200, y: 520 });
  B.A.game.move({ x: 200, y: 600 });
  B.A.game.move({ x: 200, y: 680 });
  const pv = B.g().preview;
  B.A.game.up({ x: 200, y: 680 });
  const st = B.g().state;
  check("golf dokunma: kaydırma nişanı döndürür, geri çekip bırakmak vurur", turned > 0.2 && Boolean(pv) && st === "kick", `nişan +${turned.toFixed(2)} rad · durum ${st}`);
}
{
  // bütün mekânlar başsız hatasız döner (her mekândan bir bölüm, gece dahil)
  let err = null;
  try {
    for (const n of [1, 21, 41, 61, 81, 101, 121, 141, 30, 38]) {
      const B = boot(n);
      startAt(B, n, ["durbun"]);
      B.g().act.pull(0.5, 0.02);
      B.run(0.5);
      B.g().act.kick(B.g().aimYaw, 0.6, 0.5, 0.3);
      B.run(4);
    }
  } catch (e) {
    err = e;
  }
  check("golf akış: altı mekân + gece başsız hatasız döner", !err, err ? String(err.stack || err).slice(0, 300) : "10 bölüm");
}

/* ── rapor ───────────────────────────────────────────────────────────────── */

for (const line of ok) console.log(`✓ ${line}`);
for (const line of fails) console.log(`✗ ${line}`);
console.log(`\nFutbol Golfü: ${ok.length} geçti, ${fails.length} kaldı.`);
process.exit(fails.length ? 1 : 0);
