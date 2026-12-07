/*
 * FUTBOL GOLFÜ — Lig Yolu bölüm oyunu (WebView, Canvas 2D, yandan görünüm).
 *
 * Her bölüm bir DELİK: topu atış başından (tee) parkurun sonundaki mini
 * kaleye en az vuruşla sokarsın. Parmağını ekranın herhangi bir yerinde
 * GERİ ÇEK (sapan gibi): ok yönü ve uzunluğu atışın açısı ve gücüdür;
 * bırakınca vurursun. Top durduğu yerden sonraki atış yapılır.
 *
 *   Par      deliğin hedef vuruş sayısı. Par ve altı 3★, par+1 2★, par+2 1★.
 *            par+2 vuruşta gol olmazsa bölüm kaybedilir (reklamla +2 şut).
 *   Ceza     suya ya da binalar arasındaki boşluğa düşen top 1 ceza şutuyla
 *            eski yerine döner.
 *   Engeller tepe, duvar, su, kum, çatılar, tente, rüzgâr, hareketli
 *            bariyer, köprü (UNLOCKS: tanıtıldığı bölümde ipucu kartı).
 *   Mekânlar Mahalle Arası, Park, Çatılar, Liman, Sahil, Stadyum (20 bölümde
 *            bir); 120'den sonra gece parkurları.
 *
 * BÖLÜM MODU (docs/oyun-yenileme-2026-11.md §2):
 *   RN → oyun  {type:"config", levelMode, level, boosters, …} · {type:"start"}
 *              {type:"booster", key:"tekrar_vur"} · {type:"continue"} · {type:"giveUp"}
 *   oyun → RN  ready · levelInfo · undoState {can} · fail {canContinue} · over {score, stats}
 *
 * Güçlendiriciler: durbun (bölüm öncesi: nişan yolu ilk sekmeye kadar tam
 * görünür), tekrar_vur (oyun içi: son vuruşu geri al, top eski yerine döner).
 *
 * FİZİK: sabit adım (1/240 sn), çember–doğru parçası çarpışması; malzemeye
 * göre sekme (e), çarpışmada sürtünme (f) ve yuvarlanma direnci (mu).
 * BELİRLENİMCİDİR: aynı bölüm + aynı atış = aynı sonuç (denetim botu
 * scripts/check-golf.mjs aynı simülasyonu kullanır).
 *
 * Bölüm üreteci lib/puzzle/levels/golf.ts ile BİREBİR aynıdır (denetlenir).
 */
