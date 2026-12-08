/*
 * FUTBOL GOLFÜ 3B — Lig Yolu bölüm oyunu (WebView, three.js + saydam HUD).
 *
 * Her bölüm bir DELİK: topu atış başından (tee) parkurun sonundaki mini
 * kaleye en az vuruşla sokarsın. Topun ARKASINDAN bakan kamerayla oynanır:
 *
 *   Nişan    ekranın üst yarısında parmağını sağa-sola kaydır: kamera ve
 *            nişan topun çevresinde döner. Haritaya dokun: kuşbakışı.
 *   Vuruş    topun bulunduğu alt yarıdan parmağını GERİ (aşağı) çek: çekiş
 *            uzunluğu güç, çekişin yana açısı ince nişandır. Bırakınca
 *            oyuncu koşup vurur.
 *   Temas    sol alttaki top simgesinde vuruş noktasını seç: altına vur →
 *            havalı aşırtma; ortası → düz şut; üstüne vur → yerden sert top;
 *            yanına vur → falso (top havada döner).
 *
 *   Par      deliğin hedef vuruş sayısı. Par ve altı 3★, par+1 2★, par+2 1★.
 *            par+2 vuruşta gol olmazsa bölüm kaybedilir (reklamla +2 şut).
 *   Ceza     göle ya da beyaz kazıkların dışına (aut) giden top 1 ceza
 *            şutuyla eski yerine döner.
 *   Engeller tepe, duvar, gölet, kum, ağaç, viraj, rüzgâr, hareketli bariyer,
 *            ada kalesi (UNLOCKS: tanıtıldığı bölümde ipucu kartı).
 *   Mekânlar Park, Mahalle, Sahil, Liman, Kır, Stadyum (20 bölümde bir);
 *            120'den sonra ve Stadyum'da gece.
 *
 * BÖLÜM MODU (docs/oyun-yenileme-2026-11.md §2):
 *   RN → oyun  {type:"config", levelMode, level, boosters, …} · {type:"start"}
 *              {type:"booster", key:"tekrar_vur"} · {type:"continue"} · {type:"giveUp"}
 *   oyun → RN  ready · levelInfo · undoState {can} · fail {canContinue} · over {score, stats}
 *
 * Güçlendiriciler: durbun (bölüm öncesi: nişan yolu topun duracağı yere
 * kadar görünür; yoksa yalnız uçuşun ilk bölümü), tekrar_vur (oyun içi: son
 * vuruşu geri al).
 *
 * FİZİK (gerçek ölçüler, metre/saniye): top yarıçapı 0,11 m; yerçekimi,
 * hızın karesiyle hava direnci (rüzgâra göre bağıl hız), Magnus etkisi
 * (falso), zemine göre sekme / sürtünme / yuvarlanma direnci (çim, uzun çim,
 * yeşil, kum), eğimde yuvarlanma. Sabit adım 1/240 sn; BELİRLENİMCİDİR: aynı
 * bölüm + aynı vuruş = aynı sonuç (denetim botu scripts/check-golf.mjs aynı
 * simülasyonu kullanır).
 *
 * KOORDİNAT: x sağ, y yukarı, tee (0,0,0); yön açısı h için ileri
 * (sin h, −cos h), sağ (cos h, sin h). h = 0 → −z.
 *
 * Bölüm üreteci lib/puzzle/levels/golf.ts ile BİREBİR aynıdır (denetlenir).
 * three.js yoksa (başsız denetim) oyun mantığı çalışır, yalnız sahne çizilmez.
 */
