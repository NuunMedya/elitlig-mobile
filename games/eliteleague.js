/*
 * ELITELEAGUE — ElitLig takımlarıyla 5'e 5'ten 11'e 11'e futbol maçı.
 *
 * WebView içinde Canvas 2D (games/core.js çalışma zamanı). Saha üstten
 * yayın açısıyla çizilir, oyuncular ve top ayakta duran 2.5B figürlerdir:
 * dikey telefonda saha boyuna (ev sahibi YUKARI hücum eder), yatayda enine
 * (ev sahibi SAĞA hücum eder) döner.
 *
 * SAHA: kişi sayısına göre büyür (PITCH: 5'e 5'te 80 × 50, 7'ye 7'de 96 × 60,
 * 11'e 11'de 130 × 84 birim); kale ve ceza sahası da onunla. Kenarlar ve kale
 * arkaları ağ/bandla çevrili, top dışarı çıkmaz, bandlardan seker (taç /
 * korner yok). Diziliş takımın `formation` kodundan ("2-3-1", "4-4-2" …;
 * FORMATIONS) kurulur: kadronun ilk SIZE oyuncusu sırayla kaleci, sonra
 * savunmadan hücuma hat hat. Devrede taraf değişmez.
 *
 * DAYANIKLILIK: depar yorar (oyuncunun altındaki çubuk, HIZ düğmesinin yayı);
 * yorgun oyuncu %18'e kadar yavaşlar, koşmayınca toparlanır.
 * ÇALIM: HIZ'a kısa dokunuş (topluyken) = yana sıçrayış, 0.55 sn müdahaleye
 * kapalı. Rakip de zorluk arttıkça çalım atar, daha sıkı markaj yapar.
 *
 * KONTROL (çoklu dokunuş, games/core.js'in tek parmak girdisi kullanılmaz):
 *   sol yarı   sanal analog çubuk (dokunduğun yerde açılır)
 *   ŞUT        basılı tut = güç; bırak = şut. Topsuzken: MÜDAHALE (kayarak top kapma)
 *   PAS        dokun = yerden pas; basılı tutup bırak = ara pası (havadan)
 *              Topsuzken: OYUNCU DEĞİŞTİR (topa en yakın oyuncu)
 *   ARA PAS    koşu yolunun önüne pas (basılı tut = havadan). Topsuzken BASKI:
 *              en yakın takım arkadaşın 2 sn topa basar
 *   HIZ        basılı tut = depar (yorar); topluyken kısa dokun = ÇALIM
 * Yatay ekranda iki başparmak düzeni: çubuk sol altta, dört düğme sağ alt
 * köşenin çevresinde yay şeklinde; çentik payı {type:"insets", left, right}.
 * Pas/şut yönü çubuğun yönüdür; çubuk boşsa oyuncunun baktığı yön.
 *
 * TEKRAR: gerçek maçta gol sonrası son 2.5 sn ağır çekimde (0.5x) yeniden
 * oynar; ekrana dokunmak geçer. PAS ÖNİZLEMESİ: topluyken pasın gideceği
 * arkadaş halkayla gösterilir (PAS ona gider); ŞUT basılıyken kalede nişangâh.
 *
 * KÖPRÜ (RN → oyun, window.ArenaCmd):
 *   {type:"match", home, away, minutes, difficulty:0..3, size:5..11}   maçı kur (insan = ev sahibi)
 *   {type:"demo",  home?, away?, size?}                     vitrin: iki yapay zekâ oynar
 *   {type:"start"}                                          başlama vuruşu
 *   takım: {id, name, short, kit:{primary,secondary}, overall, formation?,
 *           players:[{name, short, back, shirt, role:"GK"|"FP", attrs:{pace,shot,pass,defense,reflex}}]}
 * Oyun → RN:
 *   {type:"over", score, stats:{gf, ga, won, drawn, lost, shots, shotsOn, oppShots, possession, passes}}
 *   {type:"goal", side:0|1, home, away}   (skor değişti; RN isterse kullanır)
 *   {type:"scorers", list:[{side, name, minute, own}]}   maç sonunda, "over"dan hemen önce
 */