(function () {
  "use strict";
  var A = window.Arena;

  /* ═══════════════════════════ BÖLÜM ÜRETECİ ═══════════════════════════ */

  var LEVEL_COUNT = 150;
  var UNLOCKS = [
    { level: 3, key: "tepe", piece: true, name: "TEPE", text: "Tepe: top yokuşta yavaşlar, inişte hızlanır." },
    { level: 6, key: "duvar", piece: true, name: "DUVAR", text: "Duvar: üstünden aşırt ya da sektir." },
    { level: 9, key: "su", piece: true, name: "SU", text: "Su birikintisi: içine düşen top 1 ceza şutuyla eski yerine döner." },
    { level: 12, key: "kum", piece: true, name: "KUM", text: "Kum havuzu: top sekmez, düştüğü yerde kalır." },
    { level: 15, key: "cati", piece: true, name: "ÇATILAR", text: "Çatılar: binalar arasındaki boşluğa düşen top 1 ceza şutuyla döner." },
    { level: 19, key: "tente", piece: true, name: "TENTE", text: "Tente: üstüne düşen top yaylanıp ileri sıçrar." },
    { level: 24, key: "ruzgar", piece: false, name: "RÜZGÂR", text: "Rüzgâr: havadaki topu bayrağın yönünde sürükler." },
    { level: 30, key: "kayan", piece: true, name: "BARİYER", text: "Hareketli bariyer: inip kalkar, zamanlamanı ayarla." },
    { level: 38, key: "tavan", piece: true, name: "KÖPRÜ", text: "Köprü: yüksek top alta çarpar; alçaktan ya da üstünden geçir." },
  ];
  var ZONES = [
    { key: "mahalle", name: "Mahalle Arası" },
    { key: "park", name: "Park" },
    { key: "cati", name: "Çatılar" },
    { key: "liman", name: "Liman" },
    { key: "sahil", name: "Sahil" },
    { key: "stadyum", name: "Stadyum" },
  ];
  var PIECES = ["tepe", "duvar", "su", "kum", "cati", "tente", "kayan", "tavan"];
  var ZONE_W = {
    mahalle: [2, 3, 1, 1, 2, 3, 1, 1],
    park: [4, 1, 3, 2, 1, 1, 1, 1],
    cati: [1, 2, 1, 1, 5, 2, 2, 1],
    liman: [1, 2, 3, 1, 2, 1, 4, 2],
    sahil: [2, 1, 3, 4, 1, 2, 1, 1],
    stadyum: [2, 3, 1, 1, 2, 2, 3, 3],
  };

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

    var ground = [[-10, 0]];
    var mats = [];
    var solids = [];
    var waters = [];
    var awnings = [];
    var movers = [];
    var features = [];
    var x = -10;
    var y = 0;
    var surf = "grass";
    function to(nx, ny, mat) {
      x = r2(nx);
      y = r2(ny);
      ground.push([x, y]);
      mats.push(mat);
    }
    function feat(key) {
      if (features.indexOf(key) < 0) features.push(key);
    }

    solids.push({ x: -10.6, y: -2, w: 1.4, h: 22, mat: "facade" });
    to(3, 0, surf);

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

    function gap() {
      var w = 4.5 + rnd() * (2.5 + d * 4);
      var x0 = x;
      var y0 = y;
      to(x0, -40, "side");
      to(x0 + w, -40, "void");
      var y2 = clamp(y0 + (rnd() - 0.5) * 3, -2, 11);
      to(x0 + w, y2, "side");
      surf = "roof";
      to(x + 5 + rnd() * 3, y, surf);
    }

    function piece(key) {
      feat(key === "cati" ? "cati" : key);
      var x0, y0, w, k;
      if (key === "tepe") {
        w = 8 + rnd() * 6;
        var h = 1.4 + rnd() * (1.6 + d * 1.5);
        x0 = x;
        y0 = y;
        for (k = 1; k <= 6; k++) to(x0 + (w * k) / 6, y0 + h * Math.sin((Math.PI * k) / 6), surf);
        if (rnd() < 0.4) {
          var dy = clamp((rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 2), -3 - y, 10 - y);
          var x1 = x;
          var y1 = y;
          for (k = 1; k <= 4; k++) to(x1 + 2.5 * k, y1 + (dy * k) / 4, surf);
        }
      } else if (key === "duvar") {
        to(x + 2.5, y, surf);
        solids.push({ x: x, y: y, w: 0.8, h: r2(2.2 + rnd() * (1.6 + d * 1.6)), mat: "brick" });
        to(x + 3.8, y, surf);
      } else if (key === "su") {
        w = 5 + rnd() * (3 + d * 4);
        x0 = x;
        y0 = y;
        to(x0 + 0.9, y0 - 1.7, "bank");
        to(x0 + w - 0.9, y0 - 1.7, "bank");
        to(x0 + w, y0, "bank");
        waters.push({ x: r2(x0 + 0.2), y: r2(y0 - 1.7), w: r2(w - 0.4), top: r2(y0 - 0.45) });
      } else if (key === "kum") {
        w = 5 + rnd() * 4;
        x0 = x;
        y0 = y;
        to(x0 + 0.8, y0 - 0.6, "sand");
        to(x0 + w - 0.8, y0 - 0.6, "sand");
        to(x0 + w, y0, "sand");
      } else if (key === "cati") {
        if (surf !== "roof") {
          var up = Math.min(2 + rnd() * (1.5 + d * 2), 11 - y);
          to(x, y + up, "side");
          surf = "roof";
          to(x + 6 + rnd() * 5, y, surf);
          if (rnd() < 0.5 + d * 0.3) gap();
        } else if (rnd() < 0.6) gap();
        else {
          var ny = Math.max(y - (2 + rnd() * 3), -2);
          to(x, ny, "side");
          surf = "grass";
          to(x + 4, y, surf);
        }
      } else if (key === "tente") {
        x0 = x;
        to(x0 + 9, y, surf);
        awnings.push({ x1: r2(x0 + 2), y1: r2(y + 3.6), x2: r2(x0 + 5.6), y2: r2(y + 2.5) });
      } else if (key === "kayan") {
        x0 = x;
        to(x0 + 10, y, surf);
        movers.push({ x: r2(x0 + 4.6), y: y, w: 0.9, h: 3.4, amp: r2(3.2 + d * 0.8), period: r2(2.2 + rnd() * 1.4), phase: r2(rnd()) });
      } else {
        w = 11 + rnd() * 4;
        x0 = x;
        to(x0 + w, y, surf);
        solids.push({ x: r2(x0 + 1), y: r2(y + 3.4 + rnd() * 1.4), w: r2(w - 2), h: 1.1, mat: "concrete" });
      }
    }

    var legs = par - 1;
    var target = legs * (24 + rnd() * 8 + d * 6);
    if (boss) target += 6;
    var nObs = Math.max(1, Math.round(legs * (0.7 + d * 0.9)));
    if (n === 1) nObs = 0;
    if (!pool.length) nObs = 0;
    var placed = 0;
    while (x < target - 6) {
      if (placed < nObs) {
        piece(placed === 0 && forced ? forced : pick());
        placed++;
        to(x + 3 + rnd() * 3, y, surf);
      } else {
        to(x + Math.min(target - 6 - x + 0.5, 6 + rnd() * 6), y, surf);
      }
    }
    if (forced && placed === 0) {
      piece(forced);
      to(x + 3 + rnd() * 3, y, surf);
    }

    var wind = 0;
    var windAt = unlockLevel("ruzgar");
    if (n === windAt) wind = 1.5;
    else if (n > windAt && rnd() < 0.3 + d * 0.3 + (zone.key === "sahil" ? 0.25 : 0)) {
      wind = r2((rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * (1.2 + d * 2.2)));
    }
    if (wind) feat("ruzgar");

    to(x + 4, y, surf);
    var goal = { x: r2(x + 1), y: y, w: 1.8, h: 2.6 };
    to(goal.x + goal.w + 4.5, y, surf);
    solids.push({ x: r2(goal.x + goal.w + 0.05), y: r2(y - 2), w: 4, h: 18, mat: "facade" });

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
      features: features,
      ground: ground,
      mats: mats,
      solids: solids,
      waters: waters,
      awnings: awnings,
      movers: movers,
      goal: goal,
      endX: x,
    };
  }
  function goalText(s) {
    return "Par " + s.par + " · en çok " + s.maxShots + " şut";
  }
  function starsFor(shots, par) {
    return shots <= par ? 3 : shots === par + 1 ? 2 : shots <= par + 2 ? 1 : 0;
  }

  /* ═══════════════════════════ FİZİK ═══════════════════════════ */

  var G = 22;
  var VMAX = 27;
  var R = 0.45;
  var DT = 1 / 240;
  var BUCKET = 4;
  /* e: sekme · f: çarpışmada teğet kaybı · mu: yuvarlanma direnci (× g). */
  var MATS = {
    grass: { e: 0.42, f: 0.18, mu: 0.32 },
    bank: { e: 0.38, f: 0.2, mu: 0.36 },
    roof: { e: 0.5, f: 0.12, mu: 0.22 },
    side: { e: 0.5, f: 0.1, mu: 0.22 },
    void: { e: 0.2, f: 0.5, mu: 1 },
    sand: { e: 0.06, f: 0.7, mu: 2.6 },
    brick: { e: 0.5, f: 0.12, mu: 0.25 },
    concrete: { e: 0.5, f: 0.12, mu: 0.25 },
    facade: { e: 0.45, f: 0.12, mu: 0.25 },
    awning: { e: 0.9, f: 0.02, mu: 0.1 },
    net: { e: 0.12, f: 0.5, mu: 0.6 },
    bar: { e: 0.55, f: 0.1, mu: 0.2 },
    mover: { e: 0.5, f: 0.12, mu: 0.25 },
  };

  /** Bölümün çarpışma dünyası: durağan parçalar x kovalarına dağıtılır. */
  function buildWorld(LV) {
    var segs = [];
    function seg(x1, y1, x2, y2, mat) {
      segs.push({ x1: x1, y1: y1, x2: x2, y2: y2, mat: mat });
    }
    var g = LV.ground;
    for (var i = 0; i < g.length - 1; i++) seg(g[i][0], g[i][1], g[i + 1][0], g[i + 1][1], LV.mats[i]);
    LV.solids.forEach(function (s) {
      seg(s.x, s.y + s.h, s.x + s.w, s.y + s.h, s.mat);
      seg(s.x, s.y, s.x, s.y + s.h, s.mat);
      seg(s.x + s.w, s.y, s.x + s.w, s.y + s.h, s.mat);
      seg(s.x, s.y, s.x + s.w, s.y, s.mat);
    });
    LV.awnings.forEach(function (a) {
      seg(a.x1, a.y1, a.x2, a.y2, "awning");
    });
    var gl = LV.goal;
    seg(gl.x - 0.08, gl.y + gl.h, gl.x + gl.w, gl.y + gl.h, "bar");
    seg(gl.x + gl.w, gl.y, gl.x + gl.w, gl.y + gl.h, "net");
    var minX = -12;
    var nb = Math.ceil((LV.endX + 20 - minX) / BUCKET);
    var buckets = [];
    for (var b = 0; b < nb; b++) buckets.push([]);
    segs.forEach(function (s) {
      var a = Math.floor((Math.min(s.x1, s.x2) - R - 0.1 - minX) / BUCKET);
      var z = Math.floor((Math.max(s.x1, s.x2) + R + 0.1 - minX) / BUCKET);
      for (var k = Math.max(0, a); k <= Math.min(nb - 1, z); k++) buckets[k].push(s);
    });
    return { segs: segs, buckets: buckets, minX: minX, wind: LV.wind, LV: LV };
  }

  /** Bariyerin t anındaki alt kenarı ve dikey hızı. */
  function moverAt(m, t) {
    var w = (Math.PI * 2) / m.period;
    var ph = t * w + m.phase * Math.PI * 2;
    return { y: m.y + m.amp * (0.5 - 0.5 * Math.cos(ph)), vy: m.amp * 0.5 * w * Math.sin(ph) };
  }

  function newBall(x, y) {
    return { x: x, y: y, vx: 0, vy: 0, contact: false, restT: 0, rot: 0, impact: 0, impactMat: null, surf: null };
  }

  function collide(b, x1, y1, x2, y2, mat, mvx, mvy) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var L2 = dx * dx + dy * dy;
    var t = L2 > 0 ? ((b.x - x1) * dx + (b.y - y1) * dy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    var px = x1 + dx * t;
    var py = y1 + dy * t;
    var ex = b.x - px;
    var ey = b.y - py;
    var d2 = ex * ex + ey * ey;
    if (d2 >= R * R) return;
    var dist = Math.sqrt(d2);
    var nx, ny;
    if (dist < 1e-6) {
      var L = Math.sqrt(L2) || 1;
      nx = -dy / L;
      ny = dx / L;
      dist = 0;
    } else {
      nx = ex / dist;
      ny = ey / dist;
    }
    b.x += nx * (R - dist);
    b.y += ny * (R - dist);
    var M = MATS[mat] || MATS.grass;
    var rvx = b.vx - mvx;
    var rvy = b.vy - mvy;
    var vn = rvx * nx + rvy * ny;
    var tx = -ny;
    var ty = nx;
    if (vn < 0) {
      var vt = rvx * tx + rvy * ty;
      var imp = -vn;
      var nvn = imp > 1.6 ? imp * M.e : 0;
      if (imp > 1.6) vt *= 1 - M.f;
      rvx = tx * vt + nx * nvn;
      rvy = ty * vt + ny * nvn;
      b.vx = rvx + mvx;
      b.vy = rvy + mvy;
      if (imp > b.impact) {
        b.impact = imp;
        b.impactMat = mat;
      }
    }
    if (ny > 0.45) {
      b.contact = true;
      b.surf = mat;
      var vt2 = (b.vx - mvx) * tx + (b.vy - mvy) * ty;
      var dec = M.mu * G * DT;
      var nvt = Math.abs(vt2) <= dec ? 0 : vt2 - (vt2 > 0 ? dec : -dec);
      b.vx += (nvt - vt2) * tx;
      b.vy += (nvt - vt2) * ty;
    }
  }

  /**
   * Bir fizik adımı (DT). Dönüş: null (sürüyor) ya da sonuç
   * "goal" | "water" | "out".
   */
  function stepBall(b, Wd, t) {
    var LV = Wd.LV;
    b.vy -= G * DT;
    if (!b.contact) b.vx += Wd.wind * DT;
    b.vx *= 1 - 0.04 * DT;
    b.vy *= 1 - 0.04 * DT;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.contact = false;
    b.impact = 0;
    var k = Math.floor((b.x - Wd.minX) / BUCKET);
    var list = Wd.buckets[k];
    if (list) for (var i = 0; i < list.length; i++) {
      var s = list[i];
      collide(b, s.x1, s.y1, s.x2, s.y2, s.mat, 0, 0);
    }
    for (var m = 0; m < LV.movers.length; m++) {
      var mv = LV.movers[m];
      if (b.x < mv.x - 2 || b.x > mv.x + mv.w + 2) continue;
      var at = moverAt(mv, t);
      var y0 = at.y;
      var y1 = at.y + mv.h;
      collide(b, mv.x, y1, mv.x + mv.w, y1, "mover", 0, at.vy);
      collide(b, mv.x, y0, mv.x, y1, "mover", 0, 0);
      collide(b, mv.x + mv.w, y0, mv.x + mv.w, y1, "mover", 0, 0);
      collide(b, mv.x, y0, mv.x + mv.w, y0, "mover", 0, at.vy);
    }
    b.rot += (b.vx * DT) / R;
    var gl = LV.goal;
    if (b.x > gl.x + 0.25 && b.x < gl.x + gl.w && b.y < gl.y + gl.h && b.y > gl.y - 0.3) return "goal";
    for (var w = 0; w < LV.waters.length; w++) {
      var wa = LV.waters[w];
      if (b.y < wa.top && b.x > wa.x && b.x < wa.x + wa.w) return "water";
    }
    if (b.y < -16 || b.x < -12 || b.x > LV.endX + 8) return "out";
    var sp2 = b.vx * b.vx + b.vy * b.vy;
    if (b.contact && sp2 < 0.09) b.restT += DT;
    else b.restT = 0;
    if (b.restT > 0.3) return "rest";
    return null;
  }

  /**
   * SERBEST BIRAKMA: duvar / bina dibinde duran top oradan oynanamaz (her
   * atış dikey yüzeye çarpıp geri döner). Top dikey bir yüzeye yaslanmışsa
   * (yüzeye 1,2 m'den yakınsa) cezasız olarak yüzeyden uzağa, zemine bırakılır. Dönüş: yeni konum ya da null.
   */
  function reliefSpot(Wd, x, y) {
    var k = Math.floor((x - Wd.minX) / BUCKET);
    var wallX = null;
    var near = 1e9;
    for (var bk = k - 1; bk <= k + 1; bk++) {
      var list = Wd.buckets[bk] || [];
      for (var i = 0; i < list.length; i++) {
        var s = list[i];
        if (Math.abs(s.x1 - s.x2) > 0.01) continue;
        var lo = Math.min(s.y1, s.y2);
        var hi = Math.max(s.y1, s.y2);
        if (hi < y + 0.8 || lo > y) continue;
        var dist = Math.abs(s.x1 - x);
        if (dist < R + 1.2 && dist < near) {
          near = dist;
          wallX = s.x1;
        }
      }
    }
    if (wallX == null) return null;
    var dir = x < wallX ? -1 : 1;
    var nx = wallX + dir * (R + 2.6);
    var LV = Wd.LV;
    var best = -1e9;
    var g = LV.ground;
    for (var j = 0; j < g.length - 1; j++) {
      var a = g[j];
      var b = g[j + 1];
      if (a[0] === b[0] || nx < a[0] || nx > b[0]) continue;
      var gy = a[1] + ((b[1] - a[1]) * (nx - a[0])) / (b[0] - a[0]);
      if (gy <= y + 0.5 && gy > best) best = gy;
    }
    if (best < -20) return null;
    for (var w = 0; w < LV.waters.length; w++) {
      var wa = LV.waters[w];
      if (nx > wa.x - R && nx < wa.x + wa.w + R) return null;
    }
    return { x: r2(nx), y: best + R };
  }

  /** Atış hızı: açı (radyan, 0 = sağa, π/2 = yukarı) ve güç (0..1). */
  function kickVel(angle, power) {
    var v = VMAX * clamp(power, 0, 1);
    return { vx: Math.cos(angle) * v, vy: Math.sin(angle) * v };
  }

  /**
   * Atışı baştan sona simüle eder (bot ve denetim için; oyun da aynı
   * adımları kullanır). path: isteğe bağlı nokta dizisi (her n adımda).
   */
  function simulate(Wd, from, angle, power, t0, opts) {
    opts = opts || {};
    var b = newBall(from.x, from.y);
    var v = kickVel(angle, power);
    b.vx = v.vx;
    b.vy = v.vy;
    var t = t0 || 0;
    var maxT = opts.maxT || 16;
    var res = null;
    var steps = 0;
    while (!res && steps * DT < maxT) {
      res = stepBall(b, Wd, t);
      t += DT;
      steps++;
      if (opts.path && steps % 6 === 0) opts.path.push([b.x, b.y]);
    }
    var kind = res || "rest";
    if (kind === "rest") {
      var rel = reliefSpot(Wd, b.x, b.y);
      if (rel) return { kind: kind, x: rel.x, y: rel.y, t: t, relief: true };
    }
    return { kind: kind, x: b.x, y: b.y, t: t };
  }

  /* ═══════════════════════════ DURUM ═══════════════════════════ */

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
  var aim = null;
  var preview = [];
  var cam = { x: 0, y: 0, vw: 24, s: 16 };
  var camTarget = { x: 0, y: 0, vw: 24 };
  var levelCfg = { on: false, level: 1, boosters: [] };
  var banner = null;
  var kicker = { swing: 0, alpha: 0, dir: 1, x: 0, y: 0 };
  var scenery = null;
  var trail = [];
  var lastUndo = null;
  var ANCH = 0.7;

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
    ball = newBall(0, R);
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
      result: null,
      shotFrom: { x: 0, y: R },
    };
    aim = null;
    preview = [];
    trail = [];
    banner = null;
    A.particles.length = 0;
    A.floaters.length = 0;
    scenery = buildScenery(LV);
    kicker = { swing: 0, alpha: 0, dir: 1, x: 0, y: 0 };
    var gx = LV.goal.x;
    cam.vw = camTarget.vw = viewWidthFor(Math.abs(gx));
    cam.x = gx - cam.vw * 0.15;
    cam.y = LV.goal.y + 2;
    cam.s = W / cam.vw;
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

  /* ═══════════════════════════ OYUN AKIŞI ═══════════════════════════ */

  function introLen() {
    return LV ? 1.2 + Math.min(1.6, Math.abs(LV.goal.x) / 40) : 1.5;
  }

  function enterAim() {
    setState("aim");
    aim = null;
    preview = [];
    kicker.alpha = 0;
    sendUndo();
  }

  function kick(angle, power) {
    if (state !== "aim" || !LV) return false;
    if (power < 0.06) return false;
    lvl.history.push({ x: ball.x, y: ball.y, shots: lvl.shots, penalties: lvl.penalties });
    lvl.shotFrom = { x: ball.x, y: ball.y };
    lvl.shots += 1;
    var v = kickVel(angle, power);
    ball.vx = v.vx;
    ball.vy = v.vy;
    ball.restT = 0;
    ball.contact = false;
    kicker.dir = v.vx >= 0 ? 1 : -1;
    kicker.swing = 1;
    trail = [];
    aim = null;
    preview = [];
    setState("fly");
    sendUndo();
    A.sound("kick");
    A.haptic(power > 0.7 ? "medium" : "light");
    var p = toScreen(ball.x, ball.y);
    A.burst(p.x, p.y + R * cam.s, 8, { angle: -Math.PI / 2 - kicker.dir * 0.6, spread: 1.2, speed: 140, gravity: 500, life: 0.45, size: 3.5, color: grassChips() });
    return true;
  }

  function grassChips() {
    var pal = palette();
    return [pal.grass, pal.grassTop, pal.soil[0]];
  }

  function undo() {
    if (!lvl || !lvl.history.length || (state !== "aim" && state !== "fail")) return false;
    var h = lvl.history.pop();
    ball = newBall(h.x, h.y);
    lvl.shots = h.shots;
    lvl.penalties = h.penalties;
    var p = toScreen(ball.x, ball.y);
    A.sparkle(p.x, p.y, 12, "#8BE9FF");
    A.floatText("GERİ ALINDI", W / 2, H * 0.32, "#8BE9FF", 22);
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
      var gp = toScreen(LV.goal.x + LV.goal.w * 0.5, LV.goal.y + LV.goal.h * 0.5);
      A.sound("net");
      setTimeout(function () {
        A.sound("cheer");
      }, 120);
      A.confetti(gp.x, gp.y, 50, ["#FFD24A", "#FFFFFF", "#5B3DF5", "#34D399", "#FF6B8B"]);
      A.haptic("success");
      setState("goal");
      sendUndo();
      return;
    }
    if (kind === "water" || kind === "out") {
      lvl.penalties += 1;
      lvl.shots += 1;
      var bp = toScreen(ball.x, ball.y);
      if (kind === "water") {
        A.burst(bp.x, bp.y, 22, { angle: -Math.PI / 2, spread: 1.4, speed: 260, gravity: 700, life: 0.7, size: 4, color: ["#BDEBFF", "#FFFFFF", "#6FC8FF"] });
        A.sound("swish");
      } else A.sound("bad");
      banner = { text: kind === "water" ? "SUYA DÜŞTÜ" : "DIŞARI", sub: "+1 ceza şutu", color: "#FF8FA3", t: 0 };
      A.haptic("warning");
      setState("penalty");
      return;
    }
    // rest: duvar dibindeyse serbest bırakma
    var rel = reliefSpot(World, ball.x, ball.y);
    if (rel) {
      ball = newBall(rel.x, rel.y);
      var rp = toScreen(rel.x, rel.y);
      A.sparkle(rp.x, rp.y, 8, "#FFFFFF");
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
      else if (String(cmd.key) === "durbun" && lvl) lvl.scope = true;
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
    kicker.swing = Math.max(0, kicker.swing - dt * 3.2);

    if (state === "intro") {
      var L = introLen();
      var k = A.smooth(stateT / L);
      camTarget.vw = viewWidthFor(Math.abs(LV.goal.x - ball.x));
      camTarget.x = A.lerp(LV.goal.x - cam.vw * 0.15, aimCamX(), k);
      camTarget.y = A.lerp(LV.goal.y + 2, ball.y + 2, k);
      cam.x = camTarget.x;
      cam.y = camTarget.y;
      cam.vw = A.damp(cam.vw, camTarget.vw, 4, dt);
      if (stateT >= L + 0.5) enterAim();
    } else {
      // hareketli bariyerler, havadaki top ve atış sırasında zaman akar
      if (state === "aim" || state === "fly" || state === "fail" || state === "penalty") lvTime += dt;
      if (state === "fly") {
        acc += dt;
        while (acc >= DT) {
          acc -= DT;
          var res = stepBall(ball, World, lvTime - acc);
          if (ball.impact > 3) bounceFx(ball.impact, ball.impactMat);
          if (res) {
            acc = 0;
            onShotResult(res);
            break;
          }
        }
        if (state === "fly") {
          if (stateT > 18) onShotResult("rest");
          var tp = trail[trail.length - 1];
          if (!tp || Math.hypot(tp[0] - ball.x, tp[1] - ball.y) > 0.35) {
            trail.push([ball.x, ball.y]);
            if (trail.length > 40) trail.shift();
          }
        }
      } else if (state === "aim") {
        kicker.alpha = Math.min(1, kicker.alpha + dt * 4);
        kicker.x = ball.x;
        kicker.y = groundYAt(ball.x, ball.y);
        if (aim) kicker.dir = aim.vx >= 0 ? 1 : -1;
        else kicker.dir = LV.goal.x >= ball.x ? 1 : -1;
        if (aim && LV.movers.length) refreshPreview();
      } else if (state === "penalty") {
        if (stateT > 1.1) {
          ball = newBall(lvl.shotFrom.x, lvl.shotFrom.y);
          if (lvl.shots >= lvl.maxShots) failLevel();
          else enterAim();
        }
      } else if (state === "goal") {
        // top ağlarda yavaşlar
        ball.vx *= Math.exp(-6 * dt);
        ball.vy -= G * dt * 0.3;
        ball.x = Math.min(ball.x + ball.vx * dt, LV.goal.x + LV.goal.w - R);
        ball.y = Math.max(LV.goal.y + R, ball.y + ball.vy * dt);
        if (stateT > 1.9) {
          setState("end");
          A.sound("level");
        }
      } else if (state === "end") {
        if (stateT > 0.6) finishLevel(true);
      }

      // kamera
      if (state === "aim" || state === "penalty" || state === "fail") {
        camTarget.vw = viewWidthFor(Math.abs(LV.goal.x - ball.x));
        camTarget.x = aimCamX();
        camTarget.y = ball.y + 2;
      } else if (state === "fly") {
        var lead = clamp(ball.vx * 0.35, -6, 8);
        camTarget.x = clampCamX(ball.x + lead, camTarget.vw);
        var topRoom = (H * ANCH - H * 0.24) / cam.s;
        var lowRoom = (H * (1 - ANCH) - H * 0.12) / cam.s;
        var ty = camTarget.y;
        if (ball.y - ty > topRoom) ty = ball.y - topRoom;
        if (ty - ball.y > lowRoom) ty = ball.y + lowRoom;
        camTarget.y = ty;
      } else if (state === "goal" || state === "end") {
        camTarget.x = clampCamX(LV.goal.x, camTarget.vw);
        camTarget.y = LV.goal.y + 2;
      }
      var kx = state === "fly" ? 7 : 3.5;
      cam.x = A.damp(cam.x, camTarget.x, kx, dt);
      cam.y = A.damp(cam.y, camTarget.y, state === "fly" ? 5 : 3, dt);
      cam.vw = A.damp(cam.vw, camTarget.vw, 2.2, dt);
    }
    cam.s = W / cam.vw;
  }

  function viewWidthFor(dist) {
    var portrait = H > W;
    var base = portrait ? 17 : 30;
    return clamp(dist * 0.75 + 8, base, portrait ? 27 : 50);
  }
  function aimCamX() {
    var gx = LV.goal.x + LV.goal.w * 0.5;
    var vw = camTarget.vw;
    var cx = Math.abs(gx - ball.x) < vw * 0.8 ? (gx + ball.x) / 2 : ball.x + vw * 0.28 * (gx >= ball.x ? 1 : -1);
    return clampCamX(cx, vw);
  }
  function clampCamX(x, vw) {
    return clamp(x, -10.5 + vw * 0.5, Math.max(-10.5 + vw * 0.5, LV.endX + 0.5 - vw * 0.5));
  }

  var lastBounceSound = 0;
  function bounceFx(imp, mat) {
    if (A.time - lastBounceSound < 0.08) return;
    lastBounceSound = A.time;
    var p = toScreen(ball.x, ball.y - R);
    if (mat === "awning") {
      A.sound("jump");
      A.ring(p.x, p.y, "#FFFFFF", 40, 5);
    } else if (mat === "bar" || mat === "mover") {
      A.sound("post");
      A.haptic("light");
    } else if (mat === "net") A.sound("net");
    else if (mat === "sand") {
      A.burst(p.x, p.y, 10, { angle: -Math.PI / 2, spread: 1.6, speed: 120, gravity: 500, life: 0.5, size: 3, color: ["#F3D9A4", "#E2C080"] });
    } else {
      if (imp > 6) A.sound("tap");
      if (mat === "grass" || mat === "bank") A.burst(p.x, p.y, Math.min(8, imp | 0), { angle: -Math.PI / 2, spread: 1.6, speed: 90 + imp * 8, gravity: 500, life: 0.4, size: 3, color: grassChips() });
    }
  }

  /** Topun altındaki zemin (gölge ve oyuncu için). */
  function groundYAt(x, below) {
    var best = -60;
    var g = LV.ground;
    for (var i = 0; i < g.length - 1; i++) {
      var a = g[i];
      var b = g[i + 1];
      if (a[0] === b[0]) continue;
      if (x < a[0] || x > b[0]) continue;
      var y = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
      if (y <= below + 0.05 && y > best) best = y;
    }
    LV.solids.forEach(function (s) {
      var top = s.y + s.h;
      if (x >= s.x && x <= s.x + s.w && top <= below + 0.05 && top > best) best = top;
    });
    return best;
  }

  /* ═══════════════════════════ GİRDİ ═══════════════════════════ */

  function pullMax() {
    return Math.max(110, Math.min(W, H) * 0.36);
  }

  function down(p) {
    if (state === "intro") {
      if (stateT > 0.3) enterAim();
      return;
    }
    if (state !== "aim") return;
    aim = { x0: p.x, y0: p.y, x: p.x, y: p.y, angle: 0, power: 0, vx: 1 };
  }
  function move(p) {
    if (!aim || state !== "aim") return;
    aim.x = p.x;
    aim.y = p.y;
    var dx = aim.x0 - aim.x;
    var dy = aim.y0 - aim.y;
    var len = Math.hypot(dx, dy);
    aim.power = clamp(len / pullMax(), 0, 1);
    aim.angle = Math.atan2(-dy, dx); // ekran y aşağı, dünya y yukarı
    aim.vx = dx;
    refreshPreview();
  }
  function up() {
    if (!aim || state !== "aim") {
      aim = null;
      return;
    }
    var a = aim;
    aim = null;
    preview = [];
    if (a.power < 0.06) return;
    kick(a.angle, a.power);
  }

  function refreshPreview() {
    if (!aim || aim.power < 0.06) {
      preview = [];
      return;
    }
    var b = newBall(ball.x, ball.y);
    var v = kickVel(aim.angle, aim.power);
    b.vx = v.vx;
    b.vy = v.vy;
    var pts = [];
    var t = lvTime;
    var hits = 0;
    var limit = lvl.scope ? 2 : 1;
    var airLen = 0;
    var px = b.x;
    var py = b.y;
    for (var i = 0; i < 2400; i++) {
      var res = stepBall(b, World, t);
      t += DT;
      airLen += Math.hypot(b.x - px, b.y - py);
      px = b.x;
      py = b.y;
      if (i % 5 === 0) pts.push([b.x, b.y, airLen]);
      if (b.impact > 1.6) {
        hits++;
        if (hits >= limit) break;
      }
      if (res) break;
    }
    // Dürbün yoksa yolun ilk %45'i görünür (son atışın tamamı değil).
    var keep = lvl.scope ? airLen : airLen * 0.45;
    preview = pts.filter(function (q) {
      return q[2] <= keep;
    });
    preview.full = lvl.scope;
  }

  /* ═══════════════════════════ ÇİZİM ═══════════════════════════ */

  function toScreen(x, y) {
    return { x: W / 2 + (x - cam.x) * cam.s, y: H * ANCH - (y - cam.y) * cam.s };
  }
  function SX(x) {
    return W / 2 + (x - cam.x) * cam.s;
  }
  function SY(y) {
    return H * ANCH - (y - cam.y) * cam.s;
  }

  var PALETTES = {
    mahalle: {
      sky: ["#68B9F5", "#A9DBFF", "#FFE6C4"],
      sun: "#FFF4D6",
      far: "#9CBFE3",
      mid: ["#F2A65A", "#E9765E", "#F6D186", "#8FC9AE", "#B9A7E8", "#F0C2A2"],
      grass: "#4DBE48",
      grassTop: "#86E36A",
      soil: ["#9A6644", "#5F3A26"],
      roof: "#CBD2DC",
      facade: ["#E9B48A", "#D88E68", "#C9D3E3", "#F3D7A6"],
      window: "#5E7DA8",
      water: ["#7FD4FF", "#2E8FD8"],
    },
    park: {
      sky: ["#5DB6F3", "#A6E3FF", "#E8FFE6"],
      sun: "#FFF8DD",
      far: "#8FC7B3",
      mid: ["#3FA65A", "#5BC46B", "#2E8F52", "#7BD47D", "#4BB36A"],
      grass: "#47C25A",
      grassTop: "#8DEB74",
      soil: ["#7E5B3E", "#4E3626"],
      roof: "#D4D9C8",
      facade: ["#D9C7A3", "#C4A98A", "#E7DCC0"],
      window: "#6F8E7A",
      water: ["#77E0F0", "#1F9DC4"],
    },
    cati: {
      sky: ["#3A2C84", "#C1508A", "#FFB46B"],
      sun: "#FFD9A0",
      far: "#6E4C9E",
      mid: ["#5B3F8C", "#71509F", "#4A3378", "#865FB0"],
      grass: "#5AC85A",
      grassTop: "#9AF07A",
      soil: ["#5A3F6E", "#2C1F40"],
      roof: "#B9A9D6",
      facade: ["#7A5AA8", "#6A4B98", "#8C6AB8", "#5E4290"],
      window: "#FFD27A",
      water: ["#89D7FF", "#4A72D8"],
    },
    liman: {
      sky: ["#4F9EDF", "#9FD2F4", "#EFF7FF"],
      sun: "#FFFFFF",
      far: "#8DB3D1",
      mid: ["#E4573D", "#2F7FD1", "#F2B33D", "#36A57A", "#D9467A"],
      grass: "#4CB84E",
      grassTop: "#87DF6C",
      soil: ["#6F6A72", "#43404A"],
      roof: "#C4CBD4",
      facade: ["#C8CED8", "#A9B4C2", "#DDE2E8"],
      window: "#4B6E93",
      water: ["#5DC4FF", "#1C6FBF"],
    },
    sahil: {
      sky: ["#3DB4F2", "#A5E6FF", "#FFF2D2"],
      sun: "#FFFBE6",
      far: "#79C9E8",
      mid: ["#FF8A5B", "#FFD166", "#5FD3C6", "#F06BA8"],
      grass: "#58C65C",
      grassTop: "#97EE7C",
      soil: ["#E7C891", "#C49A5C"],
      roof: "#F3E7CF",
      facade: ["#FFFFFF", "#E8F4F8", "#FFE8D2"],
      window: "#3EA2C9",
      water: ["#6EE2FF", "#1593D6"],
    },
    stadyum: {
      sky: ["#0A0F2E", "#18235A", "#3B3E8C"],
      sun: "#E8ECFF",
      far: "#252E68",
      mid: ["#2B3577", "#323E86", "#273070"],
      grass: "#3FB45A",
      grassTop: "#7BE88A",
      soil: ["#2D3561", "#161B38"],
      roof: "#8E98C8",
      facade: ["#3A4486", "#2E376F", "#46519A"],
      window: "#FFE08A",
      water: ["#6FA8FF", "#2A49B8"],
    },
  };
  var NIGHT_SKY = ["#0B1236", "#1E2A66", "#46407E"];

  function palette() {
    return PALETTES[(LV && LV.zone) || "mahalle"];
  }

  /** Arka plan parçaları (tohumlu): uzak silüet ve orta katman. */
  function buildScenery(L) {
    var rnd = A.seeded(L.level * 131 + 17);
    var far = [];
    var mid = [];
    var x = -60;
    while (x < L.endX * 0.4 + 80) {
      var w = 3 + rnd() * 7;
      far.push({ x: x, w: w, h: 4 + rnd() * 12, kind: rnd() });
      x += w + rnd() * 1.5;
    }
    x = -40;
    while (x < L.endX * 0.7 + 60) {
      var w2 = 4 + rnd() * 6;
      mid.push({ x: x, w: w2, h: 3 + rnd() * 7, c: (rnd() * 10) | 0, kind: rnd(), seed: rnd() });
      x += w2 + 1 + rnd() * 4;
    }
    var clouds = [];
    for (var i = 0; i < 6; i++) clouds.push({ x: rnd() * 200 - 40, y: 0.06 + rnd() * 0.22, s: 0.5 + rnd() * 0.6 });
    var stars = [];
    for (var j = 0; j < 70; j++) stars.push({ x: rnd(), y: rnd() * 0.55, r: 0.4 + rnd() * 1.1, tw: rnd() * 6 });
    return { far: far, mid: mid, clouds: clouds, stars: stars };
  }

  function render(c, dt) {
    if (!LV) {
      c.fillStyle = "#0B1030";
      c.fillRect(0, 0, W, H);
      return;
    }
    var pal = palette();
    drawSky(c, pal);
    drawFar(c, pal);
    drawMid(c, pal);
    drawWaters(c, pal);
    drawTerrain(c, pal);
    drawSolids(c, pal);
    drawAwnings(c);
    drawMovers(c);
    drawGoal(c, pal, false);
    drawTrail(c);
    drawKicker(c);
    drawBall(c);
    drawGoal(c, pal, true);
    drawPreview(c);
    drawAimArrow(c);
    A.drawParticles(c);
    A.drawFloaters(c, dt);
    drawHud(c, pal);
    drawBanner(c);
    drawHints(c);
  }

  function drawSky(c, pal) {
    var sky = LV.night ? NIGHT_SKY : pal.sky;
    var g = c.createLinearGradient(0, -A.safe.top, 0, H);
    g.addColorStop(0, sky[0]);
    g.addColorStop(0.55, sky[1]);
    g.addColorStop(1, sky[2]);
    c.fillStyle = g;
    c.fillRect(0, -A.safe.top, W, H + A.safe.top + A.safe.bottom);
    var sx = W * 0.78 - (cam.x * cam.s) * 0.02;
    var sy = H * 0.16;
    if (LV.night) {
      scenery.stars.forEach(function (s) {
        var tw = 0.55 + 0.45 * Math.sin(A.time * 1.6 + s.tw);
        c.globalAlpha = tw;
        c.fillStyle = "#FFFFFF";
        c.beginPath();
        c.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
        c.fill();
      });
      c.globalAlpha = 1;
      // dolunay: yumuşak hale + kraterler
      var mg = c.createRadialGradient(sx, sy, 10, sx, sy, 70);
      mg.addColorStop(0, "rgba(220,225,255,0.28)");
      mg.addColorStop(1, "rgba(220,225,255,0)");
      c.fillStyle = mg;
      c.fillRect(sx - 70, sy - 70, 140, 140);
      c.fillStyle = "#F1EFFF";
      c.beginPath();
      c.arc(sx, sy, 20, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(170,175,215,0.45)";
      [[-6, -5, 5], [7, 3, 4], [-2, 9, 3], [8, -9, 2.5]].forEach(function (k) {
        c.beginPath();
        c.arc(sx + k[0], sy + k[1], k[2], 0, Math.PI * 2);
        c.fill();
      });
    } else {
      var sg = c.createRadialGradient(sx, sy, 6, sx, sy, 90);
      sg.addColorStop(0, "rgba(255,255,255,0.75)");
      sg.addColorStop(0.25, "rgba(255,250,230,0.35)");
      sg.addColorStop(1, "rgba(255,250,230,0)");
      c.fillStyle = sg;
      c.fillRect(sx - 90, sy - 90, 180, 180);
      c.fillStyle = pal.sun;
      c.beginPath();
      c.arc(sx, sy, 24, 0, Math.PI * 2);
      c.fill();
      // bulutlar (yavaş parallaks)
      scenery.clouds.forEach(function (cl) {
        var x = W / 2 + (cl.x - cam.x * 0.12 + A.time * 0.25) * cam.s * 0.5;
        x = ((x % (W + 300)) + W + 300) % (W + 300) - 150;
        var y = H * cl.y + 40 - (cam.y * cam.s) * 0.05;
        cloud(c, x, y, 26 * cl.s);
      });
    }
  }
  function cloud(c, x, y, r) {
    c.fillStyle = "rgba(255,255,255,0.85)";
    c.beginPath();
    c.arc(x, y, r, Math.PI * 0.5, Math.PI * 1.5);
    c.arc(x + r * 0.9, y - r * 0.55, r * 0.95, Math.PI, Math.PI * 2);
    c.arc(x + r * 2, y - r * 0.2, r * 0.8, Math.PI * 1.2, Math.PI * 0.5);
    c.closePath();
    c.fill();
  }

  /** Parallaks katmanı ekran x'i. */
  function PX(x, f) {
    return W / 2 + (x - cam.x * f) * cam.s * 0.9;
  }

  function drawFar(c, pal) {
    var base = SY(cam.y * 0.6 - 3) - 0;
    var f = 0.25;
    var col = LV.night ? "#1A2252" : pal.far;
    c.fillStyle = col;
    var zone = LV.zone;
    scenery.far.forEach(function (b) {
      var x = PX(b.x, f);
      var w = b.w * cam.s * 0.9;
      if (x > W + 20 || x + w < -20) return;
      var h = b.h * cam.s * 0.7;
      if (zone === "park") {
        c.beginPath();
        c.ellipse(x + w / 2, base - h * 0.55, w * 0.7, h * 0.6, 0, 0, Math.PI * 2);
        c.fill();
      } else if (zone === "sahil") {
        // deniz ufku + yelkenliler
      } else if (zone === "liman" && b.kind > 0.82) {
        // vinç
        c.fillRect(x + w * 0.4, base - h * 1.6, 3, h * 1.6);
        c.fillRect(x - w * 0.3, base - h * 1.6, w * 1.6, 3);
        c.fillRect(x + w * 0.4 - 6, base - h * 0.15, 15, h * 0.15);
      } else if (zone === "stadyum" && b.kind > 0.86) {
        // projektör direği
        c.fillRect(x + w / 2 - 1.5, base - h * 1.8, 3, h * 1.8);
        c.fillStyle = "rgba(255,247,219,0.9)";
        c.fillRect(x + w / 2 - 9, base - h * 1.8 - 6, 18, 6);
        var lg = c.createRadialGradient(x + w / 2, base - h * 1.8, 2, x + w / 2, base - h * 1.8, 60);
        lg.addColorStop(0, "rgba(255,247,219,0.35)");
        lg.addColorStop(1, "rgba(255,247,219,0)");
        c.fillStyle = lg;
        c.fillRect(x + w / 2 - 60, base - h * 1.8 - 60, 120, 120);
        c.fillStyle = col;
      } else c.fillRect(x, base - h, w + 1, h + 400);
    });
    if (zone === "sahil") {
      var sea = c.createLinearGradient(0, base - 30, 0, base + 60);
      sea.addColorStop(0, LV.night ? "#22306E" : "#56C8F0");
      sea.addColorStop(1, LV.night ? "#16204E" : "#2C9BD6");
      c.fillStyle = sea;
      c.fillRect(0, base - 30, W, 600);
      c.fillStyle = "rgba(255,255,255,0.35)";
      for (var i = 0; i < 6; i++) {
        var wx = ((i * 97 + A.time * 10 - cam.x * cam.s * 0.2) % (W + 100) + W + 100) % (W + 100) - 50;
        c.fillRect(wx, base - 20 + i * 9, 26, 2);
      }
    } else if (zone === "liman") {
      var sea2 = c.createLinearGradient(0, base - 6, 0, base + 60);
      sea2.addColorStop(0, LV.night ? "#22306E" : "#4AA7E0");
      sea2.addColorStop(1, LV.night ? "#16204E" : "#2A7DC2");
      c.fillStyle = sea2;
      c.fillRect(0, base - 6, W, 600);
    }
  }

  function drawMid(c, pal) {
    var f = 0.5;
    var base = SY(cam.y * 0.35 - 1.5);
    var zone = LV.zone;
    scenery.mid.forEach(function (b) {
      var x = PX(b.x, f);
      var w = b.w * cam.s * 0.9;
      if (x > W + 40 || x + w < -40) return;
      var h = b.h * cam.s * 0.9;
      var col = pal.mid[b.c % pal.mid.length];
      if (LV.night) col = A.mix(col, "#0B1236", 0.55);
      if (zone === "park" || (zone === "sahil" && b.kind < 0.5)) {
        // ağaç / palmiye
        c.fillStyle = LV.night ? "#3A2E3A" : "#8A6143";
        c.fillRect(x + w / 2 - w * 0.06, base - h * 0.8, w * 0.12, h * 0.8 + 400);
        c.fillStyle = col;
        if (zone === "sahil") {
          for (var k = 0; k < 5; k++) {
            var a = -Math.PI + (k / 4) * Math.PI;
            c.beginPath();
            c.ellipse(x + w / 2 + Math.cos(a) * w * 0.35, base - h * 0.85 + Math.sin(a) * h * 0.1, w * 0.4, h * 0.08, a * 0.6, 0, Math.PI * 2);
            c.fill();
          }
        } else {
          c.beginPath();
          c.arc(x + w / 2, base - h * 0.95, w * 0.55, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = A.mix(col, "#FFFFFF", 0.18);
          c.beginPath();
          c.arc(x + w / 2 - w * 0.15, base - h * 1.08, w * 0.28, 0, Math.PI * 2);
          c.fill();
        }
        return;
      }
      if (zone === "liman") {
        // konteyner yığını
        var rows = 1 + ((b.seed * 3) | 0);
        var ch = Math.max(10, cam.s * 1.4);
        for (var r = 0; r < rows; r++) {
          var cc = pal.mid[(b.c + r) % pal.mid.length];
          c.fillStyle = LV.night ? A.mix(cc, "#0B1236", 0.55) : cc;
          c.fillRect(x, base - ch * (r + 1), w, ch - 1.5);
          c.fillStyle = "rgba(0,0,0,0.12)";
          for (var s = 1; s < 6; s++) c.fillRect(x + (w * s) / 6, base - ch * (r + 1), 1.2, ch - 1.5);
        }
        return;
      }
      // ev / bina: gövde, çatı, pencereler
      c.fillStyle = col;
      c.fillRect(x, base - h, w, h + 400);
      c.fillStyle = A.mix(col, "#FFFFFF", 0.22);
      c.fillRect(x, base - h, w, Math.max(2, h * 0.04));
      if (zone === "mahalle" && b.kind < 0.6) {
        c.fillStyle = LV.night ? "#5A2E3A" : "#C2513F";
        c.beginPath();
        c.moveTo(x - w * 0.06, base - h);
        c.lineTo(x + w / 2, base - h - w * 0.32);
        c.lineTo(x + w * 1.06, base - h);
        c.closePath();
        c.fill();
      }
      var ww = Math.max(3, w * 0.14);
      var wh = Math.max(4, ww * 1.3);
      var lit = LV.night || zone === "cati";
      for (var yy = base - h + wh; yy < base - wh; yy += wh * 2) {
        for (var xx = x + ww * 0.8; xx < x + w - ww; xx += ww * 2) {
          var on = lit && ((xx * 7 + yy * 3) | 0) % 3 !== 0;
          c.fillStyle = on ? "rgba(255,214,122,0.9)" : "rgba(40,60,100,0.22)";
          c.fillRect(xx, yy, ww, wh);
        }
      }
    });
  }

  function drawWaters(c, pal) {
    LV.waters.forEach(function (w) {
      var x0 = SX(w.x);
      var x1 = SX(w.x + w.w);
      var top = SY(w.top);
      var bot = SY(w.y);
      var g = c.createLinearGradient(0, top, 0, bot);
      g.addColorStop(0, pal.water[0]);
      g.addColorStop(1, pal.water[1]);
      c.fillStyle = g;
      c.fillRect(x0, top, x1 - x0, bot - top + 2);
      c.fillStyle = "rgba(255,255,255,0.55)";
      var n = Math.max(2, ((x1 - x0) / 26) | 0);
      for (var i = 0; i < n; i++) {
        var px = x0 + ((i + 0.5) / n) * (x1 - x0) + Math.sin(A.time * 1.8 + i) * 4;
        c.fillRect(px - 7, top + 3 + (i % 2) * 4, 14, 2);
      }
      c.fillStyle = "rgba(255,255,255,0.8)";
      c.fillRect(x0, top - 1, x1 - x0, 2);
    });
  }

  function drawTerrain(c, pal) {
    var g = LV.ground;
    var bottom = H + A.safe.bottom + 40;
    // gövde: toprak
    var sg = c.createLinearGradient(0, SY(2), 0, SY(-12));
    sg.addColorStop(0, pal.soil[0]);
    sg.addColorStop(1, pal.soil[1]);
    c.fillStyle = sg;
    c.beginPath();
    c.moveTo(SX(g[0][0]), bottom);
    for (var i = 0; i < g.length; i++) c.lineTo(SX(g[i][0]), Math.min(SY(g[i][1]), bottom + 4000));
    c.lineTo(SX(g[g.length - 1][0]), bottom);
    c.closePath();
    c.fill();

    // toprak dokusu: ince taş noktaları (dünya koordinatına bağlı)
    c.fillStyle = "rgba(0,0,0,0.08)";
    var rnd = A.seeded(LV.level * 31 + 7);
    for (var k = 0; k < 90; k++) {
      var wx = -10 + rnd() * (LV.endX + 10);
      var depth = 0.8 + rnd() * 8;
      var gy = surfaceY(wx);
      if (gy == null) continue;
      var x = SX(wx);
      if (x < -10 || x > W + 10) continue;
      c.beginPath();
      c.ellipse(x, SY(gy - depth), 2 + rnd() * 3, 1.5 + rnd() * 1.5, 0, 0, Math.PI * 2);
      c.fill();
    }

    // binalar (çatı parçalarının altı cephe olur)
    var inRoof = false;
    for (var j = 0; j < g.length - 1; j++) {
      var m = LV.mats[j];
      if (m === "roof") inRoof = true;
      else if (m === "grass") inRoof = false;
      if (!inRoof || m === "side" || m === "void") continue;
      facade(c, pal, g[j][0], g[j][1], g[j + 1][0], g[j + 1][1], bottom, j);
    }

    // yüzey bantları
    c.lineCap = "round";
    c.lineJoin = "round";
    for (var s = 0; s < g.length - 1; s++) {
      var mt = LV.mats[s];
      if (mt === "side" || mt === "void") continue;
      var a = g[s];
      var b = g[s + 1];
      var x1 = SX(a[0]);
      var x2 = SX(b[0]);
      if (Math.max(x1, x2) < -20 || Math.min(x1, x2) > W + 20) continue;
      var y1 = SY(a[1]);
      var y2 = SY(b[1]);
      var band = Math.max(5, cam.s * 0.55);
      var top, hi;
      if (mt === "sand") {
        top = "#EFCF8F";
        hi = "#FFF0C6";
      } else if (mt === "roof") {
        top = pal.roof;
        hi = A.mix(pal.roof, "#FFFFFF", 0.5);
        band = Math.max(4, cam.s * 0.34);
      } else if (mt === "bank") {
        top = A.mix(pal.grass, pal.soil[0], 0.35);
        hi = pal.grassTop;
      } else {
        top = pal.grass;
        hi = pal.grassTop;
      }
      c.strokeStyle = top;
      c.lineWidth = band;
      c.beginPath();
      c.moveTo(x1, y1 + band / 2 - 1);
      c.lineTo(x2, y2 + band / 2 - 1);
      c.stroke();
      c.strokeStyle = hi;
      c.lineWidth = Math.max(1.5, band * 0.28);
      c.beginPath();
      c.moveTo(x1, y1 + 0.5);
      c.lineTo(x2, y2 + 0.5);
      c.stroke();
      if (mt === "sand") {
        c.fillStyle = "rgba(180,130,60,0.35)";
        var cnt = Math.max(2, ((x2 - x1) / 9) | 0);
        for (var q = 0; q < cnt; q++) {
          var tt = (q + 0.5) / cnt;
          c.fillRect(A.lerp(x1, x2, tt), A.lerp(y1, y2, tt) + band * 0.55, 2, 2);
        }
      }
    }
    // atış başı işareti (tee) ve zemindeki çim tutamları
    var tx = SX(0);
    var ty = SY(0);
    c.fillStyle = "rgba(255,255,255,0.85)";
    A.roundRect(c, tx - cam.s * 0.7, ty + 1, cam.s * 1.4, Math.max(3, cam.s * 0.14), 2);
    c.fill();
  }

  /** Zemin yüzeyi y (dikey parçalar hariç, ilk bulunan). */
  function surfaceY(x) {
    var g = LV.ground;
    for (var i = 0; i < g.length - 1; i++) {
      var a = g[i];
      var b = g[i + 1];
      if (a[0] === b[0]) continue;
      if (x >= a[0] && x <= b[0]) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    }
    return null;
  }

  function facade(c, pal, x1, y1, x2, y2, bottom, idx) {
    var col = pal.facade[idx % pal.facade.length];
    if (LV.night) col = A.mix(col, "#0B1236", 0.35);
    var sx1 = SX(x1);
    var sx2 = SX(x2);
    if (sx2 < -10 || sx1 > W + 10) return;
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(sx1, SY(y1));
    c.lineTo(sx2, SY(y2));
    c.lineTo(sx2, bottom);
    c.lineTo(sx1, bottom);
    c.closePath();
    c.fill();
    // kenarda hafif gölge (hacim)
    var sh = c.createLinearGradient(sx1, 0, sx1 + cam.s * 0.8, 0);
    sh.addColorStop(0, "rgba(0,0,0,0.16)");
    sh.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = sh;
    c.fillRect(sx1, SY(Math.max(y1, y2)), cam.s * 0.8, bottom - SY(Math.max(y1, y2)));
    // pencereler: dünya ızgarası
    var top = Math.min(y1, y2) - 1.1;
    var lit = LV.night || LV.zone === "cati";
    for (var wy = top; wy > top - 30; wy -= 2.4) {
      var py = SY(wy);
      if (py > bottom) break;
      for (var wx = Math.ceil(x1 / 2.2) * 2.2 + 0.4; wx < x2 - 1.0; wx += 2.2) {
        var on = lit && ((Math.round(wx * 3 + wy * 5) % 4) + 4) % 4 !== 0;
        c.fillStyle = on ? "rgba(255,214,122,0.92)" : LV.night ? "rgba(10,16,48,0.5)" : A.mix(pal.window, col, 0.25);
        A.roundRect(c, SX(wx), py, cam.s * 0.9, cam.s * 1.15, Math.max(1, cam.s * 0.1));
        c.fill();
        c.fillStyle = "rgba(255,255,255,0.25)";
        c.fillRect(SX(wx), py, cam.s * 0.9, Math.max(1, cam.s * 0.12));
      }
    }
  }

  function drawSolids(c, pal) {
    LV.solids.forEach(function (s) {
      var x = SX(s.x);
      var w = s.w * cam.s;
      if (x > W + 20 || x + w < -20) return;
      var y = SY(s.y + s.h);
      var h = s.h * cam.s;
      if (s.mat === "facade") {
        var col = pal.facade[0];
        if (LV.night) col = A.mix(col, "#0B1236", 0.35);
        c.fillStyle = A.mix(col, "#000000", 0.08);
        c.fillRect(x, y, w, h + 400);
        c.fillStyle = A.mix(col, "#FFFFFF", 0.3);
        c.fillRect(x, y, w, Math.max(3, cam.s * 0.3));
        for (var wy = s.y + s.h - 1.6; wy > s.y; wy -= 2.4) {
          for (var wx = s.x + 0.35; wx < s.x + s.w - 0.8; wx += 1.6) {
            var on = (LV.night || LV.zone === "cati") && ((Math.round(wx * 5 + wy * 3) % 3) + 3) % 3 !== 0;
            c.fillStyle = on ? "rgba(255,214,122,0.9)" : "rgba(40,60,100,0.28)";
            A.roundRect(c, SX(wx), SY(wy), cam.s * 0.8, cam.s * 1.1, 2);
            c.fill();
          }
        }
        return;
      }
      if (s.mat === "brick") {
        var bg = c.createLinearGradient(x, 0, x + w, 0);
        bg.addColorStop(0, "#E07A55");
        bg.addColorStop(1, "#B9553A");
        c.fillStyle = bg;
        c.fillRect(x, y, w, h);
        c.fillStyle = "rgba(255,235,220,0.28)";
        var row = Math.max(4, cam.s * 0.42);
        for (var yy = y + row, r = 0; yy < y + h; yy += row, r++) {
          c.fillRect(x, yy, w, 1);
          c.fillRect(x + (r % 2 ? w * 0.5 : w * 0.15), yy - row, 1, row);
        }
        c.fillStyle = "#F2C6A8";
        c.fillRect(x - 2, y - 3, w + 4, Math.max(4, cam.s * 0.28));
        return;
      }
      // köprü tablası (beton)
      var cg = c.createLinearGradient(0, y, 0, y + h);
      cg.addColorStop(0, LV.night ? "#7C86B8" : "#D7DCE4");
      cg.addColorStop(1, LV.night ? "#4D5687" : "#9AA3B2");
      c.fillStyle = cg;
      A.roundRect(c, x, y, w, h, 3);
      c.fill();
      c.fillStyle = "#F7C948";
      for (var sx = x + 6; sx < x + w - 10; sx += 22) c.fillRect(sx, y + h * 0.45, 10, Math.max(2, h * 0.12));
      // askı kabloları (yukarı)
      c.strokeStyle = LV.night ? "rgba(180,190,240,0.5)" : "rgba(80,90,110,0.45)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x + w * 0.2, y);
      c.lineTo(x + w * 0.2, -A.safe.top);
      c.moveTo(x + w * 0.8, y);
      c.lineTo(x + w * 0.8, -A.safe.top);
      c.stroke();
      c.fillStyle = "rgba(0,0,0,0.18)";
      c.fillRect(x + 4, y + h, w - 8, Math.max(3, cam.s * 0.25));
    });
  }

  function drawAwnings(c) {
    LV.awnings.forEach(function (a) {
      var x1 = SX(a.x1);
      var y1 = SY(a.y1);
      var x2 = SX(a.x2);
      var y2 = SY(a.y2);
      if (Math.max(x1, x2) < -20 || Math.min(x1, x2) > W + 20) return;
      // direkler
      c.strokeStyle = LV.night ? "#9AA4D6" : "#6D7484";
      c.lineWidth = Math.max(2, cam.s * 0.12);
      var g1 = surfaceY(a.x1);
      var g2 = surfaceY(a.x2);
      c.beginPath();
      if (g1 != null) {
        c.moveTo(x1 + 2, y1);
        c.lineTo(x1 + 2, SY(g1));
      }
      if (g2 != null) {
        c.moveTo(x2 - 2, y2);
        c.lineTo(x2 - 2, SY(g2));
      }
      c.stroke();
      // çizgili kumaş
      var n = 6;
      var thick = Math.max(6, cam.s * 0.4);
      for (var i = 0; i < n; i++) {
        var t0 = i / n;
        var t1 = (i + 1) / n;
        c.fillStyle = i % 2 ? "#FFFFFF" : "#F0435A";
        c.beginPath();
        c.moveTo(A.lerp(x1, x2, t0), A.lerp(y1, y2, t0));
        c.lineTo(A.lerp(x1, x2, t1), A.lerp(y1, y2, t1));
        c.lineTo(A.lerp(x1, x2, t1), A.lerp(y1, y2, t1) + thick);
        c.lineTo(A.lerp(x1, x2, t0), A.lerp(y1, y2, t0) + thick);
        c.closePath();
        c.fill();
      }
      // saçak dalgası
      c.fillStyle = "#F0435A";
      for (var k = 0; k < n; k++) {
        var tm = (k + 0.5) / n;
        c.beginPath();
        c.arc(A.lerp(x1, x2, tm), A.lerp(y1, y2, tm) + thick, thick * 0.45, 0, Math.PI);
        c.fill();
      }
    });
  }

  function drawMovers(c) {
    LV.movers.forEach(function (m) {
      var at = moverAt(m, lvTime);
      var x = SX(m.x);
      var w = m.w * cam.s;
      if (x > W + 20 || x + w < -20) return;
      var top = SY(at.y + m.h);
      var h = m.h * cam.s;
      // raylar
      c.fillStyle = LV.night ? "#59629A" : "#8A93A6";
      var railTop = SY(m.y + m.amp + m.h + 0.4);
      var base = SY(m.y);
      c.fillRect(x - cam.s * 0.25, railTop, Math.max(2, cam.s * 0.12), base - railTop);
      c.fillRect(x + w + cam.s * 0.13, railTop, Math.max(2, cam.s * 0.12), base - railTop);
      c.fillRect(x - cam.s * 0.35, railTop, w + cam.s * 0.7, Math.max(3, cam.s * 0.16));
      // bariyer: sarı-lacivert şeritli
      c.save();
      A.roundRect(c, x, top, w, h, Math.max(2, cam.s * 0.15));
      c.clip();
      c.fillStyle = "#FFC93C";
      c.fillRect(x, top, w, h);
      c.fillStyle = "#26306B";
      var st = Math.max(8, cam.s * 0.7);
      for (var yy = top - w; yy < top + h + w; yy += st * 2) {
        c.beginPath();
        c.moveTo(x, yy);
        c.lineTo(x + w, yy - w * 0.8);
        c.lineTo(x + w, yy - w * 0.8 + st);
        c.lineTo(x, yy + st);
        c.closePath();
        c.fill();
      }
      c.fillStyle = "rgba(255,255,255,0.3)";
      c.fillRect(x, top, w * 0.3, h);
      c.restore();
      // tepe lambası
      var blink = Math.sin(lvTime * 6) > 0;
      c.fillStyle = blink ? "#FF5A5A" : "#7A2A2A";
      c.beginPath();
      c.arc(x + w / 2, top - 3, Math.max(2.5, cam.s * 0.16), 0, Math.PI * 2);
      c.fill();
    });
  }

  function drawGoal(c, pal, front) {
    var gl = LV.goal;
    var x0 = SX(gl.x);
    var x1 = SX(gl.x + gl.w);
    var yb = SY(gl.y);
    var yt = SY(gl.y + gl.h);
    var postW = Math.max(4, cam.s * 0.26);
    if (!front) {
      // file: arka ve üst; ince ızgara
      c.fillStyle = "rgba(255,255,255,0.12)";
      c.beginPath();
      c.moveTo(x0, yt);
      c.lineTo(x1, yt);
      c.lineTo(x1, yb);
      c.lineTo(x0 + (x1 - x0) * 0.35, yb);
      c.closePath();
      c.fill();
      c.strokeStyle = "rgba(255,255,255,0.55)";
      c.lineWidth = 1;
      var step = Math.max(5, cam.s * 0.32);
      c.beginPath();
      for (var gx = x0 + step; gx < x1; gx += step) {
        c.moveTo(gx, yt);
        c.lineTo(gx + (x1 - gx) * 0.0, yb);
      }
      for (var gy = yt + step; gy < yb; gy += step) {
        c.moveTo(x0 + (x1 - x0) * 0.35 * ((gy - yt) / (yb - yt)), gy);
        c.lineTo(x1, gy);
      }
      c.stroke();
      // arka direk
      c.fillStyle = "#E9EDF5";
      c.fillRect(x1 - postW / 2, yt, postW * 0.8, yb - yt);
      // bayrak: delik numarası
      var fx = x1 + postW * 0.2;
      var fy = yt - cam.s * 2.2;
      c.fillStyle = "#E9EDF5";
      c.fillRect(fx - 1, fy, 2, yt - fy);
      var wave = Math.sin(A.time * 4) * 2 + LV.wind * 1.5;
      var flagW = Math.max(26, cam.s * 1.7);
      var flagH = Math.max(16, cam.s * 1.05);
      var dir = LV.wind < 0 ? -1 : 1;
      c.fillStyle = LV.boss ? "#FFD24A" : "#FF4D6D";
      c.beginPath();
      c.moveTo(fx, fy);
      c.quadraticCurveTo(fx + dir * flagW * 0.5, fy + wave, fx + dir * flagW, fy + flagH * 0.5 + wave * 0.5);
      c.lineTo(fx, fy + flagH);
      c.closePath();
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.font = A.font(Math.max(9, flagH * 0.56), 900);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(LV.level), fx + dir * flagW * 0.36, fy + flagH * 0.52 + wave * 0.3);
      return;
    }
    // ön direk + üst direk (topun önünde)
    c.fillStyle = "#FFFFFF";
    A.roundRect(c, x0 - postW / 2, yt - postW / 2, postW, yb - yt + postW / 2, postW / 2);
    c.fill();
    A.roundRect(c, x0 - postW / 2, yt - postW / 2, x1 - x0 + postW / 2, postW, postW / 2);
    c.fill();
    c.fillStyle = "rgba(0,0,0,0.12)";
    c.fillRect(x0 + postW * 0.1, yt - postW / 2, postW * 0.4, yb - yt + postW / 2);
  }

  function drawTrail(c) {
    if (trail.length < 2 || state !== "fly") return;
    for (var i = 1; i < trail.length; i++) {
      var a = trail[i];
      var t = i / trail.length;
      c.fillStyle = "rgba(255,255,255," + (0.35 * t).toFixed(3) + ")";
      c.beginPath();
      c.arc(SX(a[0]), SY(a[1]), Math.max(1.5, R * cam.s * 0.55 * t), 0, Math.PI * 2);
      c.fill();
    }
  }

  var ballM = null;
  function drawBall(c) {
    if (!ball) return;
    var x = SX(ball.x);
    var y = SY(ball.y);
    var r = Math.max(7, R * cam.s);
    // gölge: altındaki zemine
    var gy = groundYAt(ball.x, ball.y);
    if (gy > -50) {
      var h = Math.max(0, ball.y - R - gy);
      var k = clamp(1 - h / 10, 0.2, 1);
      c.fillStyle = "rgba(0,0,0," + (0.28 * k).toFixed(3) + ")";
      c.beginPath();
      c.ellipse(x, SY(gy) + 1, r * (0.6 + 0.5 * k), r * 0.22 * k + 1, 0, 0, Math.PI * 2);
      c.fill();
    }
    if (state === "goal" || state === "end" || state === "over") {
      // ağlarda: hafif titreme
    }
    var m = rotM(ball.rot);
    A.drawBall(c, x, y, r, m);
    if (state === "aim" && !aim) {
      // nefes alan halka: "buradan vur"
      var pulse = 0.5 + 0.5 * Math.sin(A.time * 4);
      c.strokeStyle = "rgba(255,255,255," + (0.35 + 0.3 * pulse).toFixed(3) + ")";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, r + 5 + pulse * 3, 0, Math.PI * 2);
      c.stroke();
    }
  }
  function rotM(a) {
    var co = Math.cos(a);
    var si = Math.sin(a);
    ballM = ballM || [1, 0, 0, 0, 1, 0, 0, 0, 1];
    // z ekseni etrafında dönme + hafif eğim (yamalar görünsün)
    ballM[0] = co;
    ballM[1] = -si * 0.92;
    ballM[2] = si * 0.38;
    ballM[3] = si;
    ballM[4] = co * 0.92;
    ballM[5] = -co * 0.38;
    ballM[6] = 0;
    ballM[7] = 0.38;
    ballM[8] = 0.92;
    return ballM;
  }

  function drawKicker(c) {
    if (!(state === "aim" || (state === "fly" && stateT < 0.6))) return;
    var alpha = state === "fly" ? Math.max(0, 1 - stateT / 0.6) : kicker.alpha;
    if (alpha <= 0.01) return;
    var s = cam.s;
    var dir = kicker.dir;
    var fx = SX(kicker.x - dir * (R + 0.5));
    var fy = SY(kicker.y);
    var pull = aim ? aim.power : 0;
    var swing = state === "fly" ? kicker.swing : 0;
    c.save();
    c.globalAlpha = alpha;
    c.translate(fx, fy);
    c.scale(dir, 1);
    var u = s * 0.95; // ölçek: oyuncu ~2 birim boyunda
    // destek bacağı
    c.lineCap = "round";
    c.strokeStyle = "#F1C9A0";
    c.lineWidth = u * 0.2;
    c.beginPath();
    c.moveTo(-u * 0.12, -u * 0.95);
    c.lineTo(-u * 0.18, -u * 0.12);
    c.stroke();
    c.fillStyle = "#1B1F33";
    A.roundRect(c, -u * 0.32, -u * 0.14, u * 0.34, u * 0.14, u * 0.06);
    c.fill();
    // vuruş bacağı: çekilince geri, vurunca ileri
    var legA = -0.5 - pull * 1.2 + swing * 2.2;
    var hipX = u * 0.08;
    var hipY = -u * 0.95;
    var kx = hipX + Math.sin(legA) * u * 0.85;
    var ky = hipY + Math.cos(legA) * u * 0.85;
    c.strokeStyle = "#F1C9A0";
    c.beginPath();
    c.moveTo(hipX, hipY);
    c.lineTo(kx, ky);
    c.stroke();
    c.fillStyle = "#1B1F33";
    c.beginPath();
    c.ellipse(kx + u * 0.08, ky, u * 0.17, u * 0.08, legA * 0.3, 0, Math.PI * 2);
    c.fill();
    // şort
    c.fillStyle = "#FFFFFF";
    A.roundRect(c, -u * 0.3, -u * 1.22, u * 0.52, u * 0.36, u * 0.1);
    c.fill();
    // forma (ElitLig moru)
    var jg = c.createLinearGradient(-u * 0.3, 0, u * 0.3, 0);
    jg.addColorStop(0, "#7B61FF");
    jg.addColorStop(1, "#4A2FD6");
    c.fillStyle = jg;
    A.roundRect(c, -u * 0.32, -u * 1.86, u * 0.58, u * 0.7, u * 0.18);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.9)";
    c.font = A.font(u * 0.3, 900);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("10", -u * 0.03, -u * 1.5);
    // kollar
    c.strokeStyle = "#F1C9A0";
    c.lineWidth = u * 0.14;
    var armA = 0.6 + pull * 0.5 - swing * 0.8;
    c.beginPath();
    c.moveTo(-u * 0.2, -u * 1.75);
    c.lineTo(-u * 0.2 - Math.sin(armA) * u * 0.55, -u * 1.75 + Math.cos(armA) * u * 0.5);
    c.moveTo(u * 0.18, -u * 1.75);
    c.lineTo(u * 0.18 + Math.sin(armA) * u * 0.5, -u * 1.75 + Math.cos(armA) * u * 0.55);
    c.stroke();
    // baş
    c.fillStyle = "#F1C9A0";
    c.beginPath();
    c.arc(-u * 0.02, -u * 2.12, u * 0.24, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#2A1C14";
    c.beginPath();
    c.arc(-u * 0.04, -u * 2.2, u * 0.25, Math.PI * 1.05, Math.PI * 2.05);
    c.fill();
    c.restore();
  }

  function drawPreview(c) {
    if (state !== "aim" || !aim || !preview.length) return;
    for (var i = 0; i < preview.length; i++) {
      var p = preview[i];
      var t = i / preview.length;
      var a = preview.full ? 0.9 : 0.95 - t * 0.75;
      c.fillStyle = "rgba(255,255,255," + a.toFixed(3) + ")";
      c.beginPath();
      c.arc(SX(p[0]), SY(p[1]), Math.max(2, cam.s * 0.13) * (1 - t * 0.4), 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawAimArrow(c) {
    if (state !== "aim" || !aim) return;
    var bx = SX(ball.x);
    var by = SY(ball.y);
    var len = 26 + aim.power * 70;
    var ex = bx + Math.cos(aim.angle) * len;
    var ey = by - Math.sin(aim.angle) * len;
    var col = aim.power > 0.85 ? "#FF6B6B" : aim.power > 0.55 ? "#FFD24A" : "#5EF0A0";
    c.strokeStyle = col;
    c.lineWidth = 5;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(bx + Math.cos(aim.angle) * 12, by - Math.sin(aim.angle) * 12);
    c.lineTo(ex, ey);
    c.stroke();
    c.fillStyle = col;
    c.beginPath();
    var ang = -aim.angle;
    c.moveTo(ex + Math.cos(ang) * 10, ey + Math.sin(ang) * 10);
    c.lineTo(ex + Math.cos(ang + 2.4) * 10, ey + Math.sin(ang + 2.4) * 10);
    c.lineTo(ex + Math.cos(ang - 2.4) * 10, ey + Math.sin(ang - 2.4) * 10);
    c.closePath();
    c.fill();
    // parmak ipi: başlangıçtan parmağa ince çizgi
    c.strokeStyle = "rgba(255,255,255,0.35)";
    c.lineWidth = 2;
    c.setLineDash([4, 5]);
    c.beginPath();
    c.moveTo(aim.x0, aim.y0);
    c.lineTo(aim.x, aim.y);
    c.stroke();
    c.setLineDash([]);
    // güç ve açı etiketi
    var deg = Math.round((aim.angle * 180) / Math.PI);
    if (deg > 90) deg = 180 - deg;
    var label = Math.round(aim.power * 100) + "%  ·  " + deg + "°";
    c.font = A.font(13, 800);
    var tw = c.measureText(label).width + 18;
    var lx = clamp(aim.x, tw / 2 + 8, W - tw / 2 - 8);
    var ly = clamp(aim.y + 38, 60, H - 20);
    c.fillStyle = "rgba(10,14,36,0.55)";
    A.roundRect(c, lx - tw / 2, ly - 13, tw, 26, 13);
    c.fill();
    c.fillStyle = "#FFFFFF";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(label, lx, ly + 1);
  }

  /* ───────── HUD ───────── */

  function drawHud(c, pal) {
    var slot = A.hudSlot(12);
    var top = 10;
    var x = slot.x0;
    // sol: delik ve par
    var h = 40;
    c.fillStyle = "rgba(10,14,36,0.5)";
    var w1 = 104;
    A.roundRect(c, x, top, w1, h, 14);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.7)";
    c.font = A.font(10, 800);
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(LV.boss ? "KUPA DELİĞİ" : "DELİK " + LV.level, x + 12, top + 13);
    c.fillStyle = "#FFFFFF";
    c.font = A.font(18, 900);
    c.fillText("PAR " + LV.par, x + 12, top + 28);
    // şut boncukları
    var x2 = x + w1 + 8;
    var n = lvl.maxShots;
    var pip = 12;
    var w2 = Math.min(slot.x1 - x2 - (LV.wind ? 70 : 0), 18 + n * (pip + 5));
    c.fillStyle = "rgba(10,14,36,0.5)";
    A.roundRect(c, x2, top, Math.max(60, w2), h, 14);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.7)";
    c.font = A.font(10, 800);
    c.fillText("ŞUT " + lvl.shots + "/" + n, x2 + 10, top + 13);
    for (var i = 0; i < n; i++) {
      var px = x2 + 10 + i * (pip + 5) + pip / 2;
      var py = top + 28;
      var used = i < lvl.shots;
      var overPar = i >= LV.par;
      c.fillStyle = used ? (overPar ? "#FF8FA3" : "#FFD24A") : overPar ? "rgba(255,143,163,0.25)" : "rgba(255,255,255,0.25)";
      c.beginPath();
      c.arc(px, py, pip / 2, 0, Math.PI * 2);
      c.fill();
      if (i === LV.par - 1) {
        c.fillStyle = "rgba(255,255,255,0.9)";
        c.fillRect(px + pip / 2 + 1.5, py - 7, 1.5, 14);
      }
    }
    // rüzgâr
    if (LV.wind) {
      var wx = slot.x1 - 62;
      c.fillStyle = "rgba(10,14,36,0.5)";
      A.roundRect(c, wx, top, 62, h, 14);
      c.fill();
      c.fillStyle = "rgba(255,255,255,0.7)";
      c.font = A.font(10, 800);
      c.textAlign = "center";
      c.fillText("RÜZGÂR", wx + 31, top + 13);
      var dir = LV.wind > 0 ? 1 : -1;
      var mag = Math.abs(LV.wind);
      c.strokeStyle = mag > 3 ? "#FF8FA3" : mag > 1.8 ? "#FFD24A" : "#8BE9FF";
      c.fillStyle = c.strokeStyle;
      c.lineWidth = 3;
      var ax = wx + 31;
      var ay = top + 28;
      var al = 8 + Math.min(10, mag * 3);
      c.beginPath();
      c.moveTo(ax - dir * al, ay);
      c.lineTo(ax + dir * al, ay);
      c.stroke();
      c.beginPath();
      c.moveTo(ax + dir * (al + 4), ay);
      c.lineTo(ax + dir * (al - 3), ay - 5);
      c.lineTo(ax + dir * (al - 3), ay + 5);
      c.closePath();
      c.fill();
    }
    drawMinimap(c, slot, top + h + 8, pal);
  }

  /** Mini parkur: bütün delik bir şeritte; top ve kale yeri. */
  function drawMinimap(c, slot, y, pal) {
    var x0 = slot.x0;
    var w = Math.min(slot.w, 360);
    var h = 30;
    c.fillStyle = "rgba(10,14,36,0.38)";
    A.roundRect(c, x0, y, w, h, 10);
    c.fill();
    var g = LV.ground;
    var minX = -10;
    var maxX = LV.endX;
    var minY = 1e9;
    var maxY = -1e9;
    for (var i = 0; i < g.length; i++) {
      if (LV.mats[i - 1] === "void" || LV.mats[i] === "void") continue;
      minY = Math.min(minY, g[i][1]);
      maxY = Math.max(maxY, g[i][1]);
    }
    minY -= 1;
    maxY += 3;
    var pad = 8;
    var kx = (w - pad * 2) / (maxX - minX);
    var ky = Math.min(kx, (h - 8) / Math.max(1, maxY - minY));
    function mx(v) {
      return x0 + pad + (v - minX) * kx;
    }
    function my(v) {
      return y + h - 4 - (Math.max(v, minY - 2) - minY) * ky;
    }
    c.save();
    A.roundRect(c, x0, y, w, h, 10);
    c.clip();
    c.fillStyle = "rgba(255,255,255,0.22)";
    c.beginPath();
    c.moveTo(mx(minX), y + h);
    for (var j = 0; j < g.length; j++) c.lineTo(mx(g[j][0]), my(g[j][1]));
    c.lineTo(mx(maxX), y + h);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(111,200,255,0.9)";
    LV.waters.forEach(function (wa) {
      c.fillRect(mx(wa.x), my(wa.top) - 1, wa.w * kx, 3);
    });
    // görünen alan
    var vx0 = mx(cam.x - cam.vw / 2);
    var vx1 = mx(cam.x + cam.vw / 2);
    c.strokeStyle = "rgba(255,255,255,0.35)";
    c.lineWidth = 1;
    c.strokeRect(vx0, y + 2, vx1 - vx0, h - 4);
    // kale
    c.fillStyle = LV.boss ? "#FFD24A" : "#FF4D6D";
    var gxm = mx(LV.goal.x + LV.goal.w / 2);
    var gym = my(LV.goal.y);
    c.fillRect(gxm - 1, gym - 10, 2, 10);
    c.beginPath();
    c.moveTo(gxm + 1, gym - 10);
    c.lineTo(gxm + 8, gym - 7);
    c.lineTo(gxm + 1, gym - 4);
    c.closePath();
    c.fill();
    // top
    c.fillStyle = "#FFFFFF";
    c.beginPath();
    c.arc(mx(ball.x), my(ball.y) - 1, 3.2, 0, Math.PI * 2);
    c.fill();
    c.restore();
    // kaleye uzaklık
    var dist = Math.max(0, Math.round(LV.goal.x - ball.x));
    var label = dist + " m";
    c.font = A.font(11, 900);
    var lw = c.measureText(label).width + 14;
    c.fillStyle = "rgba(10,14,36,0.62)";
    A.roundRect(c, x0 + w - lw - 4, y + h + 4, lw, 20, 10);
    c.fill();
    c.fillStyle = "#FFFFFF";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(label, x0 + w - lw / 2 - 4, y + h + 14.5);
  }

  function drawBanner(c) {
    if (!banner) return;
    var t = banner.t;
    var dur = state === "fail" ? 1e9 : 1.8;
    if (t > dur) {
      banner = null;
      return;
    }
    var k = A.easeOutBack(Math.min(1, t / 0.3));
    var fade = t > dur - 0.3 ? (dur - t) / 0.3 : 1;
    c.save();
    c.globalAlpha = clamp(fade, 0, 1);
    var cy = H * 0.34;
    c.translate(W / 2, cy);
    c.scale(k, k);
    A.bigText(c, banner.text, 0, 0, fitSize(c, banner.text, Math.min(52, W * 0.12), W - 40), banner.color, { letter: 1 });
    if (banner.sub) {
      c.font = A.font(15, 800);
      c.textAlign = "center";
      c.textBaseline = "middle";
      var tw = c.measureText(banner.sub).width + 24;
      c.fillStyle = "rgba(10,14,36,0.55)";
      A.roundRect(c, -tw / 2, 30, tw, 28, 14);
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.fillText(banner.sub, 0, 45);
    }
    c.restore();
  }

  function drawHints(c) {
    if (state === "intro") {
      var a = Math.min(1, stateT / 0.3) * (stateT > introLen() ? Math.max(0, 1 - (stateT - introLen()) / 0.5) : 1);
      c.save();
      c.globalAlpha = a;
      var cy = H * 0.3;
      var title = LV.boss ? "KUPA DELİĞİ" : "DELİK " + LV.level;
      A.bigText(c, title, W / 2, cy, fitSize(c, title, Math.min(42, W * 0.1), W - 40), LV.boss ? "#FFD24A" : "#FFFFFF", { letter: 2 });
      c.font = A.font(15, 800);
      c.textAlign = "center";
      c.textBaseline = "middle";
      var line = LV.zoneName + "  ·  Par " + LV.par;
      var tw = c.measureText(line).width + 28;
      c.fillStyle = "rgba(10,14,36,0.55)";
      A.roundRect(c, W / 2 - tw / 2, cy + 30, tw, 30, 15);
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.fillText(line, W / 2, cy + 46);
      var tip = unlockOf(LV.level);
      if (tip) {
        var tipW = Math.min(W - 40, 320);
        c.font = A.font(13, 700);
        var lines = wrap(c, tip.text, tipW - 28);
        var th = 34 + lines.length * 18;
        var ty = cy + 74;
        c.fillStyle = "rgba(255,255,255,0.94)";
        A.roundRect(c, W / 2 - tipW / 2, ty, tipW, th, 16);
        c.fill();
        c.fillStyle = "#5B3DF5";
        c.font = A.font(11, 900);
        c.fillText("YENİ · " + tip.name, W / 2, ty + 16);
        c.fillStyle = "#1B1F3B";
        c.font = A.font(13, 700);
        lines.forEach(function (ln, i) {
          c.fillText(ln, W / 2, ty + 36 + i * 18);
        });
      }
      c.restore();
      return;
    }
    if (state === "aim" && !aim && LV.level <= 2 && lvl.shots === 0) {
      // öğretici: el işareti geri çekiyor
      var t = (A.time % 1.8) / 1.8;
      var bx = SX(ball.x);
      var by = SY(ball.y);
      var hx = bx + 30 - A.smooth(Math.min(1, t * 1.6)) * 70;
      var hy = by + 30 + A.smooth(Math.min(1, t * 1.6)) * 46;
      c.save();
      c.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
      c.fillStyle = "rgba(255,255,255,0.95)";
      c.beginPath();
      c.arc(hx, hy, 13, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(91,61,245,0.9)";
      c.beginPath();
      c.arc(hx, hy, 6, 0, Math.PI * 2);
      c.fill();
      c.restore();
      c.font = A.font(15, 800);
      c.textAlign = "center";
      c.textBaseline = "middle";
      var msg = "Parmağını geri çek, nişan al, bırak";
      var mw = c.measureText(msg).width + 28;
      c.fillStyle = "rgba(10,14,36,0.6)";
      A.roundRect(c, W / 2 - mw / 2, H - 70, mw, 34, 17);
      c.fill();
      c.fillStyle = "#FFFFFF";
      c.fillText(msg, W / 2, H - 52);
    }
  }

  /** Büyük yazıyı ekrana sığdırır (kontur payı dahil). */
  function fitSize(c, text, size, maxW) {
    c.font = A.font(size, 900);
    var w = c.measureText(text).width + size * 0.4 + text.length * 2;
    return w > maxW ? Math.max(18, (size * maxW) / w) : size;
  }

  function wrap(c, text, maxW) {
    var words = text.split(" ");
    var lines = [];
    var cur = "";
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
    if (LV) cam.s = W / cam.vw;
  }

  /* ═══════════════════════════ DENETİM ═══════════════════════════ */

  function debug() {
    return {
      state: state,
      LV: LV,
      ball: ball,
      lvl: lvl,
      lvTime: lvTime,
      cam: cam,
      levelSpec: levelSpec,
      goalText: goalText,
      starsFor: starsFor,
      LEVEL_COUNT: LEVEL_COUNT,
      UNLOCKS: UNLOCKS,
      ZONES: ZONES,
      buildWorld: buildWorld,
      simulate: simulate,
      reliefSpot: reliefSpot,
      stepBall: stepBall,
      newBall: newBall,
      R: R,
      DT: DT,
      act: {
        kick: kick,
        undo: undo,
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