(function () {
  "use strict";
  var A = window.Arena;

  /* ═══════════════════════════ BÖLÜM ÜRETECİ ═══════════════════════════ */

  var LEVEL_COUNT = 150;
  var UNLOCKS = [
    { level: 3, key: "tepe", piece: true, name: "TEPE", text: "Tepe: top yokuşta yavaşlar, inişte hızlanır, eğimde yana kayar." },
    { level: 6, key: "duvar", piece: true, name: "DUVAR", text: "Duvar: topun altına vur, aşırtarak üstünden geçir." },
    { level: 9, key: "su", piece: true, name: "GÖLET", text: "Gölet: suya düşen top 1 ceza şutuyla eski yerine döner." },
    { level: 12, key: "kum", piece: true, name: "KUM", text: "Kum havuzu: top sekmez, düştüğü yerde kalır." },
    { level: 15, key: "agac", piece: true, name: "AĞAÇLAR", text: "Ağaçlar: gövde topu geri sektirir, yapraklar yavaşlatır." },
    { level: 19, key: "viraj", piece: false, name: "VİRAJ", text: "Viraj: parkur kıvrılır. Topun yanına vur, falsoyla döndür." },
    { level: 24, key: "ruzgar", piece: false, name: "RÜZGÂR", text: "Rüzgâr: havadaki topu sürükler. Oka bak, nişanı kaydır." },
    { level: 30, key: "kayan", piece: true, name: "BARİYER", text: "Hareketli bariyer: sağa sola kayar, zamanlamanı ayarla." },
    { level: 38, key: "ada", piece: false, name: "ADA KALESİ", text: "Ada kalesi: kale suyla çevrili. Kısa ve havadan vur." },
  ];
  var ZONES = [
    { key: "park", name: "Park" },
    { key: "mahalle", name: "Mahalle" },
    { key: "sahil", name: "Sahil" },
    { key: "liman", name: "Liman" },
    { key: "kir", name: "Kır" },
    { key: "stadyum", name: "Stadyum" },
  ];
  var PIECES = ["tepe", "duvar", "su", "kum", "agac", "kayan"];
  var ZONE_W = {
    park: [3, 1, 3, 2, 4, 1],
    mahalle: [2, 4, 1, 1, 2, 2],
    sahil: [3, 1, 3, 5, 1, 1],
    liman: [1, 3, 4, 1, 1, 4],
    kir: [5, 2, 2, 1, 3, 1],
    stadyum: [2, 3, 1, 2, 1, 4],
  };
  var GREEN_R = 7;
  var ROUGH = 6;

  function r2(v) {
    return Math.round(v * 100) / 100;
  }
  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }
  function unlockOf(n) {
    for (var i = 0; i < UNLOCKS.length; i++) if (UNLOCKS[i].level === n) return UNLOCKS[i];
    return null;
  }
  function unlockLevel(key) {
    for (var i = 0; i < UNLOCKS.length; i++) if (UNLOCKS[i].key === key) return UNLOCKS[i].level;
    return 1e9;
  }
  /** Yol üzerinde s metredeki nokta ve yön açısı. */
  function pointAt(path, s) {
    var acc = 0;
    for (var i = 1; i < path.length; i++) {
      var ax = path[i - 1][0], az = path[i - 1][1], bx = path[i][0], bz = path[i][1];
      var L = Math.hypot(bx - ax, bz - az);
      if (s <= acc + L || i === path.length - 1) {
        var u = L > 0 ? clamp((s - acc) / L, 0, 1) : 0;
        return { x: ax + (bx - ax) * u, z: az + (bz - az) * u, h: Math.atan2(bx - ax, -(bz - az)) };
      }
      acc += L;
    }
    return { x: 0, z: 0, h: 0 };
  }

  function levelSpec(level) {
    var n = Math.max(1, Math.floor(level) || 1);
    var rnd = A.seeded(n * 7919 + 4241);
    var zi = Math.floor((n - 1) / 20) % ZONES.length;
    var zone = ZONES[zi];
    var night = zone.key === "stadyum" || n > 120;
    var d = Math.min(1, (n - 1) / 120);
    var boss = n % 10 === 0;
    var breather = !boss && n % 5 === 0;

    var par;
    if (n <= 2) par = 2;
    else {
      par = 2 + (n >= 8 ? 1 : 0) + (n >= 50 ? 1 : 0);
      var u0 = rnd();
      if (u0 < 0.22) par -= 1;
      else if (u0 > 0.78) par += 1;
      par = clamp(par, 2, 5);
    }
    if (breather) par = 2;
    if (boss) par = Math.min(6, par + 1);

    var pool = [];
    var weights = [];
    var zw = ZONE_W[zone.key];
    for (var i = 0; i < PIECES.length; i++) {
      if (unlockLevel(PIECES[i]) <= n) {
        pool.push(PIECES[i]);
        weights.push(zw[i]);
      }
    }
    var intro = unlockOf(n);
    var forced = intro && intro.piece ? intro.key : null;
    var features = [];
    function feat(key) {
      if (features.indexOf(key) < 0) features.push(key);
    }

    var legs = par - 1;
    var len = r2(legs * (44 + rnd() * 12 + d * 10) + (boss ? 8 : 0));
    var hw = r2(clamp(9.5 - d * 3 + (rnd() - 0.5) * 2, 5.5, 10.5));

    // parkurun orta çizgisi: kısa düz parçalar, hafif kıvrım; virajda sert dönüş
    var nseg = Math.max(2, Math.round(len / 26));
    var segL = len / nseg;
    var bendSeg = -1;
    var bendAng = 0;
    var bendAt = unlockLevel("viraj");
    if (n >= bendAt && (n === bendAt || rnd() < 0.35 + d * 0.35)) {
      bendSeg = 1 + Math.floor(rnd() * (nseg - 1));
      bendAng = (rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.4);
      feat("viraj");
    }
    var hdg = 0;
    var px = 0;
    var pz = 0;
    var path = [[0, 0]];
    for (i = 0; i < nseg; i++) {
      if (i === bendSeg) hdg += bendAng;
      else if (i > 0) hdg += (rnd() - 0.5) * 0.3;
      px += Math.sin(hdg) * segL;
      pz -= Math.cos(hdg) * segL;
      path.push([r2(px), r2(pz)]);
    }

    var hills = [];
    var walls = [];
    var ponds = [];
    var sands = [];
    var trees = [];
    var movers = [];

    function pick() {
      var total = 0;
      for (var k = 0; k < weights.length; k++) total += weights[k];
      var u = rnd() * total;
      for (var j = 0; j < pool.length; j++) {
        u -= weights[j];
        if (u < 0) return pool[j];
      }
      return pool[pool.length - 1];
    }

    function piece(key, s) {
      feat(key);
      var P = pointAt(path, s);
      var rx = Math.cos(P.h), rz = Math.sin(P.h), fx = Math.sin(P.h), fz = -Math.cos(P.h);
      var off;
      if (key === "tepe") {
        off = (rnd() - 0.5) * hw * 1.2;
        hills.push({ x: r2(P.x + rx * off), z: r2(P.z + rz * off), r: r2(7 + rnd() * 7), h: r2(1.2 + rnd() * (1.4 + d * 2)) });
      } else if (key === "duvar") {
        var L = r2(hw * 2 * (0.55 + rnd() * 0.4));
        off = (rnd() < 0.5 ? -1 : 1) * rnd() * (hw * 2 - L) * 0.5;
        walls.push({ x: r2(P.x + rx * off), z: r2(P.z + rz * off), yaw: r2(P.h), len: L, h: r2(0.9 + rnd() * (0.5 + d * 0.9)) });
      } else if (key === "su") {
        off = (rnd() - 0.5) * hw * 1.2;
        ponds.push({ x: r2(P.x + rx * off), z: r2(P.z + rz * off), rx: r2(4 + rnd() * (3 + d * 4)), rz: r2(3 + rnd() * (2 + d * 2)), yaw: r2(P.h), isl: 0 });
      } else if (key === "kum") {
        if (rnd() < 0.4) {
          P = pointAt(path, len - 5);
          rx = Math.cos(P.h);
          rz = Math.sin(P.h);
          off = (rnd() < 0.5 ? -1 : 1) * (GREEN_R + 0.5);
        } else off = (rnd() - 0.5) * hw * 1.4;
        sands.push({ x: r2(P.x + rx * off), z: r2(P.z + rz * off), rx: r2(2.5 + rnd() * 3), rz: r2(2 + rnd() * 2.5), yaw: r2(P.h) });
      } else if (key === "agac") {
        var cnt = 2 + Math.floor(rnd() * (2 + d * 3));
        for (var k = 0; k < cnt; k++) {
          off = (rnd() - 0.5) * hw * 2.2;
          var al = (rnd() - 0.5) * 10;
          trees.push({ x: r2(P.x + rx * off + fx * al), z: r2(P.z + rz * off + fz * al), r: r2(0.22 + rnd() * 0.12), h: r2(5 + rnd() * 3), c: r2(1.8 + rnd() * 1.2) });
        }
      } else {
        movers.push({ x: r2(P.x), z: r2(P.z), yaw: r2(P.h), w: 3.4, h: 1.5, amp: r2(hw * 0.7), period: r2(2.4 + rnd() * 1.6), phase: r2(rnd()) });
      }
    }

    var nObs = Math.max(1, Math.round(legs * (0.7 + d * 0.9)));
    if (n === 1 || !pool.length) nObs = 0;
    for (var k = 0; k < nObs; k++) {
      var key = k === 0 && forced ? forced : pick();
      var s = len * (0.2 + (0.62 * (k + 0.2 + rnd() * 0.6)) / nObs);
      if (key !== "tepe" && key !== "agac" && key !== "kum") s = Math.min(s, len - 13);
      piece(key, s);
    }
    if (forced && nObs === 0) piece(forced, len * 0.5);

    // virajın iç köşesine ağaçlar: kestirme riskli olsun
    if (bendSeg >= 0) {
      var C = path[bendSeg];
      var side = bendAng > 0 ? 1 : -1;
      var hb = pointAt(path, segL * bendSeg + 1).h;
      for (k = 0; k < 3; k++) {
        var o2 = side * (hw + 1.5 + rnd() * 3);
        var a2 = 4 + k * 6 + rnd() * 3;
        trees.push({
          x: r2(C[0] + Math.cos(hb) * o2 + Math.sin(hb) * a2),
          z: r2(C[1] + Math.sin(hb) * o2 - Math.cos(hb) * a2),
          r: 0.3,
          h: r2(6 + rnd() * 2),
          c: r2(2.2 + rnd()),
        });
      }
    }

    var E = path[path.length - 1];
    var goal = { x: E[0], z: E[1], yaw: r2(hdg), w: 3, h: 1.6, d: 1.3 };

    var adaAt = unlockLevel("ada");
    if (n >= adaAt && !breather && (n === adaAt || rnd() < 0.1 + d * 0.12)) {
      ponds.push({ x: goal.x, z: goal.z, rx: GREEN_R + 6, rz: GREEN_R + 6, yaw: 0, isl: GREEN_R - 1.5 });
      feat("ada");
    }

    var wind = 0;
    var windDir = 0;
    var windAt = unlockLevel("ruzgar");
    if (n === windAt) {
      wind = 2.5;
      windDir = r2(Math.PI / 2);
    } else if (n > windAt && rnd() < 0.3 + d * 0.3 + (zone.key === "sahil" ? 0.25 : 0)) {
      wind = r2(1.2 + rnd() * (1.2 + d * 2.6));
      windDir = r2(rnd() * Math.PI * 2);
    }
    if (wind) feat("ruzgar");

    return {
      level: n,
      zone: zone.key,
      zoneName: zone.name,
      night: night,
      par: par,
      maxShots: par + 2,
      boss: boss,
      breather: breather,
      wind: wind,
      windDir: windDir,
      features: features,
      len: len,
      hw: hw,
      path: path,
      hills: hills,
      walls: walls,
      ponds: ponds,
      sands: sands,
      trees: trees,
      movers: movers,
      goal: goal,
    };
  }
  function goalText(s) {
    return "Par " + s.par + " · en çok " + s.maxShots + " şut";
  }
  function starsFor(shots, par) {
    return shots <= par ? 3 : shots === par + 1 ? 2 : shots <= par + 2 ? 1 : 0;
  }

  /* ═══════════════════════════ FİZİK ═══════════════════════════ */

  var G = 9.81;
  var BR = 0.11; // top yarıçapı (5 numara top)
  var DT = 1 / 240;
  var KD = 0.0135; // hava direnci: ½ρ·Cd·A / m
  var KM = 0.14; // Magnus (falso) katsayısı
  var VMIN = 1.2;
  var VMAX = 30;
  var CELL = 0.5; // fizik ızgarası (m)
  var SPIN_DECAY = Math.exp(-0.45 * DT);
  // zemin: 0 aut, 1 uzun çim, 2 çim (fairway), 3 yeşil, 4 kum, 5 su
  var MATS = [
    { e: 0.28, f: 0.5, mu: 0.34 },
    { e: 0.28, f: 0.5, mu: 0.34 },
    { e: 0.4, f: 0.3, mu: 0.16 },
    { e: 0.36, f: 0.28, mu: 0.12 },
    { e: 0.04, f: 0.9, mu: 2.2 },
    { e: 0.1, f: 0.9, mu: 3 },
  ];
  var SURF_NAMES = ["aut", "uzun çim", "çim", "yeşil", "kum", "su"];

  function smooth(a, b, x) {
    var t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /** Elips içi ölçüsü: < 1 içeride (yaw: elipsin yönü, rx yana, rz ileri). */
  function ellQ(o, x, z) {
    var dx = x - o.x, dz = z - o.z;
    var c = Math.cos(o.yaw), s = Math.sin(o.yaw);
    var lx = dx * c + dz * s, lz = -dx * s + dz * c;
    return Math.sqrt((lx * lx) / (o.rx * o.rx) + (lz * lz) / (o.rz * o.rz));
  }

  /** Yol çizgisine uzaklık ve yol boyunca konum. */
  function along(Wd, x, z, segs) {
    segs = segs || Wd.segs;
    var best = 1e9, bs = 0;
    for (var i = 0; i < segs.length; i++) {
      var g = segs[i];
      var u = ((x - g.ax) * g.dx + (z - g.az) * g.dz) / (g.L * g.L);
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      var qx = g.ax + g.dx * u - x, qz = g.az + g.dz * u - z;
      var dd = qx * qx + qz * qz;
      if (dd < best) {
        best = dd;
        bs = g.s0 + g.L * u;
      }
    }
    return { lat: Math.sqrt(best), s: bs };
  }

  /** Ham yükseklik (ızgara ve çizim için): dalga + tepeler − göl/kum çukurları. */
  function heightRaw(Wd, x, z, dry) {
    var LV = Wd.LV, wv = Wd.wav;
    var h = wv[0] * Math.sin(x * 0.061 + wv[1]) * Math.sin(z * 0.047 + wv[2]) + wv[3] * Math.sin(x * 0.13 + z * 0.09 + wv[1] * 2);
    var dt = Math.hypot(x, z), dg = Math.hypot(x - LV.goal.x, z - LV.goal.z);
    h *= smooth(3, 10, dt) * smooth(GREEN_R - 2, GREEN_R + 4, dg);
    for (var i = 0; i < LV.hills.length; i++) {
      var hl = LV.hills[i];
      var ddx = x - hl.x, ddz = z - hl.z;
      h += hl.h * Math.exp(-(ddx * ddx + ddz * ddz) / (hl.r * hl.r));
    }
    for (i = 0; !dry && i < LV.ponds.length; i++) {
      var p = LV.ponds[i];
      var q = ellQ(p, x, z);
      if (q < 1.35) {
        var cv = smooth(1.3, 0.8, q);
        if (p.isl) cv *= smooth(p.isl - 0.5, p.isl + 1.8, Math.hypot(x - p.x, z - p.z));
        h -= 1.1 * cv;
      }
    }
    for (i = 0; i < LV.sands.length; i++) {
      var sd = LV.sands[i];
      var q2 = ellQ(sd, x, z);
      if (q2 < 1.2) h -= 0.32 * smooth(1.15, 0.65, q2);
    }
    return h;
  }

  function surfRaw(Wd, x, z, h) {
    var LV = Wd.LV;
    for (var i = 0; i < Wd.ponds.length; i++) {
      var p = Wd.ponds[i];
      if (h < p.wl && ellQ(p, x, z) < 1.4) return 5;
    }
    for (i = 0; i < LV.sands.length; i++) if (ellQ(LV.sands[i], x, z) < 1) return 4;
    if (Math.hypot(x - LV.goal.x, z - LV.goal.z) < GREEN_R) return 3;
    var a = along(Wd, x, z, Wd.bound);
    if (a.lat < LV.hw) return 2;
    if (a.lat < LV.hw + ROUGH) return 1;
    return 0;
  }

  function buildWorld(LV) {
    var wr = A.seeded(LV.level * 131 + 7);
    var Wd = { LV: LV, segs: [], ponds: [], cols: [], soft: [], movers: [], wav: [0.25 + wr() * 0.3, wr() * 6.28, wr() * 6.28, 0.08 + wr() * 0.1] };
    var s0 = 0;
    for (var i = 1; i < LV.path.length; i++) {
      var a = LV.path[i - 1], b = LV.path[i];
      var L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      Wd.segs.push({ ax: a[0], az: a[1], dx: b[0] - a[0], dz: b[1] - a[1], L: L, s0: s0 });
      s0 += L;
    }
    Wd.total = s0;
    // sınır: kalenin arkasında 12 m, tee'nin arkasında 4 m pay
    var f0 = Wd.segs[0], fN = Wd.segs[Wd.segs.length - 1];
    Wd.bound = Wd.segs.concat([
      { ax: f0.ax, az: f0.az, dx: (-f0.dx / f0.L) * 4, dz: (-f0.dz / f0.L) * 4, L: 4, s0: 0 },
      { ax: fN.ax + fN.dx, az: fN.az + fN.dz, dx: (fN.dx / fN.L) * 12, dz: (fN.dz / fN.L) * 12, L: 12, s0: s0 },
    ]);
    Wd.wx = Math.sin(LV.windDir) * LV.wind;
    Wd.wz = -Math.cos(LV.windDir) * LV.wind;

    // su seviyesi: çukursuz zeminin biraz altında
    LV.ponds.forEach(function (p) {
      var base = heightRaw(Wd, p.x, p.z, true);
      Wd.ponds.push({ x: p.x, z: p.z, rx: p.rx, rz: p.rz, yaw: p.yaw, isl: p.isl, wl: base - 0.28 });
    });

    // fizik ızgarası (yükseklik + zemin türü)
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    Wd.bound.forEach(function (g) {
      [g.ax, g.ax + g.dx].forEach(function (x) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
      });
      [g.az, g.az + g.dz].forEach(function (z) {
        minZ = Math.min(minZ, z);
        maxZ = Math.max(maxZ, z);
      });
    });
    var M = LV.hw + ROUGH + 3;
    minX -= M;
    maxX += M;
    minZ -= M;
    maxZ += M;
    var nx = Math.ceil((maxX - minX) / CELL) + 1, nz = Math.ceil((maxZ - minZ) / CELL) + 1;
    var hg = new Float32Array(nx * nz), sg = new Uint8Array(nx * nz);
    for (var iz = 0; iz < nz; iz++)
      for (var ix = 0; ix < nx; ix++) {
        var x = minX + ix * CELL, z = minZ + iz * CELL;
        var h = heightRaw(Wd, x, z);
        hg[iz * nx + ix] = h;
        sg[iz * nx + ix] = surfRaw(Wd, x, z, h);
      }
    Wd.grid = { x0: minX, z0: minZ, nx: nx, nz: nz, h: hg, s: sg };

    // çarpışma cisimleri
    LV.walls.forEach(function (w) {
      var base = heightRaw(Wd, w.x, w.z);
      var hy = (w.h + 0.6) / 2;
      addBox(Wd, w.x, base - 0.6 + hy, w.z, w.len / 2, hy, 0.22, w.yaw, 0.5, 0.15, "wall");
    });
    LV.trees.forEach(function (t) {
      var base = heightRaw(Wd, t.x, t.z);
      addCap(Wd, t.x, base - 0.5, t.z, t.x, base + t.h * 0.62, t.z, t.r, 0.45, 0.2, "tree");
      Wd.soft.push({ x: t.x, y: base + t.h * 0.72, z: t.z, r: t.c });
    });
    LV.movers.forEach(function (m) {
      var base = heightRaw(Wd, m.x, m.z);
      Wd.movers.push({ m: m, col: { cx: m.x, cy: base + m.h / 2 - 0.1, cz: m.z, hx: m.w / 2, hy: m.h / 2 + 0.1, hz: 0.2, c: Math.cos(m.yaw), s: Math.sin(m.yaw), e: 0.55, f: 0.15, kind: "mover", br: m.w / 2 + m.h + 1 } });
    });
    // kale: direkler, üst direk, file (yumuşak kutular)
    var g = LV.goal;
    var gb = heightRaw(Wd, g.x, g.z);
    var ux = Math.cos(g.yaw), uz = Math.sin(g.yaw), fx = Math.sin(g.yaw), fz = -Math.cos(g.yaw);
    var hw2 = g.w / 2;
    Wd.goal = { x: g.x, z: g.z, y: gb, ux: ux, uz: uz, fx: fx, fz: fz, w: g.w, h: g.h, d: g.d };
    var PR = 0.06;
    addCap(Wd, g.x - ux * hw2, gb - 0.2, g.z - uz * hw2, g.x - ux * hw2, gb + g.h, g.z - uz * hw2, PR, 0.62, 0.1, "post");
    addCap(Wd, g.x + ux * hw2, gb - 0.2, g.z + uz * hw2, g.x + ux * hw2, gb + g.h, g.z + uz * hw2, PR, 0.62, 0.1, "post");
    addCap(Wd, g.x - ux * hw2, gb + g.h, g.z - uz * hw2, g.x + ux * hw2, gb + g.h, g.z + uz * hw2, PR, 0.62, 0.1, "post");
    addBox(Wd, g.x + fx * (g.d + 0.05), gb + g.h / 2, g.z + fz * (g.d + 0.05), hw2 + 0.1, g.h / 2 + 0.1, 0.05, g.yaw, 0.08, 0.7, "net");
    addBox(Wd, g.x + fx * (g.d / 2) - ux * (hw2 + 0.06), gb + g.h / 2, g.z + fz * (g.d / 2) - uz * (hw2 + 0.06), 0.04, g.h / 2 + 0.1, g.d / 2, g.yaw, 0.08, 0.7, "net");
    addBox(Wd, g.x + fx * (g.d / 2) + ux * (hw2 + 0.06), gb + g.h / 2, g.z + fz * (g.d / 2) + uz * (hw2 + 0.06), 0.04, g.h / 2 + 0.1, g.d / 2, g.yaw, 0.08, 0.7, "net");
    addBox(Wd, g.x + fx * (g.d / 2), gb + g.h + 0.1, g.z + fz * (g.d / 2), hw2 + 0.1, 0.04, g.d / 2 + 0.05, g.yaw, 0.08, 0.7, "net");
    return Wd;
  }
  function addBox(Wd, cx, cy, cz, hx, hy, hz, yaw, e, f, kind) {
    Wd.cols.push({ t: 0, cx: cx, cy: cy, cz: cz, hx: hx, hy: hy, hz: hz, c: Math.cos(yaw), s: Math.sin(yaw), e: e, f: f, kind: kind, br: Math.sqrt(hx * hx + hy * hy + hz * hz) + BR + 0.05 });
  }
  function addCap(Wd, ax, ay, az, bx, by, bz, r, e, f, kind) {
    Wd.cols.push({
      t: 1, ax: ax, ay: ay, az: az, dx: bx - ax, dy: by - ay, dz: bz - az, r: r, e: e, f: f, kind: kind,
      cx: (ax + bx) / 2, cy: (ay + by) / 2, cz: (az + bz) / 2,
      br: Math.hypot(bx - ax, by - ay, bz - az) / 2 + r + BR + 0.05,
    });
  }

  /** Izgaradan yükseklik ve eğim (çift doğrusal). n: [nx, ny, nz] yazılır. */
  function groundAt(Wd, x, z, n) {
    var g = Wd.grid;
    var fx = (x - g.x0) / CELL, fz = (z - g.z0) / CELL;
    var ix = Math.floor(fx), iz = Math.floor(fz);
    if (ix < 0 || iz < 0 || ix >= g.nx - 1 || iz >= g.nz - 1) {
      if (n) {
        n[0] = 0;
        n[1] = 1;
        n[2] = 0;
      }
      return 0;
    }
    var u = fx - ix, v = fz - iz, k = iz * g.nx + ix;
    var h00 = g.h[k], h10 = g.h[k + 1], h01 = g.h[k + g.nx], h11 = g.h[k + g.nx + 1];
    if (n) {
      var hx = ((h10 - h00) * (1 - v) + (h11 - h01) * v) / CELL;
      var hz = ((h01 - h00) * (1 - u) + (h11 - h10) * u) / CELL;
      var l = Math.sqrt(hx * hx + 1 + hz * hz);
      n[0] = -hx / l;
      n[1] = 1 / l;
      n[2] = -hz / l;
    }
    return (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v;
  }
  function surfAt(Wd, x, z) {
    var g = Wd.grid;
    var ix = Math.round((x - g.x0) / CELL), iz = Math.round((z - g.z0) / CELL);
    if (ix < 0 || iz < 0 || ix >= g.nx || iz >= g.nz) return 0;
    return g.s[iz * g.nx + ix];
  }

  function newBall(Wd, x, z) {
    return { x: x, y: groundAt(Wd, x, z) + BR, z: z, vx: 0, vy: 0, vz: 0, spin: 0, back: 0, gr: true, slow: 0, t: 0, imp: 0, impK: null, roll: 0 };
  }

  function moverOff(m, t) {
    var w = (Math.PI * 2) / m.period;
    var a = w * t + m.phase * Math.PI * 2;
    return { o: m.amp * Math.sin(a), v: m.amp * w * Math.cos(a) };
  }

  function collideBox(b, o, ox, oz, vxo, vzo) {
    var dx = b.x - o.cx - ox, dy = b.y - o.cy, dz = b.z - o.cz - oz;
    var lx = dx * o.c + dz * o.s, lz = -dx * o.s + dz * o.c;
    var qx = clamp(lx, -o.hx, o.hx), qy = clamp(dy, -o.hy, o.hy), qz = clamp(lz, -o.hz, o.hz);
    var ex = lx - qx, ey = dy - qy, ez = lz - qz;
    var d2 = ex * ex + ey * ey + ez * ez;
    if (d2 >= BR * BR) return 0;
    var nlx, nly, nlz, pen;
    if (d2 > 1e-12) {
      var dd = Math.sqrt(d2);
      nlx = ex / dd;
      nly = ey / dd;
      nlz = ez / dd;
      pen = BR - dd;
    } else {
      // merkez kutunun içinde: en yakın yüzden dışarı
      var px = o.hx - Math.abs(lx), py = o.hy - Math.abs(dy), pz = o.hz - Math.abs(lz);
      nlx = nly = nlz = 0;
      if (px <= py && px <= pz) {
        nlx = lx < 0 ? -1 : 1;
        pen = px + BR;
      } else if (py <= pz) {
        nly = dy < 0 ? -1 : 1;
        pen = py + BR;
      } else {
        nlz = lz < 0 ? -1 : 1;
        pen = pz + BR;
      }
    }
    var nx = nlx * o.c - nlz * o.s, nz = nlx * o.s + nlz * o.c, ny = nly;
    return respond(b, nx, ny, nz, pen, o.e, o.f, vxo, vzo);
  }
  function collideCap(b, o) {
    var wx = b.x - o.ax, wy = b.y - o.ay, wz = b.z - o.az;
    var L2 = o.dx * o.dx + o.dy * o.dy + o.dz * o.dz;
    var u = clamp((wx * o.dx + wy * o.dy + wz * o.dz) / L2, 0, 1);
    var ex = wx - o.dx * u, ey = wy - o.dy * u, ez = wz - o.dz * u;
    var rr = o.r + BR;
    var d2 = ex * ex + ey * ey + ez * ez;
    if (d2 >= rr * rr || d2 < 1e-12) return 0;
    var dd = Math.sqrt(d2);
    return respond(b, ex / dd, ey / dd, ez / dd, rr - dd, o.e, o.f, 0, 0);
  }
  function respond(b, nx, ny, nz, pen, e, f, vxo, vzo) {
    b.x += nx * pen;
    b.y += ny * pen;
    b.z += nz * pen;
    var rvx = b.vx - vxo, rvy = b.vy, rvz = b.vz - vzo;
    var vn = rvx * nx + rvy * ny + rvz * nz;
    if (vn >= 0) return 0;
    var tx = rvx - vn * nx, ty = rvy - vn * ny, tz = rvz - vn * nz;
    var k = 1 - f;
    b.vx = tx * k - e * vn * nx + vxo;
    b.vy = ty * k - e * vn * ny;
    b.vz = tz * k - e * vn * nz + vzo;
    b.spin *= 0.4;
    return -vn;
  }

  var NRM = [0, 1, 0];
  /**
   * Bir sabit adım. Dönüş: null (sürüyor) ya da "goal" | "water" | "out" | "rest".
   * b.imp / b.impK: bu adımdaki en sert çarpma (ses ve toz için).
   */
  function stepBall(b, Wd, t) {
    b.imp = 0;
    b.impK = null;
    var air = !b.gr;
    var rvx = b.vx - (air ? Wd.wx : 0), rvz = b.vz - (air ? Wd.wz : 0);
    var sp = Math.sqrt(rvx * rvx + b.vy * b.vy + rvz * rvz);
    var k = KD * sp;
    var ax = -k * rvx, ay = -G - k * b.vy, az = -k * rvz;
    if (air && b.spin) {
      ax += -KM * b.spin * b.vz;
      az += KM * b.spin * b.vx;
      b.spin *= SPIN_DECAY;
    }
    b.vx += ax * DT;
    b.vy += ay * DT;
    b.vz += az * DT;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.z += b.vz * DT;
    b.t += DT;

    // yapraklar: içinden geçen top yavaşlar
    var leaf = false;
    for (var i = 0; i < Wd.soft.length; i++) {
      var so = Wd.soft[i];
      var sx = b.x - so.x, sy = b.y - so.y, sz = b.z - so.z;
      if (sx * sx + sy * sy * 1.6 + sz * sz < so.r * so.r) {
        var dmp = Math.exp(-4.2 * DT);
        b.vx *= dmp;
        b.vy *= dmp;
        b.vz *= dmp;
        b.spin *= dmp;
        leaf = true;
      }
    }
    if (leaf && !b.inLeaf) {
      b.imp = 2;
      b.impK = "leaf";
    }
    b.inLeaf = leaf;

    // engeller
    var cols = Wd.cols;
    for (i = 0; i < cols.length; i++) {
      var o = cols[i];
      var qx = b.x - o.cx, qy = b.y - o.cy, qz = b.z - o.cz;
      if (qx * qx + qy * qy + qz * qz > o.br * o.br) continue;
      var hit = o.t === 0 ? collideBox(b, o, 0, 0, 0, 0) : collideCap(b, o);
      if (hit > b.imp) {
        b.imp = hit;
        b.impK = o.kind;
      }
    }
    for (i = 0; i < Wd.movers.length; i++) {
      var mv = Wd.movers[i], mo = moverOff(mv.m, t);
      var ox = mv.col.c * mo.o, oz = mv.col.s * mo.o;
      var qx2 = b.x - mv.col.cx - ox, qz2 = b.z - mv.col.cz - oz;
      if (qx2 * qx2 + qz2 * qz2 > mv.col.br * mv.col.br) continue;
      var h2 = collideBox(b, mv.col, ox, oz, mv.col.c * mo.v, mv.col.s * mo.v);
      if (h2 > b.imp) {
        b.imp = h2;
        b.impK = "mover";
      }
    }

    // kale içi mi?
    var gl = Wd.goal;
    var gdx = b.x - gl.x, gdz = b.z - gl.z;
    var lf = gdx * gl.fx + gdz * gl.fz;
    if (lf > 0.12 && lf < gl.d + 0.2) {
      var lu = gdx * gl.ux + gdz * gl.uz;
      if (Math.abs(lu) < gl.w / 2 && b.y - gl.y < gl.h) return "goal";
    }

    // zemin
    var n = NRM;
    var gh = groundAt(Wd, b.x, b.z, n);
    var pen = gh + BR - b.y;
    var surf = 0;
    // su: yüzeye değen top
    if (b.y - BR * 0.4 < gh + 1.2) {
      for (i = 0; i < Wd.ponds.length; i++) {
        var p = Wd.ponds[i];
        if (b.y - BR * 0.4 < p.wl && gh < p.wl && ellQ(p, b.x, b.z) < 1.4) return "water";
      }
    }
    if (pen >= -0.002) {
      surf = surfAt(Wd, b.x, b.z);
      if (surf === 0) return "out";
      var mat = MATS[surf];
      if (pen > 0) b.y += pen;
      var vn = b.vx * n[0] + b.vy * n[1] + b.vz * n[2];
      if (vn < -1.1) {
        // sekme
        var tx = b.vx - vn * n[0], ty = b.vy - vn * n[1], tz = b.vz - vn * n[2];
        var keep = (1 - mat.f) * (1 - 0.45 * b.back);
        b.back = 0;
        var e = mat.e * (vn < -4 ? 1 : 0.6 + 0.1 * -vn);
        b.vx = tx * keep - e * vn * n[0];
        b.vy = ty * keep - e * vn * n[1];
        b.vz = tz * keep - e * vn * n[2];
        b.spin *= 0.5;
        b.gr = false;
        if (-vn > b.imp) {
          b.imp = -vn;
          b.impK = surf === 4 ? "sand" : "ground";
        }
      } else {
        if (vn < 0) {
          b.vx -= vn * n[0];
          b.vy -= vn * n[1];
          b.vz -= vn * n[2];
        }
        b.gr = true;
        b.back = 0;
        b.spin = 0;
        var s = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
        var dec = mat.mu * G * n[1] * DT;
        if (s <= dec) {
          b.vx = b.vy = b.vz = 0;
        } else {
          var kk = 1 - dec / s;
          b.vx *= kk;
          b.vy *= kk;
          b.vz *= kk;
        }
        s = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
        var slope = Math.sqrt(Math.max(0, 1 - n[1] * n[1]));
        if (s < 0.06 && slope < mat.mu * n[1] * 1.15) {
          b.vx = b.vy = b.vz = 0;
          return "rest";
        }
        if (s < 0.35) b.slow += DT;
        else b.slow = 0;
        if (b.slow > 2.5) return "rest";
      }
    } else b.gr = false;
    // parkurdan çok uzaklaşan (havadan aşan) top
    var g = Wd.grid;
    if (b.x < g.x0 - 6 || b.z < g.z0 - 6 || b.x > g.x0 + g.nx * CELL + 6 || b.z > g.z0 + g.nz * CELL + 6 || b.y < -20) return "out";
    if (b.t > 30) return "rest";
    return null;
  }

  /**
   * Serbest bırakma: duvar, bariyer, ağaç gövdesi ya da file dibinde duran
   * top engelden 3 m uzağa (geldiği tarafa) konur — dibinden vuruş
   * olanaksızdır. Dönüş: yeni {x, z} ya da null.
   */
  function reliefSpot(Wd, x, z, t) {
    var best = null;
    function consider(o, ox, oz) {
      var dx = x - o.cx - ox, dz = z - o.cz - oz;
      var lx = dx * o.c + dz * o.s, lz = -dx * o.s + dz * o.c;
      var qx = clamp(lx, -o.hx, o.hx), qz = clamp(lz, -o.hz, o.hz);
      var ex = lx - qx, ez = lz - qz;
      var dd = Math.sqrt(ex * ex + ez * ez);
      if (dd > 1.6 || (best && dd >= best.dd)) return;
      var nlx, nlz;
      if (dd > 1e-6) {
        nlx = ex / dd;
        nlz = ez / dd;
      } else if (o.hx - Math.abs(lx) < o.hz - Math.abs(lz)) {
        nlx = lx < 0 ? -1 : 1;
        nlz = 0;
      } else {
        nlx = 0;
        nlz = lz < 0 ? -1 : 1;
      }
      var nx = nlx * o.c - nlz * o.s, nz = nlx * o.s + nlz * o.c;
      var push = 3 - dd;
      best = { dd: dd, x: x + nx * push, z: z + nz * push };
    }
    for (var i = 0; i < Wd.cols.length; i++) {
      var o = Wd.cols[i];
      if (o.t === 0) consider(o, 0, 0);
      else if (o.kind === "tree") {
        var dx = x - o.ax, dz = z - o.az, dd = Math.hypot(dx, dz) - o.r;
        if (dd < 0.9 && (!best || dd < best.dd)) {
          var k = (2.2 + o.r) / Math.max(1e-6, dd + o.r);
          best = { dd: dd, x: o.ax + dx * k, z: o.az + dz * k };
        }
      }
    }
    for (i = 0; i < Wd.movers.length; i++) {
      var mv = Wd.movers[i];
      // bariyer kayar: bütün kayma şeridi engel sayılır
      var wide = { cx: mv.col.cx, cz: mv.col.cz, c: mv.col.c, s: mv.col.s, hx: mv.col.hx + mv.m.amp, hz: mv.col.hz };
      consider(wide, 0, 0);
    }
    if (!best) return null;
    var s = surfAt(Wd, best.x, best.z);
    if (s === 0 || s === 5) {
      // dışarı ya da suya düşüyorsa yol çizgisine doğru kaydır
      var a = along(Wd, best.x, best.z);
      var P = pointAtS(Wd, a.s);
      best.x = P.x;
      best.z = P.z;
    }
    return { x: best.x, z: best.z };
  }
  function pointAtS(Wd, s) {
    var segs = Wd.segs;
    for (var i = 0; i < segs.length; i++) {
      var g = segs[i];
      if (s <= g.s0 + g.L || i === segs.length - 1) {
        var u = clamp((s - g.s0) / g.L, 0, 1);
        return { x: g.ax + g.dx * u, z: g.az + g.dz * u };
      }
    }
    return { x: 0, z: 0 };
  }

  /** Vuruş: yön (yaw), güç 0..1, temas yüksekliği (loft 0 yerden … 1 aşırtma), falso −1..1 (+ sağa döner). */
  function kickVel(shot) {
    var p = clamp(shot.power, 0, 1);
    var v0 = VMIN + (VMAX - VMIN) * p;
    var el = ((2 + clamp(shot.loft, 0, 1) * 56) * Math.PI) / 180;
    var curl = clamp(shot.curl || 0, -1, 1);
    // falsolu vuruş top dönmeye başlamadan biraz ters yöne çıkar
    var yaw = shot.yaw - curl * 0.05;
    return {
      vx: Math.sin(yaw) * Math.cos(el) * v0,
      vy: Math.sin(el) * v0,
      vz: -Math.cos(yaw) * Math.cos(el) * v0,
      spin: curl * (0.35 + 0.65 * Math.min(1, v0 / 20)),
      back: clamp(shot.loft, 0, 1),
    };
  }
  function launch(b, shot) {
    var v = kickVel(shot);
    b.vx = v.vx;
    b.vy = v.vy;
    b.vz = v.vz;
    b.spin = v.spin;
    b.back = v.back;
    b.gr = false;
    b.slow = 0;
    b.t = 0;
  }

  /**
   * Bir vuruşun tamamı. from: {x, z}; t0: vuruş anındaki bölüm saati
   * (hareketli bariyer). opts.path: örnek noktalar; opts.max: en çok adım.
   */
  function simulate(Wd, from, shot, t0, opts) {
    opts = opts || {};
    var b = newBall(Wd, from.x, from.z);
    launch(b, shot);
    var pts = opts.path ? [[b.x, b.y, b.z]] : null;
    var land = -1;
    var maxN = opts.max || 30 / DT;
    var kind = null;
    for (var i = 0; i < maxN; i++) {
      kind = stepBall(b, Wd, t0 + i * DT);
      if (pts) {
        if (land < 0 && b.imp > 0 && (b.impK === "ground" || b.impK === "sand")) land = pts.length;
        if (i % 6 === 5 || kind) pts.push([b.x, b.y, b.z]);
      }
      if (kind) break;
    }
    kind = kind || "rest";
    var rel = kind === "rest" ? reliefSpot(Wd, b.x, b.z) : null;
    return { kind: kind, x: rel ? rel.x : b.x, y: b.y, z: rel ? rel.z : b.z, relief: !!rel, t: t0 + (i + 1) * DT, path: pts, land: land, bx: b.x, bz: b.z };
  }

  /** Delikte kalan yol (bot ve HUD): kaleye ulaşmak için yol boyunca metre. */
  function remaining(Wd, x, z) {
    var g = Wd.goal;
    var dg = Math.hypot(x - g.x, z - g.z);
    if (dg < 16) {
      // kalenin önündeki noktaya uzaklık; kale çizgisinin gerisi cezalı
      var fx = g.x - g.fx * 2.5, fz = g.z - g.fz * 2.5;
      var behind = (x - g.x) * g.fx + (z - g.z) * g.fz > -0.3;
      return Math.hypot(x - fx, z - fz) + (behind ? 6 : 0);
    }
    var a = along(Wd, x, z);
    return Math.max(0, Wd.total - a.s) + a.lat * 0.6;
  }

  /* ═══════════════════════════ OYUN DURUMU ═══════════════════════════ */

  var W = 0;
  var H = 0;
  var LV = null;
  var World = null;
  var state = "idle";
  var stateT = 0;
  var ball = null;
  var lvTime = 0;
  var acc = 0;
  var lvl = null;
  var aimYaw = 0;
  var contact = { loft: 0.45, curl: 0 };
  var gesture = null; // { mode: "turn"|"pull"|"contact"|"map", x0, y0, x, y, lx, moved }
  var pull = null; // { power, fine }
  var preview = null; // { pts, land, kind, carry, full }
  var previewKey = "";
  var pending = null; // atış: { yaw, power, loft, curl, t0 }
  var banner = null;
  var overview = false;
  var levelCfg = { on: false, level: 1, boosters: [] };
  var lastUndo = null;
  var hint = { pulled: false, turned: false, contact: false };
  var KICK_DELAY = 0.5;
  var MIN_POWER = 0.025;

  function setState(s) {
    state = s;
    stateT = 0;
  }

  function levelConfig(cmd) {
    if (!cmd || typeof cmd !== "object") return;
    if (cmd.levelMode != null) levelCfg.on = !!cmd.levelMode;
    if (cmd.level != null) levelCfg.level = Math.max(1, Math.floor(Number(cmd.level)) || 1);
    if (Array.isArray(cmd.boosters)) levelCfg.boosters = cmd.boosters.map(String);
  }

  function start() {
    startLevel(levelCfg.level);
  }

  function startLevel(n) {
    LV = levelSpec(n);
    World = buildWorld(LV);
    ball = newBall(World, 0, 0);
    lvTime = 0;
    acc = 0;
    lvl = {
      shots: 0,
      penalties: 0,
      maxShots: LV.maxShots,
      scope: levelCfg.boosters.indexOf("durbun") >= 0,
      continued: 0,
      history: [],
      won: false,
      stars: 0,
      shotFrom: { x: 0, z: 0 },
    };
    gesture = null;
    pull = null;
    preview = null;
    pending = null;
    banner = null;
    overview = false;
    contact = { loft: n <= 2 ? 0.3 : 0.45, curl: 0 };
    aimYaw = defaultAim();
    A.particles.length = 0;
    A.floaters.length = 0;
    buildScene();
    A.send("levelInfo", { level: n, goal: goalText(LV), tip: unlockOf(n) ? unlockOf(n).text : null });
    sendUndo();
    setState("intro");
    A.sound("whistle");
  }

  function sendUndo() {
    var can = !!(lvl && state !== "over" && lvl.history.length > 0 && (state === "aim" || state === "fail"));
    if (can !== lastUndo) {
      lastUndo = can;
      A.send("undoState", { can: can });
    }
  }

  /** Varsayılan nişan: yakınsa kalenin ağzı, uzaksa yolun 45 m ilerisi. */
  function defaultAim() {
    var g = World.goal;
    var dg = Math.hypot(ball.x - g.x, ball.z - g.z);
    var tx, tz;
    var front = (ball.x - g.x) * g.fx + (ball.z - g.z) * g.fz < -0.3;
    if (dg < 55 && front) {
      tx = g.x - g.fx * 0.4;
      tz = g.z - g.fz * 0.4;
    } else if (dg < 20) {
      tx = g.x - g.fx * 5;
      tz = g.z - g.fz * 5;
    } else {
      var a = along(World, ball.x, ball.z);
      var P = pointAtS(World, Math.min(World.total - 2, a.s + 45));
      tx = P.x;
      tz = P.z;
    }
    return Math.atan2(tx - ball.x, -(tz - ball.z));
  }

  /* ═══════════════════════════ OYUN AKIŞI ═══════════════════════════ */

  var INTRO_LEN = 2.8;

  function enterAim() {
    setState("aim");
    gesture = null;
    pull = null;
    preview = null;
    previewKey = "";
    aimYaw = defaultAim();
    sendUndo();
    placeKicker();
  }

  /** Vuruşu başlat: oyuncu koşar, KICK_DELAY sonra topa değer. */
  function kick(yaw, power, loft, curl) {
    if (state !== "aim" || !LV) return false;
    if (!(power >= MIN_POWER)) return false;
    lvl.history.push({ x: ball.x, z: ball.z, shots: lvl.shots, penalties: lvl.penalties });
    lvl.shotFrom = { x: ball.x, z: ball.z };
    lvl.shots += 1;
    pending = { yaw: yaw, power: clamp(power, 0, 1), loft: clamp(loft == null ? contact.loft : loft, 0, 1), curl: clamp(curl || 0, -1, 1), t0: lvTime + KICK_DELAY };
    gesture = null;
    pull = null;
    preview = null;
    overview = false;
    setState("kick");
    sendUndo();
    startKickAnim(pending);
    return true;
  }

  function launchNow() {
    lvTime = pending.t0;
    acc = 0;
    launch(ball, pending);
    setState("fly");
    A.sound("kick");
    A.haptic(pending.power > 0.7 ? "medium" : "light");
    kickFx(pending);
    trailReset();
  }

  function undo() {
    if (!lvl || !lvl.history.length || (state !== "aim" && state !== "fail")) return false;
    var h = lvl.history.pop();
    ball = newBall(World, h.x, h.z);
    lvl.shots = h.shots;
    lvl.penalties = h.penalties;
    A.floatText("GERİ ALINDI", W / 2, H * 0.3, "#8BE9FF", 22);
    A.sound("whoosh");
    enterAim();
    return true;
  }

  function onShotResult(kind) {
    if (kind === "goal") {
      lvl.won = true;
      lvl.stars = Math.max(1, starsFor(lvl.shots, LV.par));
      var diff = lvl.shots - LV.par;
      var label = lvl.shots === 1 ? "TEK ŞUTTA GOL!" : diff <= -2 ? "EAGLE!" : diff === -1 ? "BIRDIE!" : diff === 0 ? "PAR!" : diff === 1 ? "BOGEY" : "GOL!";
      var sub = lvl.shots === 1 ? "Efsane vuruş" : diff < 0 ? "Par'ın " + -diff + " altında" : diff === 0 ? "Tam par'da" : "Par'ın " + diff + " üstünde";
      banner = { text: label, sub: sub, color: diff <= 0 ? "#FFD24A" : "#FFFFFF", t: 0 };
      A.sound("net");
      setTimeout(function () {
        A.sound("cheer");
      }, 120);
      A.confetti(W / 2, H * 0.35, 60, ["#FFD24A", "#FFFFFF", "#5B3DF5", "#34D399", "#FF6B8B"]);
      A.haptic("success");
      goalFx();
      setState("goal");
      sendUndo();
      return;
    }
    if (kind === "water" || kind === "out") {
      lvl.penalties += 1;
      lvl.shots += 1;
      if (kind === "water") {
        splashFx();
        A.sound("swish");
      } else A.sound("bad");
      banner = { text: kind === "water" ? "SUYA DÜŞTÜ" : "AUT", sub: "+1 ceza şutu · top eski yerine", color: "#FF8FA3", t: 0 };
      A.haptic("warning");
      setState("penalty");
      return;
    }
    var rel = reliefSpot(World, ball.x, ball.z);
    if (rel) {
      ball = newBall(World, rel.x, rel.z);
      A.floatText("SERBEST BIRAKMA", W / 2, H * 0.3, "#8BE9FF", 18);
    }
    afterRest();
  }

  function afterRest() {
    if (lvl.shots >= lvl.maxShots) {
      failLevel();
      return;
    }
    enterAim();
  }

  function failLevel() {
    if (levelCfg.on && lvl.continued < 1) {
      setState("fail");
      banner = { text: "ŞUTLAR BİTTİ", sub: "Par " + LV.par + " · " + lvl.shots + " şut", color: "#FF8FA3", t: 0 };
      A.send("fail", { level: LV.level, canContinue: true, extra: 2 });
      A.sound("groan");
      sendUndo();
      return;
    }
    lvl.won = false;
    A.sound("over");
    A.haptic("warning");
    finishLevel(false);
  }

  function continueLevel() {
    if (state !== "fail" || !LV) return false;
    lvl.continued += 1;
    lvl.maxShots += 2;
    banner = { text: "+2 ŞUT", sub: "Devam et", color: "#8BE9FF", t: 0 };
    A.sound("power");
    enterAim();
    return true;
  }

  function finishLevel(won) {
    setState("over");
    sendUndo();
    var stars = won ? lvl.stars : 0;
    A.send("over", {
      score: won ? stars * 1000 + Math.max(0, LV.par + 2 - lvl.shots) * 250 + LV.level * 5 : 0,
      stats: {
        level: LV.level,
        won: won ? 1 : 0,
        stars: stars,
        shots: lvl.shots,
        par: LV.par,
        penalties: lvl.penalties,
        boss: LV.boss ? 1 : 0,
      },
    });
  }

  function command(cmd) {
    if (!cmd) return;
    if (cmd.type === "config") levelConfig(cmd);
    else if (cmd.type === "booster") {
      if (String(cmd.key) === "tekrar_vur") undo();
      else if (String(cmd.key) === "durbun" && lvl) {
        lvl.scope = true;
        previewKey = "";
      }
    } else if (cmd.type === "continue") continueLevel();
    else if (cmd.type === "giveUp") {
      if (LV && state !== "over") finishLevel(false);
    }
  }

  /* ═══════════════════════════ GÜNCELLEME ═══════════════════════════ */

  function update(dt) {
    if (!LV) return;
    stateT += dt;
    if (banner) banner.t += dt;
    if (state === "intro") {
      if (stateT >= INTRO_LEN) enterAim();
      return;
    }
    if (state === "aim" || state === "fail" || state === "kick") lvTime += dt;
    if (state === "aim") {
      if (pull) refreshPreview(false);
    } else if (state === "kick") {
      if (stateT >= KICK_DELAY) launchNow();
    } else if (state === "fly") {
      acc += dt;
      while (acc >= DT) {
        acc -= DT;
        var res = stepBall(ball, World, lvTime);
        lvTime += DT;
        if (ball.imp > 1.2) impactFx(ball.imp, ball.impK);
        if (res) {
          acc = 0;
          onShotResult(res);
          break;
        }
      }
      if (state === "fly") trailPush();
    } else if (state === "penalty") {
      lvTime += dt;
      if (stateT > 1.5) {
        ball = newBall(World, lvl.shotFrom.x, lvl.shotFrom.z);
        if (lvl.shots >= lvl.maxShots) failLevel();
        else enterAim();
      }
    } else if (state === "goal") {
      // top filede yavaşlar
      var k = Math.exp(-5 * dt);
      ball.vx *= k;
      ball.vz *= k;
      ball.vy = ball.vy * k - G * dt;
      ball.x += ball.vx * dt;
      ball.z += ball.vz * dt;
      ball.y = Math.max(World.goal.y + BR, ball.y + ball.vy * dt);
      var gl = World.goal;
      var lf = (ball.x - gl.x) * gl.fx + (ball.z - gl.z) * gl.fz;
      if (lf > gl.d - BR) {
        ball.x -= gl.fx * (lf - gl.d + BR);
        ball.z -= gl.fz * (lf - gl.d + BR);
        ball.vx *= -0.2;
        ball.vz *= -0.2;
      }
      if (stateT > 2.2) {
        setState("end");
        A.sound("level");
      }
    } else if (state === "end") {
      if (stateT > 0.6) finishLevel(true);
    }
  }

  /* ═══════════════════════════ DOKUNMA ═══════════════════════════ */

  var CONTACT_R = 34;
  function contactCenter() {
    return { x: 18 + CONTACT_R, y: H - 26 - CONTACT_R };
  }
  function mapRect() {
    var w = Math.round(Math.min(86, W * 0.22)), h = Math.round(w * 1.5);
    return { x: W - w - 10, y: (A.hudInset.top || 0) + 10, w: w, h: h };
  }
  function pullMax() {
    return Math.max(140, H * 0.3);
  }

  function down(p) {
    if (state === "intro") {
      if (stateT > 0.35) enterAim();
      return;
    }
    if (state !== "aim") return;
    var cc = contactCenter();
    var mr = mapRect();
    var mode;
    if (Math.hypot(p.x - cc.x, p.y - cc.y) < CONTACT_R + 16) mode = "contact";
    else if (p.x >= mr.x - 6 && p.x <= mr.x + mr.w + 6 && p.y >= mr.y - 6 && p.y <= mr.y + mr.h + 6) mode = "map";
    else if (p.y > H * 0.5) mode = "pull";
    else mode = "turn";
    gesture = { mode: mode, x0: p.x, y0: p.y, x: p.x, y: p.y, lx: p.x, moved: 0 };
    if (mode === "contact") setContact(p);
    if (mode === "pull") {
      pull = { power: 0, fine: 0 };
      A.sound("tap");
    }
  }
  function setContact(p) {
    var cc = contactCenter();
    var rr = CONTACT_R * 0.78;
    var dx = (p.x - cc.x) / rr, dy = (p.y - cc.y) / rr;
    var l = Math.hypot(dx, dy);
    if (l > 1) {
      dx /= l;
      dy /= l;
    }
    contact.loft = clamp(0.45 + dy * 0.55, 0, 1);
    contact.curl = Math.abs(dx) < 0.12 ? 0 : clamp(-dx, -1, 1);
    hint.contact = true;
    previewKey = "";
  }
  function move(p) {
    if (!gesture) return;
    var g = gesture;
    g.moved = Math.max(g.moved, Math.hypot(p.x - g.x0, p.y - g.y0));
    g.x = p.x;
    g.y = p.y;
    if (g.mode === "contact") setContact(p);
    else if (g.mode === "turn") {
      aimYaw += (p.x - g.lx) * (overview ? 0.006 : 0.0042);
      if (g.moved > 12) hint.turned = true;
    } else if (g.mode === "pull") {
      var dy = Math.max(0, p.y - g.y0);
      var raw = clamp(dy / pullMax(), 0, 1);
      pull.power = Math.pow(raw, 1.25);
      pull.fine = clamp((-(p.x - g.x0) / W) * 0.35, -0.14, 0.14);
      refreshPreview(true);
    }
    g.lx = p.x;
  }
  function up() {
    var g = gesture;
    gesture = null;
    if (!g || state !== "aim") {
      pull = null;
      return;
    }
    if (g.mode === "map" && g.moved < 10) {
      overview = !overview;
      A.sound("tap");
    } else if (g.mode === "pull") {
      var pw = pull ? pull.power : 0;
      var fine = pull ? pull.fine : 0;
      pull = null;
      preview = null;
      if (pw >= MIN_POWER) {
        hint.pulled = true;
        kick(aimYaw + fine, pw, contact.loft, contact.curl);
      }
    }
  }

  /** Nişan yolu: dürbünle topun duracağı yere kadar, yoksa uçuşun ilk %55'i. */
  function refreshPreview(force) {
    if (!pull || pull.power < MIN_POWER) {
      preview = null;
      return;
    }
    var key = [pull.power.toFixed(3), pull.fine.toFixed(4), aimYaw.toFixed(4), contact.loft.toFixed(3), contact.curl.toFixed(3), lvl.scope].join("|");
    if (!force && key === previewKey && !LV.movers.length) return;
    previewKey = key;
    var r = simulate(World, ball, { yaw: aimYaw + pull.fine, power: pull.power, loft: contact.loft, curl: contact.curl }, lvTime + KICK_DELAY, { path: true });
    var pts = r.path;
    var land = r.land < 0 ? pts.length - 1 : r.land;
    var full = lvl.scope;
    var cut = full ? pts.length : Math.max(3, Math.round(land * 0.55));
    var lp = pts[land];
    preview = {
      pts: pts.slice(0, cut),
      land: full ? lp : null,
      end: full ? pts[pts.length - 1] : null,
      kind: r.kind,
      carry: Math.hypot(lp[0] - ball.x, lp[2] - ball.z),
      full: full,
    };
  }

  /* ═══════════════════════════ 3B SAHNE ═══════════════════════════ */

  var T = null; // three.js
  var G3 = null;
  var K = null;
  var R = null; // sahne (null: henüz kurulmadı, false: WebGL yok)
  var SC = null; // bölüm sahnesi
  var ballMesh = null;
  var kicker = null; // { a: sporcu, x, z, yaw, anim }
  var fx = null; // nişan noktaları, iniş halkası, ok, iz
  var camS = null; // { p: Vector3, l: Vector3 }
  var tmpV = null;
  var tmpQ = null;

  var ZONE_LOOK = {
    park: { out: "#3f7d33", rough: "#4c8a37", fair: ["#6cbb45", "#57a03a"], green: ["#7cc94f", "#72bf47"], trees: ["#2f7a2c", "#3d8b33", "#4f9a3a", "#27692a"], fog: null },
    mahalle: { out: "#8b9096", rough: "#4f8b38", fair: ["#6dbb47", "#589e3b"], green: ["#7dca50", "#73bf48"], trees: ["#357d2e", "#4a9136"], fog: null },
    sahil: { out: "#e9d3a1", rough: "#6c9a43", fair: ["#76c04c", "#61a63f"], green: ["#84cf57", "#79c44f"], trees: ["#3f8f3a", "#58a542"], fog: null },
    liman: { out: "#9aa3aa", rough: "#56883a", fair: ["#6cb446", "#579a3b"], green: ["#7cc650", "#72bb48"], trees: ["#3a7f30", "#4b8e36"], fog: null },
    kir: { out: "#7f9a3c", rough: "#5a8f36", fair: ["#73bd4b", "#5ea23e"], green: ["#80cb53", "#76c04b"], trees: ["#3b7a2b", "#58912f", "#7a9a2f"], fog: null },
    stadyum: { out: "#2b2f3a", rough: "#3f8a3a", fair: ["#52b34c", "#3f963d"], green: ["#5cbd55", "#53b04d"], trees: ["#2e6f2c"], fog: null },
  };

  function init3d() {
    if (R !== null) return;
    T = window.THREE || null;
    G3 = A.G3 || null;
    K = A.T3 || null;
    if (!T || !G3 || !K) {
      R = false;
      return;
    }
    R = G3.stage({ theme: "day", fog: [110, 520], far: 1400, shadow: { size: 2048, box: [-30, 30, 30, -30], far: 170, dist: 80 }, fxMax: 700, dustMax: 600 }) || false;
    if (!R) return;
    tmpV = new T.Vector3();
    tmpQ = new T.Quaternion();
    camS = { p: new T.Vector3(0, 3, 6), l: new T.Vector3(0, 0, -10) };
    ballMesh = A.S3 && A.S3.ball ? A.S3.ball(BR) : G3.ball(R, BR);
    ballMesh.castShadow = true;
    buildFx();
    if (window.ATHLETE_DATA) {
      var person = { id: "golf-kicker", name: "ELİT GOLF", shirt: 10, team: { kit: { primary: "#15803D", secondary: "#F8FAFC" } } };
      kicker = { a: K.makeAthlete(person, { detail: "hi" }), x: 0, z: 0, yaw: 0, anim: null, run: 0 };
      R.scene.add(kicker.a.root);
    }
    resize3d();
  }

  function resize3d() {
    if (!R) return;
    var full = window.innerHeight || H;
    G3.resize(R, W, full, function (asp) {
      return asp < 0.7 ? 62 : asp < 1 ? 56 : 48;
    });
  }

  /* ─────────── dokular ─────────── */

  var texCache = {};
  function tex(key, w, h, draw, repeat) {
    if (texCache[key]) return texCache[key];
    var t = K.canvasTex(w, h, draw, repeat);
    t.userData.shared = true;
    texCache[key] = t;
    return t;
  }
  function brickTex() {
    return tex("brick", 256, 128, function (c, w, h) {
      c.fillStyle = "#cfc6b8";
      c.fillRect(0, 0, w, h);
      var rnd = A.seeded(3);
      var bh = h / 6, bw = w / 4;
      for (var r = 0; r < 6; r++)
        for (var k = -1; k < 5; k++) {
          var x = k * bw + (r % 2 ? bw / 2 : 0);
          var t = rnd();
          c.fillStyle = t < 0.33 ? "#b5523b" : t < 0.66 ? "#a8492f" : "#c2603f";
          c.fillRect(x + 2, r * bh + 2, bw - 4, bh - 4);
          c.fillStyle = "rgba(255,255,255,0.08)";
          c.fillRect(x + 2, r * bh + 2, bw - 4, 3);
        }
    }, true);
  }
  function stripeTex() {
    return tex("stripe", 256, 64, function (c, w, h) {
      c.fillStyle = "#FACC15";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#111827";
      for (var x = -h; x < w + h; x += 48) {
        c.beginPath();
        c.moveTo(x, h);
        c.lineTo(x + 24, h);
        c.lineTo(x + 24 + h, 0);
        c.lineTo(x + h, 0);
        c.closePath();
        c.fill();
      }
      c.fillStyle = "rgba(255,255,255,0.18)";
      c.fillRect(0, 4, w, 5);
    }, true);
  }
  function netTex() {
    return tex("net", 128, 128, function (c, w) {
      c.clearRect(0, 0, w, w);
      c.strokeStyle = "rgba(255,255,255,0.92)";
      c.lineWidth = 4;
      c.beginPath();
      for (var i = 0; i <= 4; i++) {
        c.moveTo(i * 32, 0);
        c.lineTo(i * 32, w);
        c.moveTo(0, i * 32);
        c.lineTo(w, i * 32);
      }
      c.stroke();
    }, true);
  }
  function waterNormal() {
    return tex("waterN", 256, 256, function (c, w, h) {
      var img = c.createImageData(w, h);
      for (var y = 0; y < h; y++)
        for (var x = 0; x < w; x++) {
          var a = (x / w) * Math.PI * 2, b = (y / h) * Math.PI * 2;
          var dx = Math.cos(a * 3 + b * 2) * 0.5 + Math.cos(a * 7 - b * 5) * 0.25 + Math.cos(a * 11 + b * 13) * 0.12;
          var dy = Math.cos(b * 4 - a) * 0.5 + Math.cos(b * 9 + a * 6) * 0.22 + Math.cos(b * 15 - a * 10) * 0.1;
          var i = (y * w + x) * 4;
          img.data[i] = 128 + dx * 70;
          img.data[i + 1] = 128 + dy * 70;
          img.data[i + 2] = 255;
          img.data[i + 3] = 255;
        }
      c.putImageData(img, 0, 0);
    }, true);
  }
  function detailTex() {
    return tex("detail", 256, 256, function (c, w, h) {
      var img = c.createImageData(w, h);
      var rnd = A.seeded(11);
      var hf = new Float32Array(w * h);
      for (var n = 0; n < 5200; n++) {
        var x = rnd() * w, y = rnd() * h, len = 3 + rnd() * 7, amp = 0.4 + rnd() * 0.6;
        for (var t = 0; t < len; t++) {
          var px = Math.floor(x + t * 0.25 + w) % w, py = Math.floor(y - t + h) % h;
          hf[py * w + px] += amp * (1 - t / len);
        }
      }
      for (var i = 0; i < w * h; i++) {
        var v = Math.min(1, hf[i] * 0.55);
        var bx = i % w, by = (i / w) | 0;
        var low = 0.5 + 0.25 * Math.sin((bx / w) * Math.PI * 2 * 2) * Math.sin((by / h) * Math.PI * 2 * 3) + 0.25 * Math.sin((bx / w + by / h) * Math.PI * 2 * 5);
        img.data[i * 4] = Math.round(v * 255);
        img.data[i * 4 + 1] = Math.round(low * 255);
        img.data[i * 4 + 2] = Math.round(rnd() * 255);
        img.data[i * 4 + 3] = 255;
      }
      c.putImageData(img, 0, 0);
    }, true);
  }
  function facadeTex(key, wall, win) {
    return tex("fac_" + key, 256, 256, function (c, w, h) {
      c.fillStyle = wall;
      c.fillRect(0, 0, w, h);
      var rnd = A.seeded(key.length * 13 + 5);
      for (var n = 0; n < 900; n++) {
        c.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.05)";
        c.fillRect(rnd() * w, rnd() * h, 2, 2);
      }
      for (var r = 0; r < 3; r++)
        for (var k = 0; k < 3; k++) {
          var x = 22 + k * 80, y = 26 + r * 80;
          c.fillStyle = "rgba(0,0,0,0.18)";
          c.fillRect(x - 4, y - 4, 52, 58);
          c.fillStyle = win;
          c.fillRect(x, y, 44, 50);
          c.fillStyle = "rgba(255,255,255,0.35)";
          c.fillRect(x, y, 44, 6);
          c.fillStyle = "rgba(255,255,255,0.75)";
          c.fillRect(x + 20, y, 4, 50);
          c.fillRect(x, y + 22, 44, 4);
        }
    }, true);
  }
  function containerTex(key, col) {
    return tex("cont_" + key, 256, 128, function (c, w, h) {
      c.fillStyle = col;
      c.fillRect(0, 0, w, h);
      for (var x = 0; x < w; x += 10) {
        c.fillStyle = "rgba(0,0,0,0.16)";
        c.fillRect(x, 0, 3, h);
        c.fillStyle = "rgba(255,255,255,0.12)";
        c.fillRect(x + 4, 0, 2, h);
      }
      c.fillStyle = "rgba(0,0,0,0.25)";
      c.fillRect(0, 0, w, 6);
      c.fillRect(0, h - 6, w, 6);
    }, true);
  }
  function flagTex(n) {
    var t = K.canvasTex(256, 160, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, "#FACC15");
      g.addColorStop(1, "#F59E0B");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#111827";
      c.font = "900 104px " + A.FONT;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(n), w / 2, h / 2 + 6);
    });
    return t;
  }

  /* ─────────── nişan çizimleri (kalıcı) ─────────── */

  var DOTS = 64;
  function buildFx() {
    fx = {};
    var dg = new T.SphereGeometry(1, 10, 8);
    var dm = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.92, depthWrite: false, fog: false });
    fx.dots = new T.InstancedMesh(dg, dm, DOTS);
    fx.dots.instanceMatrix.setUsage(T.DynamicDrawUsage);
    fx.dots.count = 0;
    fx.dots.frustumCulled = false;
    fx.dots.renderOrder = 4;
    fx.dots.setColorAt(0, new T.Color(1, 1, 1));
    R.scene.add(fx.dots);
    var ring = function (color, r0, r1) {
      var m = new T.Mesh(new T.RingGeometry(r0, r1, 40), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.95, depthWrite: false, side: T.DoubleSide, fog: false }));
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 4;
      m.visible = false;
      R.scene.add(m);
      return m;
    };
    fx.land = ring(0xffe066, 0.42, 0.6);
    fx.rest = ring(0x67e8f9, 0.3, 0.46);
    // yer oku (nişan yönü)
    var sh = new T.Shape();
    sh.moveTo(-0.22, 0.6);
    sh.lineTo(0.22, 0.6);
    sh.lineTo(0.22, 2.1);
    sh.lineTo(0.55, 2.1);
    sh.lineTo(0, 3.0);
    sh.lineTo(-0.55, 2.1);
    sh.lineTo(-0.22, 2.1);
    sh.closePath();
    var ag = new T.ShapeGeometry(sh);
    ag.rotateX(-Math.PI / 2);
    // şekil +y'de çizildi → döndürünce −z (ileri) yönüne bakar
    fx.arrow = new T.Mesh(ag, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    fx.arrow.renderOrder = 3;
    R.scene.add(fx.arrow);
    // uçuş izi
    var tg = new T.BufferGeometry();
    fx.trailPos = new Float32Array(90 * 3);
    tg.setAttribute("position", new T.BufferAttribute(fx.trailPos, 3));
    tg.setDrawRange(0, 0);
    fx.trail = new T.Line(tg, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
    fx.trail.frustumCulled = false;
    R.scene.add(fx.trail);
    fx.trailN = 0;
  }
  var trailPts = [];
  function trailReset() {
    trailPts = [];
  }
  function trailPush() {
    var l = trailPts[trailPts.length - 1];
    if (!l || Math.hypot(l[0] - ball.x, l[1] - ball.y, l[2] - ball.z) > 0.5) {
      trailPts.push([ball.x, ball.y, ball.z]);
      if (trailPts.length > 90) trailPts.shift();
    }
  }

  /* ─────────── bölüm sahnesi ─────────── */

  function disposeScene() {
    if (!SC) return;
    R.scene.remove(SC.root);
    K.disposeTree(SC.root);
    SC = null;
  }

  function buildScene() {
    init3d();
    if (!R) return;
    disposeScene();
    var look = ZONE_LOOK[LV.zone];
    SC = { root: new T.Group(), water: [], movers: [], flag: null, lamps: [] };
    R.scene.add(SC.root);
    var theme = LV.night ? "night" : LV.zone === "sahil" || (LV.zone === "kir" && LV.level % 2) ? "sunset" : "day";
    G3.setTheme(R, theme, true);
    R.scene.fog.near = LV.night ? 90 : 170;
    R.scene.fog.far = LV.night ? 460 : 760;

    var rnd = A.seeded(LV.level * 977 + 31);
    buildTerrain(look);
    buildWater();
    buildGoal();
    buildObstacles(look, rnd);
    buildStakes();
    buildDecor(look, rnd);
    camSnapIntro();
  }

  /** Arazi sınırları: fizik ızgarasının çevresinde 55 m dekor payı. */
  function terrainBounds() {
    var g = World.grid;
    var M = 55;
    return { x0: g.x0 - M, z0: g.z0 - M, x1: g.x0 + g.nx * CELL + M, z1: g.z0 + g.nz * CELL + M };
  }

  /** Dekor alanının yüksekliği: parkurdan uzaklaştıkça hafif tepeler, denize iniş. */
  var SEA_Y = -2.4;
  function outerHeight(x, z) {
    var a = alongSigned(x, z);
    var ob = LV.hw + ROUGH;
    var h = heightRaw(World, x, z);
    var k = smooth(ob + 4, ob + 18, a.lat);
    var far = 0.9 * Math.sin(x * 0.031 + 1.3) * Math.sin(z * 0.027 + 0.4) + 0.6 * Math.sin(x * 0.05 - z * 0.04);
    h = h * (1 - k) + (far + 0.3) * k;
    if (LV.zone === "kir") h += smooth(ob + 20, ob + 60, a.lat) * (3 + 2 * Math.sin(z * 0.02 + x * 0.01));
    if (LV.zone === "stadyum") h = h * (1 - k);
    if (seaSide() && a.side * seaSide() > 0) h -= smooth(ob + 16, ob + 30, a.lat) * 5.5;
    return h;
  }
  function seaSide() {
    return LV.zone === "sahil" ? -1 : LV.zone === "liman" ? 1 : 0;
  }
  function alongSigned(x, z) {
    var best = 1e9, side = 1, segs = World.bound;
    for (var i = 0; i < segs.length; i++) {
      var g = segs[i];
      var u = clamp(((x - g.ax) * g.dx + (z - g.az) * g.dz) / (g.L * g.L), 0, 1);
      var qx = x - g.ax - g.dx * u, qz = z - g.az - g.dz * u;
      var dd = qx * qx + qz * qz;
      if (dd < best) {
        best = dd;
        // sağ: (cos h, sin h) = (−dz, dx)/L ... ileri (dx, dz) → sağ (−dz, dx)
        side = (qx * -g.dz + qz * g.dx) >= 0 ? 1 : -1;
      }
    }
    return { lat: Math.sqrt(best), side: side };
  }

  function buildTerrain(look) {
    var B = terrainBounds();
    var bw = B.x1 - B.x0, bh = B.z1 - B.z0;
    var step = Math.max(1.1, Math.sqrt((bw * bh) / 52000));
    var nx = Math.ceil(bw / step) + 1, nz = Math.ceil(bh / step) + 1;
    var pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), uv1 = new Float32Array(nx * nz * 2);
    var g = World.grid;
    for (var iz = 0; iz < nz; iz++)
      for (var ix = 0; ix < nx; ix++) {
        var x = B.x0 + (ix / (nx - 1)) * bw, z = B.z0 + (iz / (nz - 1)) * bh;
        var inGrid = x > g.x0 + 1 && z > g.z0 + 1 && x < g.x0 + (g.nx - 2) * CELL && z < g.z0 + (g.nz - 2) * CELL;
        var h = inGrid ? groundAt(World, x, z) : outerHeight(x, z);
        if (inGrid) {
          var a = along(World, x, z, World.bound);
          if (a.lat > LV.hw + ROUGH + 4) h = outerHeight(x, z);
        }
        var i = iz * nx + ix;
        pos[i * 3] = x;
        pos[i * 3 + 1] = h;
        pos[i * 3 + 2] = z;
        uv[i * 2] = (x - B.x0) / bw;
        uv[i * 2 + 1] = 1 - (z - B.z0) / bh;
        uv1[i * 2] = x * 0.5;
        uv1[i * 2 + 1] = z * 0.5;
      }
    var idx = [];
    for (iz = 0; iz < nz - 1; iz++)
      for (ix = 0; ix < nx - 1; ix++) {
        var a0 = iz * nx + ix, b0 = a0 + 1, c0 = a0 + nx, d0 = c0 + 1;
        idx.push(a0, c0, b0, b0, c0, d0);
      }
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new T.BufferAttribute(uv, 2));
    geo.setAttribute("uv1", new T.BufferAttribute(uv1, 2));
    geo.setIndex(nx * nz > 65000 ? new T.Uint32BufferAttribute(idx, 1) : new T.Uint16BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    var map = bakeCourse(look, B);
    var normal = A.S3 && A.S3.grassNormal ? A.S3.grassNormal() : null;
    if (normal) {
      normal.channel = 1;
      normal.wrapS = normal.wrapT = T.RepeatWrapping;
    }
    var mat = new T.MeshStandardMaterial({ map: map, roughness: 0.92, metalness: 0, normalMap: normal, normalScale: new T.Vector2(0.55, 0.55) });
    var det = detailTex();
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uDetail = { value: det };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vWXZ;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWXZ = (modelMatrix * vec4(position, 1.0)).xz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vWXZ;\nuniform sampler2D uDetail;")
        .replace(
          "#include <map_fragment>",
          "#include <map_fragment>\n{ vec4 d1 = texture2D(uDetail, vWXZ * 0.42); vec4 d2 = texture2D(uDetail, vWXZ * 0.035);\n  diffuseColor.rgb *= (0.8 + 0.4 * d1.r) * (0.88 + 0.24 * d2.g); }",
        );
    };
    var m = new T.Mesh(geo, mat);
    m.receiveShadow = true;
    SC.root.add(m);
    SC.terrain = m;
    // ufka kadar uzanan dış zemin
    var outer = new T.Mesh(new T.PlaneGeometry(3000, 3000), new T.MeshStandardMaterial({ color: new T.Color(look.out).multiplyScalar(0.92), roughness: 1 }));
    outer.rotation.x = -Math.PI / 2;
    outer.position.set((B.x0 + B.x1) / 2, seaSide() ? SEA_Y - 0.6 : -0.6, (B.z0 + B.z1) / 2);
    outer.receiveShadow = false;
    SC.root.add(outer);
  }

  /** Parkurun kuşbakışı dokusu: dış alan, uzun çim, biçme çizgili çim, yeşil, kum, göl dibi. */
  function bakeCourse(look, B) {
    var bw = B.x1 - B.x0, bh = B.z1 - B.z0;
    var ppm = Math.min(6, 2048 / Math.max(bw, bh));
    var cw = Math.round(bw * ppm), ch = Math.round(bh * ppm);
    var X = function (x) {
      return (x - B.x0) * ppm;
    };
    var Z = function (z) {
      return (z - B.z0) * ppm;
    };
    var rnd = A.seeded(LV.level * 17 + 3);
    var bound = World.bound;
    function strokePath(c, segs, width) {
      c.lineWidth = width * ppm;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.beginPath();
      // gerçek yol + iki uzantı (ayrı alt yollar)
      for (var i = 0; i < segs.length; i++) {
        var g = segs[i];
        c.moveTo(X(g.ax), Z(g.az));
        c.lineTo(X(g.ax + g.dx), Z(g.az + g.dz));
      }
      c.stroke();
    }
    var t = K.canvasTex(cw, ch, function (c) {
      c.fillStyle = look.out;
      c.fillRect(0, 0, cw, ch);
      outerPaint(c, X, Z, ppm, B, rnd, strokePath);
      // gürültü
      for (var n = 0; n < (cw * ch) / 40; n++) {
        c.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.045)";
        c.fillRect(rnd() * cw, rnd() * ch, 2 + rnd() * 3, 2 + rnd() * 3);
      }
      // uzun çim
      c.strokeStyle = look.rough;
      strokePath(c, bound, (LV.hw + ROUGH) * 2);
      c.strokeStyle = "rgba(0,0,0,0.12)";
      strokePath(c, bound, (LV.hw + ROUGH) * 2 + 0.6);
      c.strokeStyle = look.rough;
      strokePath(c, bound, (LV.hw + ROUGH) * 2 - 0.2);
      for (n = 0; n < (cw * ch) / 30; n++) {
        c.fillStyle = rnd() < 0.5 ? "rgba(30,70,20,0.10)" : "rgba(140,190,90,0.06)";
        c.fillRect(rnd() * cw, rnd() * ch, 2, 3 + rnd() * 4);
      }
      // çim: biçme çizgileri (çizgiler ayrı tuvalde, çim şeridiyle maskelenir)
      var cv2 = document.createElement("canvas");
      cv2.width = cw;
      cv2.height = ch;
      var c2 = cv2.getContext("2d");
      c2.fillStyle = look.fair[0];
      c2.fillRect(0, 0, cw, ch);
      World.segs.forEach(function (g) {
        var L = g.L, fx = g.dx / L, fz = g.dz / L, rx = -fz, rz = fx;
        var Wd2 = LV.hw + 3;
        for (var s = -6, k = 0; s < L + 6; s += 4.5, k++) {
          if (k % 2) continue;
          var ax = g.ax + fx * s, az = g.az + fz * s;
          c2.fillStyle = look.fair[1];
          c2.beginPath();
          c2.moveTo(X(ax - rx * Wd2), Z(az - rz * Wd2));
          c2.lineTo(X(ax + rx * Wd2), Z(az + rz * Wd2));
          c2.lineTo(X(ax + rx * Wd2 + fx * 4.5), Z(az + rz * Wd2 + fz * 4.5));
          c2.lineTo(X(ax - rx * Wd2 + fx * 4.5), Z(az - rz * Wd2 + fz * 4.5));
          c2.closePath();
          c2.fill();
        }
      });
      c2.globalCompositeOperation = "destination-in";
      c2.strokeStyle = "#000";
      strokePath(c2, World.segs, LV.hw * 2);
      c.strokeStyle = "rgba(0,0,0,0.10)";
      strokePath(c, World.segs, LV.hw * 2 + 0.7);
      c.drawImage(cv2, 0, 0);
      // atış başı (tee) dikdörtgeni
      var g0 = World.segs[0], f0x = g0.dx / g0.L, f0z = g0.dz / g0.L;
      c.save();
      c.translate(X(0), Z(0));
      c.rotate(Math.atan2(f0z, f0x) + Math.PI / 2);
      c.fillStyle = look.green[0];
      c.fillRect(-2.6 * ppm, -2.2 * ppm, 5.2 * ppm, 4.4 * ppm);
      c.restore();
      // yeşil
      var gl = LV.goal;
      c.fillStyle = "rgba(0,0,0,0.10)";
      c.beginPath();
      c.arc(X(gl.x), Z(gl.z), (GREEN_R + 0.9) * ppm, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = look.fair[0];
      c.beginPath();
      c.arc(X(gl.x), Z(gl.z), (GREEN_R + 0.6) * ppm, 0, Math.PI * 2);
      c.fill();
      c.save();
      c.beginPath();
      c.arc(X(gl.x), Z(gl.z), GREEN_R * ppm, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = look.green[0];
      c.fillRect(0, 0, cw, ch);
      c.translate(X(gl.x), Z(gl.z));
      c.rotate(gl.yaw);
      c.fillStyle = look.green[1];
      for (var s2 = -GREEN_R; s2 < GREEN_R; s2 += 3) c.fillRect(-GREEN_R * ppm, s2 * ppm, GREEN_R * 2 * ppm, 1.5 * ppm);
      c.restore();
      // kum havuzları
      LV.sands.forEach(function (sd) {
        c.save();
        c.translate(X(sd.x), Z(sd.z));
        c.rotate(sd.yaw);
        c.scale(sd.rx * ppm, sd.rz * ppm);
        c.beginPath();
        c.arc(0, 0, 1.08, 0, Math.PI * 2);
        c.fillStyle = "#c9b27a";
        c.fill();
        c.beginPath();
        c.arc(0, 0, 1, 0, Math.PI * 2);
        var sg = c.createRadialGradient(-0.2, -0.3, 0.1, 0, 0, 1);
        sg.addColorStop(0, "#f3e2b4");
        sg.addColorStop(1, "#e2cb92");
        c.fillStyle = sg;
        c.fill();
        c.restore();
        for (var q = 0; q < sd.rx * sd.rz * 60; q++) {
          var aa = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.95;
          var lx = Math.cos(aa) * rr * sd.rx, lz = Math.sin(aa) * rr * sd.rz;
          var cs = Math.cos(sd.yaw), sn = Math.sin(sd.yaw);
          c.fillStyle = rnd() < 0.5 ? "rgba(255,255,255,0.25)" : "rgba(120,90,40,0.18)";
          c.fillRect(X(sd.x + lx * cs - lz * sn), Z(sd.z + lx * sn + lz * cs), 1.5, 1.5);
        }
      });
      // göl dipleri (su yüzeyinin altında koyu)
      World.ponds.forEach(function (p) {
        c.save();
        c.translate(X(p.x), Z(p.z));
        c.rotate(p.yaw);
        c.scale(p.rx * ppm, p.rz * ppm);
        c.beginPath();
        c.arc(0, 0, 1.3, 0, Math.PI * 2);
        if (p.isl) c.arc(0, 0, (p.isl + 0.6) / p.rx, 0, Math.PI * 2, true);
        c.fillStyle = "#5d6b3c";
        c.fill();
        c.beginPath();
        c.arc(0, 0, 1.1, 0, Math.PI * 2);
        if (p.isl) c.arc(0, 0, (p.isl + 1.2) / p.rx, 0, Math.PI * 2, true);
        c.fillStyle = "#3b4a33";
        c.fill();
        c.restore();
      });
    });
    return t;
  }

  /** Dış alanın (aut bölgesinin ötesi) mekâna göre boyanması. */
  function outerPaint(c, X, Z, ppm, B, rnd, strokePath) {
    var ob = LV.hw + ROUGH;
    var bound = World.bound;
    var z = LV.zone;
    if (z === "mahalle") {
      c.strokeStyle = "#c7c2b8";
      strokePath(c, bound, (ob + 9) * 2);
      c.strokeStyle = "#4a4e55";
      strokePath(c, bound, (ob + 7.5) * 2);
      c.strokeStyle = "#c7c2b8";
      strokePath(c, bound, (ob + 1.5) * 2);
      c.strokeStyle = "rgba(255,255,255,0.7)";
      c.setLineDash([3 * ppm, 3 * ppm]);
      strokePath(c, bound, 0.01);
      c.setLineDash([]);
    } else if (z === "park") {
      c.strokeStyle = "#d8c7a0";
      strokePath(c, bound, (ob + 4.2) * 2);
      c.strokeStyle = "#4a8a3a";
      strokePath(c, bound, (ob + 2.4) * 2);
    } else if (z === "sahil") {
      c.strokeStyle = "#cfe0a0";
      strokePath(c, bound, (ob + 2) * 2);
    } else if (z === "liman") {
      c.strokeStyle = "#7d858c";
      strokePath(c, bound, (ob + 3) * 2);
      c.strokeStyle = "#f2c230";
      strokePath(c, bound, (ob + 2.6) * 2);
      c.strokeStyle = "#7d858c";
      strokePath(c, bound, (ob + 2.3) * 2);
    } else if (z === "kir") {
      // tarla parselleri
      for (var n = 0; n < 60; n++) {
        var px = B.x0 + rnd() * (B.x1 - B.x0), pz = B.z0 + rnd() * (B.z1 - B.z0);
        c.save();
        c.translate(X(px), Z(pz));
        c.rotate(rnd() * 0.5 - 0.25);
        var cols = ["#9aa94a", "#b8a85a", "#7e9a3c", "#c9b36a", "#6f8f35"];
        c.fillStyle = cols[(rnd() * cols.length) | 0];
        c.fillRect(0, 0, (16 + rnd() * 30) * ppm, (12 + rnd() * 26) * ppm);
        c.fillStyle = "rgba(0,0,0,0.06)";
        for (var r2i = 0; r2i < 10; r2i++) c.fillRect(0, r2i * 2.4 * ppm, 40 * ppm, 0.5 * ppm);
        c.restore();
      }
      c.strokeStyle = "#5a8f36";
      strokePath(c, bound, (ob + 3) * 2);
    } else if (z === "stadyum") {
      c.strokeStyle = "#b5523b";
      strokePath(c, bound, (ob + 7) * 2);
      c.strokeStyle = "rgba(255,255,255,0.8)";
      strokePath(c, bound, (ob + 5.2) * 2);
      c.strokeStyle = "#b5523b";
      strokePath(c, bound, (ob + 5) * 2);
      c.strokeStyle = "#2f8a3a";
      strokePath(c, bound, (ob + 1.5) * 2);
    }
  }

  function buildWater() {
    var nrm = waterNormal();
    World.ponds.forEach(function (p) {
      var g = new T.CircleGeometry(1, 64);
      var m = new T.MeshPhysicalMaterial({ color: 0x1d6f93, roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.9, normalMap: nrm, normalScale: new T.Vector2(0.3, 0.3), envMapIntensity: 1.4, clearcoat: 1, clearcoatRoughness: 0.05 });
      var w = new T.Mesh(g, m);
      w.rotation.x = -Math.PI / 2;
      w.rotation.z = -p.yaw;
      w.scale.set(p.rx * 1.42, p.rz * 1.42, 1);
      w.position.set(p.x, p.wl, p.z);
      w.receiveShadow = true;
      SC.root.add(w);
      SC.water.push(m);
    });
    if (seaSide()) {
      var sm = new T.MeshPhysicalMaterial({ color: 0x1a6c95, roughness: 0.08, metalness: 0.05, normalMap: nrm, normalScale: new T.Vector2(0.4, 0.4), envMapIntensity: 1.3, clearcoat: 1, clearcoatRoughness: 0.08 });
      nrm.repeat.set(1, 1);
      var sea = new T.Mesh(new T.PlaneGeometry(2600, 2600), sm);
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, SEA_Y, (World.grid.z0 + World.grid.nz * CELL * 0.5));
      SC.root.add(sea);
      SC.water.push(sm);
    }
  }

  function cyl(r0, r1, h, mat, seg) {
    var m = new T.Mesh(new T.CylinderGeometry(r0, r1, h, seg || 12), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  function buildGoal() {
    var g = World.goal;
    var grp = new T.Group();
    grp.position.set(g.x, g.y, g.z);
    // yerel: +x sağ (u), −z ileri (içeri, f) → rotation.y = −yaw
    grp.rotation.y = -LV.goal.yaw;
    var white = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.1 });
    var hw2 = g.w / 2, PR = 0.06;
    var postL = cyl(PR, PR, g.h, white);
    postL.position.set(-hw2, g.h / 2, 0);
    var postR = postL.clone();
    postR.position.x = hw2;
    var bar = cyl(PR, PR, g.w + PR * 2, white);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, g.h, 0);
    grp.add(postL, postR, bar);
    var thin = new T.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.5 });
    [-hw2, hw2].forEach(function (x) {
      var top = cyl(0.025, 0.025, g.d, thin, 6);
      top.rotation.x = Math.PI / 2;
      top.position.set(x, g.h, -g.d / 2);
      var back = cyl(0.025, 0.025, g.h, thin, 6);
      back.position.set(x, g.h / 2, -g.d);
      grp.add(top, back);
    });
    var bb = cyl(0.025, 0.025, g.w, thin, 6);
    bb.rotation.z = Math.PI / 2;
    bb.position.set(0, 0.03, -g.d);
    grp.add(bb);
    var nt = netTex().clone();
    nt.needsUpdate = true;
    var netMat = function (rx, ry) {
      var t = nt.clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return new T.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.25, side: T.DoubleSide, roughness: 0.8 });
    };
    var back = new T.Mesh(new T.PlaneGeometry(g.w, g.h), netMat(g.w * 4, g.h * 4));
    back.position.set(0, g.h / 2, -g.d);
    var top2 = new T.Mesh(new T.PlaneGeometry(g.w, g.d), netMat(g.w * 4, g.d * 4));
    top2.rotation.x = -Math.PI / 2;
    top2.position.set(0, g.h, -g.d / 2);
    var sideG = new T.PlaneGeometry(g.d, g.h);
    var sL = new T.Mesh(sideG, netMat(g.d * 4, g.h * 4));
    sL.rotation.y = Math.PI / 2;
    sL.position.set(-hw2, g.h / 2, -g.d / 2);
    var sR = sL.clone();
    sR.position.x = hw2;
    [back, top2, sL, sR].forEach(function (m) {
      m.castShadow = true;
      grp.add(m);
    });
    // bayrak direği (uzaktan görünür işaret)
    var pole = cyl(0.035, 0.035, 3.6, new T.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }), 8);
    pole.position.set(hw2 + 1.3, 1.8, 0.4);
    var fm = new T.MeshStandardMaterial({ map: flagTex(LV.level), side: T.DoubleSide, roughness: 0.7 });
    // arkadan bakınca numara ters okunmasın
    fm.onBeforeCompile = function (sh) {
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <map_fragment>",
        "vec2 fuv = vMapUv; if (!gl_FrontFacing) fuv.x = 1.0 - fuv.x;\nvec4 sampledDiffuseColor = texture2D(map, fuv);\ndiffuseColor *= sampledDiffuseColor;",
      );
    };
    var flag = new T.Mesh(new T.PlaneGeometry(1.1, 0.7, 8, 2), fm);
    flag.position.set(hw2 + 1.3 + 0.56, 3.2, 0.4);
    flag.castShadow = true;
    grp.add(pole, flag);
    SC.flag = flag;
    SC.flagBase = flag.geometry.attributes.position.array.slice();
    SC.root.add(grp);
    SC.goal = grp;
  }

  function buildObstacles(look, rnd) {
    // duvarlar
    LV.walls.forEach(function (w) {
      var base = heightRaw(World, w.x, w.z);
      var bt = brickTex().clone();
      bt.needsUpdate = true;
      bt.repeat.set(w.len / 1.6, (w.h + 0.6) / 0.8);
      var m = new T.Mesh(new T.BoxGeometry(w.len, w.h + 0.6, 0.44), new T.MeshStandardMaterial({ map: bt, roughness: 0.85 }));
      m.position.set(w.x, base - 0.6 + (w.h + 0.6) / 2, w.z);
      m.rotation.y = -w.yaw;
      m.castShadow = m.receiveShadow = true;
      var cap = new T.Mesh(new T.BoxGeometry(w.len + 0.1, 0.1, 0.56), new T.MeshStandardMaterial({ color: 0xd9d4c9, roughness: 0.7 }));
      cap.position.set(0, (w.h + 0.6) / 2 + 0.05, 0);
      cap.castShadow = true;
      m.add(cap);
      SC.root.add(m);
    });
    // ağaçlar (çarpışmalı)
    LV.trees.forEach(function (t) {
      addTree(t.x, t.z, t.h, t.c, t.r, look.trees, rnd, SC.root);
    });
    // hareketli bariyerler
    World.movers.forEach(function (mv) {
      var m = mv.m, base = heightRaw(World, m.x, m.z);
      var grp = new T.Group();
      grp.position.set(m.x, base, m.z);
      grp.rotation.y = -m.yaw;
      var rail = new T.Mesh(new T.BoxGeometry(m.amp * 2 + m.w + 1, 0.08, 0.5), new T.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.6, roughness: 0.4 }));
      rail.position.y = 0.04;
      rail.receiveShadow = true;
      grp.add(rail);
      var st = stripeTex().clone();
      st.needsUpdate = true;
      st.repeat.set(m.w / 1.2, 1);
      var panel = new T.Mesh(new T.BoxGeometry(m.w, m.h, 0.36), [
        new T.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }),
        new T.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }),
        new T.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }),
        new T.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5 }),
        new T.MeshStandardMaterial({ map: st, roughness: 0.45 }),
        new T.MeshStandardMaterial({ map: st, roughness: 0.45 }),
      ]);
      panel.position.y = m.h / 2 + 0.05;
      panel.castShadow = true;
      var lamp = new T.Mesh(new T.SphereGeometry(0.12, 12, 8), new T.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 1.6 }));
      lamp.position.set(0, m.h / 2 + 0.14, 0);
      panel.add(lamp);
      grp.add(panel);
      SC.root.add(grp);
      SC.movers.push({ mv: mv, panel: panel, lamp: lamp });
    });
  }

  var treeGeo = null;
  function addTree(x, z, h, c, r, cols, rnd, parent) {
    if (!treeGeo) treeGeo = { trunk: new T.CylinderGeometry(0.7, 1, 1, 9), leaf: new T.IcosahedronGeometry(1, 2) };
    var base = heightRaw(World, x, z);
    var grp = new T.Group();
    grp.position.set(x, base, z);
    var trunk = new T.Mesh(treeGeo.trunk, new T.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.95 }));
    trunk.scale.set(r, h * 0.66, r);
    trunk.position.y = h * 0.33;
    trunk.castShadow = true;
    grp.add(trunk);
    var col = new T.Color(cols[(rnd() * cols.length) | 0]);
    for (var k = 0; k < 4; k++) {
      var lm = new T.MeshStandardMaterial({ color: col.clone().offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.08), roughness: 0.85 });
      var leaf = new T.Mesh(treeGeo.leaf, lm);
      var s = c * (k === 0 ? 0.95 : 0.6 + rnd() * 0.25);
      leaf.scale.set(s, s * 0.85, s);
      leaf.position.set(k === 0 ? 0 : (rnd() - 0.5) * c * 1.1, h * 0.72 + (k === 0 ? 0 : (rnd() - 0.2) * c * 0.8), k === 0 ? 0 : (rnd() - 0.5) * c * 1.1);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      grp.add(leaf);
    }
    parent.add(grp);
    return grp;
  }

  /** Aut kazıkları: beyaz, iki kenar boyunca. */
  function buildStakes() {
    var pts = [];
    var ob = LV.hw + ROUGH;
    World.bound.forEach(function (g, gi) {
      var L = g.L, fx = g.dx / L, fz = g.dz / L, rx = -fz, rz = fx;
      for (var s = 0; s < L; s += 7) {
        [-1, 1].forEach(function (side) {
          var x = g.ax + fx * s + rx * ob * side, z = g.az + fz * s + rz * ob * side;
          // başka parçaya daha yakınsa (viraj içi) atla
          if (along(World, x, z, World.bound).lat < ob - 0.5) return;
          pts.push([x, z]);
        });
      }
      if (gi === World.bound.length - 1) {
        for (var a = -1; a <= 1.001; a += 0.25) {
          var ex = g.ax + g.dx + (fx * Math.cos(a * 1.4) + rx * Math.sin(a * 1.4)) * ob;
          var ez = g.az + g.dz + (fz * Math.cos(a * 1.4) + rz * Math.sin(a * 1.4)) * ob;
          pts.push([ex, ez]);
        }
      }
    });
    var geo = new T.CylinderGeometry(0.05, 0.05, 1, 8);
    geo.translate(0, 0.5, 0);
    var mesh = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: 0x333333 }), pts.length);
    var m4 = new T.Matrix4();
    pts.forEach(function (p, i) {
      m4.makeTranslation(p[0], heightRaw(World, p[0], p[1]) - 0.1, p[1]);
      mesh.setMatrixAt(i, m4);
    });
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    SC.root.add(mesh);
    // tee işaretleri
    var g0 = World.segs[0], rx0 = -g0.dz / g0.L, rz0 = g0.dx / g0.L;
    [-1, 1].forEach(function (s) {
      var tm = new T.Mesh(new T.SphereGeometry(0.16, 16, 10), new T.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }));
      tm.position.set(rx0 * 2.2 * s, heightRaw(World, rx0 * 2.2 * s, rz0 * 2.2 * s) + 0.1, rz0 * 2.2 * s);
      tm.castShadow = true;
      SC.root.add(tm);
    });
  }

  /* ─────────── mekân dekoru ─────────── */

  /** Aut çizgisinin dışında, yol boyunca yerleşim noktaları. */
  function sidePoints(rnd, off0, off1, spacing, sides) {
    var out = [];
    var ob = LV.hw + ROUGH;
    World.bound.forEach(function (g) {
      var L = g.L, fx = g.dx / L, fz = g.dz / L, rx = -fz, rz = fx;
      for (var s = rnd() * spacing; s < L; s += spacing * (0.7 + rnd() * 0.6)) {
        (sides || [-1, 1]).forEach(function (side) {
          var off = ob + off0 + rnd() * (off1 - off0);
          var x = g.ax + fx * s + rx * off * side, z = g.az + fz * s + rz * off * side;
          var a = alongSigned(x, z);
          if (a.lat < ob + off0 - 0.5) return;
          out.push({ x: x, z: z, side: side, face: Math.atan2(-rx * side, -rz * side), h: Math.atan2(fx, -fz) });
        });
      }
    });
    return out;
  }

  function instanced(geo, mat, list, setup, shadow) {
    if (!list.length) return null;
    var mesh = new T.InstancedMesh(geo, mat, list.length);
    var m4 = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3(), e = new T.Euler();
    var col = new T.Color();
    list.forEach(function (it, i) {
      var o = setup(it, i);
      p.set(o.x, o.y, o.z);
      e.set(0, o.ry || 0, 0);
      q.setFromEuler(e);
      s.set(o.sx, o.sy, o.sz);
      m4.compose(p, q, s);
      mesh.setMatrixAt(i, m4);
      if (o.color) mesh.setColorAt(i, col.set(o.color));
    });
    mesh.castShadow = shadow !== false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // örnekler geniş alana yayılır
    SC.root.add(mesh);
    return mesh;
  }

  /** Örneklenmiş dekor ağaçları (çarpışmasız, aut ötesi). */
  function decoTrees(list, cols, kind) {
    if (!list.length) return;
    var trunkG = new T.CylinderGeometry(0.7, 1, 1, 7);
    trunkG.translate(0, 0.5, 0);
    var leafG = kind === "poplar" ? new T.ConeGeometry(1, 1, 10) : new T.IcosahedronGeometry(1, 1);
    leafG.translate(0, kind === "poplar" ? 0.5 : 0, 0);
    instanced(trunkG, new T.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.95 }), list, function (t) {
      return { x: t.x, y: t.y - 0.2, z: t.z, sx: t.r, sy: t.h * 0.6, sz: t.r };
    });
    var leafMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: kind !== "poplar" });
    instanced(leafG, leafMat, list, function (t) {
      return kind === "poplar"
        ? { x: t.x, y: t.y + t.h * 0.25, z: t.z, sx: t.c * 0.55, sy: t.h * 0.85, sz: t.c * 0.55, color: t.col }
        : { x: t.x, y: t.y + t.h * 0.7, z: t.z, sx: t.c, sy: t.c * 0.9, sz: t.c, ry: t.ry, color: t.col };
    });
    if (kind !== "poplar") {
      instanced(leafG, leafMat, list, function (t) {
        return { x: t.x + t.c * 0.45, y: t.y + t.h * 0.7 + t.c * 0.35, z: t.z - t.c * 0.2, sx: t.c * 0.66, sy: t.c * 0.6, sz: t.c * 0.66, ry: t.ry, color: t.col2 };
      });
    }
  }
  function treeList(rnd, pts, cols, hmin, hvar) {
    return pts.map(function (p) {
      var c1 = new T.Color(cols[(rnd() * cols.length) | 0]);
      return {
        x: p.x, z: p.z, y: outerHeight(p.x, p.z), r: 0.25 + rnd() * 0.15, h: hmin + rnd() * hvar, c: 1.8 + rnd() * 1.6, ry: rnd() * 6,
        col: "#" + c1.getHexString(), col2: "#" + c1.clone().offsetHSL(0, 0, 0.06).getHexString(),
      };
    });
  }

  function buildDecor(look, rnd) {
    var z = LV.zone;
    var sea = seaSide();
    var land = sea ? [-sea] : [-1, 1];
    if (z === "park") {
      decoTrees(treeList(rnd, sidePoints(rnd, 3, 30, 5, [-1, 1]), look.trees, 6, 5), look.trees);
      benches(rnd);
      hedges(rnd);
    } else if (z === "mahalle") {
      houses(rnd);
      decoTrees(treeList(rnd, sidePoints(rnd, 3.5, 5, 13, [-1, 1]), look.trees, 5, 2), look.trees);
    } else if (z === "sahil") {
      palms(rnd, sidePoints(rnd, 4, 26, 8, land));
      umbrellas(rnd, sidePoints(rnd, 3, 14, 9, [sea]));
    } else if (z === "liman") {
      containers(rnd, sidePoints(rnd, 6, 26, 9, land));
      cranes(rnd);
    } else if (z === "kir") {
      decoTrees(treeList(rnd, sidePoints(rnd, 4, 40, 7, [-1, 1]), look.trees, 8, 6), look.trees, "poplar");
      decoTrees(treeList(rnd, sidePoints(rnd, 10, 50, 14, [-1, 1]), look.trees, 5, 3), look.trees);
      fences(rnd);
      bales(rnd);
    } else if (z === "stadyum") {
      stands();
    }
    if (LV.night) lamps(rnd);
    // uzak tepeler / ufuk
    var hillMat = new T.MeshStandardMaterial({ color: new T.Color(z === "sahil" || z === "liman" ? "#6f8f6a" : "#4f7f45").multiplyScalar(LV.night ? 0.5 : 1), roughness: 1, flatShading: true });
    var cx = (World.grid.x0 + World.grid.nx * CELL * 0.5), cz = (World.grid.z0 + World.grid.nz * CELL * 0.5);
    for (var k = 0; k < 14; k++) {
      var a = (k / 14) * Math.PI * 2 + rnd() * 0.3;
      var dx = Math.sin(a), dz = -Math.cos(a);
      if (sea && dx * sea > 0.25) continue;
      if (z === "stadyum") break;
      var hm = new T.Mesh(new T.IcosahedronGeometry(1, 2), hillMat);
      var dist = 420 + rnd() * 120;
      hm.position.set(cx + dx * dist, -20, cz + dz * dist);
      hm.scale.set(120 + rnd() * 90, 40 + rnd() * 50, 90 + rnd() * 60);
      SC.root.add(hm);
    }
  }

  function benches(rnd) {
    var pts = sidePoints(rnd, 1.5, 2.5, 26);
    var wood = new T.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
    pts.forEach(function (p) {
      var b = new T.Group();
      var seat = new T.Mesh(new T.BoxGeometry(1.6, 0.08, 0.45), wood);
      seat.position.y = 0.45;
      var back = new T.Mesh(new T.BoxGeometry(1.6, 0.4, 0.06), wood);
      back.position.set(0, 0.75, 0.2);
      var leg = new T.MeshStandardMaterial({ color: 0x374151, metalness: 0.5, roughness: 0.5 });
      [-0.7, 0.7].forEach(function (x) {
        var l = new T.Mesh(new T.BoxGeometry(0.06, 0.45, 0.45), leg);
        l.position.set(x, 0.22, 0);
        b.add(l);
      });
      b.add(seat, back);
      b.position.set(p.x, outerHeight(p.x, p.z), p.z);
      b.rotation.y = -p.h + (p.side > 0 ? Math.PI / 2 : -Math.PI / 2);
      b.traverse(function (o) {
        o.castShadow = true;
      });
      SC.root.add(b);
    });
  }
  function hedges(rnd) {
    var pts = sidePoints(rnd, 8, 9, 6);
    instanced(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0x2f6b2a, roughness: 0.9 }), pts, function (p) {
      return { x: p.x, y: outerHeight(p.x, p.z) + 0.5, z: p.z, sx: 6.5, sy: 1.1 + rnd() * 0.2, sz: 1.1, ry: -p.h + Math.PI / 2 };
    });
  }
  function houses(rnd) {
    var pts = sidePoints(rnd, 12, 16, 11);
    var walls = ["#f1e3c8", "#e9c9a5", "#d7e3ea", "#f3d1c8", "#e8e1d0", "#cfe0c8"];
    var roofs = ["#b6553a", "#9c4a34", "#7b5d4a", "#a44c3c"];
    pts.forEach(function (p, i) {
      var w = 7 + rnd() * 4, d = 7 + rnd() * 3, h = 5.5 + Math.floor(rnd() * 3) * 2.8;
      var key = "h" + (i % 6);
      var ft = facadeTex(key, walls[i % walls.length], LV.night ? "#ffd98a" : "#7fb2d6").clone();
      ft.needsUpdate = true;
      ft.repeat.set(Math.round(w / 3.2), Math.round(h / 2.8));
      var mat = new T.MeshStandardMaterial({ map: ft, roughness: 0.85, emissive: LV.night ? 0x332200 : 0x000000 });
      var body = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
      var y0 = outerHeight(p.x, p.z);
      body.position.set(p.x, y0 + h / 2 - 0.3, p.z);
      body.rotation.y = -p.h;
      body.castShadow = body.receiveShadow = true;
      var roof = new T.Mesh(new T.ConeGeometry(Math.max(w, d) * 0.75, 2.6, 4), new T.MeshStandardMaterial({ color: roofs[(rnd() * roofs.length) | 0], roughness: 0.8, flatShading: true }));
      roof.position.y = h / 2 + 1.3;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      roof.castShadow = true;
      body.add(roof);
      SC.root.add(body);
    });
  }
  /** Palmiyeler: gövde ve yapraklar iki örneklenmiş ağda (çizim çağrısı sabit). */
  function palms(rnd, pts) {
    if (!pts.length) return;
    var trunkG = new T.CylinderGeometry(0.17, 0.26, 1, 7);
    trunkG.translate(0, 0.5, 0);
    var leafG = new T.ConeGeometry(0.5, 3.2, 4, 1, true);
    leafG.translate(0, 1.6, 0);
    leafG.scale(1, 1, 0.25);
    var trunks = new T.InstancedMesh(trunkG, new T.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.9 }), pts.length);
    var leaves = new T.InstancedMesh(leafG, new T.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 0.8, side: T.DoubleSide, flatShading: true }), pts.length * 7);
    var base = new T.Matrix4(), loc = new T.Matrix4(), out = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3();
    var col = new T.Color();
    pts.forEach(function (p, i) {
      var h = 6 + rnd() * 3, lean = (rnd() - 0.5) * 0.35;
      e.set(0, rnd() * 6, lean, "YXZ");
      q.setFromEuler(e);
      v.set(p.x, outerHeight(p.x, p.z), p.z);
      base.compose(v, q, sc.set(1, 1, 1));
      out.copy(base).multiply(loc.makeScale(1, h, 1));
      trunks.setMatrixAt(i, out);
      for (var j = 0; j < 7; j++) {
        e.set(0, (j / 7) * Math.PI * 2 + rnd() * 0.3, 1.2 + rnd() * 0.35, "YXZ");
        q.setFromEuler(e);
        loc.compose(v.set(0, h, 0), q, sc.set(1, 0.85 + rnd() * 0.3, 1));
        out.copy(base).multiply(loc);
        leaves.setMatrixAt(i * 7 + j, out);
        leaves.setColorAt(i * 7 + j, col.setHSL(0.3 + rnd() * 0.05, 0.5, 0.75 + rnd() * 0.2));
      }
    });
    [trunks, leaves].forEach(function (m) {
      m.castShadow = true;
      m.frustumCulled = false;
      SC.root.add(m);
    });
  }
  function umbrellas(rnd, pts) {
    var cols = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xf97316];
    pts.forEach(function (p) {
      var y = outerHeight(p.x, p.z);
      if (y < SEA_Y + 0.3) return;
      var g = new T.Group();
      var pole = cyl(0.03, 0.03, 2.3, new T.MeshStandardMaterial({ color: 0xf8fafc }), 6);
      pole.position.y = 1.15;
      var top = new T.Mesh(new T.ConeGeometry(1.4, 0.55, 12), new T.MeshStandardMaterial({ color: cols[(rnd() * cols.length) | 0], roughness: 0.6, flatShading: true }));
      top.position.y = 2.3;
      top.castShadow = true;
      var towel = new T.Mesh(new T.BoxGeometry(0.8, 0.02, 1.8), new T.MeshStandardMaterial({ color: cols[(rnd() * cols.length) | 0] }));
      towel.position.set(0.9, 0.02, 0.4);
      g.add(pole, top, towel);
      g.position.set(p.x, y, p.z);
      g.rotation.y = rnd() * 6;
      SC.root.add(g);
    });
  }
  function containers(rnd, pts) {
    var cols = ["#c0392b", "#1f6fb2", "#2e8b57", "#e67e22", "#7f8c8d", "#8e44ad"];
    var list = [];
    pts.forEach(function (p) {
      var stack = 1 + Math.floor(rnd() * 3);
      for (var k = 0; k < stack; k++) list.push({ x: p.x, z: p.z, y: outerHeight(p.x, p.z) + 1.3 + k * 2.6, ry: -p.h + (rnd() < 0.5 ? 0 : Math.PI / 2), ci: (rnd() * cols.length) | 0 });
    });
    cols.forEach(function (c, ci) {
      var sub = list.filter(function (o) {
        return o.ci === ci;
      });
      var t = containerTex("c" + ci, c);
      instanced(new T.BoxGeometry(6, 2.6, 2.45), new T.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0.3 }), sub, function (o) {
        return { x: o.x, y: o.y, z: o.z, sx: 1, sy: 1, sz: 1, ry: o.ry };
      });
    });
  }
  function cranes(rnd) {
    var pts = sidePoints(rnd, 24, 26, 45, [seaSide()]);
    var mat = new T.MeshStandardMaterial({ color: 0xf2a516, roughness: 0.5, metalness: 0.4 });
    pts.slice(0, 4).forEach(function (p) {
      var g = new T.Group();
      [-2.5, 2.5].forEach(function (a) {
        [-2.5, 2.5].forEach(function (b) {
          var leg = new T.Mesh(new T.BoxGeometry(0.6, 22, 0.6), mat);
          leg.position.set(a, 11, b);
          leg.castShadow = true;
          g.add(leg);
        });
      });
      var boom = new T.Mesh(new T.BoxGeometry(1.2, 1.4, 36), mat);
      boom.position.set(0, 22, -6);
      boom.castShadow = true;
      g.add(boom);
      var cab = new T.Mesh(new T.BoxGeometry(3, 2.4, 3), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
      cab.position.set(0, 20.5, 2);
      g.add(cab);
      g.position.set(p.x, outerHeight(p.x, p.z), p.z);
      g.rotation.y = p.face;
      SC.root.add(g);
    });
  }
  function fences(rnd) {
    var pts = sidePoints(rnd, 2.2, 2.4, 2.5);
    instanced(new T.BoxGeometry(0.12, 1, 0.12), new T.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 0.9 }), pts, function (p) {
      return { x: p.x, y: outerHeight(p.x, p.z) + 0.5, z: p.z, sx: 1, sy: 1, sz: 1 };
    });
    instanced(new T.BoxGeometry(1, 0.08, 0.06), new T.MeshStandardMaterial({ color: 0xa07a52, roughness: 0.9 }), pts, function (p) {
      return { x: p.x, y: outerHeight(p.x, p.z) + 0.75, z: p.z, sx: 2.6, sy: 1, sz: 1, ry: -p.h + Math.PI / 2 };
    });
  }
  function bales(rnd) {
    var pts = sidePoints(rnd, 12, 40, 16);
    var g = new T.CylinderGeometry(0.75, 0.75, 1.3, 16);
    g.rotateZ(Math.PI / 2);
    instanced(g, new T.MeshStandardMaterial({ color: 0xd9b45a, roughness: 1 }), pts, function (p) {
      return { x: p.x, y: outerHeight(p.x, p.z) + 0.72, z: p.z, sx: 1, sy: 1, sz: 1, ry: rnd() * 6 };
    });
  }
  function stands() {
    var ob = LV.hw + ROUGH;
    var crowd = G3.crowdTexture ? G3.crowdTexture({ primary: "#15803D", secondary: "#F8FAFC" }, { primary: "#5B3DF5", secondary: "#FACC15" }) : null;
    World.bound.forEach(function (g) {
      var L = g.L, fx = g.dx / L, fz = g.dz / L, rx = -fz, rz = fx;
      var yaw = Math.atan2(fx, -fz);
      [-1, 1].forEach(function (side) {
        var off = ob + 11;
        var cx = g.ax + g.dx / 2 + rx * off * side, cz = g.az + g.dz / 2 + rz * off * side;
        var t = crowd ? crowd.clone() : null;
        if (t) {
          t.needsUpdate = true;
          t.repeat.set(3, L / 8);
          t.rotation = Math.PI / 2;
        }
        var st = new T.Mesh(new T.BoxGeometry(14, 1, L + 2), new T.MeshStandardMaterial({ map: t, color: t ? 0xffffff : 0x334155, roughness: 0.9 }));
        st.position.set(cx + rx * side * 5, 5, cz + rz * side * 5);
        // tribün eğimi: dışa doğru yükselir
        st.rotation.set(0, -yaw, 0);
        st.rotateZ(0.6 * side);
        st.receiveShadow = true;
        SC.root.add(st);
        var board = new T.Mesh(new T.BoxGeometry(0.15, 0.9, L), new T.MeshStandardMaterial({ color: 0x111827, emissive: 0x16a34a, emissiveIntensity: 0.6 }));
        board.position.set(g.ax + g.dx / 2 + rx * (ob + 4.5) * side, 0.45, g.az + g.dz / 2 + rz * (ob + 4.5) * side);
        board.rotation.y = -yaw;
        SC.root.add(board);
      });
    });
    // ışık kuleleri
    var glow = K.glowTexture();
    var B = terrainBounds();
    [[B.x0 + 40, B.z0 + 40], [B.x1 - 40, B.z0 + 40], [B.x0 + 40, B.z1 - 40], [B.x1 - 40, B.z1 - 40]].forEach(function (c) {
      var pole = cyl(0.4, 0.6, 34, new T.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.6, roughness: 0.4 }), 8);
      pole.position.set(c[0], 17, c[1]);
      SC.root.add(pole);
      var sp = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xfff4d6, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      sp.scale.set(26, 26, 1);
      sp.position.set(c[0], 34.5, c[1]);
      SC.root.add(sp);
    });
  }
  function lamps(rnd) {
    if (LV.zone === "stadyum") return;
    var pts = sidePoints(rnd, 1.2, 1.4, 22);
    var glow = K.glowTexture();
    var poleMat = new T.MeshStandardMaterial({ color: 0x374151, metalness: 0.6, roughness: 0.4 });
    pts.forEach(function (p) {
      var y = outerHeight(p.x, p.z);
      var pole = cyl(0.06, 0.08, 4.5, poleMat, 6);
      pole.position.set(p.x, y + 2.25, p.z);
      SC.root.add(pole);
      var bulb = new T.Mesh(new T.SphereGeometry(0.2, 10, 8), new T.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffd98a, emissiveIntensity: 2 }));
      bulb.position.set(p.x, y + 4.5, p.z);
      SC.root.add(bulb);
      var sp = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xffd98a, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.8 }));
      sp.scale.set(5, 5, 1);
      sp.position.set(p.x, y + 4.5, p.z);
      SC.root.add(sp);
    });
  }

  /* ─────────── oyuncu ─────────── */

  function aimDir() {
    return { fx: Math.sin(aimYaw), fz: -Math.cos(aimYaw), rx: Math.cos(aimYaw), rz: Math.sin(aimYaw) };
  }
  /** Oyuncu topun arkasında, biraz solunda (sağ ayakla vurur). */
  function placeKicker() {
    if (!kicker) return;
    kicker.anim = null;
    K.rest(kicker.a);
  }
  function kickerStand(d, back, left) {
    return { x: ball.x - d.fx * back - d.rx * left, z: ball.z - d.fz * back - d.rz * left };
  }
  function startKickAnim(shot) {
    if (!kicker) return;
    kicker.anim = { t: 0, yaw: shot.yaw, power: shot.power, loft: shot.loft };
  }
  function poseKicker(dt) {
    if (!kicker) return;
    var a = kicker.a, J = a.J, root = a.root;
    var vis = state === "aim" || state === "kick" || (state === "fly" && kicker.anim && stateT < 0.9) || state === "intro";
    root.visible = vis && !overview;
    if (!vis) return;
    var d, P, yaw;
    if (kicker.anim && (state === "kick" || state === "fly")) {
      var an = kicker.anim;
      an.t += dt;
      yaw = an.yaw;
      d = { fx: Math.sin(yaw), fz: -Math.cos(yaw), rx: Math.cos(yaw), rz: Math.sin(yaw) };
      var bx = lvl.shotFrom.x, bz = lvl.shotFrom.z;
      // koşu: 2,4 m geriden, hafif soldan; temas KICK_DELAY'de
      var runT = KICK_DELAY - 0.16;
      var u = Math.min(1, an.t / runT);
      var back = A.lerp(2.6 + an.power * 0.5, 0.32, u);
      var left = A.lerp(1.1, 0.3, u);
      P = { x: bx - d.fx * back - d.rx * left, z: bz - d.fz * back - d.rz * left };
      K.rest(a);
      if (an.t < runT) {
        K.runCycle(a, an.t * 13, 0.7);
      } else {
        // vuruş: sağ bacak geri savrulur, topa iner, takip eder
        var k = (an.t - runT) / 0.16; // 0..1 temas
        var hip, knee;
        if (k < 1) {
          hip = A.lerp(0.95, -0.55, A.smooth(k));
          knee = A.lerp(1.5, 0.25, A.smooth(k));
        } else {
          var f = Math.min(1, (k - 1) / 2.2);
          hip = A.lerp(-0.55, -1.25 - an.loft * 0.35, Math.sin(Math.min(1, f * 1.6) * Math.PI * 0.5)) * (1 - Math.max(0, f - 0.7) / 0.3 * 0.7);
          knee = A.lerp(0.25, 0.15, f);
        }
        J.hpb.rotation.x = hip;
        J.knb.rotation.x = knee;
        J.hpa.rotation.x = 0.15;
        J.kna.rotation.x = 0.3;
        J.spine.rotation.x = 0.18;
        J.spine.rotation.y = 0.15;
        J.sha.rotation.z = -1.05;
        J.shb.rotation.z = 0.6;
        J.sha.rotation.x = -0.4;
        J.hips.position.y = 0.9;
      }
    } else {
      d = aimDir();
      yaw = aimYaw;
      P = kickerStand(d, 1.25, 0.95);
      if (!kicker.anim) {
        K.rest(a);
        K.play(a, "idle", A.time, 1);
      }
    }
    root.position.set(P.x, groundAt(World, P.x, P.z), P.z);
    root.rotation.y = Math.PI - yaw;
  }

  /* ─────────── efektler ─────────── */

  function chips() {
    var lk = ZONE_LOOK[LV.zone];
    return [lk.fair[0], lk.fair[1], lk.rough, "#6b4f2a"];
  }
  function kickFx(shot) {
    if (!R) return;
    R.dust.burst(10 + Math.round(shot.power * 12), { x: ball.x, y: ball.y - 0.05, z: ball.z, speed: 2 + shot.power * 3, up: 0.8, life: 0.7, size: 0.07, color: chips(), gravity: 9, drag: 2 });
  }
  var lastImpactT = 0;
  function impactFx(imp, kind) {
    if (A.time - lastImpactT < 0.06) return;
    lastImpactT = A.time;
    if (kind === "post") {
      A.sound("post");
      A.haptic("medium");
    } else if (kind === "net") A.sound("net");
    else if (kind === "wall" || kind === "mover" || kind === "tree") A.sound("thud");
    else if (kind === "leaf") A.sound("swish");
    else if (imp > 3) A.sound("thud");
    if (!R) return;
    if (kind === "sand") R.dust.burst(14, { x: ball.x, y: ball.y - 0.08, z: ball.z, speed: 2.2, up: 1, life: 0.8, size: 0.09, color: ["#f3e2b4", "#e2cb92", "#c9b27a"], gravity: 8 });
    else if (kind === "ground" && imp > 2.5) R.dust.burst(Math.min(12, Math.round(imp * 1.5)), { x: ball.x, y: ball.y - 0.08, z: ball.z, speed: 1.2 + imp * 0.2, up: 0.9, life: 0.55, size: 0.06, color: chips(), gravity: 9 });
    else if (kind === "leaf") R.dust.burst(10, { x: ball.x, y: ball.y, z: ball.z, speed: 2, up: 0.4, life: 1.4, size: 0.12, color: ZONE_LOOK[LV.zone].trees, gravity: 2, drag: 2.5 });
  }
  function splashFx() {
    if (!R) return;
    R.fx.burst(26, { x: ball.x, y: ball.y, z: ball.z, speed: 3.5, up: 2.2, life: 0.9, size: 0.14, color: ["#ffffff", "#bde9ff", "#7cc8ff"], gravity: 9 });
    R.dust.burst(16, { x: ball.x, y: ball.y, z: ball.z, speed: 1.6, up: 0.4, life: 1.2, size: 0.25, color: ["#d9f2ff", "#ffffff"], gravity: 0.5, drag: 3 });
  }
  function goalFx() {
    if (!R) return;
    var g = World.goal;
    for (var k = 0; k < 3; k++)
      R.fx.burst(30, { x: g.x + g.fx * 0.4, y: g.y + 1.2, z: g.z + g.fz * 0.4, speed: 7, up: 1.8, life: 1.6, size: 0.18, color: ["#FFD24A", "#FFFFFF", "#5B3DF5", "#34D399", "#FF6B8B"], gravity: 5, drag: 1.2, jitter: 1.5 });
  }

  /* ═══════════════════════════ KAMERA ═══════════════════════════ */

  var flyDir = { x: 0, z: -1 };
  var camYaw = 0;

  function aimCamTarget(P, L) {
    var d = aimDir();
    var gy = ball.y - BR;
    var back = 6.2, up = 2.5;
    P.set(ball.x - d.fx * back, gy + up, ball.z - d.fz * back);
    var floor = groundAt(World, P.x, P.z) + 1.4;
    if (P.y < floor) P.y = floor;
    L.set(ball.x + d.fx * 16, gy + 0.2, ball.z + d.fz * 16);
  }
  function overviewTarget(P, L) {
    var g = World.goal;
    var dx = g.x - ball.x, dz = g.z - ball.z;
    var dist = Math.max(10, Math.hypot(dx, dz));
    var nx = dx / dist, nz = dz / dist;
    var mx = ball.x + dx * 0.5, mz = ball.z + dz * 0.5;
    var hgt = clamp(dist * 0.8, 26, 150);
    P.set(mx - nx * dist * 0.42, hgt, mz - nz * dist * 0.42);
    L.set(mx + nx * dist * 0.06, 0, mz + nz * dist * 0.06);
  }
  function introTarget(k, P, L) {
    var g = World.goal;
    var mx = g.x * 0.5, mz = g.z * 0.5;
    var p0x = g.x + g.fx * 14, p0z = g.z + g.fz * 14;
    var P1 = tmpV.clone(), L1 = tmpV.clone();
    aimCamTarget(P1, L1);
    var e = A.smooth(clamp((k - 0.12) / 0.88, 0, 1));
    P.set(A.lerp(p0x, P1.x, e), A.lerp(g.y + 16, P1.y, e), A.lerp(p0z, P1.z, e));
    L.set(A.lerp(mx, L1.x, e), A.lerp(0, L1.y, e), A.lerp(mz, L1.z, e));
  }
  function camSnapIntro() {
    if (!R || !camS) return;
    introTarget(0, camS.p, camS.l);
  }
  var CP = null, CL = null;
  function updateCamera(dt) {
    if (!CP) {
      CP = new T.Vector3();
      CL = new T.Vector3();
    }
    var rp = 5, rl = 9;
    if (state === "intro") {
      introTarget(Math.min(1, stateT / INTRO_LEN), CP, CL);
      camS.p.copy(CP);
      camS.l.copy(CL);
    } else if (state === "aim" || state === "kick" || state === "fail") {
      if (overview) overviewTarget(CP, CL);
      else aimCamTarget(CP, CL);
      rp = overview ? 3 : 7;
      rl = overview ? 4 : 10;
      if (state === "kick") {
        rp = 2;
      }
    } else if (state === "fly" || state === "penalty") {
      var vh = Math.hypot(ball.vx, ball.vz);
      if (vh > 1.5 && state === "fly") {
        var k = 1 - Math.exp(-3 * dt);
        flyDir.x += (ball.vx / vh - flyDir.x) * k;
        flyDir.z += (ball.vz / vh - flyDir.z) * k;
        var l = Math.hypot(flyDir.x, flyDir.z) || 1;
        flyDir.x /= l;
        flyDir.z /= l;
      }
      var gh = groundAt(World, ball.x, ball.z);
      var air = Math.max(0, ball.y - BR - gh);
      var back = 7 + Math.min(4, air * 0.25);
      CP.set(ball.x - flyDir.x * back, Math.max(ball.y + 2.4 + air * 0.15, gh + 2.2), ball.z - flyDir.z * back);
      var floor = groundAt(World, CP.x, CP.z) + 1.2;
      if (CP.y < floor) CP.y = floor;
      CL.set(ball.x + flyDir.x * 3, ball.y + 0.2, ball.z + flyDir.z * 3);
      rp = state === "penalty" ? 1 : 3.2;
      rl = 12;
    } else if (state === "goal" || state === "end" || state === "over") {
      var g = World.goal;
      CP.set(g.x - g.fx * 5.8 - g.ux * 2, g.y + 2.1, g.z - g.fz * 5.8 - g.uz * 2);
      CL.set(g.x + g.fx * 0.3, g.y + 0.8, g.z + g.fz * 0.3);
      rp = 2.2;
      rl = 4;
    }
    var kp = 1 - Math.exp(-rp * dt), kl = 1 - Math.exp(-rl * dt);
    camS.p.lerp(CP, kp);
    camS.l.lerp(CL, kl);
    R.camera.position.copy(camS.p);
    R.camera.lookAt(camS.l);
    camYaw = Math.atan2(camS.l.x - camS.p.x, -(camS.l.z - camS.p.z));
  }

  /* ═══════════════════════════ ÇİZİM ═══════════════════════════ */

  var m4 = null, v3 = null, q4 = null, s3 = null, col3 = null;
  function render3d(dt) {
    if (!m4) {
      m4 = new T.Matrix4();
      v3 = new T.Vector3();
      q4 = new T.Quaternion();
      s3 = new T.Vector3();
      col3 = new T.Color();
    }
    updateCamera(dt);
    // top
    ballMesh.position.set(ball.x, ball.y, ball.z);
    var sp = Math.hypot(ball.vx, ball.vz);
    if (sp > 0.01 && (state === "fly" || state === "goal")) {
      v3.set(ball.vz, 0, -ball.vx).normalize();
      q4.setFromAxisAngle(v3, (sp * dt) / BR);
      ballMesh.quaternion.premultiply(q4);
    }
    poseKicker(dt);
    // bariyerler
    for (var i = 0; i < SC.movers.length; i++) {
      var M = SC.movers[i];
      var off = moverOff(M.mv.m, lvTime).o;
      M.panel.position.x = off;
      M.lamp.material.emissiveIntensity = 1 + Math.sin(A.time * 8) * 0.8;
    }
    // su
    if (SC.water.length) {
      var nm = SC.water[0].normalMap;
      if (nm) {
        nm.offset.x = (A.time * 0.012) % 1;
        nm.offset.y = (A.time * 0.007) % 1;
      }
    }
    // bayrak dalgası
    if (SC.flag) {
      var pa = SC.flag.geometry.attributes.position, base = SC.flagBase;
      for (i = 0; i < pa.count; i++) {
        var x = base[i * 3];
        pa.array[i * 3 + 2] = base[i * 3 + 2] + Math.sin(A.time * 6 + x * 5) * 0.07 * (x + 0.55);
      }
      pa.needsUpdate = true;
    }
    drawAimFx();
    // iz
    var tp = fx.trailPos, n = Math.min(trailPts.length, 90);
    for (i = 0; i < n; i++) {
      tp[i * 3] = trailPts[i][0];
      tp[i * 3 + 1] = trailPts[i][1];
      tp[i * 3 + 2] = trailPts[i][2];
    }
    fx.trail.geometry.setDrawRange(0, state === "fly" || state === "goal" ? n : 0);
    fx.trail.geometry.attributes.position.needsUpdate = true;

    G3.focus(R, ball.x, ball.y, ball.z);
    G3.tick(R, dt);
    G3.adapt(R, dt, state === "intro");
    G3.draw(R);
  }

  function drawAimFx() {
    var aiming = state === "aim";
    // yer oku
    fx.arrow.visible = aiming && !pull;
    if (fx.arrow.visible) {
      var d = aimDir();
      fx.arrow.position.set(ball.x, groundAt(World, ball.x, ball.z) + 0.04, ball.z);
      fx.arrow.rotation.y = -aimYaw;
      fx.arrow.material.opacity = 0.42 + Math.sin(A.time * 4) * 0.12;
      void d;
    }
    var pts = aiming && preview ? preview.pts : null;
    var cnt = 0;
    if (pts) {
      var step = Math.max(1, Math.ceil(pts.length / DOTS));
      for (var i = 1; i < pts.length && cnt < DOTS; i += step) {
        var p = pts[i];
        var dc = R.camera.position.distanceTo(v3.set(p[0], p[1], p[2]));
        var sc = 0.035 + dc * 0.0034;
        s3.set(sc, sc, sc);
        m4.compose(v3, q4.identity(), s3);
        fx.dots.setMatrixAt(cnt, m4);
        var fade = 1 - (i / pts.length) * (preview.full ? 0.35 : 0.75);
        fx.dots.setColorAt(cnt, col3.setRGB(1, 1, 0.86).multiplyScalar(fade));
        cnt++;
      }
    }
    fx.dots.count = cnt;
    fx.dots.instanceMatrix.needsUpdate = true;
    if (fx.dots.instanceColor) fx.dots.instanceColor.needsUpdate = true;
    var land = aiming && preview && preview.land;
    fx.land.visible = !!land;
    if (land) {
      fx.land.position.set(land[0], groundAt(World, land[0], land[2]) + 0.05, land[2]);
      var ls = 1 + Math.sin(A.time * 6) * 0.08;
      fx.land.scale.set(ls, ls, ls);
    }
    var end = aiming && preview && preview.end;
    fx.rest.visible = !!end;
    if (end) fx.rest.position.set(end[0], groundAt(World, end[0], end[2]) + 0.05, end[2]);
  }

  /* ─────────── HUD ─────────── */

  function render(c, dt) {
    if (!LV) return;
    init3d();
    if (R && SC) render3d(dt);
    drawHud(c, dt);
    A.drawParticles(c);
    A.drawFloaters(c, dt);
  }

  function proj(x, y, z) {
    if (!R) return null;
    var p = G3.project(R, x, y, z);
    p.y -= A.safe.top;
    return p;
  }

  function pill(c, x, y, text, bg, fg, size, align) {
    c.font = A.font(size, 800);
    var w = c.measureText(text).width + size * 1.3, h = size * 2;
    var x0 = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
    A.roundRect(c, x0, y, w, h, h / 2);
    c.fillStyle = bg;
    c.fill();
    c.fillStyle = fg;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, x0 + w / 2, y + h / 2 + 1);
    return w;
  }

  function drawHud(c, dt) {
    var top = 10;
    var dark = "rgba(8,12,34,0.66)";
    if (state !== "intro") {
      var x = 12;
      x += pill(c, x, top, "DELİK " + LV.level, LV.boss ? "rgba(180,120,10,0.85)" : dark, "#FFFFFF", 13) + 6;
      x += pill(c, x, top, "PAR " + LV.par, "rgba(22,163,74,0.85)", "#FFFFFF", 13);
      // şut noktaları
      var y2 = top + 34;
      var used = lvl.shots, max = lvl.maxShots;
      A.roundRect(c, 12, y2, 22 + max * 15, 22, 11);
      c.fillStyle = dark;
      c.fill();
      c.font = A.font(11, 800);
      c.fillStyle = "rgba(255,255,255,0.75)";
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.fillText("ŞUT", 19, y2 + 11.5);
      for (var i = 0; i < max; i++) {
        var cx = 48 + i * 13, over = i >= LV.maxShots;
        c.beginPath();
        c.arc(cx, y2 + 11, 4.6, 0, Math.PI * 2);
        c.fillStyle = i < used ? (i < LV.par ? "#34D399" : over ? "#FF6B8B" : "#FACC15") : "rgba(255,255,255,0.22)";
        c.fill();
      }
      if (LV.wind) drawWind(c, 12, y2 + 30);
      drawMinimap(c);
      if (state === "aim" || state === "kick") {
        var rem = Math.round(Math.hypot(World.goal.x - ball.x, World.goal.z - ball.z));
        var dtx = "Kaleye " + rem + " m";
        c.font = A.font(13, 800);
        var dw = c.measureText(dtx).width + 13 * 1.3;
        pill(c, Math.max(W / 2, x + 6 + dw / 2), top, dtx, dark, "#FFFFFF", 13, "center");
      }
      if (state === "aim") {
        drawGoalPin(c);
        drawContact(c);
        drawPull(c);
        drawHints(c);
      }
    }
    if (state === "intro") drawIntro(c);
    drawBanner(c);
  }

  function drawWind(c, x, y) {
    var r = 17;
    A.roundRect(c, x, y, 96, r * 2 + 4, r + 2);
    c.fillStyle = "rgba(8,12,34,0.66)";
    c.fill();
    var cx = x + r + 2, cy = y + r + 2;
    c.save();
    c.translate(cx, cy);
    c.rotate(LV.windDir - camYaw);
    c.fillStyle = "#8BE9FF";
    c.beginPath();
    c.moveTo(0, -r + 3);
    c.lineTo(7, -2);
    c.lineTo(2.5, -2);
    c.lineTo(2.5, r - 5);
    c.lineTo(-2.5, r - 5);
    c.lineTo(-2.5, -2);
    c.lineTo(-7, -2);
    c.closePath();
    c.fill();
    c.restore();
    c.font = A.font(12, 800);
    c.fillStyle = "#FFFFFF";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(LV.wind.toFixed(1) + " m/s", x + r * 2 + 8, cy + 1);
  }

  /** Kalenin yeri: bayrak simgesi ve uzaklık (ekran dışındaysa kenarda ok). */
  function drawGoalPin(c) {
    if (!R) return;
    var g = World.goal;
    var p = proj(g.x, g.y + g.h + 2.2, g.z);
    if (!p) return;
    var m = 26;
    var off = p.behind || p.x < m || p.x > W - m || p.y < 70 || p.y > H - 120;
    var x = clamp(p.x, m, W - m), y = clamp(p.y, 90, H - 140);
    if (p.behind) {
      x = p.x < W / 2 ? W - m : m;
      y = H * 0.4;
    }
    c.save();
    c.translate(x, y);
    var bob = Math.sin(A.time * 3) * 2;
    c.fillStyle = "#FACC15";
    c.strokeStyle = "rgba(10,14,40,0.8)";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, -10 + bob, 9, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-5, -3 + bob);
    c.lineTo(5, -3 + bob);
    c.lineTo(0, 5 + bob);
    c.closePath();
    c.fill();
    c.fillStyle = "#111827";
    c.font = A.font(10, 900);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(String(LV.level), 0, -9.5 + bob);
    if (off) {
      c.fillStyle = "#FFFFFF";
      c.font = A.font(11, 800);
      c.fillText(x < W / 2 ? "◀ KALE" : "KALE ▶", 0, 16);
    }
    c.restore();
  }

  var mapCache = null;
  function drawMinimap(c) {
    var r = mapRect();
    A.roundRect(c, r.x, r.y, r.w, r.h, 12);
    c.fillStyle = "rgba(8,12,34,0.62)";
    c.fill();
    // yön: tee → kale yukarı
    var g = LV.goal;
    var ang = Math.atan2(g.x, -g.z);
    var cs = Math.cos(-ang), sn = Math.sin(-ang);
    if (!mapCache || mapCache.lv !== LV.level) {
      var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      var pts = LV.path.map(function (p) {
        var x = p[0] * cs - p[1] * sn, y = p[0] * sn + p[1] * cs;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        return [x, y];
      });
      var pad = LV.hw + ROUGH;
      minX -= pad;
      maxX += pad;
      minY -= pad;
      maxY += pad;
      var s = Math.min((r.w - 12) / (maxX - minX), (r.h - 22) / (maxY - minY));
      mapCache = { lv: LV.level, s: s, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, pts: pts };
    }
    var M = mapCache;
    var ox = r.x + r.w / 2, oy = r.y + (r.h - 12) / 2 + 2;
    var TX = function (x, z) {
      return [ox + ((x * cs - z * sn) - M.cx) * M.s, oy + ((x * sn + z * cs) - M.cy) * M.s];
    };
    c.save();
    A.roundRect(c, r.x, r.y, r.w, r.h, 12);
    c.clip();
    c.lineCap = "round";
    c.lineJoin = "round";
    var line = function (w, col) {
      c.strokeStyle = col;
      c.lineWidth = Math.max(1, w * M.s);
      c.beginPath();
      LV.path.forEach(function (p, i) {
        var q = TX(p[0], p[1]);
        if (i) c.lineTo(q[0], q[1]);
        else c.moveTo(q[0], q[1]);
      });
      c.stroke();
    };
    line((LV.hw + ROUGH) * 2, "#2f6b2b");
    line(LV.hw * 2, "#5fb043");
    World.ponds.forEach(function (p) {
      var q = TX(p.x, p.z);
      c.fillStyle = "#3aa0d8";
      c.beginPath();
      c.ellipse(q[0], q[1], p.rx * M.s * 1.1, p.rz * M.s * 1.1, p.yaw - ang, 0, Math.PI * 2);
      c.fill();
      if (p.isl) {
        c.fillStyle = "#7cc94f";
        c.beginPath();
        c.arc(q[0], q[1], p.isl * M.s, 0, Math.PI * 2);
        c.fill();
      }
    });
    LV.sands.forEach(function (sd) {
      var q = TX(sd.x, sd.z);
      c.fillStyle = "#ead39a";
      c.beginPath();
      c.ellipse(q[0], q[1], sd.rx * M.s, sd.rz * M.s, sd.yaw - ang, 0, Math.PI * 2);
      c.fill();
    });
    c.fillStyle = "#1f4d1d";
    LV.trees.forEach(function (t) {
      var q = TX(t.x, t.z);
      c.beginPath();
      c.arc(q[0], q[1], Math.max(1.5, t.c * M.s * 0.7), 0, Math.PI * 2);
      c.fill();
    });
    c.strokeStyle = "#e0785a";
    c.lineWidth = 2;
    LV.walls.forEach(function (w) {
      var ux = Math.cos(w.yaw) * w.len * 0.5, uz = Math.sin(w.yaw) * w.len * 0.5;
      var a = TX(w.x - ux, w.z - uz), b = TX(w.x + ux, w.z + uz);
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
    });
    c.strokeStyle = "#FACC15";
    LV.movers.forEach(function (m) {
      var ux = Math.cos(m.yaw) * m.amp, uz = Math.sin(m.yaw) * m.amp;
      var a = TX(m.x - ux, m.z - uz), b = TX(m.x + ux, m.z + uz);
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();
    });
    var gq = TX(g.x, g.z);
    c.fillStyle = "#7cc94f";
    c.beginPath();
    c.arc(gq[0], gq[1], GREEN_R * M.s, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#FFFFFF";
    c.fillRect(gq[0] - 3, gq[1] - 2, 6, 4);
    // nişan çizgisi ve top
    var bq = TX(ball.x, ball.z);
    if (state === "aim") {
      var aq = TX(ball.x + Math.sin(aimYaw) * 40, ball.z - Math.cos(aimYaw) * 40);
      c.strokeStyle = "rgba(255,224,102,0.9)";
      c.lineWidth = 1.5;
      c.setLineDash([3, 3]);
      c.beginPath();
      c.moveTo(bq[0], bq[1]);
      c.lineTo(aq[0], aq[1]);
      c.stroke();
      c.setLineDash([]);
    }
    c.fillStyle = "#FFFFFF";
    c.strokeStyle = "#111827";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(bq[0], bq[1], 3.4, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();
    c.font = A.font(9, 800);
    c.fillStyle = overview ? "#FACC15" : "rgba(255,255,255,0.7)";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(overview ? "TOPA DÖN" : "KUŞBAKIŞI", r.x + r.w / 2, r.y + r.h - 8);
  }

  function shotName() {
    var l = contact.loft;
    var n = l < 0.22 ? "YERDEN" : l < 0.62 ? "DÜZ ŞUT" : "AŞIRTMA";
    if (contact.curl > 0.12) n += " · FALSO ↷";
    else if (contact.curl < -0.12) n += " · FALSO ↶";
    return n;
  }
  function drawContact(c) {
    var cc = contactCenter(), r = CONTACT_R;
    c.save();
    c.beginPath();
    c.arc(cc.x, cc.y, r + 5, 0, Math.PI * 2);
    c.fillStyle = "rgba(8,12,34,0.55)";
    c.fill();
    var g = c.createRadialGradient(cc.x - r * 0.35, cc.y - r * 0.4, r * 0.1, cc.x, cc.y, r);
    g.addColorStop(0, "#FFFFFF");
    g.addColorStop(0.7, "#E5E9F0");
    g.addColorStop(1, "#A8B0BE");
    c.beginPath();
    c.arc(cc.x, cc.y, r, 0, Math.PI * 2);
    c.fillStyle = g;
    c.fill();
    // panel izleri
    c.fillStyle = "rgba(20,24,40,0.85)";
    c.beginPath();
    for (var k = 0; k < 5; k++) {
      var a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
      var px = cc.x + Math.cos(a) * r * 0.24, py = cc.y + Math.sin(a) * r * 0.24;
      if (k) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.closePath();
    c.fill();
    c.strokeStyle = "rgba(20,24,40,0.25)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(cc.x - r, cc.y);
    c.lineTo(cc.x + r, cc.y);
    c.moveTo(cc.x, cc.y - r);
    c.lineTo(cc.x, cc.y + r);
    c.stroke();
    // temas noktası
    var rr = r * 0.78;
    var dx = -contact.curl * rr, dy = ((contact.loft - 0.45) / 0.55) * rr;
    c.beginPath();
    c.arc(cc.x + dx, cc.y + dy, 7, 0, Math.PI * 2);
    c.fillStyle = "#EF4444";
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = "#FFFFFF";
    c.stroke();
    c.restore();
    pill(c, cc.x - r - 5, cc.y - r - 32, shotName(), "rgba(8,12,34,0.72)", "#FFFFFF", 11);
  }

  function drawPull(c) {
    if (!gesture || gesture.mode !== "pull" || !pull) return;
    var g = gesture;
    // sapan çizgisi
    c.save();
    c.strokeStyle = "rgba(255,255,255,0.55)";
    c.lineWidth = 3;
    c.setLineDash([6, 6]);
    c.beginPath();
    c.moveTo(g.x0, g.y0);
    c.lineTo(g.x, Math.max(g.y0, g.y));
    c.stroke();
    c.setLineDash([]);
    c.beginPath();
    c.arc(g.x0, g.y0, 10, 0, Math.PI * 2);
    c.strokeStyle = "#FFFFFF";
    c.stroke();
    c.restore();
    // güç çubuğu
    var bx = W - 30, y0 = H * 0.36, y1 = H * 0.78, bw = 14;
    A.roundRect(c, bx - bw / 2 - 3, y0 - 3, bw + 6, y1 - y0 + 6, 10);
    c.fillStyle = "rgba(8,12,34,0.7)";
    c.fill();
    var p = pull.power;
    var fy = y1 - (y1 - y0) * p;
    var gr = c.createLinearGradient(0, y1, 0, y0);
    gr.addColorStop(0, "#34D399");
    gr.addColorStop(0.6, "#FACC15");
    gr.addColorStop(1, "#EF4444");
    A.roundRect(c, bx - bw / 2, fy, bw, y1 - fy, 7);
    c.fillStyle = gr;
    c.fill();
    c.font = A.font(13, 900);
    c.fillStyle = "#FFFFFF";
    c.textAlign = "right";
    c.textBaseline = "middle";
    c.fillText("%" + Math.round(p * 100), bx - 14, fy);
    if (preview) {
      var txt = preview.full ? (preview.kind === "goal" ? "GOL ÇİZGİSİ" : preview.kind === "water" ? "SU!" : preview.kind === "out" ? "AUT!" : "≈ " + Math.round(Math.hypot(preview.end[0] - ball.x, preview.end[2] - ball.z)) + " m") : "uçuş ≈ " + Math.round(preview.carry) + " m";
      pill(c, W / 2, H * 0.16, txt, "rgba(8,12,34,0.72)", preview.full && (preview.kind === "water" || preview.kind === "out") ? "#FF8FA3" : "#FFE066", 14, "center");
    }
  }

  function drawHints(c) {
    if (pull) return;
    var t = A.time;
    c.save();
    c.textAlign = "center";
    c.textBaseline = "middle";
    if (LV.level <= 2 && lvl.shots === 0 && !hint.pulled) {
      // el: topun altından aşağı çekme
      var bp = proj(ball.x, ball.y, ball.z) || { x: W / 2, y: H * 0.66 };
      var k = (t % 1.6) / 1.6;
      var hy = bp.y + 20 + A.smooth(Math.min(1, k * 1.4)) * 90;
      c.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
      c.strokeStyle = "rgba(255,255,255,0.7)";
      c.lineWidth = 3;
      c.setLineDash([5, 6]);
      c.beginPath();
      c.moveTo(bp.x, bp.y + 20);
      c.lineTo(bp.x, hy);
      c.stroke();
      c.setLineDash([]);
      c.beginPath();
      c.arc(bp.x, hy, 15, 0, Math.PI * 2);
      c.fillStyle = "rgba(255,255,255,0.85)";
      c.fill();
      c.beginPath();
      c.arc(bp.x, hy, 22 + Math.sin(t * 8) * 2, 0, Math.PI * 2);
      c.strokeStyle = "rgba(255,255,255,0.5)";
      c.stroke();
      c.globalAlpha = 1;
      pill(c, W / 2, H * 0.52, "Parmağını aşağı çek, bırak: ŞUT", "rgba(8,12,34,0.78)", "#FFFFFF", 14, "center");
    } else if (LV.level <= 3 && lvl.shots >= 1 && !hint.turned) {
      pill(c, W / 2, H * 0.3, "◀  Üstte sağa-sola kaydır: nişan  ▶", "rgba(8,12,34,0.78)", "#FFFFFF", 14, "center");
    } else if ((LV.level === 2 || LV.level === 6) && !hint.contact && lvl.shots >= (LV.level === 2 ? 1 : 0)) {
      var cc = contactCenter();
      pill(c, cc.x - CONTACT_R, cc.y - CONTACT_R - 62 + Math.sin(t * 4) * 3, "Topun altına dokun: AŞIRTMA ↓", "rgba(250,204,21,0.92)", "#111827", 13);
    }
    c.restore();
  }

  function drawIntro(c) {
    var k = Math.min(1, stateT / 0.4);
    var out = stateT > INTRO_LEN - 0.5 ? (INTRO_LEN - stateT) / 0.5 : 1;
    c.save();
    c.globalAlpha = Math.max(0, Math.min(k, out));
    var cy = H * 0.68;
    var tip = unlockOf(LV.level);
    var hgt = tip ? 168 : 120;
    var g = c.createLinearGradient(0, cy - hgt / 2, 0, cy + hgt / 2);
    g.addColorStop(0, "rgba(8,12,34,0)");
    g.addColorStop(0.25, "rgba(8,12,34,0.78)");
    g.addColorStop(0.75, "rgba(8,12,34,0.78)");
    g.addColorStop(1, "rgba(8,12,34,0)");
    c.fillStyle = g;
    c.fillRect(0, cy - hgt / 2, W, hgt);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = A.font(12, 800);
    c.fillStyle = LV.boss ? "#FACC15" : "#8BE9FF";
    c.fillText((LV.boss ? "KUPA DELİĞİ · " : LV.breather ? "NEFES · " : "") + LV.zoneName.toLocaleUpperCase("tr-TR") + (LV.night ? " · GECE" : ""), W / 2, cy - hgt / 2 + 26);
    c.font = A.font(34, 900);
    c.fillStyle = "#FFFFFF";
    c.fillText("DELİK " + LV.level, W / 2, cy - hgt / 2 + 58);
    c.font = A.font(15, 800);
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.fillText("Par " + LV.par + " · " + Math.round(LV.len) + " m" + (LV.wind ? " · rüzgâr " + LV.wind.toFixed(1) + " m/s" : ""), W / 2, cy - hgt / 2 + 88);
    if (tip) {
      pill(c, W / 2, cy - hgt / 2 + 106, "YENİ: " + tip.name, "#FACC15", "#111827", 12, "center");
      c.font = A.font(13, 700);
      c.fillStyle = "#FFFFFF";
      wrap(c, tip.text, W - 60).forEach(function (ln, i) {
        c.fillText(ln, W / 2, cy - hgt / 2 + 146 + i * 18);
      });
    }
    c.restore();
  }

  function drawBanner(c) {
    if (!banner) return;
    var t = banner.t;
    var life = state === "goal" || state === "end" || state === "over" ? 99 : 1.8;
    if (t > life) {
      banner = null;
      return;
    }
    var a = Math.min(1, t / 0.15) * (t > life - 0.3 ? (life - t) / 0.3 : 1);
    var s = A.easeOutBack(Math.min(1, t / 0.35));
    c.save();
    c.globalAlpha = Math.max(0, a);
    c.translate(W / 2, H * 0.3);
    c.scale(s, s);
    c.textAlign = "center";
    c.textBaseline = "middle";
    var size = fitSize(c, banner.text, 46, W - 40);
    c.font = A.font(size, 900);
    c.lineJoin = "round";
    c.lineWidth = size * 0.18;
    c.strokeStyle = "rgba(8,12,34,0.85)";
    c.strokeText(banner.text, 0, 0);
    c.fillStyle = banner.color;
    c.fillText(banner.text, 0, 0);
    if (banner.sub) {
      c.font = A.font(16, 800);
      c.lineWidth = 5;
      c.strokeText(banner.sub, 0, size * 0.75);
      c.fillStyle = "#FFFFFF";
      c.fillText(banner.sub, 0, size * 0.75);
    }
    c.restore();
  }

  function fitSize(c, text, size, maxW) {
    c.font = A.font(size, 900);
    var w = c.measureText(text).width;
    return w > maxW ? Math.floor((size * maxW) / w) : size;
  }
  function wrap(c, text, maxW) {
    var words = String(text).split(" "), lines = [], cur = "";
    words.forEach(function (w) {
      var t = cur ? cur + " " + w : w;
      if (c.measureText(t).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  function resize(w, h) {
    W = w;
    H = h;
    if (R) resize3d();
  }

  /* ═══════════════════════════ DENETİM ═══════════════════════════ */

  function debug() {
    return {
      state: state,
      LV: LV,
      World: World,
      ball: ball,
      lvl: lvl,
      lvTime: lvTime,
      aimYaw: aimYaw,
      contact: contact,
      preview: preview,
      overview: overview,
      levelSpec: levelSpec,
      goalText: goalText,
      starsFor: starsFor,
      LEVEL_COUNT: LEVEL_COUNT,
      UNLOCKS: UNLOCKS,
      ZONES: ZONES,
      GREEN_R: GREEN_R,
      buildWorld: buildWorld,
      simulate: simulate,
      reliefSpot: reliefSpot,
      remaining: remaining,
      along: along,
      pointAtS: pointAtS,
      groundAt: groundAt,
      surfAt: surfAt,
      stepBall: stepBall,
      newBall: newBall,
      BR: BR,
      DT: DT,
      KICK_DELAY: KICK_DELAY,
      act: {
        kick: kick,
        undo: undo,
        aim: function (y) {
          aimYaw = y;
        },
        overview: function (on) {
          overview = !!on;
        },
        pull: function (power, fine) {
          pull = { power: power, fine: fine || 0 };
          gesture = { mode: "pull", x0: W / 2, y0: H * 0.6, x: W / 2, y: H * 0.6 + 100, lx: W / 2, moved: 100 };
          refreshPreview(true);
        },
        contact: function (loft, curl) {
          contact.loft = loft;
          contact.curl = curl || 0;
        },
        skip: function () {
          if (state === "intro") enterAim();
        },
      },
    };
  }

  A.juiceOff = { thud: true };
  A.register({ resize: resize, start: start, update: update, render: render, down: down, move: move, up: up, debug: debug, command: command });

  // core.js config'in bölüm modu alanlarını iletmez: config'i burada da okuyoruz (idempotent).
  var coreCmd = window.ArenaCmd;
  if (typeof coreCmd === "function") {
    window.ArenaCmd = function (cmd) {
      if (cmd && cmd.type === "config") levelConfig(cmd);
      return coreCmd(cmd);
    };
  }
})();