(function () {
  "use strict";

  var A = window.Arena;

  /* ═══════════════════════════ sabitler ═══════════════════════════ */

  // Saha ölçüleri oyuncu sayısına göre setPitch() ile kurulur (varsayılan 7'ye 7).
  var L = 96, WD = 60;
  var GY1 = 24, GY2 = 36, GC = 30, GH = 2.5, GD = 3.2;
  var BOX_X = 13, BOX_Y1 = 15, BOX_Y2 = 45;
  var PK = 1; // çizgi ölçeği (L / 96)
  var GRAV = 30;
  var M = 15; // tribün payı (birim)
  var SIZE = 7; // takım başına oyuncu (kaleci dahil)

  // kişi sayısı → [boy, en, kale genişliği, kale yüksekliği]
  var PITCH = { 5: [80, 50, 11, 2.4], 6: [88, 55, 11.5, 2.45], 7: [96, 60, 12, 2.5], 8: [104, 65, 13, 2.6], 9: [112, 70, 14, 2.7], 10: [120, 76, 15, 2.85], 11: [130, 84, 16, 3] };

  /** Kişi sayısına göre dizilişler (ilki varsayılan). Kod: savunmadan hücuma hat sayıları. */
  var FORMATIONS = {
    5: ["2-1-1", "1-2-1", "2-2"],
    6: ["2-2-1", "3-1-1", "2-1-2"],
    7: ["2-3-1", "3-2-1", "2-2-2"],
    8: ["3-3-1", "2-3-2", "3-2-2"],
    9: ["3-3-2", "3-4-1", "4-3-1"],
    10: ["4-3-2", "3-4-2", "4-4-1"],
    11: ["4-4-2", "4-3-3", "3-5-2", "4-2-3-1"],
  };

  var DIFF = [
    { think: 0.4, tackle: 0.85, err: 1.25, speed: 0.97, shotErr: 1.12, keepHelp: 0.06, oppKeep: -0.03, read: 0.25 },
    { think: 0.25, tackle: 1.3, err: 0.85, speed: 1.03, shotErr: 0.9, keepHelp: 0, oppKeep: 0.04, read: 0.55 },
    { think: 0.16, tackle: 1.75, err: 0.6, speed: 1.08, shotErr: 0.74, keepHelp: -0.04, oppKeep: 0.08, read: 0.8 },
    { think: 0.1, tackle: 2.25, err: 0.42, speed: 1.13, shotErr: 0.6, keepHelp: -0.07, oppKeep: 0.12, read: 1 },
  ];

  var SKIN = ["#F1C9A5", "#E0AC82", "#C68B5E", "#9C6B43", "#7A4E2E", "#F5D6BA"];
  var BOOTS = ["#0b0f19", "#f8fafc", "#ef4444", "#facc15", "#22d3ee", "#a3e635", "#f97316"];
  var HAIR = ["#1B1B1B", "#3B2416", "#5A3A22", "#8B5A2B", "#C9A15B", "#2A2A2A", "#111111"];

  /* ═══════════════════════════ durum ═══════════════════════════ */

  var teams = [null, null];
  var ball = null;
  var all = [];
  var ctrl = null; // insanın kontrol ettiği oyuncu
  var human = -1; // insan takımı (0) ya da vitrinde -1
  var diff = DIFF[1];
  var state = "demo"; // demo · pre · kickoff · play · goal · half · end
  var stateT = 0;
  var clock = 0, duration = 240;
  var secondHalf = false, firstKicker = 0;
  var banner = null; // {text, sub, color, t, life}
  var toast = null;
  var scorers = [];
  var pendingEnd = false;
  var lastPossessor = -1;
  var possT = [0, 0];
  var actions = [];
  var celebrate = null;
  var switchNext = null; // topsuzken DEĞİŞTİR'in geçeceği oyuncu
  var passTarget = null, passT = 0; // pas önizlemesi (insanın topu verdiği oyuncu)
  var parts = []; // çim / toz parçacıkları
  var trail = []; // hızlı topun izi
  var rec = []; // tekrar için son saniyelerin kaydı
  var replay = null; // {frames, i, t, side}

  /* ── arkadaş maçı (iki telefon, davet kodu) ──
     net: null | { role: "host" | "guest", ... }. Kurucu (host) maçı oynatır:
     takım 0 onun, takım 1 konuğun; konuğun kumandası soketle gelir. Konuk
     maçı oynatmaz: kurucunun karelerini (~15/sn) ara değerlemeyle çizer ve
     kumandasını gönderir. Mesajlar RN üzerinden: A.send("net", {d}) →
     soket game:relay → karşı RN → {type:"net", d}. */
  var net = null;
  var pads = null; // kurucu: iki tarafın kontrol durumu (withSide ile yüklenir)
  var curSide = 0;
  // İki insan: zorluk farkı yok (iki takımın yapay zekâ yardımcıları eşit).
  var DIFF_2P = { think: 0.25, tackle: 1.15, err: 0.85, speed: 1, shotErr: 0.9, keepHelp: 0, oppKeep: 0, read: 0.55 };
  var SNAP_DT = 1 / 20;
  var STRIDE = 7; // karede oyuncu başına: x, y, yön, adım, vx, vy, bayrak
  var STALE_MS = 2500;

  var W = 0, H = 0, portrait = true, s = 10;
  var cam = { x: L / 2, y: WD / 2 };
  var layer = null, layerScale = 0, layerKey = "";
  var vignette = null;
  var ballM = [1, 0, 0, 0, 1, 0, 0, 0, 1];

  /* ═══════════════════════════ yardımcılar ═══════════════════════════ */

  var clamp = function (v, a, b) {
    return v < a ? a : v > b ? b : v;
  };
  var hyp = Math.hypot;
  function rnd(a, b) {
    return a + Math.random() * (b - a);
  }
  function gauss(m, sd) {
    var u = 1 - Math.random(), v = Math.random();
    return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function hash(str) {
    var h = 2166136261;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function hexOk(c) {
    return typeof c === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c);
  }
  function full(c) {
    if (c.length === 4) return "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    return c;
  }
  function lum(c) {
    var n = parseInt(full(c).slice(1), 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  }
  function cdist(a, b) {
    var x = parseInt(full(a).slice(1), 16), y = parseInt(full(b).slice(1), 16);
    return hyp(((x >> 16) & 255) - ((y >> 16) & 255), ((x >> 8) & 255) - ((y >> 8) & 255), (x & 255) - (y & 255));
  }
  function upTR(t) {
    return String(t || "").toLocaleUpperCase("tr-TR");
  }
  function other(team) {
    return teams[1 - team.side];
  }
  function minuteNow() {
    return Math.min(90, Math.max(1, Math.floor((clock / duration) * 90) + 1));
  }

  /* ═══════════════════════════ takım kurulumu ═══════════════════════════ */

  var FIRST = ["Ahmet", "Mehmet", "Emre", "Burak", "Can", "Mert", "Kerem", "Onur", "Serkan", "Hakan", "Arda", "Yusuf", "Oğuz", "Deniz"];
  var LAST = ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Aydın", "Öztürk", "Arslan", "Doğan", "Kılıç", "Aslan", "Koç", "Kurt", "Polat"];
  function fallbackTeam(seed, name, short, kit) {
    var r = A.seeded(seed);
    var players = [];
    for (var i = 0; i < 11; i++) {
      var f = FIRST[Math.floor(r() * FIRST.length)], l = LAST[Math.floor(r() * LAST.length)];
      var base = 64 + Math.floor(r() * 14);
      players.push({
        name: f + " " + l, short: f[0] + ". " + l, back: upTR(l), shirt: i === 0 ? 1 : [4, 5, 7, 8, 10, 9, 3, 6, 11, 2][i - 1], role: i === 0 ? "GK" : "FP",
        attrs: { pace: base + Math.floor(r() * 10), shot: base + Math.floor(r() * 10), pass: base + Math.floor(r() * 10), defense: base + Math.floor(r() * 10), reflex: i === 0 ? base + 8 : 58 },
      });
    }
    return { id: seed, name: name, short: short, kit: kit, overall: 72, players: players };
  }
  var DEFAULT_HOME = fallbackTeam(11, "Elit Kartallar", "KAR", { primary: "#7c3aed", secondary: "#ffffff" });
  var DEFAULT_AWAY = fallbackTeam(29, "Elit Yıldızlar", "YIL", { primary: "#f59e0b", secondary: "#111827" });

  function attr(p, key) {
    var v = Number(p && p.attrs && p.attrs[key]);
    return isFinite(v) ? clamp(v, 40, 99) : 70;
  }

  /** Sahayı kişi sayısına göre kurar: ölçüler, kale, ceza sahası, çizgiler. */
  function setPitch(n) {
    SIZE = PITCH[n] ? n : 7;
    var d = PITCH[SIZE];
    L = d[0];
    WD = d[1];
    GC = WD / 2;
    GY1 = GC - d[2] / 2;
    GY2 = GC + d[2] / 2;
    GH = d[3];
    PK = L / 96;
    BOX_X = 13 * PK;
    BOX_Y1 = GC - 15 * (WD / 60);
    BOX_Y2 = GC + 15 * (WD / 60);
    POSTS = [[0, GY1], [0, GY2], [L, GY1], [L, GY2]];
    layerKey = "";
  }

  /**
   * Diziliş kodundan ("2-3-1") yerleşim: kaleci + hatlar. fx kendi kale
   * çizgisinden uzaklık (0..1), fy en (0..1). Kenar oyuncuları geniş,
   * ortadakiler hattın biraz önünde durur.
   */
  function buildForm(code, n) {
    var list = FORMATIONS[n] || FORMATIONS[7];
    if (list.indexOf(code) < 0) code = list[0];
    var lines = code.split("-").map(Number);
    var form = [[0.035, 0.5]], kick = [[0.03, 0.5]], line = [0];
    var nl = lines.length;
    for (var li = 0; li < nl; li++) {
      var k = lines[li];
      var fx = nl === 1 ? 0.45 : 0.2 + li * (0.43 / (nl - 1));
      var sp = k === 1 ? 0 : k === 2 ? 0.4 : Math.min(0.33, 0.72 / (k - 1));
      for (var j = 0; j < k; j++) {
        var fy = 0.5 + (j - (k - 1) / 2) * sp;
        var bump = k >= 3 && j > 0 && j < k - 1 ? 0.025 : 0;
        form.push([fx + bump, fy]);
        kick.push([Math.min(0.49, 0.2 + (fx + bump - 0.2) * 0.68), 0.5 + (fy - 0.5) * 0.95]);
        line.push(li + 1);
      }
    }
    return { code: code, form: form, kick: kick, line: line, lines: nl };
  }

  function makeTeam(info, side) {
    info = info && info.players && info.players.length ? info : side === 0 ? DEFAULT_HOME : DEFAULT_AWAY;
    var kit = info.kit || {};
    var primary = hexOk(kit.primary) ? full(kit.primary) : side === 0 ? "#7c3aed" : "#f59e0b";
    var secondary = hexOk(kit.secondary) ? full(kit.secondary) : "#ffffff";
    var f = buildForm(info.formation, SIZE);
    var team = {
      side: side,
      dir: side === 0 ? 1 : -1,
      info: info,
      name: info.name || (side === 0 ? "Ev Sahibi" : "Deplasman"),
      short: upTR(info.short || (info.name || "TKM").slice(0, 3)).slice(0, 3),
      primary: primary,
      secondary: secondary,
      gk: "#22c55e",
      score: 0,
      stats: { shots: 0, shotsOn: 0, passes: 0, tackles: 0, saves: 0 },
      players: [],
      form: f.form,
      kick: f.kick,
      line: f.line,
      lines: f.lines,
      formation: f.code,
      // forma deseni: 0 düz · 1 dikey çizgili · 2 yatay bantlı · 3 çapraz şeritli
      pattern: (hash(String(info.id || info.name || side)) >>> 0) % 4,
    };
    // İlk 11 (RN dizer: kaleci önde, sonra savunmadan hücuma). Kadro kısaysa
    // boşluklar misafir oyuncularla tamamlanır.
    var src = info.players.slice(0, SIZE);
    var pad = side === 0 ? DEFAULT_HOME.players : DEFAULT_AWAY.players;
    for (var k = src.length; k < SIZE; k++) src.push(pad[k]);
    if (src[0].role !== "GK") {
      var gi = -1;
      for (var j = 0; j < src.length; j++) if (src[j].role === "GK") gi = j;
      if (gi > 0) src.unshift(src.splice(gi, 1)[0]);
    }
    for (var i = 0; i < SIZE; i++) {
      var d = src[i];
      var h = hash((d.id || d.name || "") + ":" + i + ":" + side);
      var p = {
        team: team,
        idx: i,
        gk: i === 0,
        data: d,
        name: d.short || d.name || "Oyuncu",
        back: upTR(d.back || d.short || "").slice(0, 10),
        shirt: d.shirt || (i === 0 ? 1 : i + 2),
        pace: attr(d, "pace"),
        shot: attr(d, "shot"),
        pass: attr(d, "pass"),
        def: attr(d, "defense"),
        reflex: i === 0 ? attr(d, "reflex") : 58,
        skin: SKIN[(h >>> 0) % SKIN.length],
        hair: HAIR[(h >>> 4) % HAIR.length],
        bald: (h >>> 9) % 9 === 0,
        boot: BOOTS[(h >>> 6) % BOOTS.length],
        hairStyle: (h >>> 12) % 7 === 0 ? 5 : (h >>> 13) % 5,
        beard: (h >>> 15) % 10 < 3,
        x: 0, y: 0, vx: 0, vy: 0, wx: 0, wy: 0,
        face: side === 0 ? 0 : Math.PI,
        phase: (h % 100) / 16,
        stun: 0, kickCd: 0, aiT: rnd(0, 0.3), tackleT: 0,
        dive: null, slide: 0, sprint: false, hold: 0,
        sta: 1, skill: 0, skillCd: 0,
        target: null,
      };
      p.maxSpeed = 6.4 + ((p.pace - 55) / 37) * 2.0;
      team.players.push(p);
    }
    // Başlama vuruşunda topa dokunan ikinci oyuncu: en öndeki hattın
    // (vuran hariç) ortaya en yakın oyuncusu.
    // Vuran: en öndeki hattın ortaya en yakın oyuncusu.
    var taker = SIZE - 1, partner = 1, best = -1e9;
    for (var t0 = 1; t0 < SIZE; t0++) {
      if (team.line[t0] === team.lines && Math.abs(team.form[t0][1] - 0.5) < Math.abs(team.form[taker][1] - 0.5)) taker = t0;
    }
    team.taker = taker;
    for (var q = 1; q < SIZE; q++) {
      if (q === taker) continue;
      var sc = team.form[q][0] * 10 - Math.abs(team.form[q][1] - 0.5);
      if (sc > best) {
        best = sc;
        partner = q;
      }
    }
    team.partner = partner;
    return team;
  }

  /** Forma çakışması: deplasman ev sahibine çok benziyorsa ters formayı giyer. */
  function fixClash() {
    var h = teams[0], a = teams[1];
    if (cdist(h.primary, a.primary) < 90) {
      var alt = cdist(h.primary, a.secondary) > 110 ? a.secondary : lum(h.primary) > 0.5 ? "#111827" : "#f8fafc";
      var sec = a.primary;
      a.primary = alt;
      a.secondary = cdist(alt, sec) > 60 ? sec : lum(alt) > 0.5 ? "#111827" : "#ffffff";
    }
    // Kaleci formaları: iki takımdan ve birbirinden ayrışan renkler.
    var gkPool = ["#22c55e", "#06b6d4", "#f97316", "#eab308", "#ec4899", "#111827", "#a3e635"];
    var used = [h.primary, a.primary, h.secondary, a.secondary];
    var pickGk = function (avoid) {
      for (var i = 0; i < gkPool.length; i++) {
        var c = gkPool[i], ok = true;
        for (var j = 0; j < avoid.length; j++) if (cdist(c, avoid[j]) < 110) ok = false;
        if (ok) return c;
      }
      return gkPool[0];
    };
    h.gk = pickGk(used);
    a.gk = pickGk(used.concat([h.gk]));
  }

  function setupMatch(home, away, opts) {
    var role = opts && opts.net && (opts.net.role === "host" || opts.net.role === "guest") ? opts.net.role : null;
    net = role ? { role: role, snap: null, prev: null, at: 0, off: null, rtt: 180, pingT: 0, sendT: 0, last: performance.now(), ev: [], seq: 0, inT: 0, end: null } : null;
    pads = role === "host" ? [newPad(), newPad()] : null;
    curSide = 0;
    setPitch(clamp(Number(opts && opts.size) || 7, 5, 11) | 0);
    teams = [makeTeam(home, 0), makeTeam(away, 1)];
    fixClash();
    all = teams[0].players.concat(teams[1].players);
    ball = { x: L / 2, y: WD / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, last: null, intended: null, shot: null, inNet: false, spin: 0 };
    scorers = [];
    rec = [];
    replay = null;
    parts = [];
    trail = [];
    possT = [0, 0];
    clock = 0;
    secondHalf = false;
    pendingEnd = false;
    celebrate = null;
    banner = null;
    toast = null;
    actions = [];
    if (opts && opts.demo) {
      human = -1;
      diff = DIFF[1];
      duration = 99999;
      state = "demo";
      kickoff(Math.random() < 0.5 ? 0 : 1, true);
    } else {
      human = net && net.role === "guest" ? 1 : 0;
      diff = net ? DIFF_2P : DIFF[clamp((opts && opts.difficulty) | 0, 0, DIFF.length - 1)];
      duration = clamp(Number(opts && opts.minutes) || 4, 2, 12) * 60;
      firstKicker = 0;
      placeKickoff(0);
      state = "pre";
    }
  }

  /* ═══════════════════════════ iki kumanda ═══════════════════════════ */

  function newPad() {
    return { ctrl: null, actions: [], passTarget: null, passT: 0, pressT: 0, inp: { jw: null, mag: 0, sprint: false, charge: 0, down: false } };
  }
  function savePad(side) {
    var q = pads[side];
    q.ctrl = ctrl;
    q.actions = actions;
    q.passTarget = passTarget;
    q.passT = passT;
    q.pressT = pressT;
  }
  function loadPad(side) {
    var q = pads[side];
    ctrl = q.ctrl;
    actions = q.actions;
    passTarget = q.passTarget;
    passT = q.passT;
    pressT = q.pressT;
    human = side;
    curSide = side;
  }
  /**
   * Kurucu: fn'i verilen tarafın kumandası "insan" iken çalıştırır. Tek
   * oyunculu kod (ctrl, actions, human…) değişmeden iki kumandaya hizmet eder.
   */
  function withSide(side, fn) {
    if (!pads || side === curSide) return fn();
    var prev = curSide;
    savePad(prev);
    loadPad(side);
    try {
      return fn();
    } finally {
      savePad(side);
      loadPad(prev);
    }
  }
  function eachSide(fn) {
    if (!pads) return fn();
    withSide(0, fn);
    withSide(1, fn);
  }
  /** Geçerli tarafın kumandası: yerel çubuk/düğmeler ya da soketten gelen. */
  function inp() {
    if (pads && curSide === 1) return pads[1].inp;
    return { jw: joyWorld(), mag: joy.mag, sprint: btns.sprint.id != null, charge: shotCharge(), down: btns.shoot.id != null };
  }
  function remoteStale() {
    return !net || performance.now() - net.last > STALE_MS;
  }

  /* ═══════════════════════════ başlama vuruşu ═══════════════════════════ */

  function worldX(team, fx) {
    return team.dir > 0 ? fx * L : L - fx * L;
  }
  function ownX(team, x) {
    return team.dir > 0 ? x : L - x;
  }

  function placeKickoff(kicker) {
    for (var t = 0; t < 2; t++) {
      var team = teams[t];
      for (var i = 0; i < SIZE; i++) {
        var p = team.players[i];
        var f = team.kick[i];
        var fx = f[0];
        if (t !== kicker) fx = Math.min(fx, 0.5 - (7.8 * PK) / L);
        if (i === team.partner && t === kicker) fx = 0.47;
        p.x = worldX(team, fx);
        p.y = f[1] * WD;
        if (i === team.partner && t === kicker) p.y = WD / 2 + 3.2;
        p.vx = p.vy = p.wx = p.wy = 0;
        p.face = team.dir > 0 ? 0 : Math.PI;
        p.stun = p.kickCd = p.slide = 0;
        p.dive = null;
        p.hold = 0;
        p.sta = Math.min(1, p.sta + 0.25);
      }
    }
    ball.x = L / 2;
    ball.y = WD / 2;
    ball.z = ball.vx = ball.vy = ball.vz = 0;
    ball.owner = null;
    ball.intended = null;
    ball.shot = null;
    ball.inNet = false;
    var taker = teams[kicker].players[teams[kicker].taker];
    taker.x = L / 2 - teams[kicker].dir * 0.9;
    taker.y = WD / 2;
    giveBall(taker, true);
    if (human >= 0) {
      eachSide(function () {
        ctrl = kicker === human ? taker : nearestTo(teams[human], ball.x, ball.y, true);
      });
    }
  }

  function kickoff(kicker, quiet) {
    placeKickoff(kicker);
    rec = [];
    trail = [];
    celebrate = null;
    state = state === "demo" ? "demo" : "kickoff";
    stateT = 1.1;
    if (!quiet) A.sound("whistle");
  }

  /* ═══════════════════════════ top ═══════════════════════════ */

  function giveBall(p, silent) {
    var prev = ball.owner;
    ball.owner = p;
    ball.last = p;
    ball.intended = null;
    ball.shot = null;
    ball.z = 0;
    ball.vz = 0;
    p.hold = 0;
    if (prev && prev.team !== p.team && !silent) p.team.stats.tackles += 0;
    if (human < 0) return;
    eachSide(function () {
      if (p.team.side === human && !p.gk) ctrl = p;
      if (p.team.side !== human && (!prev || prev.team !== p.team) && ctrl) {
        // Rakip topu aldı: topa en yakın oyuncuna geç.
        var n = nearestTo(teams[human], p.x, p.y, true);
        if (n) ctrl = n;
      }
    });
  }

  function releaseBall(p) {
    ball.owner = null;
    p.kickCd = 0.32;
    ball.last = p;
  }

  function nearestTo(team, x, y, outfield, except) {
    var best = null, bd = 1e9;
    for (var i = 0; i < SIZE; i++) {
      var p = team.players[i];
      if ((outfield && p.gk) || p === except) continue;
      var d = hyp(p.x - x, p.y - y);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best;
  }

  /** p → q doğrusuna rakiplerin en yakın uzaklığı (pas yolu ne kadar açık). */
  function laneOpen(team, x0, y0, x1, y1) {
    var opp = other(team), best = 99;
    var dx = x1 - x0, dy = y1 - y0, len2 = dx * dx + dy * dy || 1;
    for (var i = 0; i < SIZE; i++) {
      var o = opp.players[i];
      var t = clamp(((o.x - x0) * dx + (o.y - y0) * dy) / len2, 0, 1);
      var d = hyp(x0 + dx * t - o.x, y0 + dy * t - o.y);
      if (d < best) best = d;
    }
    return best;
  }

  function pickReceiver(p, hx, hy) {
    var team = p.team, best = null, bs = -1e9;
    var hint = hx || hy ? hyp(hx, hy) : 0;
    for (var i = 0; i < SIZE; i++) {
      var q = team.players[i];
      if (q === p) continue;
      var dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy);
      if (d < 3 || d > 50) continue;
      var align = hint ? (dx * hx + dy * hy) / (d * hint) : 0;
      if (hint && align < 0.15) continue;
      var fwd = ((q.x - p.x) * team.dir) / 30;
      var open = Math.min(laneOpen(team, p.x, p.y, q.x, q.y), 6) / 6;
      var score = align * 2.6 + fwd * 0.9 + open * 1.7 - d / 55 - (q.gk ? 2.5 : 0);
      if (score > bs) {
        bs = score;
        best = q;
      }
    }
    return best;
  }

  function doPass(p, q, lofted, through) {
    if (!q) return;
    var team = p.team;
    var d0 = hyp(q.x - p.x, q.y - p.y);
    var spd = lofted ? clamp(11 + d0 * 0.55, 13, 25) : clamp(9 + d0 * 1.15, 12, 27);
    var t = d0 / spd;
    var tx = q.x + q.vx * t * 0.85, ty = q.y + q.vy * t * 0.85;
    if (through) {
      tx += team.dir * clamp(6 + d0 * 0.12, 5, 11);
      ty += (GC - ty) * 0.15;
    }
    tx = clamp(tx, 1.5, L - 1.5);
    ty = clamp(ty, 1.5, WD - 1.5);
    var dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy) || 1;
    spd = lofted ? clamp(11 + d * 0.55, 13, 25) : clamp(9 + d * 1.15, 12, 27);
    var isAi = human < 0 || team.side !== human;
    var errSd = (1 - p.pass / 100) * 0.12 * (isAi ? diff.err : 0.8) + (p.sprint ? 0.03 : 0);
    var ang = Math.atan2(dy, dx) + gauss(0, errSd);
    releaseBall(p);
    ball.vx = Math.cos(ang) * spd;
    ball.vy = Math.sin(ang) * spd;
    if (lofted) {
      var tt = d / spd;
      ball.vz = (GRAV * tt) / 2;
      ball.z = 0.2;
    } else {
      ball.vz = 0;
    }
    ball.intended = q;
    ball.shot = null;
    team.stats.passes++;
    p.face = ang;
    A.sound(lofted ? "swish" : "kick");
    if (human >= 0 && team.side === human && !q.gk) ctrl = q;
  }

  function doShoot(p, power, aim) {
    var team = p.team, opp = other(team);
    var gx = team.dir > 0 ? L : 0;
    var gk = opp.players[0];
    if (aim == null) {
      // Kalecinin uzak köşesi (biraz rastgele).
      aim = (gk.y < GC ? 1 : -1) * rnd(0.5, 1.0);
    }
    var isAi = human < 0 || team.side !== human;
    var dist = hyp(gx - p.x, GC - p.y);
    var sd = ((1 - p.shot / 100) * 3.4 + power * 1.3 + dist / 30) * (isAi ? diff.shotErr : 0.9);
    var ty = GC + aim * (GY2 - GY1) * 0.44 + gauss(0, sd);
    var spd = 16 + power * 15 + ((p.shot - 55) / 37) * 4;
    var hgt = 0.25 + power * 1.25 + Math.abs(gauss(0, 0.35 + power * 0.9 * (1 - p.shot / 110)));
    var dx = gx - p.x, dy = ty - p.y, d = hyp(dx, dy) || 1;
    var t = d / spd;
    releaseBall(p);
    p.kickCd = 0.5;
    ball.vx = (dx / d) * spd;
    ball.vy = (dy / d) * spd;
    ball.vz = (hgt + 0.5 * GRAV * t * t) / t;
    ball.vz = Math.min(ball.vz, 16);
    ball.z = 0.15;
    ball.intended = null;
    team.stats.shots++;
    burst(p.x, p.y, 6, 3 + power * 3);
    var onTarget = ty > GY1 + 0.2 && ty < GY2 - 0.2 && hgt < GH - 0.1;
    if (onTarget) team.stats.shotsOn++;
    ball.shot = { team: team, by: p, onTarget: onTarget, roll: Math.random(), saveP: 0 };
    p.face = Math.atan2(dy, dx);
    keeperReact(opp);
    A.sound("shoot");
    A.haptic("medium");
  }

  /** Şut gelince kaleci: topun kale çizgisini geçeceği yere uzanır. */
  function keeperReact(team) {
    var gk = team.players[0];
    if (!ball.shot || Math.abs(ball.vx) < 1) return;
    var t = (gk.x - ball.x) / ball.vx;
    if (t <= 0) return;
    var py = ball.y + ball.vy * t;
    var pz = ball.z + ball.vz * t - 0.5 * GRAV * t * t;
    var spd = hyp(ball.vx, ball.vy);
    var reach = 1.1 + ((gk.reflex - 58) / 34) * 1.4 + t * (7 + gk.reflex * 0.04);
    var dy = Math.abs(py - gk.y);
    var p = 0.97 - (dy / 7) * 0.42 - ((spd - 22) / 30) * 0.25 + (gk.reflex - 75) / 110 - (ball.shot.by.shot - 75) / 160 + Math.min(0.15, (Math.abs(gk.x - ball.x) - 12) / 60);
    if (human >= 0) p += team.side === human ? diff.keepHelp : diff.oppKeep;
    if (dy > reach) p = 0;
    if (pz > GH + 0.4) p = Math.max(p, 0.7); // aut olacak top: kaleci izler
    ball.shot.saveP = clamp(p, 0.05, 0.94);
    var save = ball.shot.roll < ball.shot.saveP;
    var miss = save ? 0 : (py > gk.y ? -1 : 1) * rnd(0.6, 1.4);
    if (py > GY1 - 1.5 && py < GY2 + 1.5 && pz < GH + 0.6) {
      gk.dive = { y: clamp(py + miss, GY1 - 1, GY2 + 1), z: clamp(pz, 0, GH), t: 0.85, save: save, dir: py > gk.y ? 1 : -1 };
    }
  }

  /**
   * ÇALIM: topla yana sıçrama + kısa süre müdahaleye kapalı (0.55 sn).
   * İnsan: HIZ düğmesine kısa dokunuş. Yapay zekâ: zorlukla artan sıklıkta.
   */
  function doSkill(p, presser, jw) {
    var team = p.team;
    var fx = jw ? jw.x : team.dir, fy = jw ? jw.y : 0;
    var side = presser ? (p.y >= presser.y ? 1 : -1) : Math.random() < 0.5 ? 1 : -1;
    if (p.y < 4) side = 1;
    if (p.y > WD - 4) side = -1;
    var nx = -fy * side, ny = fx * side;
    if (!jw) {
      nx = 0;
      ny = side;
    }
    p.vx = fx * 4 + nx * 7.5;
    p.vy = fy * 4 + ny * 7.5;
    p.wx = p.vx;
    p.wy = p.vy;
    p.skill = 0.55;
    p.skillCd = 2.4;
    burst(p.x, p.y, 5, 3);
    p.sta = Math.max(0, p.sta - 0.08);
    if (presser && presser.tackleT) presser.tackleT = 0;
    A.sound("swish");
    if (human >= 0 && team.side === human) {
      A.haptic("light");
      showToast("Çalım!");
    }
  }

  /** Çim / toz parçacığı (kayma, şut, çalım). */
  function burst(x, y, n, power, col) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = rnd(0.5, 1) * power;
      parts.push({ x: x, y: y, z: 0.05, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: rnd(1.5, 4), life: rnd(0.35, 0.7), t: 0, col: col || (Math.random() < 0.6 ? "#3f9e4f" : "#2b7a39") });
    }
    if (parts.length > 160) parts.splice(0, parts.length - 160);
  }
  function stepParts(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var q = parts[i];
      q.t += dt;
      q.vz -= GRAV * 0.6 * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z = Math.max(0, q.z + q.vz * dt);
      if (q.t > q.life) parts.splice(i, 1);
    }
    // top izi: hızlı ve havadaki top
    var sp = hyp(ball.vx, ball.vy);
    if (!ball.owner && sp > 15) trail.push({ x: ball.x, y: ball.y, z: ball.z, t: 0 });
    for (var j = trail.length - 1; j >= 0; j--) {
      trail[j].t += dt;
      if (trail[j].t > 0.22) trail.splice(j, 1);
    }
  }

  /** Tekrar kaydı: son 4 saniye (60 kare/sn), yalnız gerçek maçta. */
  function record() {
    var f = { b: [ball.x, ball.y, ball.z], p: new Float32Array(all.length * 6) };
    for (var i = 0; i < all.length; i++) {
      var q = all[i], o = i * 6;
      f.p[o] = q.x;
      f.p[o + 1] = q.y;
      f.p[o + 2] = q.face;
      f.p[o + 3] = q.phase;
      f.p[o + 4] = hyp(q.vx, q.vy);
      f.p[o + 5] = q.slide > 0 || (q.gk && q.dive) || q.stun > 0.2 ? 1 : 0;
    }
    rec.push(f);
    if (rec.length > 240) rec.shift();
  }
  function applyFrame(f) {
    ball.x = f.b[0];
    ball.y = f.b[1];
    ball.z = f.b[2];
    ball.owner = null;
    for (var i = 0; i < all.length; i++) {
      var q = all[i], o = i * 6;
      q.x = f.p[o];
      q.y = f.p[o + 1];
      q.face = f.p[o + 2];
      q.phase = f.p[o + 3];
      q.vx = Math.cos(q.face) * f.p[o + 4];
      q.vy = Math.sin(q.face) * f.p[o + 4];
      q.slide = f.p[o + 5] && !q.gk ? 0.1 : 0;
      q.dive = null;
      q.stun = 0;
    }
  }
  function startReplay(side) {
    if (rec.length < 30) return false;
    replay = { frames: rec.slice(-150), i: 0, t: 0, side: side };
    rec = [];
    trail = [];
    return true;
  }
  /** Tekrarı geç (ekrana dokunuş). */
  function skipReplay() {
    if (replay) replay.i = replay.frames.length;
  }

  function looseBall(fromX, fromY, power) {
    var a = Math.atan2(ball.y - fromY, ball.x - fromX) + rnd(-0.7, 0.7);
    ball.owner = null;
    ball.vx = Math.cos(a) * power;
    ball.vy = Math.sin(a) * power;
    ball.vz = rnd(0, 3);
    ball.intended = null;
    ball.shot = null;
  }

  /* ═══════════════════════════ golcü / gol ═══════════════════════════ */

  function goalFor(side) {
    if (state !== "play" && state !== "demo") return;
    var team = teams[side];
    team.score++;
    var by = ball.last;
    var own = by && by.team.side !== side;
    var minute = minuteNow();
    if (state === "play") scorers.push({ side: side, name: by ? by.name : "", minute: minute, own: own ? 1 : 0 });
    celebrate = { side: side, by: own ? null : by };
    banner = { text: "GOL!", sub: by ? (own ? "Kendi kalesine · " + by.name : by.name + " · " + minute + "'") : team.name, color: team.primary, t: 0, life: 3.2 };
    A.sound("net");
    A.sound("cheer");
    A.haptic("heavy");
    var sc = toScreen(ball.x, ball.y);
    A.confetti(sc.x, sc.y - 20, 70, [team.primary, team.secondary, "#FFD24A", "#FFFFFF"]);
    A.shake(10);
    A.send("goal", { side: side, home: teams[0].score, away: teams[1].score });
    stateT = 3.4;
    if (state === "play") state = "goal";
    else stateT = 3.0; // vitrin: kendi akışı
    ball.owner = null;
  }

  /* ═══════════════════════════ fizik ═══════════════════════════ */

  var POSTS = [[0, GY1], [0, GY2], [L, GY1], [L, GY2]];

  function stepBall(dt) {
    var b = ball;
    if (b.owner) {
      var p = b.owner;
      var lead = 0.75 + Math.min(0.35, hyp(p.vx, p.vy) * 0.04);
      var tx = p.x + Math.cos(p.face) * lead, ty = p.y + Math.sin(p.face) * lead;
      var k = 1 - Math.exp(-22 * dt);
      var nx = b.x + (tx - b.x) * k, ny = b.y + (ty - b.y) * k;
      b.vx = (nx - b.x) / Math.max(dt, 1e-4);
      b.vy = (ny - b.y) / Math.max(dt, 1e-4);
      b.x = nx;
      b.y = ny;
      b.z = 0;
      b.vz = 0;
      spinBall(dt);
      return;
    }
    b.vz -= GRAV * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (b.vz < -3) {
        b.vz = -b.vz * 0.45;
        b.vx *= 0.86;
        b.vy *= 0.86;
        if (b.vz > 3) A.sound("tap");
      } else b.vz = 0;
    }
    var sp = hyp(b.vx, b.vy);
    if (b.z < 0.05 && sp > 0) {
      var dec = Math.max(0, sp - (3.2 + sp * 0.55) * dt) / sp;
      b.vx *= dec;
      b.vy *= dec;
    } else {
      var drag = Math.exp(-0.12 * dt);
      b.vx *= drag;
      b.vy *= drag;
    }
    spinBall(dt);

    // direkler
    if (b.z < GH + 0.15 && !b.inNet) {
      for (var i = 0; i < 4; i++) {
        var px = POSTS[i][0], py = POSTS[i][1];
        var dx = b.x - px, dy = b.y - py, d = hyp(dx, dy);
        if (d < 0.42 && d > 0) {
          var nx2 = dx / d, ny2 = dy / d, dot = b.vx * nx2 + b.vy * ny2;
          if (dot < 0) {
            b.vx -= 1.7 * dot * nx2;
            b.vy -= 1.7 * dot * ny2;
            b.x = px + nx2 * 0.43;
            b.y = py + ny2 * 0.43;
            A.sound("post");
            A.shake(4);
            showToast("Direk!");
          }
        }
      }
    }

    // kale çizgileri / kale arkası bandı
    var mouth = b.y > GY1 && b.y < GY2;
    if (!b.inNet) {
      if (b.x < 0 || b.x > L) {
        var side = b.x < 0 ? 1 : 0; // x<0: 0'ın kalesi → 1 atar
        if (mouth && b.z < GH - 0.12) {
          b.inNet = true;
          goalFor(side);
        } else if (mouth && b.z < GH + 0.3) {
          // üst direk
          b.x = b.x < 0 ? 0.05 : L - 0.05;
          b.vx = -b.vx * 0.55;
          b.vz = Math.abs(b.vz) * 0.4 + 1;
          A.sound("post");
          A.shake(4);
          showToast("Üst direk!");
        } else {
          b.x = b.x < 0 ? 0 : L;
          b.vx = -b.vx * 0.5;
          A.sound("thud");
          if (b.shot) {
            b.shot = null;
            if (state === "play" || state === "demo") showToast("Az farkla dışarı");
          }
        }
      }
    } else {
      // ağın içinde: yavaşla, ağdan çıkma
      if (b.x < -GD + 0.4) {
        b.x = -GD + 0.4;
        b.vx = Math.abs(b.vx) * 0.12;
      }
      if (b.x > L + GD - 0.4) {
        b.x = L + GD - 0.4;
        b.vx = -Math.abs(b.vx) * 0.12;
      }
      if (b.y < GY1 + 0.3 || b.y > GY2 - 0.3) {
        b.y = clamp(b.y, GY1 + 0.3, GY2 - 0.3);
        b.vy *= -0.2;
      }
      if (b.z > GH - 0.3) {
        b.z = GH - 0.3;
        b.vz = -Math.abs(b.vz) * 0.2;
      }
      b.vx *= Math.exp(-3 * dt);
      b.vy *= Math.exp(-3 * dt);
    }
    if (b.y < 0.25 || b.y > WD - 0.25) {
      b.y = clamp(b.y, 0.25, WD - 0.25);
      b.vy = -b.vy * 0.55;
      if (Math.abs(b.vy) > 2) A.sound("thud");
    }
  }

  function spinBall(dt) {
    var vx = ball.vx, vy = ball.vy, sp = hyp(vx, vy);
    if (sp < 0.2) return;
    // ekran yönünde yuvarlanma
    var sv = vecToScreen(vx, vy);
    A.rotate(ballM, [-sv.y, sv.x, 0], (sp * dt) / 0.32);
  }

  /* ═══════════════════════════ oyuncular ═══════════════════════════ */

  function moveTo(p, tx, ty, f) {
    var dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
    if (d < 0.35) {
      p.wx = p.wy = 0;
      return d;
    }
    var spd = Math.min(p.maxSpeed * (f || 1) * staF(p), d * 3.2);
    p.wx = (dx / d) * spd;
    p.wy = (dy / d) * spd;
    return d;
  }

  /** Yorgunluk hız çarpanı: dayanıklılık bitince oyuncu %18 yavaşlar. */
  function staF(p) {
    return 0.82 + 0.18 * Math.min(1, p.sta * 1.6);
  }

  function stepPlayer(p, dt) {
    if (p.kickCd > 0) p.kickCd -= dt;
    if (p.skill > 0) p.skill -= dt;
    if (p.skillCd > 0) p.skillCd -= dt;
    var run = hyp(p.vx, p.vy);
    if (p.sprint && run > p.maxSpeed * 0.95) p.sta = Math.max(0, p.sta - dt * 0.13);
    else p.sta = Math.min(1, p.sta + dt * (run < 3 ? 0.07 : 0.035));
    if (p.stun > 0) {
      p.stun -= dt;
      var fr = Math.exp(-5 * dt);
      p.vx *= fr;
      p.vy *= fr;
    } else {
      var acc = p.gk && p.dive ? 30 : p === ctrl && human >= 0 ? 15 : 9;
      var k = 1 - Math.exp(-acc * dt);
      p.vx += (p.wx - p.vx) * k;
      p.vy += (p.wy - p.vy) * k;
    }
    if (p.slide > 0) p.slide -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    var minX = p.gk ? 0.3 : 0.7;
    p.x = clamp(p.x, minX, L - minX);
    p.y = clamp(p.y, 0.7, WD - 0.7);
    var sp = hyp(p.vx, p.vy);
    if (sp > 0.6 && p.stun <= 0) {
      var want = Math.atan2(p.vy, p.vx);
      var da = Math.atan2(Math.sin(want - p.face), Math.cos(want - p.face));
      p.face += da * (1 - Math.exp(-14 * dt));
    }
    p.phase += sp * dt * 1.75;
  }

  function separate() {
    for (var i = 0; i < all.length; i++) {
      var a = all[i];
      for (var j = i + 1; j < all.length; j++) {
        var b = all[j];
        var dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy);
        if (d < 1.25 && d > 0.001) {
          var push = (1.25 - d) * 0.5;
          var nx = dx / d, ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  /** Topa sahip olma: serbest topa yakın oyuncu topu alır (kaleci elle). */
  function pickups() {
    var b = ball;
    if (b.owner || b.inNet) return;
    var best = null, bd = 1e9;
    var sp = hyp(b.vx, b.vy);
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      if (p.kickCd > 0 || p.stun > 0.25) continue;
      var inBox = p.gk && ownX(p.team, p.x) < BOX_X + 1 && p.y > BOX_Y1 - 1 && p.y < BOX_Y2 + 1;
      var reach = inBox ? (p.dive ? 1.9 : 1.45) : 1.05;
      var zMax = inBox ? 2.75 : 1.15;
      var d = hyp(b.x - p.x, b.y - p.y);
      if (d < reach && b.z < zMax && d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return;
    var p2 = best;
    // Şut: kaleci kurtarışı planlıdır; saha oyuncusu sert şutu bloklar.
    if (b.shot && b.shot.team !== p2.team) {
      if (p2.gk) {
        if (b.shot.roll < b.shot.saveP || !b.shot.onTarget) {
          if (sp > 23 && b.shot.onTarget) {
            // çeldi
            b.vx = -b.vx * 0.35 + rnd(-3, 3);
            b.vy = (b.y > p2.y ? 1 : -1) * rnd(6, 11);
            b.vz = rnd(2, 5);
            b.shot = null;
            b.last = p2;
            p2.kickCd = 0.6;
            A.sound("thud");
            showToast("Kurtarış! " + p2.name);
            p2.team.stats.saves++;
            A.haptic("light");
            return;
          }
          if (b.shot.onTarget) {
            showToast("Kurtarış! " + p2.name);
            p2.team.stats.saves++;
          }
          giveBall(p2);
          return;
        }
        p2.kickCd = 1.2; // kaleci geçildi
        return;
      }
      if (sp > 20) {
        b.vx = -b.vx * 0.3 + rnd(-4, 4);
        b.vy = b.vy * 0.3 + rnd(-6, 6);
        b.vz = rnd(1, 4);
        b.shot = null;
        b.last = p2;
        p2.kickCd = 0.4;
        A.sound("thud");
        showToast("Blok!");
        return;
      }
    }
    // Sert pası rakip kontrol edemeyebilir.
    if (sp > 21 && b.intended !== p2 && !p2.gk && Math.random() < 0.5) {
      b.vx *= 0.5;
      b.vy *= 0.5;
      b.vz = rnd(1, 3);
      b.last = p2;
      p2.kickCd = 0.3;
      return;
    }
    if (b.intended && b.intended !== p2 && b.intended.team !== p2.team) p2.team.stats.tackles++;
    giveBall(p2);
    A.sound("tap");
  }

  /* ═══════════════════════════ yapay zekâ ═══════════════════════════ */

  function slot(team, idx, attacking) {
    var f = team.form[idx];
    var bx = ownX(team, ball.x) / L;
    var fx = f[0] + (attacking ? 0.14 : -0.03) + (bx - 0.5) * 0.48;
    fx = idx === 0 ? f[0] : clamp(fx, 0.07, 0.9);
    var fy = f[1] + (ball.y / WD - 0.5) * (idx === 0 ? 0 : 0.32);
    return { x: worldX(team, fx), y: clamp(fy, 0.06, 0.94) * WD };
  }

  function teamAI(team, dt) {
    var opp = other(team);
    var owner = ball.owner;
    var hasBall = owner && owner.team === team;
    var free = !owner;
    // topa en yakın iki saha oyuncusu
    var c1 = null, c2 = null, d1 = 1e9, d2 = 1e9;
    var bx = ball.x + ball.vx * 0.25, by = ball.y + ball.vy * 0.25;
    for (var i = 1; i < SIZE; i++) {
      var q = team.players[i];
      var d = hyp(q.x - bx, q.y - by);
      if (d < d1) {
        c2 = c1;
        d2 = d1;
        c1 = q;
        d1 = d;
      } else if (d < d2) {
        c2 = q;
        d2 = d;
      }
    }
    var humanTeam = team.side === human;
    for (var j = 0; j < SIZE; j++) {
      var p = team.players[j];
      if (p === ctrl) continue;
      p.sprint = false;
      if (p.stun > 0) {
        p.wx = p.wy = 0;
        continue;
      }
      if (p.gk) {
        keeperAI(p, dt);
        continue;
      }
      if (owner === p) {
        carrierAI(p, dt);
        continue;
      }
      if (free && ball.intended === p) {
        var t = clamp(hyp(ball.x - p.x, ball.y - p.y) / 18, 0.05, 0.6);
        moveTo(p, ball.x + ball.vx * t, ball.y + ball.vy * t, 1.1);
        continue;
      }
      if (hasBall) {
        supportAI(p, owner);
        continue;
      }
      // savunma / serbest top
      var chaseOk = humanTeam ? p === c1 && ctrl && hyp(ctrl.x - ball.x, ctrl.y - ball.y) > d1 + 3 : p === c1;
      if (free && (chaseOk || (p === c1 && !ball.intended))) {
        var tt = clamp(d1 / 14, 0.05, 0.7);
        moveTo(p, ball.x + ball.vx * tt, ball.y + ball.vy * tt, 1.12 * diff.speed);
        p.sprint = true;
        continue;
      }
      if (owner && owner.team !== team && (p === c1 || (p === c2 && ownX(team, ball.x) < L * 0.45))) {
        if (humanTeam && pressT > 0) {
          var helper = c1 === ctrl ? c2 : c1;
          if (p === helper) {
            pressAI(p, owner, team, dt, true);
            continue;
          }
        }
        if (humanTeam && p === c1 && ctrl && hyp(ctrl.x - owner.x, ctrl.y - owner.y) < 6) {
          // insan baskı yapıyor: bu oyuncu pas yolunu kapatır
          defendAI(p, team, opp);
          continue;
        }
        pressAI(p, owner, team, dt, p === c1);
        continue;
      }
      defendAI(p, team, opp);
    }
  }

  function pressAI(p, owner, team, dt, first) {
    var gx = team.dir > 0 ? 0 : L;
    var dx = gx - owner.x, dy = GC - owner.y, d = hyp(dx, dy) || 1;
    var off = first ? 0.7 : 4.5;
    var f = (first ? 1.08 : 0.95) * (human >= 0 && team.side !== human ? diff.speed : 1);
    moveTo(p, owner.x + (dx / d) * off, owner.y + (dy / d) * off, f);
    p.sprint = first;
    if (!first || p.kickCd > 0 || owner.skill > 0) return;
    var dist = hyp(owner.x - p.x, owner.y - p.y);
    if (dist < 1.45) {
      p.tackleT += dt;
      if (p.tackleT > 0.45) {
        p.tackleT = 0;
        var mul = human >= 0 && team.side !== human ? diff.tackle : human >= 0 ? 0.8 : 1;
        var chance = 0.25 * mul * (p.def / Math.max(50, owner.pass * 0.6 + owner.pace * 0.4));
        if (owner.sprint) chance *= 1.15;
        if (Math.random() < chance) {
          p.slide = 0.35;
          burst(p.x, p.y, 8, 4);
          owner.stun = 0.45;
          owner.kickCd = 0.5;
          team.stats.tackles++;
          looseBall(owner.x, owner.y, rnd(4, 7));
          ball.last = p;
          A.sound("thud");
          if (owner.team.side === human) A.haptic("warning");
        }
      }
    } else p.tackleT = 0;
  }

  function defendAI(p, team, opp) {
    var sl = slot(team, p.idx, false);
    // en yakın rakip hücumcuyu kale tarafından marke et
    var mk = null, md = 13;
    for (var i = 1; i < SIZE; i++) {
      var o = opp.players[i];
      if (o === ball.owner) continue;
      var d = hyp(o.x - sl.x, o.y - sl.y);
      if (d < md) {
        md = d;
        mk = o;
      }
    }
    var tx = sl.x, ty = sl.y;
    if (mk) {
      var gx = team.dir > 0 ? 0 : L;
      var dx = gx - mk.x, dy = GC - mk.y, d2 = hyp(dx, dy) || 1;
      var rd = human >= 0 && team.side !== human ? diff.read : 0.4;
      var off = 2.2 - rd * 0.9;
      var mx = mk.x + (dx / d2) * off, my = mk.y + (dy / d2) * off;
      var wgt = 0.55 + rd * 0.3;
      tx = sl.x * (1 - wgt) + mx * wgt;
      ty = sl.y * (1 - wgt) + my * wgt;
    }
    moveTo(p, tx, ty, 0.88 + (human >= 0 && team.side !== human ? diff.read * 0.1 : 0));
  }

  function supportAI(p, owner) {
    var team = p.team;
    var sl = slot(team, p.idx, true);
    var tx = sl.x, ty = sl.y;
    var d = hyp(tx - owner.x, ty - owner.y);
    if (d < 7) {
      var a = Math.atan2(ty - owner.y, tx - owner.x);
      tx = owner.x + Math.cos(a) * 8;
      ty = owner.y + Math.sin(a) * 8;
    }
    // forvet derinlemesine koşar
    if (team.line[p.idx] === team.lines) tx = worldX(team, clamp(ownX(team, owner.x) / L + 0.22, 0.5, 0.88));
    // hareketlenme: hafif dalgalanma
    ty += Math.sin(A.time * 0.9 + p.idx * 1.7) * 2.2;
    moveTo(p, clamp(tx, 2, L - 2), clamp(ty, 2, WD - 2), 0.9);
  }

  function carrierAI(p, dt) {
    var team = p.team, opp = other(team);
    var gx = team.dir > 0 ? L : 0;
    p.hold += dt;
    p.aiT -= dt;
    if (!p.target) p.target = { x: gx, y: GC };
    if (p.aiT <= 0) {
      p.aiT = (human >= 0 ? diff.think : 0.3) * rnd(0.7, 1.3);
      var distG = hyp(gx - p.x, GC - p.y);
      var press = 99, presser = null;
      for (var i = 0; i < SIZE; i++) {
        var o = opp.players[i];
        var d = hyp(o.x - p.x, o.y - p.y);
        if (d < press) {
          press = d;
          presser = o;
        }
      }
      var isAiC = human >= 0 && team.side !== human;
      if (isAiC && presser && press < 2.4 && p.skillCd <= 0 && Math.random() < 0.35 * diff.read) {
        doSkill(p, presser);
        return;
      }
      var lane = laneOpen(team, p.x, p.y, gx, GC);
      var rg = 25 + (PK - 1) * 14;
      if (distG < rg && Math.abs(p.y - GC) < 20 * PK && p.hold > 0.25) {
        var ps = distG < 11 * PK ? 0.75 : distG < 17 * PK ? 0.45 : 0.16;
        if (lane < 1.2) ps *= 0.45;
        if (Math.random() < ps) {
          doShoot(p, clamp(0.45 + (distG / rg) * 0.45 + rnd(-0.1, 0.15), 0.3, 1), null);
          return;
        }
      }
      if ((press < 3.4 && Math.random() < 0.72) || (p.hold > 2.6 && Math.random() < 0.5) || Math.random() < 0.06) {
        var q = pickReceiver(p, 0, 0);
        if (q && laneOpen(team, p.x, p.y, q.x, q.y) > 1.1) {
          var far = hyp(q.x - p.x, q.y - p.y);
          var through = (q.x - p.x) * team.dir > 6 && Math.random() < 0.35;
          doPass(p, q, far > 24 || (through && Math.random() < 0.5), through);
          return;
        }
      }
      // çalım hedefi
      var ty = GC + (p.y - GC) * 0.4;
      if (presser && press < 6 && (presser.x - p.x) * team.dir > -1) {
        ty = p.y + (p.y > presser.y ? 1 : -1) * 7;
      }
      var tx = p.x + team.dir * 10;
      p.target = { x: clamp(tx, 2, L - 2), y: clamp(ty, 3, WD - 3) };
    }
    moveTo(p, p.target.x, p.target.y, 0.9 * (human >= 0 && team.side !== human ? diff.speed : 1));
  }

  function keeperAI(p, dt) {
    var team = p.team;
    var gx = team.dir > 0 ? 0 : L;
    if (ball.owner === p) {
      p.hold += dt;
      p.wx = p.wy = 0;
      if (p.hold > 0.9) {
        var q = pickReceiver(p, 0, 0);
        if (q) doPass(p, q, hyp(q.x - p.x, q.y - p.y) > 20, false);
      }
      return;
    }
    if (p.dive) {
      p.dive.t -= dt;
      // Planlanan kurtarış: top kaleciye vardığında eldivene "yapışır".
      if (p.dive.save && !ball.owner && ball.shot && ball.shot.team !== team && Math.abs(ball.x - p.x) < 1.4 && Math.abs(ball.y - p.y) < 2.6 && ball.z < GH + 0.3) {
        p.x += (ball.x - p.x) * 0.5;
        p.y += (ball.y - p.y) * 0.6;
        p.kickCd = 0;
        p.stun = 0;
      }
      var lx = gx + team.dir * 1.1;
      p.wx = (lx - p.x) * 6;
      var dy = p.dive.y - p.y;
      p.wy = clamp(dy * 14, -13, 13);
      if (p.dive.t <= 0) {
        p.dive = null;
        p.stun = 0.35;
      }
      return;
    }
    // kaleyle top arasında, çizgiden biraz önde
    var bx = ball.x, by = ball.y;
    var depth = ownX(team, bx);
    var out = clamp(1.2 + (60 - depth) * -0.02 + (depth < 30 ? 1.5 : 0), 0.9, 3.4);
    var ty = GC + (by - GC) * clamp(0.5 - depth / 200, 0.15, 0.5);
    ty = clamp(ty, GY1 + 0.4, GY2 - 0.4);
    var tx = gx + team.dir * out;
    // kutudaki serbest topa çık
    if (!ball.owner && !ball.shot && depth < BOX_X && by > BOX_Y1 && by < BOX_Y2) {
      var mine = hyp(bx - p.x, by - p.y);
      var nOpp = nearestTo(other(team), bx, by, false);
      if (!nOpp || hyp(nOpp.x - bx, nOpp.y - by) > mine - 1) {
        moveTo(p, bx, by, 1.05);
        return;
      }
    }
    moveTo(p, tx, ty, 0.95);
  }

  /* ═══════════════════════════ insan girdisi ═══════════════════════════ */

  var joy = { id: null, ox: 0, oy: 0, x: 0, y: 0, mag: 0, dx: 0, dy: 0 };
  var btns = {
    shoot: { id: null, t0: 0, x: 0, y: 0, r: 40, label: "ŞUT", alt: "MÜDAHALE", color: "#ef4444" },
    pass: { id: null, t0: 0, x: 0, y: 0, r: 33, label: "PAS", alt: "DEĞİŞTİR", color: "#3b82f6" },
    sprint: { id: null, t0: 0, x: 0, y: 0, r: 27, label: "HIZ", alt: "HIZ", color: "#22c55e" },
    through: { id: null, t0: 0, x: 0, y: 0, r: 30, label: "ARA PAS", alt: "BASKI", color: "#0ea5e9" },
  };
  var JOY_R = 52;
  /** Yatay ekranda çentik / yuvarlak köşe payı (RN {type:"insets"}), CSS px. */
  var padL = 0, padR = 0;
  /** Takım arkadaşına "baskı yap" komutu (topsuzken ARA PAS düğmesi). */
  var pressT = 0;

  function layoutControls() {
    if (!portrait) {
      // YATAY: iki başparmak düzeni. Sol başparmak analog çubuk (ekranın sol
      // alt çeyreği), sağ başparmak köşenin çevresinde yay şeklinde dört düğme:
      // ŞUT köşede en büyük, PAS solunda, ARA PAS ve HIZ üstünde.
      var bl = Math.min(1.25, Math.max(0.95, H / 360));
      var rx = W - padR, lx = padL;
      btns.shoot.r = 46 * bl;
      btns.pass.r = 38 * bl;
      btns.through.r = 32 * bl;
      btns.sprint.r = 31 * bl;
      JOY_R = 62 * bl;
      btns.shoot.x = rx - 76 * bl;
      btns.shoot.y = H - 78 * bl;
      btns.pass.x = rx - 182 * bl;
      btns.pass.y = H - 50 * bl;
      btns.through.x = rx - 170 * bl;
      btns.through.y = H - 146 * bl;
      btns.sprint.x = rx - 70 * bl;
      btns.sprint.y = H - 190 * bl;
      if (joy.id == null) {
        joy.ox = lx + 104 * bl;
        joy.oy = H - 96 * bl;
      }
      return;
    }
    var b = Math.min(1.15, Math.max(0.85, Math.min(W, H) / 390));
    btns.through.r = 26 * b;
    btns.through.x = W - 146 * b;
    btns.through.y = H - 146 * b;
    btns.shoot.r = 37 * b;
    btns.pass.r = 31 * b;
    btns.sprint.r = 27 * b;
    JOY_R = 52 * b;
    btns.shoot.x = W - 66 * b;
    btns.shoot.y = H - 92 * b;
    btns.pass.x = W - 150 * b;
    btns.pass.y = H - 58 * b;
    btns.sprint.x = W - 58 * b;
    btns.sprint.y = H - 186 * b;
    if (joy.id == null) {
      joy.ox = 84 * b;
      joy.oy = H - 96 * b;
    }
  }

  function screenToWorldVec(dx, dy) {
    return portrait ? { x: -dy, y: dx } : { x: dx, y: dy };
  }
  function joyWorld() {
    if (joy.mag < 0.12) return null;
    return screenToWorldVec(joy.dx, joy.dy);
  }

  function pt(e) {
    var r = A.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top - A.safe.top };
  }
  function hitButton(x, y) {
    var best = null, bd = 1e9;
    for (var k in btns) {
      var b = btns[k];
      var d = hyp(x - b.x, y - b.y);
      if (d < b.r * 1.45 && d < bd) {
        bd = d;
        best = k;
      }
    }
    return best;
  }
  function onDown(e) {
    if (state === "replay" && !A.paused) {
      if (!net || net.role === "host") skipReplay();
      return;
    }
    if (A.paused || human < 0 || (state !== "play" && state !== "kickoff")) return;
    var q = pt(e);
    var k = hitButton(q.x, q.y);
    if (k) {
      var b = btns[k];
      if (b.id != null) return;
      b.id = e.pointerId;
      b.t0 = performance.now();
      if (k === "sprint") A.haptic("light");
      return;
    }
    var joyZone = portrait ? q.x < W * 0.55 : q.x < W * 0.46 && q.y > H * 0.18;
    if (joyZone && joy.id == null) {
      joy.id = e.pointerId;
      joy.ox = q.x;
      joy.oy = q.y;
      joy.x = q.x;
      joy.y = q.y;
      joy.mag = 0;
    }
  }
  function onMove(e) {
    if (e.pointerId !== joy.id) return;
    var q = pt(e);
    var dx = q.x - joy.ox, dy = q.y - joy.oy, d = hyp(dx, dy);
    if (d > JOY_R) {
      // taban parmağı izler
      joy.ox = q.x - (dx / d) * JOY_R;
      joy.oy = q.y - (dy / d) * JOY_R;
      dx = q.x - joy.ox;
      dy = q.y - joy.oy;
      d = JOY_R;
    }
    joy.x = q.x;
    joy.y = q.y;
    joy.mag = d / JOY_R;
    joy.dx = d ? dx / d : 0;
    joy.dy = d ? dy / d : 0;
  }
  function onUp(e) {
    if (e.pointerId === joy.id) {
      joy.id = null;
      joy.mag = 0;
      layoutControls();
      return;
    }
    for (var k in btns) {
      var b = btns[k];
      if (b.id !== e.pointerId) continue;
      b.id = null;
      var held = (performance.now() - b.t0) / 1000;
      if (k === "shoot") actions.push({ type: "shoot", held: held });
      else if (k === "pass") actions.push({ type: "pass", held: held });
      else if (k === "through") actions.push({ type: "through", held: held });
      else if (k === "sprint" && held < 0.2) actions.push({ type: "skill", held: held });
    }
  }
  A.canvas.addEventListener("pointerdown", onDown);
  A.canvas.addEventListener("pointermove", onMove);
  A.canvas.addEventListener("pointerup", onUp);
  A.canvas.addEventListener("pointercancel", onUp);

  function shotCharge() {
    if (btns.shoot.id == null) return 0;
    return clamp((performance.now() - btns.shoot.t0) / 1000 / 0.9, 0, 1);
  }

  function humanStep(dt) {
    var p = ctrl;
    if (!p) return;
    var I = inp();
    var jw = I.jw;
    passT -= dt;
    if (ball.owner === p) {
      if (passT <= 0) {
        passT = 0.08;
        var hint = jw || { x: Math.cos(p.face), y: Math.sin(p.face) };
        passTarget = pickReceiver(p, hint.x, hint.y) || pickReceiver(p, 0, 0);
      }
    } else passTarget = null;
    p.sprint = I.sprint;
    if (p.stun > 0) {
      p.wx = p.wy = 0;
    } else if (jw) {
      var spd = p.maxSpeed * staF(p) * (p.sprint && p.sta > 0.02 ? 1.32 : 1) * (ball.owner === p ? 0.92 : 1) * Math.min(1, I.mag * 1.25);
      p.wx = jw.x * spd;
      p.wy = jw.y * spd;
    } else {
      p.wx = p.wy = 0;
    }
    // tam dolu şut kendiliğinden çıkar
    if (curSide === 0 && btns.shoot.id != null && shotCharge() >= 1 && ball.owner === p) {
      btns.shoot.id = null;
      actions.push({ type: "shoot", held: 0.9 });
    }
    while (actions.length) {
      var act = actions.shift();
      if (state !== "play") continue;
      if (act.type === "skill") {
        if (ball.owner === p && p.skillCd <= 0) doSkill(p, nearestTo(other(p.team), p.x, p.y, false), jw);
        continue;
      }
      if (act.type === "shoot") humanShoot(p, clamp(act.held / 0.9, 0.12, 1), jw);
      else if (act.type === "through") humanThrough(p, act.held, jw);
      else humanPass(p, act.held, jw);
    }
  }

  function aimFrom(p, jw) {
    // çubuğun kale çizgisine dik bileşeni → köşe seçimi
    if (!jw) return null;
    var lat = jw.y; // dünya y = kale genişliği yönü
    if (Math.abs(lat) < 0.18) return 0;
    return clamp(lat * 1.15, -1, 1);
  }

  function humanShoot(p, power, jw) {
    if (ball.owner === p) {
      doShoot(p, power, aimFrom(p, jw));
      return;
    }
    var d = hyp(ball.x - p.x, ball.y - p.y);
    if (!ball.owner && d < 1.9 && ball.z < 1.6 && p.kickCd <= 0) {
      // vole / ilk vuruş
      ball.owner = p;
      doShoot(p, Math.max(0.6, power), aimFrom(p, jw));
      return;
    }
    // müdahale
    var o = ball.owner;
    p.slide = 0.45;
    burst(p.x, p.y, 10, 5);
    var dir = jw || { x: Math.cos(p.face), y: Math.sin(p.face) };
    p.vx += dir.x * 5;
    p.vy += dir.y * 5;
    A.sound("slide");
    if (o && o.team !== p.team && o.skill <= 0 && hyp(o.x - p.x, o.y - p.y) < 2.4) {
      var chance = 0.5 + (p.def - (o.pass * 0.6 + o.pace * 0.4)) / 110 + (p.sprint ? 0.05 : 0) - (human >= 0 ? (diff.tackle - 1) * 0.12 : 0);
      if (Math.random() < clamp(chance, 0.2, 0.85)) {
        o.stun = 0.5;
        o.kickCd = 0.6;
        p.team.stats.tackles++;
        looseBall(o.x, o.y, rnd(3, 6));
        ball.last = p;
        A.sound("thud");
        A.haptic("medium");
        showToast("Top kapıldı!");
        return;
      }
    }
    p.stun = 0.55;
  }

  function humanPass(p, held, jw) {
    if (ball.owner === p) {
      // Ekranda gösterilen hedef neyse pas oraya gider (önizleme = sonuç).
      var q = passTarget && passTarget.team === p.team && passTarget !== p ? passTarget : null;
      if (!q) {
        var hint = jw || { x: Math.cos(p.face), y: Math.sin(p.face) };
        q = pickReceiver(p, hint.x, hint.y) || pickReceiver(p, 0, 0);
      }
      if (q) {
        doPass(p, q, held > 0.28, held > 0.28);
        A.haptic("light");
      }
      return;
    }
    // oyuncu değiştir: topa en yakın (şimdiki hariç)
    var n = nearestTo(p.team, ball.x, ball.y, true, p);
    if (n) {
      ctrl = n;
      A.sound("pop");
    }
  }

  /** ARA PAS: topluyken koşu yolunun önüne pas (basılı tut = havadan); topsuzken baskı. */
  function humanThrough(p, held, jw) {
    if (ball.owner === p) {
      var team = p.team;
      var hint = jw || { x: team.dir, y: 0 };
      var best = null, bs = -1e9;
      for (var i = 1; i < SIZE; i++) {
        var q = team.players[i];
        if (q === p) continue;
        var dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy) || 1;
        var fwd = (dx * team.dir) / 20;
        var align = (dx * hint.x + dy * hint.y) / d;
        var sc = fwd * 1.4 + align * 1.6 - d / 60;
        if (sc > bs) {
          bs = sc;
          best = q;
        }
      }
      if (best) doPass(p, best, held > 0.25, true);
      return;
    }
    pressT = 2.2;
    showToast("Baskı!");
    A.sound("pop");
  }

  /** Topsuzken insan takımında kontrolü topa yakın oyuncuya kendiliğinden geçir. */
  function autoSwitch() {
    if (human < 0 || !ctrl) return;
    var team = teams[human];
    if (ball.owner && ball.owner.team === team) return;
    if (ball.intended && ball.intended.team === team) return;
    var n = nearestTo(team, ball.x, ball.y, true);
    if (!n || n === ctrl) return;
    var dc = hyp(ctrl.x - ball.x, ctrl.y - ball.y), dn = hyp(n.x - ball.x, n.y - ball.y);
    // Çubuk boştayken ya da rakip topla kaleye koşarken topa çok daha yakın arkadaşa geç.
    var oppBall = ball.owner && ball.owner.team !== team;
    if ((dc > 10 && dn < dc - 6 && inp().mag < 0.15) || (oppBall && dc > 16 && dn < dc - 10)) ctrl = n;
  }

  /* ═══════════════════════════ akış ═══════════════════════════ */

  function showToast(text) {
    toast = { text: text, t: 0, life: 1.6 };
  }

  function update(dt) {
    if (!ball) return;
    if (net && net.role === "guest") {
      guestStep(dt);
      return;
    }
    simUpdate(dt);
    if (net) hostNet(dt);
  }

  function simUpdate(dt) {
    stepParts(dt);
    if (state === "replay") {
      // Ağır çekim: 0.5x
      replay.t += dt * 0.5 * 60;
      while (replay.t >= 1 && replay.i < replay.frames.length) {
        replay.t -= 1;
        replay.i++;
      }
      if (replay.i >= replay.frames.length) {
        var side = replay.side;
        replay = null;
        state = "goal";
        stateT = 0;
        celebrate = { side: side, by: null };
        afterGoal();
        return;
      }
      applyFrame(replay.frames[replay.i]);
      return;
    }
    if (banner) {
      banner.t += dt;
      if (banner.t > banner.life) banner = null;
    }
    if (toast) {
      toast.t += dt;
      if (toast.t > toast.life) toast = null;
    }
    if (state === "pre" || state === "over") {
      idle(dt);
      return;
    }
    if (state === "kickoff") {
      stateT -= dt;
      idle(dt);
      if (stateT <= 0) state = "play";
      return;
    }
    if (state === "goal" || state === "end" || state === "half") {
      stateT -= dt;
      celebrateStep(dt);
      stepBall(dt);
      for (var i = 0; i < all.length; i++) stepPlayer(all[i], dt);
      separate();
      if (stateT <= 0) {
        if (state === "goal") {
          // Önce gol tekrarı (ağır çekim), sonra oyun sürer.
          if (startReplay(celebrate.side)) {
            state = "replay";
            return;
          }
          afterGoal();
        } else if (state === "half") {
          secondHalf = true;
          kickoff(1 - firstKicker);
        } else if (state === "end") {
          finish();
        }
      }
      return;
    }
    // demo / play
    if (state === "demo" && celebrate) {
      stateT -= dt;
      celebrateStep(dt);
      stepBall(dt);
      for (var c = 0; c < all.length; c++) stepPlayer(all[c], dt);
      separate();
      if (stateT <= 0) kickoff(1 - celebrate.side, true);
      return;
    }
    if (pressT > 0) pressT -= dt;
    if (pads && pads[1].pressT > 0) pads[1].pressT -= dt;
    if (state === "play") {
      clock += dt;
      if (ball.owner) possT[ball.owner.team.side] += dt;
      if (!secondHalf && clock >= duration / 2) {
        halfTime();
        return;
      }
      if (clock >= duration) {
        endMatch();
        return;
      }
    }
    if (pads) {
      // Arkadaş maçı: iki kumanda. Konuğun bağlantısı koparsa takımını
      // yapay zekâ oynatır; geri gelince kumanda topa en yakına döner.
      withSide(0, function () {
        autoSwitch();
        humanStep(dt);
        teamAI(teams[0], dt);
      });
      withSide(1, function () {
        if (remoteStale()) {
          ctrl = null;
          actions.length = 0;
        } else {
          if (!ctrl) ctrl = nearestTo(teams[1], ball.x, ball.y, true);
          autoSwitch();
          humanStep(dt);
        }
        teamAI(teams[1], dt);
      });
    } else if (human >= 0) {
      autoSwitch();
      humanStep(dt);
      teamAI(teams[0], dt);
      teamAI(teams[1], dt);
    } else {
      teamAI(teams[0], dt);
      teamAI(teams[1], dt);
    }
    for (var j = 0; j < all.length; j++) {
      var p = all[j];
      if (p.sprint && p !== ctrl && !(pads && p === pads[1].ctrl)) {
        p.wx *= 1.12;
        p.wy *= 1.12;
      }
      stepPlayer(p, dt);
    }
    separate();
    stepBall(dt);
    pickups();
    if (state === "play") record();
  }

  function afterGoal() {
    if (pendingEnd) endMatch();
    else if (clock >= duration / 2 && !secondHalf) halfTime();
    else kickoff(1 - celebrate.side);
  }

  function idle(dt) {
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      p.wx = p.wy = 0;
      stepPlayer(p, dt);
    }
    stepBall(dt);
  }

  function celebrateStep() {
    if (!celebrate) {
      for (var k = 0; k < all.length; k++) {
        var q = all[k];
        q.wx *= 0.9;
        q.wy *= 0.9;
      }
      return;
    }
    var side = celebrate.side, by = celebrate.by;
    var cx = teams[side].dir > 0 ? L - 4 : 4, cy = by && by.y > GC ? WD - 4 : 4;
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      p.stun = 0;
      if (p.team.side === side && !p.gk) {
        if (p === by) moveTo(p, cx, cy, 1.05);
        else if (by) moveTo(p, by.x - Math.cos(i) * 1.6, by.y - Math.sin(i) * 1.6, 1.0);
        else moveTo(p, cx, cy, 0.7);
      } else {
        var sl = slot(p.team, p.idx, false);
        moveTo(p, sl.x, sl.y, 0.35);
      }
    }
  }

  function halfTime() {
    state = "half";
    stateT = 2.6;
    celebrate = null;
    banner = { text: "DEVRE ARASI", sub: teams[0].short + " " + teams[0].score + " - " + teams[1].score + " " + teams[1].short, color: "#FFD24A", t: 0, life: 2.6 };
    A.sound("whistle");
    setTimeout(function () {
      A.sound("whistle");
    }, 260);
    ball.owner = null;
  }

  function endMatch() {
    if (state === "goal") {
      pendingEnd = true;
      return;
    }
    state = "end";
    stateT = 3.2;
    var h = teams[0].score, a = teams[1].score;
    var res = human >= 0 ? (h > a ? "KAZANDIN!" : h < a ? "KAYBETTİN" : "BERABERE") : "MAÇ SONU";
    celebrate = h === a ? null : { side: h > a ? 0 : 1, by: null };
    banner = { text: "MAÇ SONU", sub: res + " · " + h + " - " + a, color: h >= a ? "#FFD24A" : "#94a3b8", t: 0, life: 3.2 };
    A.sound("whistle");
    setTimeout(function () {
      A.sound("whistle");
    }, 240);
    setTimeout(function () {
      A.sound(h > a ? "level" : h < a ? "over" : "whistle");
    }, 600);
    ball.owner = null;
  }

  function finish() {
    state = "over";
    if (net && net.role === "host") {
      var ts = function (t) {
        return [t.stats.shots, t.stats.shotsOn, t.stats.passes, t.stats.tackles];
      };
      net.end = { k: "end", sc: [teams[0].score, teams[1].score], ts: [ts(teams[0]), ts(teams[1])], pos: [possT[0], possT[1]], scorers: scorers };
      netSend(net.end);
    }
    sendOver(0);
  }

  /** Sonuç (RN): side = bu telefonun takımı (konukta 1). */
  function sendOver(side) {
    var h = teams[side], a = teams[1 - side];
    var tot = possT[0] + possT[1] || 1;
    A.send("scorers", { list: scorers });
    A.send("over", {
      score: h.score,
      stats: {
        gf: h.score,
        ga: a.score,
        won: h.score > a.score ? 1 : 0,
        drawn: h.score === a.score ? 1 : 0,
        lost: h.score < a.score ? 1 : 0,
        shots: h.stats.shots,
        shotsOn: h.stats.shotsOn,
        oppShots: a.stats.shots,
        possession: Math.round((possT[side] / tot) * 100),
        passes: h.stats.passes,
        tackles: h.stats.tackles,
      },
    });
  }

  /* ═══════════════════════════ arkadaş maçı: ağ ═══════════════════════════ */

  function netSend(d) {
    A.send("net", { d: d });
  }
  var r2 = function (v) {
    return Math.round(v * 100) / 100;
  };
  var idxOf = function (p) {
    return p ? all.indexOf(p) : -1;
  };

  /** Kurucu: her karede ~15/sn durum gönderir; konuğun sessizliğini izler. */
  function hostNet(dt) {
    net.sendT -= dt;
    if (net.sendT > 0) return;
    net.sendT = SNAP_DT;
    var p = new Array(all.length * STRIDE);
    for (var i = 0; i < all.length; i++) {
      var q = all[i], o = i * STRIDE;
      p[o] = r2(q.x);
      p[o + 1] = r2(q.y);
      p[o + 2] = r2(q.face);
      p[o + 3] = r2(q.phase);
      p[o + 4] = r2(q.vx);
      p[o + 5] = r2(q.vy);
      p[o + 6] = q.slide > 0 || (q.gk && q.dive) || q.stun > 0.2 ? 1 : 0;
    }
    var rp = pads[1];
    netSend({
      k: "s",
      n: ++net.seq,
      t: Math.round(performance.now()),
      st: state,
      ck: r2(clock),
      sh: secondHalf ? 1 : 0,
      sc: [teams[0].score, teams[1].score],
      b: [r2(ball.x), r2(ball.y), r2(ball.z), idxOf(ball.owner), r2(ball.vx), r2(ball.vy), r2(ball.vz)],
      c: [idxOf(ctrl), idxOf(rp.ctrl)],
      sa: rp.ctrl ? r2(rp.ctrl.sta) : 1,
      pt: idxOf(rp.passTarget),
      cs: celebrate ? celebrate.side : -1,
      bn: banner ? [banner.text, banner.sub || "", banner.color, r2(banner.t), banner.life] : 0,
      ev: net.ev.splice(0, net.ev.length),
      p: p,
    });
    // Konuk düştüyse bir kez uyar.
    var stale = remoteStale();
    if (stale && !net.warned && state === "play") showToast("Rakibin bağlantısı koptu · takımını bilgisayar oynatıyor");
    net.warned = stale;
    // Bitmiş maçın sonucunu, konuk kaçırmış olabilir diye ara ara tekrarla.
    if (net.end && (net.seq % 15 === 0)) netSend(net.end);
  }

  /** RN'den gelen ağ mesajı (karşı telefonun gönderdiği). */
  function netRecv(d) {
    if (!net || !d || typeof d !== "object") return;
    net.last = performance.now();
    if (net.role === "host") {
      var rp = pads[1];
      if (d.k === "i") {
        // Sıra numarası: geç gelen eski kumanda yenisinin üstüne yazılmaz.
        if (d.n != null && rp.inN != null && d.n <= rp.inN) return;
        rp.inN = d.n;
        var x = Number(d.x) || 0, y = Number(d.y) || 0, m = clamp(Number(d.m) || 0, 0, 1);
        var len = hyp(x, y);
        rp.inp.jw = len > 0.01 && m >= 0.12 ? { x: x / len, y: y / len } : null;
        rp.inp.mag = m;
        rp.inp.sprint = !!d.s;
        rp.inp.down = !!d.d;
        rp.inp.charge = clamp(Number(d.c) || 0, 0, 1);
      } else if (d.k === "p") {
        netSend({ k: "q", t: d.t }); // gecikme ölçümü: konuğun zamanını geri yolla
      } else if (d.k === "a" && (d.t === "shoot" || d.t === "pass" || d.t === "through" || d.t === "skill")) {
        if (rp.actions.length < 6) rp.actions.push({ type: d.t, held: clamp(Number(d.h) || 0, 0, 2) });
      }
      return;
    }
    // konuk
    if (d.k === "q") {
      var rtt = performance.now() - Number(d.t);
      if (rtt > 0 && rtt < 3000) net.rtt += (rtt - net.rtt) * 0.25;
      return;
    }
    if (d.k === "s" && Array.isArray(d.p) && d.p.length === all.length * STRIDE) {
      if (net.snap && d.n <= net.snap.n) return; // geç gelen eski kare
      net.prev = net.snap;
      net.snap = d;
      net.at = performance.now();
      // Saat farkı + en kısa yol süresi: en küçük (varış − kurucu zamanı). Yavaşça
      // yukarı da kayar (saat kayması). Kare yaşı bununla ölçülür: geliş
      // zamanındaki titreme konumu ileri geri oynatmaz.
      var off = net.at - Number(d.t);
      if (net.off == null || off < net.off) net.off = off;
      else net.off += (off - net.off) * 0.01;
      if (Array.isArray(d.ev)) {
        for (var e = 0; e < d.ev.length && e < 8; e++) {
          var snd = d.ev[e];
          if (typeof snd !== "string") continue;
          // Konukta önceden çalınan vuruş sesi kurucudan ikinci kez gelmesin.
          if (net.mute && net.mute.name === snd && performance.now() < net.mute.until) {
            net.mute = null;
            continue;
          }
          A.sound(snd);
        }
      }
    } else if (d.k === "end" && !net.end) {
      net.end = d;
      teams[0].score = d.sc[0] | 0;
      teams[1].score = d.sc[1] | 0;
      for (var t = 0; t < 2; t++) {
        var ts = d.ts && d.ts[t];
        if (ts) {
          teams[t].stats.shots = ts[0] | 0;
          teams[t].stats.shotsOn = ts[1] | 0;
          teams[t].stats.passes = ts[2] | 0;
          teams[t].stats.tackles = ts[3] | 0;
        }
      }
      possT = Array.isArray(d.pos) ? [Number(d.pos[0]) || 0, Number(d.pos[1]) || 0] : possT;
      scorers = Array.isArray(d.scorers) ? d.scorers : [];
      state = "over";
      sendOver(1);
    }
  }

  var lerp = function (a, b, f) {
    return a + (b - a) * f;
  };
  var lerpAng = function (a, b, f) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * f;
  };

  /**
   * Konuk: en yeni kareyi gecikmesiz çizer.
   *  · Kendi oyuncusu TAHMİNLE oynar: çubuğa basınca beklemeden koşar; konum,
   *    kurucunun karesi + (kare yaşı + gidiş-dönüş süresi) boyunca kendi
   *    kumandasıyla gideceği yol. Kurucu aynı kumandayı aynı sürede
   *    uyguladığı için geri çekme (lastik etkisi) olmaz.
   *  · Diğerleri ve top kare yaşı kadar hızlarıyla ileri yürütülür; kare geç
   *    gelse de ekran donmaz. Hepsi yumuşak takiple yerine oturur.
   *  · Koşu adımı yerel hesaplanır (akıcı animasyon).
   */
  function guestStep(dt) {
    stepParts(dt);
    if (banner) banner.t += dt;
    if (toast) {
      toast.t += dt;
      if (toast.t > toast.life) toast = null;
    }
    var jw = joyWorld();
    var S = net.snap;
    if (S && !net.end) guestView(S, jw, dt);
    // kumanda
    if (btns.shoot.id != null && shotCharge() >= 1 && ctrl && ball.owner === ctrl) {
      btns.shoot.id = null;
      actions.push({ type: "shoot", held: 0.9 });
    }
    while (actions.length) {
      var act = actions.shift();
      if (state === "play") {
        netSend({ k: "a", t: act.type, h: r2(act.held) });
        predictAction(act);
      }
    }
    net.inT -= dt;
    if (net.inT <= 0) {
      net.inT = 0.05;
      netSend({ k: "i", n: ++net.seq, x: jw ? r2(jw.x) : 0, y: jw ? r2(jw.y) : 0, m: r2(joy.mag), s: btns.sprint.id != null ? 1 : 0, d: btns.shoot.id != null ? 1 : 0, c: r2(shotCharge()) });
    }
    net.pingT -= dt;
    if (net.pingT <= 0) {
      net.pingT = 1;
      netSend({ k: "p", t: Math.round(performance.now()) });
    }
  }

  /**
   * Konuk: pas / şut basışı kurucuya varmadan top ayağından çıkar (aynı
   * fizikle tahmin); kurucunun karesi topu bıraktığını gösterince gerçek
   * yörüngeye yumuşakça oturur. Topsuzken ŞUT: kayarak müdahale hemen başlar.
   */
  function predictAction(act) {
    var p = ctrl;
    if (!p) return;
    var now = performance.now();
    if (ball.owner === p && (act.type === "pass" || act.type === "shoot")) {
      var vx, vy, vz = 0, z = 0, snd, to = null;
      if (act.type === "shoot") {
        var power = clamp(act.held / 0.9, 0.12, 1);
        var gx = p.team.dir > 0 ? L : 0;
        var ty = GC + (aimFrom(p, joyWorld()) || 0) * (GY2 - GY1) * 0.44;
        var spd = 16 + power * 15 + ((p.shot - 55) / 37) * 4;
        var dx = gx - p.x, dy = ty - p.y, d = hyp(dx, dy) || 1, t = d / spd;
        vx = (dx / d) * spd;
        vy = (dy / d) * spd;
        vz = Math.min((0.25 + power * 1.25 + 0.5 * GRAV * t * t) / t, 16);
        z = 0.15;
        snd = "shoot";
      } else {
        var q = passTarget && passTarget.team === p.team && passTarget !== p ? passTarget : null;
        if (!q) return;
        var lofted = act.held > 0.28;
        var ex = q.x - p.x, ey = q.y - p.y, e = hyp(ex, ey) || 1;
        var sp = lofted ? clamp(11 + e * 0.55, 13, 25) : clamp(9 + e * 1.15, 12, 27);
        vx = (ex / e) * sp;
        vy = (ey / e) * sp;
        if (lofted) {
          vz = (GRAV * (e / sp)) / 2;
          z = 0.2;
        }
        snd = lofted ? "swish" : "kick";
        to = q.gk ? null : q;
      }
      net.kick = { t: now, x: ball.x, y: ball.y, z: z, vx: vx, vy: vy, vz: vz, n: net.snap ? net.snap.n : 0, by: all.indexOf(p), to: to };
      A.sound(snd);
      net.mute = { name: snd, until: now + 1500 };
      p.face = Math.atan2(vy, vx);
      ball.owner = null;
    } else if (act.type === "shoot" && ball.owner !== p) {
      net.slideUntil = now + 450;
      A.sound("slide");
      net.mute = { name: "slide", until: now + 1500 };
    }
  }

  /** Konuğun kendi oyuncusunun çubukla hızı (kurucudaki humanStep ile aynı). */
  function predictVel(p, jw) {
    if (!jw || p.stun > 0) return { x: 0, y: 0 };
    var sprint = btns.sprint.id != null && p.sta > 0.02;
    var spd = p.maxSpeed * staF(p) * (sprint ? 1.32 : 1) * (ball.owner === p ? 0.92 : 1) * Math.min(1, joy.mag * 1.25);
    return { x: jw.x * spd, y: jw.y * spd };
  }

  function guestView(S, jw, dt) {
    var now = performance.now();
    // Karenin gerçek yaşı (kurucu zamanıyla), en kısa yol süresi hariç.
    var age = clamp((now - Number(S.t) - (net.off || 0)) / 1000, 0, 0.3);
    // ayrık durum
    if (S.st !== state && S.st === "replay") trail = [];
    state = S.st;
    clock = S.ck + (state === "play" ? age : 0);
    secondHalf = !!S.sh;
    teams[0].score = S.sc[0];
    teams[1].score = S.sc[1];
    var c1 = S.c[1];
    ctrl = c1 >= 0 && c1 < all.length ? all[c1] : null;
    if (ctrl && S.sa != null) ctrl.sta = S.sa;
    // Tahmini vuruş: kurucu topu bırakana dek top yerelde uçar, kontrol pasın
    // gittiği oyuncuya hemen geçer. Kurucu bırakınca (ya da reddederse) biter.
    var K = net.kick;
    if (K) {
      var hostDone = S.n > K.n && S.b[3] !== K.by;
      if (hostDone || now - K.t > 350 + net.rtt || state !== "play") K = net.kick = null;
    }
    if (K && K.to) ctrl = K.to;
    passTarget = S.pt >= 0 && S.pt < all.length ? all[S.pt] : null;
    celebrate = S.cs >= 0 ? { side: S.cs, by: null } : null;
    var bn = S.bn;
    if (!bn) banner = null;
    else if (!banner || banner.text !== bn[0] || banner.sub !== bn[1]) banner = { text: bn[0], sub: bn[1], color: bn[2], t: bn[3], life: bn[4] };
    var bo = S.b[3];
    ball.owner = K ? null : bo >= 0 && bo < all.length ? all[bo] : null;

    var live = state === "play" || state === "kickoff";
    var replaying = state === "replay";
    // Kendi oyuncun: karenin yaşı (her karede büyür) + gidiş-dönüş süresi
    // (kumanda kurucuya, kare bize; ölçümü zaten yumuşatılmış).
    var lead = clamp(age + net.rtt / 1000, 0, 0.5);
    var follow = 1 - Math.exp(-14 * dt);
    for (var i = 0; i < all.length; i++) {
      var q = all[i], o = i * STRIDE;
      var sx = S.p[o], sy = S.p[o + 1], vx = S.p[o + 4], vy = S.p[o + 5];
      var flag = S.p[o + 6];
      var tx, ty, fvx = vx, fvy = vy;
      if (q === ctrl && live && !flag) {
        var pv = predictVel(q, jw);
        tx = sx + pv.x * lead;
        ty = sy + pv.y * lead;
        fvx = pv.x;
        fvy = pv.y;
      } else if (replaying) {
        tx = sx;
        ty = sy;
      } else {
        tx = sx + vx * age;
        ty = sy + vy * age;
      }
      if (q.gx == null || hyp(tx - q.x, ty - q.y) > 5 || replaying) {
        q.x = tx;
        q.y = ty;
      } else {
        // kendi oyuncun daha sıkı takip eder (çubuğa anında tepki)
        var k = q === ctrl && live ? 1 - Math.exp(-22 * dt) : follow;
        q.x += (tx - q.x) * k;
        q.y += (ty - q.y) * k;
      }
      q.gx = 1;
      q.vx = fvx;
      q.vy = fvy;
      var sp = hyp(fvx, fvy);
      if (q === ctrl && live && sp > 0.5) q.face = lerpAng(q.face, Math.atan2(fvy, fvx), 1 - Math.exp(-16 * dt));
      else q.face = lerpAng(q.face, S.p[o + 2], 1 - Math.exp(-12 * dt));
      q.phase = replaying ? S.p[o + 3] : q.phase + sp * dt * 1.75;
      q.slide = (flag && !q.gk) || (q === ctrl && now < (net.slideUntil || 0)) ? 0.1 : 0;
      q.dive = null;
      q.stun = 0;
      q.sprint = false;
    }
    // top: sahibindeyse ayağında (sahibin çizilen konumuna göre), değilse uçuşu yürütülür
    var bx, by, bz;
    if (K) {
      var kt = (now - K.t) / 1000;
      ball.x = K.x + K.vx * kt;
      ball.y = K.y + K.vy * kt;
      ball.z = Math.max(0, K.z + K.vz * kt - 0.5 * GRAV * kt * kt);
      ball.vx = K.vx;
      ball.vy = K.vy;
      return;
    }
    if (ball.owner) {
      var oi = all.indexOf(ball.owner) * STRIDE;
      bx = ball.owner.x + (S.b[0] - S.p[oi]);
      by = ball.owner.y + (S.b[1] - S.p[oi + 1]);
      bz = S.b[2];
    } else if (replaying) {
      bx = S.b[0];
      by = S.b[1];
      bz = S.b[2];
    } else {
      var bvz = S.b[6] || 0;
      bx = S.b[0] + (S.b[4] || 0) * age;
      by = S.b[1] + (S.b[5] || 0) * age;
      bz = Math.max(0, S.b[2] + bvz * age - 0.5 * GRAV * age * age * (S.b[2] > 0 || bvz > 0 ? 1 : 0));
    }
    if (ball.owner || replaying || hyp(bx - ball.x, by - ball.y) > 4) {
      ball.x = bx;
      ball.y = by;
    } else {
      var kb = 1 - Math.exp(-25 * dt);
      ball.x += (bx - ball.x) * kb;
      ball.y += (by - ball.y) * kb;
    }
    ball.z = bz;
    ball.vx = S.b[4] || 0;
    ball.vy = S.b[5] || 0;
  }

  /* ═══════════════════════════ kamera / izdüşüm ═══════════════════════════ */

  function toScreen(wx, wy, z) {
    var u = z ? z * s * 0.92 : 0;
    if (portrait) return { x: W / 2 + (wy - cam.y) * s, y: H / 2 - (wx - cam.x) * s - u };
    return { x: W / 2 + (wx - cam.x) * s, y: H / 2 + (wy - cam.y) * s - u };
  }
  function vecToScreen(vx, vy) {
    return portrait ? { x: vy, y: -vx } : { x: vx, y: vy };
  }

  function stepCamera(dt) {
    if (!ball) return;
    var lead = 0.28;
    var tx = ball.x + ball.vx * lead, ty = ball.y + ball.vy * lead;
    if (ball.owner) {
      tx += Math.cos(ball.owner.face) * 3;
      ty += Math.sin(ball.owner.face) * 2;
    }
    // görünen alan (dünya birimi)
    var alongPx = portrait ? H : W, acrossPx = portrait ? W : H;
    var visL = alongPx / s, visW = acrossPx / s;
    // Kontroller ekranın altını kapatır: kamera topu ekranın biraz üstünde
    // tutar ve alt kenarda kontrollerin payı kadar sahanın dışına taşabilir.
    // Yatayda kontroller köşelerdedir: kamera topu daha az kaydırır.
    var pad = human >= 0 && (state === "play" || state === "kickoff") ? (portrait ? 170 : 80) / s : 0;
    var minX = visL / 2 - 5, maxX = L - visL / 2 + 5;
    var minY = visW / 2 - 6, maxY = WD - visW / 2 + 6;
    if (portrait) {
      tx -= pad * 0.4;
      minX -= pad;
    } else {
      ty += pad * 0.4;
      maxY += pad;
    }
    tx = minX > maxX ? L / 2 : clamp(tx, minX, maxX);
    ty = minY > maxY ? WD / 2 : clamp(ty, minY, maxY);
    var k = 1 - Math.exp(-(state === "goal" ? 2.2 : 3.6) * dt);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  /* ═══════════════════════════ sabit katman: stadyum ═══════════════════════════ */

  var ADS = ["ELİTLİG", "ELITELEAGUE", "HALI SAHANIN YILDIZLARI", "ELİTLİG", "LİGİN BAŞLIYOR", "ELITELEAGUE"];

  function buildLayer() {
    var dprL = Math.min(A.dpr || 1, 1.6);
    var ls = Math.min(s * dprL, 3200 / (L + 2 * M), 3200 / (WD + 2 * M));
    var key = [Math.round(ls * 100), L, WD, teams[0] && teams[0].primary, teams[1] && teams[1].primary].join("|");
    if (layer && layerKey === key) return;
    layerKey = key;
    layerScale = ls;
    var cw = Math.ceil((L + 2 * M) * ls), ch = Math.ceil((WD + 2 * M) * ls);
    layer = document.createElement("canvas");
    layer.width = cw;
    layer.height = ch;
    var c = layer.getContext("2d");
    c.scale(ls, ls);
    c.translate(M, M);

    // tribünler
    var home = teams[0] ? teams[0].primary : "#7c3aed", homeB = teams[0] ? teams[0].secondary : "#fff";
    var away = teams[1] ? teams[1].primary : "#f59e0b";
    var bg = c.createLinearGradient(0, -M, 0, WD + M);
    bg.addColorStop(0, "#0a0f24");
    bg.addColorStop(0.5, "#111a3a");
    bg.addColorStop(1, "#0a0f24");
    c.fillStyle = bg;
    c.fillRect(-M, -M, L + 2 * M, WD + 2 * M);
    // basamaklar
    c.strokeStyle = "rgba(255,255,255,0.05)";
    c.lineWidth = 0.08;
    for (var r = 2.6; r < M; r += 1.15) {
      c.strokeRect(-r, -r, L + 2 * r, WD + 2 * r);
    }
    // seyirci
    var rand = A.seeded(1234);
    var crowd = [home, home, homeB, home, away, "#e5e7eb", "#334155", "#94a3b8", home, "#f8fafc"];
    for (var n = 0; n < 9000; n++) {
      var side = rand();
      var x, y;
      var depth = 2.8 + rand() * (M - 3.2);
      if (side < 0.36) {
        x = -M + rand() * (L + 2 * M);
        y = -depth;
      } else if (side < 0.72) {
        x = -M + rand() * (L + 2 * M);
        y = WD + depth;
      } else if (side < 0.86) {
        x = -depth;
        y = -M + rand() * (WD + 2 * M);
      } else {
        x = L + depth;
        y = -M + rand() * (WD + 2 * M);
      }
      var col = crowd[Math.floor(rand() * crowd.length)];
      c.globalAlpha = 0.55 + rand() * 0.45;
      c.fillStyle = col;
      c.beginPath();
      c.arc(x, y, 0.32 + rand() * 0.12, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(0,0,0,0.35)";
      c.fillRect(x - 0.3, y + 0.15, 0.6, 0.25);
    }
    c.globalAlpha = 1;
    // ışık kuleleri (köşeler)
    [[-M + 2, -M + 2], [L + M - 2, -M + 2], [-M + 2, WD + M - 2], [L + M - 2, WD + M - 2]].forEach(function (q) {
      var g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], 9);
      g.addColorStop(0, "rgba(255,250,220,0.9)");
      g.addColorStop(0.15, "rgba(255,245,200,0.35)");
      g.addColorStop(1, "rgba(255,245,200,0)");
      c.fillStyle = g;
      c.fillRect(q[0] - 9, q[1] - 9, 18, 18);
      c.fillStyle = "#1f2937";
      c.fillRect(q[0] - 1.6, q[1] - 0.9, 3.2, 1.8);
      c.fillStyle = "#fffbe6";
      for (var i2 = 0; i2 < 4; i2++) c.fillRect(q[0] - 1.4 + i2 * 0.75, q[1] - 0.6, 0.55, 1.2);
    });

    // reklam bandı
    var BW = 1.5;
    c.fillStyle = "#05070f";
    c.fillRect(-BW - 0.2, -BW - 0.2, L + 2 * BW + 0.4, WD + 2 * BW + 0.4);
    var adCols = [["#5b3df5", "#ffffff"], ["#0f172a", "#FFD24A"], [home, lum(home) > 0.6 ? "#111827" : "#ffffff"], ["#16a34a", "#ffffff"], ["#e11d48", "#ffffff"]];
    var drawBand = function (x0, y0, len, horiz, flip) {
      var seg = 16, k = 0;
      for (var p = 0; p < len; p += seg, k++) {
        var col = adCols[k % adCols.length];
        var segLen = Math.min(seg, len - p);
        c.save();
        if (horiz) {
          c.translate(x0 + p, y0);
        } else {
          c.translate(x0, y0 + p);
          c.rotate(Math.PI / 2);
          c.translate(0, -BW);
        }
        var g = c.createLinearGradient(0, 0, 0, BW);
        g.addColorStop(0, A.mix(col[0], "#ffffff", 0.18));
        g.addColorStop(1, A.mix(col[0], "#000000", 0.25));
        c.fillStyle = g;
        c.fillRect(0.1, 0.12, segLen - 0.2, BW - 0.24);
        c.fillStyle = col[1];
        c.font = "900 " + (BW * 0.62).toFixed(2) + "px " + A.FONT;
        c.textAlign = "center";
        c.textBaseline = "middle";
        if (flip) {
          c.translate(segLen / 2, BW / 2);
          c.rotate(Math.PI);
          c.fillText(ADS[(k + (horiz ? 0 : 2)) % ADS.length], 0, 0, segLen - 1.2);
        } else c.fillText(ADS[(k + (horiz ? 0 : 2)) % ADS.length], segLen / 2, BW / 2 + 0.04, segLen - 1.2);
        c.restore();
      }
    };
    drawBand(0, -BW, L, true, false);
    drawBand(0, WD, L, true, false);
    drawBand(-BW, 0, WD, false, false);
    drawBand(L, 0, WD, false, true);

    // çim: iki yönde biçilmiş desen (yayın görünümü) + ince doku
    var stripe = 6 * PK;
    for (var sx = 0, si = 0; sx < L; sx += stripe, si++) {
      var sg = c.createLinearGradient(sx, 0, sx + stripe, 0);
      var base = si % 2 ? "#2f9a46" : "#278a3c";
      sg.addColorStop(0, base);
      sg.addColorStop(0.5, A.mix(base, "#ffffff", 0.04));
      sg.addColorStop(1, base);
      c.fillStyle = sg;
      c.fillRect(sx, 0, Math.min(stripe, L - sx) + 0.02, WD);
    }
    var cross = WD / 8;
    for (var cy = 0, ci = 0; cy < WD; cy += cross, ci++) {
      c.fillStyle = ci % 2 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.04)";
      c.fillRect(0, cy, L, Math.min(cross, WD - cy));
    }
    for (var t2 = 0; t2 < 16000 * PK * PK; t2++) {
      var r1 = rand();
      c.fillStyle = r1 < 0.45 ? "rgba(255,255,255,0.045)" : r1 < 0.9 ? "rgba(0,0,0,0.06)" : "rgba(180,230,120,0.08)";
      c.fillRect(rand() * L, rand() * WD, 0.12 + rand() * 0.12, 0.3 + rand() * 0.25);
    }
    // ışık havuzu: dört projektörün ortada birleşen aydınlığı, köşeler loş
    var pool = c.createRadialGradient(L / 2, WD / 2, 4, L / 2, WD / 2, L * 0.6);
    pool.addColorStop(0, "rgba(255,255,225,0.10)");
    pool.addColorStop(0.6, "rgba(255,255,225,0.02)");
    pool.addColorStop(1, "rgba(0,0,30,0.26)");
    c.fillStyle = pool;
    c.fillRect(0, 0, L, WD);
    // saha kenarı: koyu pist + çizgi dışı gölgesi
    c.strokeStyle = "rgba(0,0,0,0.25)";
    c.lineWidth = 0.6;
    c.strokeRect(-0.3, -0.3, L + 0.6, WD + 0.6);

    // çizgiler (hafif parıltılı)
    c.lineJoin = "round";
    var lw = 0.2;
    var lines = function () {
      c.strokeRect(0.1, 0.1, L - 0.2, WD - 0.2);
      c.beginPath();
      c.moveTo(L / 2, 0);
      c.lineTo(L / 2, WD);
      c.stroke();
      c.beginPath();
      c.arc(L / 2, WD / 2, 7.5 * PK, 0, Math.PI * 2);
      c.stroke();
      [0, 1].forEach(function (e) {
        var x0 = e ? L - BOX_X : 0;
        c.strokeRect(x0, BOX_Y1, BOX_X, BOX_Y2 - BOX_Y1);
        var ga = 4.5 * PK;
        c.strokeRect(e ? L - ga : 0, GY1 - 3 * PK, ga, GY2 - GY1 + 6 * PK);
        c.beginPath();
        c.arc(e ? L - BOX_X : BOX_X, GC, 5 * PK, e ? Math.PI / 2 + 0.93 : -Math.PI / 2 + 0.64, e ? (3 * Math.PI) / 2 - 0.93 : Math.PI / 2 - 0.64);
        c.stroke();
      });
      [[0, 0, 0], [L, 0, Math.PI / 2], [L, WD, Math.PI], [0, WD, -Math.PI / 2]].forEach(function (q) {
        c.beginPath();
        c.arc(q[0], q[1], 1.2, q[2], q[2] + Math.PI / 2);
        c.stroke();
      });
    };
    c.strokeStyle = "rgba(255,255,255,0.18)";
    c.lineWidth = lw * 2.6;
    lines();
    c.strokeStyle = "rgba(255,255,255,0.92)";
    c.lineWidth = lw;
    lines();
    c.fillStyle = "#ffffff";
    [[L / 2, 0.38], [9 * PK, 0.3], [L - 9 * PK, 0.3]].forEach(function (q) {
      c.beginPath();
      c.arc(q[0], GC, q[1], 0, Math.PI * 2);
      c.fill();
    });
    // kale içi zemin gölgesi
    c.fillStyle = "rgba(0,0,0,0.25)";
    c.fillRect(L, GY1, GD, GY2 - GY1);
    c.fillRect(-GD, GY1, GD, GY2 - GY1);
    // köşe bayrakları
    [[0, 0], [L, 0], [L, WD], [0, WD]].forEach(function (q) {
      c.fillStyle = "rgba(0,0,0,0.3)";
      c.beginPath();
      c.ellipse(q[0] + 0.4, q[1] + 0.3, 0.5, 0.3, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#facc15";
      c.beginPath();
      c.moveTo(q[0], q[1]);
      c.lineTo(q[0] + 1.1, q[1] - 0.45);
      c.lineTo(q[0] + 0.1, q[1] - 0.9);
      c.closePath();
      c.fill();
    });
    // orta yuvarlakta amblem
    c.save();
    c.globalAlpha = 0.16;
    c.translate(L / 2, WD / 2);
    c.rotate(Math.PI / 2);
    c.fillStyle = "#ffffff";
    c.font = "900 2.1px " + A.FONT;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("ELITELEAGUE", 0, 0);
    c.restore();
  }

  function buildVignette() {
    vignette = document.createElement("canvas");
    var d = Math.min(A.dpr || 1, 2);
    vignette.width = Math.max(1, Math.round(W * d * 0.5));
    vignette.height = Math.max(1, Math.round(H * d * 0.5));
    var c = vignette.getContext("2d");
    var g = c.createRadialGradient(vignette.width / 2, vignette.height / 2, Math.min(vignette.width, vignette.height) * 0.35, vignette.width / 2, vignette.height / 2, Math.max(vignette.width, vignette.height) * 0.75);
    g.addColorStop(0, "rgba(0,0,20,0)");
    g.addColorStop(1, "rgba(0,0,20,0.45)");
    c.fillStyle = g;
    c.fillRect(0, 0, vignette.width, vignette.height);
  }

  /* ═══════════════════════════ çizim ═══════════════════════════ */

  function worldTransform(c) {
    c.translate(W / 2, H / 2);
    if (portrait) c.rotate(-Math.PI / 2);
    c.scale(s, s);
    c.translate(-cam.x, -cam.y);
  }

  function render(c, dt) {
    stepCamera(dt);
    c.fillStyle = "#070b1c";
    c.fillRect(0, 0, W, H);
    if (!ball) return;
    buildLayer();

    c.save();
    worldTransform(c);
    c.imageSmoothingEnabled = true;
    c.drawImage(layer, -M, -M, L + 2 * M, WD + 2 * M);
    // fotoğraf flaşları
    if (state === "goal" || Math.random() < 0.25) {
      for (var f = 0; f < (state === "goal" ? 6 : 1); f++) {
        var fx = rnd(-M + 1, L + M - 1), fy = Math.random() < 0.5 ? rnd(-M + 1, -3) : rnd(WD + 3, WD + M - 1);
        c.fillStyle = "rgba(255,255,255," + rnd(0.5, 1).toFixed(2) + ")";
        c.beginPath();
        c.arc(fx, fy, 0.35, 0, Math.PI * 2);
        c.fill();
      }
    }
    // gol anında band ışıkları
    if (state === "goal" && celebrate) {
      c.globalAlpha = 0.35 + 0.25 * Math.sin(A.time * 14);
      c.fillStyle = teams[celebrate.side].primary;
      c.fillRect(0, -1.7, L, 1.5);
      c.fillRect(0, WD + 0.2, L, 1.5);
      c.globalAlpha = 1;
    }
    // gölgeler: dört köşe projektöründen dört soluk gölge + ayak altı koyu gölge
    var SH = [[0.9, 0.7], [-0.9, 0.7], [0.9, -0.7], [-0.9, -0.7]];
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      c.fillStyle = "rgba(0,0,0,0.07)";
      for (var si = 0; si < 4; si++) {
        c.beginPath();
        c.ellipse(p.x + SH[si][0] * 0.75, p.y + SH[si][1] * 0.75, 0.95, 0.42, Math.atan2(SH[si][1], SH[si][0]), 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = "rgba(0,0,0,0.32)";
      c.beginPath();
      c.ellipse(p.x + 0.1, p.y + 0.08, 0.62, 0.5, 0, 0, Math.PI * 2);
      c.fill();
      // takım rengi zemin halkası (okunurluk)
      if (p !== ctrl || human < 0) {
        c.strokeStyle = p.gk ? p.team.gk : p.team.primary;
        c.globalAlpha = 0.55;
        c.lineWidth = 0.11;
        c.beginPath();
        c.ellipse(p.x, p.y, 0.78, 0.78, 0, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
      }
    }
    // kontrol halkası: parlayan disk + ok
    if (ctrl && human >= 0 && state !== "over" && state !== "replay") {
      var pulse = 1 + Math.sin(A.time * 6) * 0.06;
      var rg = c.createRadialGradient(ctrl.x, ctrl.y, 0.2, ctrl.x, ctrl.y, 1.3 * pulse);
      rg.addColorStop(0, "rgba(255,210,74,0.0)");
      rg.addColorStop(0.7, "rgba(255,210,74,0.22)");
      rg.addColorStop(1, "rgba(255,210,74,0)");
      c.fillStyle = rg;
      c.beginPath();
      c.arc(ctrl.x, ctrl.y, 1.3 * pulse, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#FFD24A";
      c.lineWidth = 0.2;
      c.beginPath();
      c.ellipse(ctrl.x, ctrl.y, 1.0 * pulse, 1.0 * pulse, 0, 0, Math.PI * 2);
      c.stroke();
      var jw = joyWorld();
      var ang = jw ? Math.atan2(jw.y, jw.x) : ctrl.face;
      c.fillStyle = "#FFD24A";
      c.beginPath();
      c.moveTo(ctrl.x + Math.cos(ang) * 1.9, ctrl.y + Math.sin(ang) * 1.9);
      c.lineTo(ctrl.x + Math.cos(ang + 0.42) * 1.3, ctrl.y + Math.sin(ang + 0.42) * 1.3);
      c.lineTo(ctrl.x + Math.cos(ang - 0.42) * 1.3, ctrl.y + Math.sin(ang - 0.42) * 1.3);
      c.closePath();
      c.fill();
    }
    // pas hedefi işareti
    if (ball.intended && !ball.owner && ball.intended.team.side === human) {
      c.strokeStyle = "rgba(255,255,255,0.7)";
      c.lineWidth = 0.14;
      c.beginPath();
      c.arc(ball.intended.x, ball.intended.y, 1.3, 0, Math.PI * 2);
      c.stroke();
    }
    if (human >= 0 && ctrl && state === "play") {
      // pas önizlemesi: topu kime vereceğin
      if (passTarget && ball.owner === ctrl) {
        var pq = passTarget, pa = 0.55 + Math.sin(A.time * 8) * 0.2;
        c.strokeStyle = "rgba(125,211,252," + pa.toFixed(2) + ")";
        c.lineWidth = 0.16;
        c.beginPath();
        c.arc(pq.x, pq.y, 1.15, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([0.5, 0.45]);
        c.lineWidth = 0.09;
        c.strokeStyle = "rgba(125,211,252,0.35)";
        c.beginPath();
        c.moveTo(ctrl.x, ctrl.y);
        c.lineTo(pq.x, pq.y);
        c.stroke();
        c.setLineDash([]);
      }
      // şut nişangâhı: basılı tutarken kalede hedef nokta
      if (btns.shoot.id != null && ball.owner === ctrl) {
        var chg = shotCharge();
        var gxA = ctrl.team.dir > 0 ? L : 0;
        var aim = aimFrom(ctrl, joyWorld());
        var tyA = GC + (aim == null ? 0 : aim) * (GY2 - GY1) * 0.44;
        var rr = 0.6 + chg * 0.9;
        c.strokeStyle = chg > 0.8 ? "#ef4444" : chg > 0.5 ? "#facc15" : "#4ade80";
        c.lineWidth = 0.14;
        c.beginPath();
        c.arc(gxA, tyA, rr, 0, Math.PI * 2);
        c.moveTo(gxA - rr - 0.4, tyA);
        c.lineTo(gxA + rr + 0.4, tyA);
        c.moveTo(gxA, tyA - rr - 0.4);
        c.lineTo(gxA, tyA + rr + 0.4);
        c.stroke();
      }
    }
    // topsuzken: DEĞİŞTİR'in geçeceği oyuncu (başının üstünde işaret, drawPlayer)
    switchNext = human >= 0 && ctrl && state === "play" && !(ball.owner && ball.owner.team === ctrl.team) ? nearestTo(ctrl.team, ball.x, ball.y, true, ctrl) : null;
    // top izi
    for (var ti = 0; ti < trail.length; ti++) {
      var tr = trail[ti];
      c.fillStyle = "rgba(255,255,255," + (0.28 * (1 - tr.t / 0.22)).toFixed(3) + ")";
      c.beginPath();
      c.arc(tr.x + tr.z * 0.25, tr.y + tr.z * 0.15, 0.22, 0, Math.PI * 2);
      c.fill();
    }
    // top gölgesi
    var bs = Math.max(0.3, 0.55 - ball.z * 0.05);
    c.fillStyle = "rgba(0,0,0," + clamp(0.38 - ball.z * 0.04, 0.1, 0.38).toFixed(2) + ")";
    c.beginPath();
    c.ellipse(ball.x + ball.z * 0.25, ball.y + ball.z * 0.15, bs, bs * 0.8, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // ayakta duranlar: derinliğe göre sırala
    var items = [];
    for (var j = 0; j < all.length; j++) {
      var q = all[j];
      var sp = toScreen(q.x, q.y);
      items.push({ k: sp.y, t: 0, p: q, sx: sp.x, sy: sp.y });
    }
    var bsp = toScreen(ball.x, ball.y);
    // Sürülen top sahibinin ayağının önünde: her zaman onun üstüne çizilir.
    var bk = bsp.y + 0.5;
    if (ball.owner) bk = Math.max(bk, toScreen(ball.owner.x, ball.owner.y).y + 0.5);
    items.push({ k: bk, t: 1 });
    [0, L].forEach(function (gx) {
      var a = toScreen(gx, GY1), b = toScreen(gx, GY2);
      // kalenin ön çizgisi: arkadakiler önce
      var back = toScreen(gx + (gx ? GD : -GD), GC);
      var front = toScreen(gx, GC);
      items.push({ k: Math.min(a.y, b.y, front.y) - (back.y < front.y ? 0.5 : -0.5) * 0, t: 2, gx: gx, behind: back.y < front.y });
    });
    items.sort(function (a, b) {
      return a.k - b.k;
    });
    for (var n = 0; n < items.length; n++) {
      var it = items[n];
      if (it.t === 0) drawPlayer(c, it.p, it.sx, it.sy);
      else if (it.t === 1) drawBallSprite(c);
      else drawGoal(c, it.gx);
    }

    // çim parçacıkları
    for (var pi = 0; pi < parts.length; pi++) {
      var q2 = parts[pi];
      var sp2 = toScreen(q2.x, q2.y, q2.z);
      c.globalAlpha = clamp(1 - q2.t / q2.life, 0, 1);
      c.fillStyle = q2.col;
      c.fillRect(sp2.x - s * 0.08, sp2.y - s * 0.08, s * 0.16, s * 0.16);
    }
    c.globalAlpha = 1;
    // tekrar: ışınlı (z) top izi ekranda
    for (var tj = 0; tj < trail.length; tj++) {
      var tz = trail[tj];
      if (tz.z < 0.5) continue;
      var ts = toScreen(tz.x, tz.y, tz.z + 0.32);
      c.fillStyle = "rgba(255,255,255," + (0.35 * (1 - tz.t / 0.22)).toFixed(3) + ")";
      c.beginPath();
      c.arc(ts.x, ts.y, Math.max(2, s * 0.3), 0, Math.PI * 2);
      c.fill();
    }
    if (vignette) c.drawImage(vignette, 0, 0, W, H);
    if (state === "replay") {
      // sinema bantları + TEKRAR
      var bh2 = Math.round(H * 0.08);
      c.fillStyle = "rgba(0,0,0,0.85)";
      c.fillRect(0, 0, W, bh2);
      c.fillRect(0, H - bh2, W, bh2);
      c.font = A.font(15, 900);
      c.textAlign = "left";
      c.textBaseline = "middle";
      c.fillStyle = "#ef4444";
      c.beginPath();
      c.arc(20 + padL, bh2 / 2, 5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#ffffff";
      c.fillText("TEKRAR", 32 + padL, bh2 / 2 + 1);
      c.textAlign = "right";
      c.font = A.font(12, 700);
      c.fillStyle = "rgba(255,255,255,0.75)";
      c.fillText("geçmek için dokun", W - 16 - padR, H - bh2 / 2);
      return;
    }
    drawHud(c, dt);
  }

  function drawBallSprite(c) {
    var p = toScreen(ball.x, ball.y, ball.z + 0.32);
    A.drawBall(c, p.x, p.y, Math.max(3, s * 0.36), ballM);
  }

  function drawGoal(c, gx) {
    var back = gx ? GD : -GD;
    var P1 = toScreen(gx, GY1), P2 = toScreen(gx, GY2);
    var P1t = toScreen(gx, GY1, GH), P2t = toScreen(gx, GY2, GH);
    var B1 = toScreen(gx + back, GY1), B2 = toScreen(gx + back, GY2);
    var B1t = toScreen(gx + back * 0.6, GY1, GH * 0.92), B2t = toScreen(gx + back * 0.6, GY2, GH * 0.92);
    c.save();
    c.lineJoin = "round";
    // ağ yüzeyleri
    c.fillStyle = "rgba(255,255,255,0.10)";
    var poly = function (pts) {
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
      c.closePath();
      c.fill();
    };
    poly([B1, B2, B2t, B1t]);
    poly([P1t, P2t, B2t, B1t]);
    poly([P1, B1, B1t, P1t]);
    poly([P2, B2, B2t, P2t]);
    // ağ dokusu
    c.strokeStyle = "rgba(255,255,255,0.32)";
    c.lineWidth = Math.max(0.6, s * 0.04);
    c.beginPath();
    var lerp = function (a, b, t) {
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    };
    for (var i = 1; i < 12; i++) {
      var t = i / 12;
      var a = lerp(P1t, P2t, t), b = lerp(B1t, B2t, t), d = lerp(B1, B2, t);
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
      c.lineTo(d.x, d.y);
    }
    for (var k = 1; k < 5; k++) {
      var u = k / 5;
      var l1 = lerp(B1, B1t, u), l2 = lerp(B2, B2t, u);
      c.moveTo(l1.x, l1.y);
      c.lineTo(l2.x, l2.y);
      var r1 = lerp(P1t, B1t, u), r2 = lerp(P2t, B2t, u);
      c.moveTo(r1.x, r1.y);
      c.lineTo(r2.x, r2.y);
      var s1 = lerp(P1, B1, u), s2 = lerp(P1t, B1t, u);
      c.moveTo(s1.x, s1.y);
      c.lineTo(s2.x, s2.y);
      var s3 = lerp(P2, B2, u), s4 = lerp(P2t, B2t, u);
      c.moveTo(s3.x, s3.y);
      c.lineTo(s4.x, s4.y);
    }
    c.stroke();
    // arka direkler
    c.strokeStyle = "rgba(220,226,235,0.8)";
    c.lineWidth = Math.max(1, s * 0.08);
    c.beginPath();
    c.moveTo(P1t.x, P1t.y);
    c.lineTo(B1t.x, B1t.y);
    c.lineTo(B1.x, B1.y);
    c.moveTo(P2t.x, P2t.y);
    c.lineTo(B2t.x, B2t.y);
    c.lineTo(B2.x, B2.y);
    c.stroke();
    // ön direkler + üst direk
    c.strokeStyle = "rgba(0,0,0,0.35)";
    c.lineWidth = Math.max(2.5, s * 0.26);
    c.beginPath();
    c.moveTo(P1.x + 1.5, P1.y + 1);
    c.lineTo(P1t.x + 1.5, P1t.y + 1);
    c.lineTo(P2t.x + 1.5, P2t.y + 1);
    c.lineTo(P2.x + 1.5, P2.y + 1);
    c.stroke();
    c.strokeStyle = "#ffffff";
    c.lineWidth = Math.max(2, s * 0.22);
    c.beginPath();
    c.moveTo(P1.x, P1.y);
    c.lineTo(P1t.x, P1t.y);
    c.lineTo(P2t.x, P2t.y);
    c.lineTo(P2.x, P2.y);
    c.stroke();
    c.restore();
  }

  function drawPlayer(c, p, x, y) {
    var u = s * 1.25; // bir dünya biriminin piksel boyu (figür ~2 birim boy)
    var team = p.team;
    var shirt = p.gk ? team.gk : team.primary;
    var trim = p.gk ? "#111827" : team.secondary;
    var shorts = p.gk ? "#111827" : lum(team.primary) > 0.75 ? team.secondary : A.mix(team.primary, "#000000", 0.55);
    var sock = p.gk ? A.mix(team.gk, "#000000", 0.2) : lum(team.primary) > 0.75 ? team.secondary : team.primary;
    var ink = "rgba(6,10,24,0.6)";
    var olw = Math.max(0.8, u * 0.045);
    var fv = vecToScreen(Math.cos(p.face), Math.sin(p.face));
    var sp = hyp(p.vx, p.vy);
    var view = Math.abs(fv.y) > Math.abs(fv.x) * 0.8 ? (fv.y < 0 ? "back" : "front") : "side";
    var dirX = fv.x >= 0 ? 1 : -1;
    var run = Math.min(1, sp / 6.5);
    var sprint = Math.min(1, Math.max(0, (sp - 6) / 3));
    var t = p.phase * 2;
    var down = (p.gk && p.dive) || p.slide > 0 || (p.stun > 0.2 && !p.gk);

    c.save();
    c.translate(x, y);
    if (down) {
      var lean = p.gk && p.dive ? (vecToScreen(0, p.dive.dir).x >= 0 ? 1 : -1) : dirX;
      c.rotate(lean * 1.2);
      c.translate(0, -0.15 * u);
    }
    c.lineCap = "round";
    c.lineJoin = "round";
    var bob = Math.abs(Math.cos(t)) * 0.07 * u * run;
    var hipY = -0.98 * u + bob;
    var TH = 0.5 * u, SH = 0.48 * u;

    // ── bacak (iki parça: uyluk + baldır, diz ve bilek) ──
    var legPos = function (i) {
      var ph = t + i * Math.PI;
      var hx = (view === "side" ? 0.03 * (i ? 1 : -1) : i ? 0.13 : -0.13) * u;
      var hip = { x: hx, y: hipY };
      if (view === "side") {
        var thA = Math.sin(ph) * 0.75 * run; // + = öne
        var bend = (Math.max(0, -Math.cos(ph)) * 1.25 + 0.15) * run + 0.04;
        var shA = thA - bend;
        var knee = { x: hip.x + Math.sin(thA) * TH * dirX, y: hip.y + Math.cos(thA) * TH };
        var foot = { x: knee.x + Math.sin(shA) * SH * dirX, y: knee.y + Math.cos(shA) * SH };
        return { hip: hip, knee: knee, foot: foot, depth: Math.cos(ph) };
      }
      var lift = Math.max(0, Math.sin(ph)) * 0.3 * u * run;
      var kx = hx * 1.05, fx = hx * 1.1;
      return { hip: hip, knee: { x: kx, y: hipY + TH - lift * 0.9 }, foot: { x: fx, y: hipY + TH + SH - lift }, depth: i ? 1 : -1 };
    };
    var drawLeg = function (L) {
      var w = 0.2 * u;
      // dış hat
      c.strokeStyle = ink;
      c.lineWidth = w + olw * 2;
      c.beginPath();
      c.moveTo(L.hip.x, L.hip.y);
      c.lineTo(L.knee.x, L.knee.y);
      c.lineTo(L.foot.x, L.foot.y);
      c.stroke();
      // ten (diz çevresi)
      c.strokeStyle = p.skin;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(L.hip.x, L.hip.y);
      c.lineTo(L.knee.x, L.knee.y);
      c.lineTo(L.knee.x + (L.foot.x - L.knee.x) * 0.25, L.knee.y + (L.foot.y - L.knee.y) * 0.25);
      c.stroke();
      // çorap (baldırın alt 3/4'ü) + bant
      var sx = L.knee.x + (L.foot.x - L.knee.x) * 0.22, sy = L.knee.y + (L.foot.y - L.knee.y) * 0.22;
      c.strokeStyle = sock;
      c.lineWidth = w * 1.06;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(L.foot.x, L.foot.y);
      c.stroke();
      c.strokeStyle = trim;
      c.lineWidth = w * 1.1;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx + (L.foot.x - sx) * 0.14, sy + (L.foot.y - sy) * 0.14);
      c.stroke();
      // krampon: yandan uzun, önden/arkadan kısa; taban parlaması
      var bl = view === "side" ? 0.24 * u : 0.15 * u;
      var bx = L.foot.x + (view === "side" ? dirX * 0.06 * u : 0);
      c.fillStyle = p.boot;
      c.strokeStyle = ink;
      c.lineWidth = olw;
      c.beginPath();
      c.ellipse(bx, L.foot.y + 0.02 * u, bl / 2 + 0.02 * u, 0.075 * u, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = "rgba(255,255,255,0.35)";
      c.fillRect(bx - bl * 0.3, L.foot.y - 0.03 * u, bl * 0.4, 0.025 * u);
    };
    var legs = [legPos(0), legPos(1)];
    var far = legs[0].depth <= legs[1].depth ? legs[0] : legs[1];
    var near = far === legs[0] ? legs[1] : legs[0];
    drawLeg(far);
    drawLeg(near);

    // ── gövde (koşarken öne eğilir) ──
    c.save();
    c.translate(0, hipY);
    if (view === "side") c.rotate(dirX * (0.08 + run * 0.12 + sprint * 0.1));
    var tw = view === "side" ? 0.36 * u : 0.6 * u; // omuz
    var ww = view === "side" ? 0.34 * u : 0.46 * u; // bel
    var TT = 0.68 * u;
    // şort
    c.fillStyle = shorts;
    c.strokeStyle = ink;
    c.lineWidth = olw;
    c.beginPath();
    c.moveTo(-ww / 2 - 0.02 * u, -0.06 * u);
    c.lineTo(ww / 2 + 0.02 * u, -0.06 * u);
    c.lineTo(ww / 2 + 0.05 * u, 0.24 * u);
    c.lineTo(view === "side" ? -ww / 2 - 0.05 * u : 0.03 * u, 0.24 * u);
    if (view !== "side") {
      c.lineTo(0, 0.12 * u);
      c.lineTo(-0.03 * u, 0.24 * u);
    }
    c.lineTo(-ww / 2 - 0.05 * u, 0.24 * u);
    c.closePath();
    c.fill();
    c.stroke();
    // şort yan şeridi
    c.strokeStyle = trim;
    c.lineWidth = 0.035 * u;
    c.globalAlpha = 0.85;
    c.beginPath();
    if (view === "side") {
      c.moveTo(0, -0.05 * u);
      c.lineTo(0, 0.23 * u);
    } else {
      c.moveTo(-ww / 2 - 0.01 * u, -0.04 * u);
      c.lineTo(-ww / 2 - 0.04 * u, 0.22 * u);
      c.moveTo(ww / 2 + 0.01 * u, -0.04 * u);
      c.lineTo(ww / 2 + 0.04 * u, 0.22 * u);
    }
    c.stroke();
    c.globalAlpha = 1;

    var top = -TT;
    var armSwing = Math.sin(t) * 0.9 * run;
    var shoulderY = top + 0.1 * u;
    var drawArm = function (side, swing) {
      // side: -1 sol, 1 sağ (önden bakışta), yandan bakışta 0
      var sx = view === "side" ? 0 : side * (tw / 2 - 0.02 * u);
      var UA = 0.3 * u, FA = 0.28 * u;
      var a1, a2;
      if (view === "side") {
        a1 = swing;
        a2 = swing + (0.5 + run * 0.9);
      } else {
        a1 = side * (0.18 + run * 0.1);
        a2 = a1 + side * 0.15 - Math.abs(swing) * 0.4 * side;
      }
      var ex = sx + Math.sin(a1) * UA * (view === "side" ? dirX : 1), ey = shoulderY + Math.cos(a1) * UA;
      var hx = ex + Math.sin(a2) * FA * (view === "side" ? dirX : 1), hy = ey + Math.cos(a2) * FA;
      if (view !== "side") hy -= Math.max(0, side * Math.sin(t)) * 0.08 * u * run;
      c.strokeStyle = ink;
      c.lineWidth = 0.15 * u + olw * 2;
      c.beginPath();
      c.moveTo(sx, shoulderY);
      c.lineTo(ex, ey);
      c.lineTo(hx, hy);
      c.stroke();
      c.strokeStyle = p.gk ? shirt : p.skin;
      c.lineWidth = 0.13 * u;
      c.beginPath();
      c.moveTo(ex, ey);
      c.lineTo(hx, hy);
      c.stroke();
      // kısa kol (kalecide uzun kol)
      c.strokeStyle = A.mix(shirt, "#000000", 0.1);
      c.lineWidth = 0.17 * u;
      c.beginPath();
      c.moveTo(sx, shoulderY);
      c.lineTo(sx + (ex - sx) * (p.gk ? 1 : 0.6), shoulderY + (ey - shoulderY) * (p.gk ? 1 : 0.6));
      c.stroke();
      c.fillStyle = p.gk ? "#f8fafc" : p.skin;
      c.beginPath();
      c.arc(hx, hy, (p.gk ? 0.09 : 0.065) * u, 0, Math.PI * 2);
      c.fill();
    };
    if (view === "side") drawArm(0, -armSwing);
    else if (view === "back") {
      drawArm(-1, armSwing);
      drawArm(1, -armSwing);
    }

    // forma gövdesi: omuzdan bele daralan biçim
    var torso = function () {
      c.beginPath();
      c.moveTo(-ww / 2, 0);
      c.lineTo(-tw / 2, top + 0.14 * u);
      c.quadraticCurveTo(-tw / 2, top, -tw / 2 + 0.12 * u, top);
      c.lineTo(tw / 2 - 0.12 * u, top);
      c.quadraticCurveTo(tw / 2, top, tw / 2, top + 0.14 * u);
      c.lineTo(ww / 2, 0);
      c.closePath();
    };
    var tg = c.createLinearGradient(-tw / 2, top, tw / 2, 0);
    tg.addColorStop(0, A.mix(shirt, "#ffffff", 0.2));
    tg.addColorStop(0.5, shirt);
    tg.addColorStop(1, A.mix(shirt, "#000000", 0.3));
    c.fillStyle = tg;
    torso();
    c.fill();
    // desen
    if (!p.gk && team.pattern) {
      c.save();
      torso();
      c.clip();
      c.fillStyle = trim;
      c.globalAlpha = 0.92;
      if (team.pattern === 1) {
        for (var st = -2; st <= 2; st++) c.fillRect(st * 0.16 * u - 0.04 * u, top, 0.08 * u, TT);
      } else if (team.pattern === 2) {
        for (var hp = 0; hp < 3; hp++) c.fillRect(-tw, top + 0.1 * u + hp * 0.2 * u, tw * 2, 0.08 * u);
      } else if (team.pattern === 3) {
        c.beginPath();
        c.moveTo(-tw / 2, top + 0.02 * u);
        c.lineTo(-tw / 2 + 0.16 * u, top);
        c.lineTo(tw / 2, -0.05 * u);
        c.lineTo(tw / 2 - 0.16 * u, 0.02 * u);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
    // gölge (alt) + ışık (omuz)
    c.save();
    torso();
    c.clip();
    c.fillStyle = "rgba(0,0,0,0.2)";
    c.fillRect(-tw, -0.14 * u, tw * 2, 0.16 * u);
    c.fillStyle = "rgba(255,255,255,0.16)";
    c.fillRect(-tw, top, tw * 2, 0.05 * u);
    c.restore();
    c.strokeStyle = ink;
    c.lineWidth = olw;
    torso();
    c.stroke();
    // yaka
    c.fillStyle = trim;
    if (view === "front") {
      c.beginPath();
      c.moveTo(-0.1 * u, top);
      c.lineTo(0, top + 0.12 * u);
      c.lineTo(0.1 * u, top);
      c.closePath();
      c.fill();
    } else if (view === "back") {
      c.fillRect(-0.09 * u, top, 0.18 * u, 0.035 * u);
    }
    // numara ve isim
    c.textAlign = "center";
    c.textBaseline = "middle";
    var numCol = p.gk ? "#ffffff" : lum(shirt) > 0.6 ? "#111827" : team.pattern ? "#ffffff" : trim;
    if (view === "back") {
      if (u > 14) {
        c.fillStyle = numCol;
        c.font = "800 " + Math.max(5, 0.1 * u).toFixed(1) + "px " + A.FONT;
        c.fillText(p.back.slice(0, 9), 0, top + 0.12 * u, tw * 0.95);
      }
      c.font = "900 " + Math.max(7, 0.3 * u).toFixed(1) + "px " + A.FONT;
      c.lineWidth = Math.max(1, u * 0.04);
      c.strokeStyle = A.mix(shirt, "#000000", 0.5);
      c.strokeText(String(p.shirt), 0, top + 0.38 * u);
      c.fillStyle = numCol;
      c.fillText(String(p.shirt), 0, top + 0.38 * u);
    } else if (view === "front") {
      c.fillStyle = numCol;
      c.font = "800 " + Math.max(5, 0.15 * u).toFixed(1) + "px " + A.FONT;
      c.fillText(String(p.shirt), tw * 0.2, top + 0.22 * u);
      // arma
      c.fillStyle = trim;
      c.beginPath();
      c.arc(-tw * 0.2, top + 0.22 * u, 0.05 * u, 0, Math.PI * 2);
      c.fill();
    } else {
      c.fillStyle = numCol;
      c.font = "900 " + Math.max(5, 0.2 * u).toFixed(1) + "px " + A.FONT;
      c.fillText(String(p.shirt), -dirX * 0.02 * u, top + 0.36 * u);
    }
    if (view === "side") drawArm(0, armSwing);
    else if (view === "front") {
      drawArm(-1, armSwing);
      drawArm(1, -armSwing);
    }

    // ── boyun + kafa ──
    var hr = 0.2 * u;
    var headY = top - 0.24 * u;
    var hx0 = view === "side" ? dirX * 0.03 * u : 0;
    c.fillStyle = A.mix(p.skin, "#000000", 0.18);
    c.fillRect(hx0 - 0.065 * u, top - 0.1 * u, 0.13 * u, 0.12 * u);
    var hg = c.createRadialGradient(hx0 - 0.06 * u, headY - 0.07 * u, 0.02 * u, hx0, headY, hr * 1.1);
    hg.addColorStop(0, A.mix(p.skin, "#ffffff", 0.16));
    hg.addColorStop(1, A.mix(p.skin, "#000000", 0.14));
    c.fillStyle = hg;
    c.strokeStyle = ink;
    c.lineWidth = olw;
    c.beginPath();
    c.ellipse(hx0, headY, hr * 0.92, hr, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    if (view === "front") {
      c.fillStyle = p.skin;
      c.beginPath();
      c.arc(hx0 - hr * 0.95, headY + 0.02 * u, 0.045 * u, 0, Math.PI * 2);
      c.arc(hx0 + hr * 0.95, headY + 0.02 * u, 0.045 * u, 0, Math.PI * 2);
      c.fill();
    } else if (view === "side") {
      c.fillStyle = p.skin; // burun
      c.beginPath();
      c.moveTo(hx0 + dirX * hr * 0.85, headY - 0.02 * u);
      c.lineTo(hx0 + dirX * (hr + 0.05 * u), headY + 0.04 * u);
      c.lineTo(hx0 + dirX * hr * 0.85, headY + 0.07 * u);
      c.fill();
    }
    // sakal
    if (p.beard && view !== "back") {
      c.fillStyle = A.mix(p.hair, p.skin, 0.25);
      c.beginPath();
      if (view === "front") c.ellipse(hx0, headY + hr * 0.45, hr * 0.62, hr * 0.42, 0, 0, Math.PI);
      else c.ellipse(hx0 + dirX * hr * 0.35, headY + hr * 0.45, hr * 0.5, hr * 0.38, 0, 0, Math.PI);
      c.fill();
    }
    // saç modeli
    var hs = p.hairStyle;
    if (hs !== 5) {
      c.fillStyle = p.hair;
      c.beginPath();
      if (view === "back") {
        c.ellipse(hx0, headY - 0.01 * u, hr * 0.95, hr * (hs === 1 ? 0.95 : 1.02), 0, Math.PI * 0.85, Math.PI * 2.15);
        c.lineTo(hx0 + hr * 0.8, headY + hr * (hs === 4 ? 0.9 : 0.45));
        c.lineTo(hx0 - hr * 0.8, headY + hr * (hs === 4 ? 0.9 : 0.45));
      } else if (view === "front") {
        c.ellipse(hx0, headY - hr * 0.12, hr * 0.98, hr * (hs === 2 ? 1.05 : 0.92), 0, Math.PI * 1.02, Math.PI * 1.98);
        c.quadraticCurveTo(hx0 + hr * 0.3, headY - hr * 0.55, hx0 - hr * 0.95, headY - hr * 0.1);
      } else {
        c.ellipse(hx0 - dirX * hr * 0.12, headY - hr * 0.1, hr * 0.95, hr * 0.95, 0, dirX > 0 ? Math.PI * 0.85 : Math.PI * 1.25, dirX > 0 ? Math.PI * 1.75 : Math.PI * 2.15);
        c.lineTo(hx0 - dirX * hr * 0.7, headY + hr * (hs === 4 ? 0.8 : 0.35));
      }
      c.closePath();
      c.fill();
      if (hs === 2) {
        // kıvırcık: tepe tümsekleri
        for (var k = -2; k <= 2; k++) {
          c.beginPath();
          c.arc(hx0 + k * hr * 0.36, headY - hr * 0.78 + Math.abs(k) * hr * 0.12, hr * 0.26, 0, Math.PI * 2);
          c.fill();
        }
      } else if (hs === 3) {
        // ibik: ortada yüksek tutam
        c.beginPath();
        c.ellipse(hx0, headY - hr * 0.85, hr * 0.22, hr * 0.38, 0, 0, Math.PI * 2);
        c.fill();
      } else if (hs === 4 && view !== "side") {
        // saç bandı
        c.fillStyle = trim;
        c.fillRect(hx0 - hr * 0.95, headY - hr * 0.42, hr * 1.9, hr * 0.18);
      }
      c.fillStyle = "rgba(255,255,255,0.13)";
      c.beginPath();
      c.ellipse(hx0 - hr * 0.3, headY - hr * 0.72, hr * 0.35, hr * 0.12, -0.4, 0, Math.PI * 2);
      c.fill();
    }
    // yüz
    if (view === "front") {
      c.fillStyle = "#16181f";
      c.fillRect(hx0 - 0.09 * u, headY - 0.01 * u, 0.045 * u, 0.04 * u);
      c.fillRect(hx0 + 0.045 * u, headY - 0.01 * u, 0.045 * u, 0.04 * u);
      c.fillStyle = A.mix(p.hair, "#000000", 0.2);
      c.fillRect(hx0 - 0.1 * u, headY - 0.055 * u, 0.065 * u, 0.018 * u);
      c.fillRect(hx0 + 0.035 * u, headY - 0.055 * u, 0.065 * u, 0.018 * u);
      c.fillStyle = "rgba(0,0,0,0.18)";
      c.fillRect(hx0 - 0.012 * u, headY + 0.03 * u, 0.024 * u, 0.05 * u);
      c.fillStyle = "rgba(90,30,30,0.45)";
      c.fillRect(hx0 - 0.045 * u, headY + 0.11 * u, 0.09 * u, 0.018 * u);
    } else if (view === "side") {
      c.fillStyle = "#16181f";
      c.fillRect(hx0 + dirX * 0.1 * u - 0.02 * u, headY - 0.01 * u, 0.04 * u, 0.04 * u);
      c.fillStyle = A.mix(p.skin, "#000000", 0.2);
      c.beginPath();
      c.arc(hx0 - dirX * 0.02 * u, headY + 0.02 * u, 0.045 * u, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    c.restore();

    // kontrol edilen oyuncunun adı + şut gücü
    if (p === ctrl && human >= 0 && state !== "over" && state !== "replay") {
      var label = p.shirt + " · " + p.back;
      c.font = A.font(11, 800);
      var tw2 = c.measureText(label).width + 14;
      var ly = y - 2.55 * u - 12;
      c.fillStyle = "rgba(8,10,30,0.78)";
      A.roundRect(c, x - tw2 / 2, ly - 9, tw2, 18, 9);
      c.fill();
      c.fillStyle = "#FFD24A";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(label, x, ly + 0.5);
      // dayanıklılık
      var sw2 = tw2 - 12;
      c.fillStyle = "rgba(255,255,255,0.18)";
      c.fillRect(x - sw2 / 2, ly + 6, sw2, 2.5);
      c.fillStyle = p.sta > 0.35 ? "#4ade80" : p.sta > 0.15 ? "#facc15" : "#ef4444";
      c.fillRect(x - sw2 / 2, ly + 6, sw2 * p.sta, 2.5);
      var ch = shotCharge();
      if (ch > 0 && ball.owner === p) {
        var bw = 46, bh = 6;
        c.fillStyle = "rgba(8,10,30,0.8)";
        A.roundRect(c, x - bw / 2 - 2, ly - 22, bw + 4, bh + 4, 4);
        c.fill();
        var g = c.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0);
        g.addColorStop(0, "#22c55e");
        g.addColorStop(0.6, "#facc15");
        g.addColorStop(1, "#ef4444");
        c.fillStyle = g;
        A.roundRect(c, x - bw / 2, ly - 20, bw * ch, bh, 3);
        c.fill();
      }
    } else if (p === switchNext) {
      c.fillStyle = "rgba(255,255,255,0.85)";
      var sy = y - 2.5 * u;
      c.beginPath();
      c.moveTo(x - 5, sy - 7);
      c.lineTo(x + 5, sy - 7);
      c.lineTo(x, sy);
      c.closePath();
      c.fill();
    } else if (ball.owner === p && human >= 0 && p.team.side !== human && state !== "replay") {
      c.fillStyle = "rgba(239,68,68,0.9)";
      c.beginPath();
      var ty = y - 2.5 * u;
      c.moveTo(x - 5, ty - 6);
      c.lineTo(x + 5, ty - 6);
      c.lineTo(x, ty);
      c.closePath();
      c.fill();
    }
  }

  /* ═══════════════════════════ HUD ═══════════════════════════ */

  function kitChip(c, x, y, team, size) {
    c.fillStyle = team.primary;
    A.roundRect(c, x, y, size, size, 4);
    c.fill();
    c.fillStyle = team.secondary;
    c.fillRect(x + size * 0.42, y, size * 0.16, size);
    c.strokeStyle = "rgba(255,255,255,0.5)";
    c.lineWidth = 1;
    A.roundRect(c, x + 0.5, y + 0.5, size - 1, size - 1, 4);
    c.stroke();
  }

  function drawScoreboard(c) {
    var slotH = A.hudSlot(10 + padL);
    var x = slotH.x0, y = 10;
    var h0 = teams[0], h1 = teams[1];
    var demo = human < 0;
    var minute = demo ? "" : state === "half" ? "DA" : state === "end" || state === "over" ? "MS" : minuteNow() + "'";
    c.font = A.font(14, 900);
    var nameW = 38;
    var scoreW = 52;
    var clockW = demo ? 0 : 46;
    var w = 18 + nameW * 2 + 18 * 2 + scoreW + clockW + 8;
    if (x + w > slotH.x1) x = Math.max(4, slotH.x1 - w);
    // gövde
    c.fillStyle = "rgba(8,10,30,0.86)";
    A.roundRect(c, x, y, w, 34, 10);
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.12)";
    c.lineWidth = 1;
    A.roundRect(c, x + 0.5, y + 0.5, w - 1, 33, 10);
    c.stroke();
    var cx = x + 9;
    kitChip(c, cx, y + 9, h0, 16);
    cx += 22;
    c.fillStyle = "#ffffff";
    c.textAlign = "left";
    c.textBaseline = "middle";
    c.fillText(h0.short, cx, y + 17.5);
    cx += nameW;
    // skor
    var sg = c.createLinearGradient(0, y + 4, 0, y + 30);
    sg.addColorStop(0, "#6d4cff");
    sg.addColorStop(1, "#4527d6");
    c.fillStyle = sg;
    A.roundRect(c, cx, y + 4, scoreW, 26, 7);
    c.fill();
    c.fillStyle = "#ffffff";
    c.font = A.font(16, 900);
    c.textAlign = "center";
    c.fillText(h0.score + " - " + h1.score, cx + scoreW / 2, y + 17.5);
    cx += scoreW + 8;
    c.font = A.font(14, 900);
    c.textAlign = "left";
    c.fillText(h1.short, cx, y + 17.5);
    cx += nameW;
    kitChip(c, cx - 4, y + 9, h1, 16);
    cx += 18;
    if (!demo) {
      c.fillStyle = "rgba(255,255,255,0.1)";
      A.roundRect(c, cx, y + 6, clockW - 2, 22, 6);
      c.fill();
      c.fillStyle = state === "play" ? "#FFD24A" : "#cbd5e1";
      c.font = A.font(13, 900);
      c.textAlign = "center";
      c.fillText(minute, cx + (clockW - 2) / 2, y + 17.5);
    }
    return { x: x, y: y, w: w, h: 34 };
  }

  function drawRadar(c, sb) {
    var rw, rh;
    if (portrait) {
      rw = 46;
      rh = 72;
    } else {
      rw = 84;
      rh = 52;
    }
    var x = sb.x, y = sb.y + sb.h + 8;
    if (!portrait) {
      // yatay: skor tablosunun sağında, aynı satırda
      x = Math.min(sb.x + sb.w + 10, W - padR - 74 - rw);
      y = sb.y;
    }
    c.fillStyle = "rgba(8,10,30,0.6)";
    A.roundRect(c, x, y, rw, rh, 6);
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.35)";
    c.lineWidth = 1;
    c.strokeRect(x + 3, y + 3, rw - 6, rh - 6);
    var map = function (wx, wy) {
      if (portrait) return { x: x + 3 + (wy / WD) * (rw - 6), y: y + 3 + (1 - wx / L) * (rh - 6) };
      return { x: x + 3 + (wx / L) * (rw - 6), y: y + 3 + (wy / WD) * (rh - 6) };
    };
    var m1 = map(L / 2, 0), m2 = map(L / 2, WD);
    c.beginPath();
    c.moveTo(m1.x, m1.y);
    c.lineTo(m2.x, m2.y);
    c.stroke();
    for (var i = 0; i < all.length; i++) {
      var p = all[i];
      var q = map(p.x, p.y);
      c.fillStyle = p === ctrl ? "#FFD24A" : p.team.primary;
      c.beginPath();
      c.arc(q.x, q.y, p === ctrl ? 2.6 : 2, 0, Math.PI * 2);
      c.fill();
      if (p !== ctrl) {
        c.strokeStyle = "rgba(0,0,0,0.5)";
        c.stroke();
      }
    }
    var bq = map(ball.x, ball.y);
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(bq.x, bq.y, 1.8, 0, Math.PI * 2);
    c.fill();
  }

  function drawControls(c) {
    var attack = ctrl && (ball.owner === ctrl || (!ball.owner && hyp(ball.x - ctrl.x, ball.y - ctrl.y) < 1.9));
    var ourBall = ball.owner && ctrl && ball.owner.team === ctrl.team;
    // analog çubuk
    var active = joy.id != null;
    c.fillStyle = active ? "rgba(10,14,32,0.55)" : "rgba(10,14,32,0.35)";
    c.beginPath();
    c.arc(joy.ox, joy.oy, JOY_R, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = active ? "rgba(255,210,74,0.8)" : "rgba(255,255,255,0.3)";
    c.lineWidth = 2.5;
    c.stroke();
    // yön işaretleri
    c.fillStyle = "rgba(255,255,255,0.35)";
    for (var di = 0; di < 4; di++) {
      var da = (di * Math.PI) / 2;
      var dx0 = joy.ox + Math.cos(da) * JOY_R * 0.8, dy0 = joy.oy + Math.sin(da) * JOY_R * 0.8;
      c.beginPath();
      c.moveTo(dx0 + Math.cos(da) * 5, dy0 + Math.sin(da) * 5);
      c.lineTo(dx0 + Math.cos(da + 2.2) * 4, dy0 + Math.sin(da + 2.2) * 4);
      c.lineTo(dx0 + Math.cos(da - 2.2) * 4, dy0 + Math.sin(da - 2.2) * 4);
      c.closePath();
      c.fill();
    }
    var kx = active ? joy.ox + joy.dx * joy.mag * JOY_R : joy.ox, ky = active ? joy.oy + joy.dy * joy.mag * JOY_R : joy.oy;
    var kg = c.createRadialGradient(kx - 6, ky - 6, 2, kx, ky, JOY_R * 0.45);
    kg.addColorStop(0, "rgba(255,255,255,0.95)");
    kg.addColorStop(1, "rgba(200,210,230,0.75)");
    c.fillStyle = kg;
    c.beginPath();
    c.arc(kx, ky, JOY_R * 0.42, 0, Math.PI * 2);
    c.fill();
    // düğmeler: koyu cam gövde, renkli halka, basılıyken dolar
    for (var k in btns) {
      var b = btns[k];
      var pressed = b.id != null;
      var label = k === "shoot" ? (attack ? b.label : b.alt) : k === "pass" || k === "through" ? (ourBall ? b.label : b.alt) : b.label;
      var col = k === "shoot" && !attack ? "#f97316" : k === "pass" && !ourBall ? "#a78bfa" : k === "through" && !ourBall ? "#fb7185" : b.color;
      var sub = k === "sprint" && ctrl && ball.owner === ctrl ? (ctrl.skillCd > 0 ? "" : "dokun: ÇALIM") : k === "shoot" && attack ? "basılı tut" : "";
      var r = b.r * (pressed ? 0.94 : 1);
      c.save();
      c.fillStyle = pressed ? A.mix(col, "#000000", 0.25) : "rgba(10,14,32,0.55)";
      c.beginPath();
      c.arc(b.x, b.y, r, 0, Math.PI * 2);
      c.fill();
      var gl = c.createRadialGradient(b.x, b.y - r * 0.5, r * 0.1, b.x, b.y, r);
      gl.addColorStop(0, "rgba(255,255,255,0.16)");
      gl.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = gl;
      c.fill();
      c.strokeStyle = col;
      c.lineWidth = Math.max(2.5, r * 0.08);
      c.beginPath();
      c.arc(b.x, b.y, r - c.lineWidth / 2, 0, Math.PI * 2);
      c.stroke();
      // şut gücü halkası
      if (k === "shoot" && pressed && attack) {
        var chg = shotCharge();
        c.strokeStyle = chg > 0.8 ? "#ef4444" : chg > 0.5 ? "#facc15" : "#4ade80";
        c.lineWidth = Math.max(4, r * 0.14);
        c.beginPath();
        c.arc(b.x, b.y, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * chg);
        c.stroke();
      }
      // HIZ: dayanıklılık yayı
      if (k === "sprint" && ctrl) {
        c.strokeStyle = "rgba(255,255,255,0.15)";
        c.lineWidth = 3;
        c.beginPath();
        c.arc(b.x, b.y, r + 4, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = ctrl.sta > 0.35 ? "#4ade80" : ctrl.sta > 0.15 ? "#facc15" : "#ef4444";
        c.beginPath();
        c.arc(b.x, b.y, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ctrl.sta);
        c.stroke();
      }
      c.fillStyle = "#ffffff";
      c.font = A.font(label.length > 5 ? r * 0.28 : r * 0.38, 900);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(label, b.x, b.y + (sub ? -r * 0.1 : 1));
      if (sub) {
        c.fillStyle = "rgba(255,255,255,0.7)";
        c.font = A.font(Math.max(8, r * 0.2), 700);
        c.fillText(sub, b.x, b.y + r * 0.3);
      }
      c.restore();
    }
  }

  function drawBanner(c) {
    if (!banner) return;
    var t = banner.t, life = banner.life;
    var a = t < 0.25 ? t / 0.25 : t > life - 0.35 ? Math.max(0, (life - t) / 0.35) : 1;
    var cy = H * 0.36;
    var sc = t < 0.3 ? A.easeOutBack(t / 0.3) : 1;
    c.save();
    c.globalAlpha = a;
    // şerit
    var g = c.createLinearGradient(0, cy - 46, 0, cy + 46);
    g.addColorStop(0, "rgba(8,10,30,0)");
    g.addColorStop(0.25, "rgba(8,10,30,0.82)");
    g.addColorStop(0.75, "rgba(8,10,30,0.82)");
    g.addColorStop(1, "rgba(8,10,30,0)");
    c.fillStyle = g;
    c.fillRect(0, cy - 50, W, 100);
    c.fillStyle = banner.color;
    c.fillRect(0, cy - 34, W, 3);
    c.fillRect(0, cy + 34, W, 3);
    c.translate(W / 2, cy - 6);
    c.scale(sc, sc);
    A.bigText(c, banner.text, 0, 0, Math.min(64, W * 0.15), banner.color.length === 7 ? (lum(banner.color) < 0.25 ? "#ffffff" : banner.color) : "#FFD24A");
    c.restore();
    if (banner.sub) {
      c.save();
      c.globalAlpha = a;
      c.fillStyle = "#ffffff";
      c.font = A.font(15, 800);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(banner.sub, W / 2, cy + 24);
      c.restore();
    }
  }

  function drawHud(c, dt) {
    if (!teams[0]) return;
    var sb = drawScoreboard(c);
    if (human >= 0 && state !== "pre" && state !== "over") drawRadar(c, sb);
    if (toast) {
      var a = toast.t < 0.15 ? toast.t / 0.15 : toast.t > toast.life - 0.3 ? (toast.life - toast.t) / 0.3 : 1;
      c.save();
      c.globalAlpha = clamp(a, 0, 1);
      c.font = A.font(14, 900);
      var tw = c.measureText(toast.text).width + 26;
      var ty = H * (portrait ? 0.2 : 0.22);
      c.fillStyle = "rgba(8,10,30,0.8)";
      A.roundRect(c, W / 2 - tw / 2, ty - 15, tw, 30, 15);
      c.fill();
      c.fillStyle = "#FFD24A";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(toast.text, W / 2, ty + 1);
      c.restore();
    }
    if (state === "kickoff" && human >= 0) {
      c.save();
      c.font = A.font(15, 900);
      c.fillStyle = "rgba(8,10,30,0.75)";
      var label = secondHalf && clock >= duration / 2 && clock < duration / 2 + 1 ? "İKİNCİ YARI" : "BAŞLAMA VURUŞU";
      var w = c.measureText(label).width + 30;
      A.roundRect(c, W / 2 - w / 2, H * 0.3 - 16, w, 32, 16);
      c.fill();
      c.fillStyle = "#ffffff";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(label, W / 2, H * 0.3 + 1);
      c.restore();
    }
    drawBanner(c);
    if (human >= 0 && (state === "play" || state === "kickoff")) drawControls(c);
    if (net && state !== "over") {
      var wait = net.role === "guest" ? !net.snap || remoteStale() : false;
      if (wait) {
        c.save();
        c.fillStyle = "rgba(8,10,30,0.72)";
        c.fillRect(0, H * 0.42 - 34, W, 68);
        c.fillStyle = "#FFD24A";
        c.font = A.font(16, 900);
        c.textAlign = "center";
        c.textBaseline = "middle";
        var dots = ".".repeat(1 + (Math.floor(A.time * 2) % 3));
        c.fillText(net.snap ? "BAĞLANTI BEKLENİYOR" + dots : "MAÇ HAZIRLANIYOR" + dots, W / 2, H * 0.42 - 6);
        c.fillStyle = "#ffffff";
        c.font = A.font(12, 700);
        c.fillText(net.snap ? "Rakibinin telefonundan veri gelmiyor" : "Kurucunun telefonu maçı başlatıyor", W / 2, H * 0.42 + 16);
        c.restore();
      }
    }
  }

  /* ═══════════════════════════ kayıt ═══════════════════════════ */

  function resize(w, h) {
    W = w;
    H = h;
    portrait = h >= w;
    // Kısa kenarda dikeyde 20, yatayda 23 birim görünür (yakın yayın açısı).
    s = clamp(Math.min(w, h) / (portrait ? 20 : 23), 8, 30);
    layoutControls();
    buildVignette();
  }

  A.register({
    resize: resize,
    update: update,
    render: render,
    start: function () {
      if (!ball || human < 0) return;
      if (net && net.role === "guest") return; // konukta maçı kurucu başlatır
      if (net && state === "over") return; // arkadaş maçında rövanş yeni davetle
      if (state === "pre" || state === "over") {
        if (state === "over") setupMatch(teams[0].info, teams[1].info, { minutes: duration / 60, difficulty: DIFF.indexOf(diff), size: SIZE });
        state = "kickoff";
        stateT = 1.2;
        A.sound("whistle");
      }
    },
    command: function (cmd) {
      if (cmd.type === "insets") {
        padL = clamp(Number(cmd.left) || 0, 0, 80);
        padR = clamp(Number(cmd.right) || 0, 0, 80);
        layoutControls();
        return;
      }
      if (cmd.type === "net") {
        netRecv(cmd.d);
        return;
      }
      if (cmd.type === "match") {
        setupMatch(cmd.home, cmd.away, { minutes: cmd.minutes, difficulty: cmd.difficulty, size: cmd.size, net: cmd.net });
        layerKey = "";
      } else if (cmd.type === "demo") {
        setupMatch(cmd.home || DEFAULT_HOME, cmd.away || DEFAULT_AWAY, { demo: true, size: cmd.size });
        layerKey = "";
      }
    },
  });

  // Kurucu: çalan sesler konuğa da gider (karede, en çok 8).
  var playSound = A.sound;
  A.sound = function (name) {
    playSound(name);
    if (net && net.role === "host" && net.ev.length < 8) net.ev.push(name);
  };

  // Açılışta vitrin maçı (RN takımları gönderince değişir).
  setupMatch(DEFAULT_HOME, DEFAULT_AWAY, { demo: true });

  // Test kancası (Chromium'da otomatik doğrulama için).
  window.__elite = {
    state: function () {
      return { state: state, size: SIZE, formation: [teams[0].formation, teams[1].formation], clock: clock, score: [teams[0].score, teams[1].score], owner: ball.owner ? ball.owner.team.side : -1, ball: { x: ball.x, y: ball.y, z: ball.z } };
    },
    press: function (k, held) {
      actions.push({ type: k, held: held || 0.1 });
    },
    joy: function (dx, dy, mag) {
      joy.dx = dx;
      joy.dy = dy;
      joy.mag = mag;
    },
    net: function (d) {
      netRecv(d);
    },
    pad1: function () {
      var q = pads && pads[1];
      return q ? { ctrl: q.ctrl ? { idx: q.ctrl.idx, x: q.ctrl.x, y: q.ctrl.y, wx: q.ctrl.wx } : null, inp: q.inp, stale: remoteStale() } : null;
    },
    ctrl: function () {
      return ctrl ? { side: ctrl.team.side, idx: ctrl.idx, x: ctrl.x, y: ctrl.y } : null;
    },
    setClock: function (v) {
      clock = v;
    },
    sim: function (sec) {
      for (var i = 0; i < sec * 120; i++) {
        A.time += 1 / 120;
        update(1 / 120);
      }
      return { score: [teams[0].score, teams[1].score], shots: [teams[0].stats.shots, teams[1].stats.shots], on: [teams[0].stats.shotsOn, teams[1].stats.shotsOn], passes: [teams[0].stats.passes, teams[1].stats.passes], tackles: [teams[0].stats.tackles, teams[1].stats.tackles], saves: [teams[0].stats.saves, teams[1].stats.saves], state: state };
    },
  };
})();
