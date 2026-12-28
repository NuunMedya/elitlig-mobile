/*
 * NOT ÇİZİM TUVALİ — tablet kalemiyle çizim (WebView içinde çalışır).
 *
 * NEDEN WEBVIEW: React Native çekirdeği kalemi parmaktan ayırmaz ve basıncı
 * Android'de vermez; bunun için yerel paket (dolayısıyla mağaza sürümü)
 * gerekirdi. WebView ise mağazadaki sürümde zaten var ve Pointer Events ile
 * kalem türünü, basıncı, yan düğmeyi ve ara örnekleri verir.
 *
 * KÖPRÜ
 *   RN → tuval: window.DrawCmd({ type: "load" | "tool" | "bg" | "undo" | "redo" |
 *               "clear" | "fit" | "finger" | "flush" | "export", ... })
 *   Tuval → RN: { type: "ready" | "state" | "pen" | "doc" | "png" }
 *
 * BELGE: { v: 1, w, h, bg, s: [vuruş] }; vuruş { t, c, w, d }.
 *   t: p kalem · m fosforlu · l çizgi · a ok · r dikdörtgen · o daire
 *   d: kalemde [x, y, basınç, dx, dy, dbasınç, …]; ötekilerde [x, y, dx, dy, …].
 *   Koordinatlar onda bir sayfa birimi (tam sayı), basınç 0-100; farkla yazılır.
 */
(function () {
  "use strict";

  var W = 1000;
  var FIRST_H = 1400;
  var MAX_H = 7000;
  var GROW = 700;
  var NEAR_END = 220;
  var HISTORY = 200;
  var PAPER = "#ffffff";
  var LINE = "#d9dcea";

  var base = document.getElementById("base");
  var live = document.getElementById("live");
  var bctx = base.getContext("2d");
  var lctx = live.getContext("2d");

  var strokes = [];
  var pageH = FIRST_H;
  var bg = "plain";
  var undoStack = [];
  var redoStack = [];
  var readOnly = false;
  var fingerDraws = true;
  var tool = { kind: "p", color: "#1b1b2f", width: 4 };
  var view = { s: 1, x: 0, y: 0 };
  var dpr = 1;
  var vw = 0;
  var vh = 0;
  var saveTimer = 0;
  var raf = 0;

  function post(message) {
    var text = JSON.stringify(message);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
    else if (window.onDrawMessage) window.onDrawMessage(message);
  }

  /* ───────────── vuruş biçimi ───────────── */

  function pack(s) {
    var step = s.t === "p" ? 3 : 2;
    var d = [];
    var prev = [0, 0, 0];
    for (var i = 0; i < s.pts.length; i += 1) {
      var p = s.pts[i];
      var q = [Math.round(p.x * 10), Math.round(p.y * 10), Math.round(p.p * 100)];
      for (var k = 0; k < step; k += 1) {
        d.push(q[k] - prev[k]);
        prev[k] = q[k];
      }
    }
    return { t: s.t, c: s.c, w: s.w, d: d };
  }

  function unpack(raw) {
    var type = "pmlaro".indexOf(raw && raw.t) >= 0 && String(raw.t).length === 1 ? raw.t : null;
    if (!type || !Array.isArray(raw.d)) return null;
    var step = type === "p" ? 3 : 2;
    var pts = [];
    var acc = [0, 0, 0];
    for (var i = 0; i + step <= raw.d.length; i += step) {
      for (var k = 0; k < step; k += 1) acc[k] += Number(raw.d[i + k]) || 0;
      pts.push({ x: acc[0] / 10, y: acc[1] / 10, p: step === 3 ? acc[2] / 100 : 0.5 });
    }
    if (!pts.length) return null;
    var color = /^#[0-9a-f]{6}$/i.test(raw.c) ? raw.c : "#1b1b2f";
    return finish({ t: type, c: color, w: Math.min(80, Math.max(0.5, Number(raw.w) || 4)), pts: pts });
  }

  /** Basınca göre yarıçap: hafif dokunuş ince, bastırınca kalın. */
  function radiusOf(s, p) {
    return (s.w * (0.35 + 1.1 * p)) / 2;
  }

  function addSegment(path, s, a, b) {
    var ra = radiusOf(s, a.p);
    var rb = radiusOf(s, b.p);
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len > 0.001) {
      // Dörtgen ile daireler aynı yönde: "nonzero" dolguda delik oluşmaz.
      var nx = dy / len;
      var ny = -dx / len;
      path.moveTo(a.x + nx * ra, a.y + ny * ra);
      path.lineTo(b.x + nx * rb, b.y + ny * rb);
      path.lineTo(b.x - nx * rb, b.y - ny * rb);
      path.lineTo(a.x - nx * ra, a.y - ny * ra);
      path.closePath();
    }
    path.moveTo(b.x + rb, b.y);
    path.arc(b.x, b.y, rb, 0, Math.PI * 2);
  }

  function buildPath(s) {
    var path = new Path2D();
    var pts = s.pts;
    var a = pts[0];
    var b = pts[pts.length - 1];
    if (s.t === "p") {
      var r = radiusOf(s, a.p);
      path.moveTo(a.x + r, a.y);
      path.arc(a.x, a.y, r, 0, Math.PI * 2);
      for (var i = 1; i < pts.length; i += 1) addSegment(path, s, pts[i - 1], pts[i]);
    } else if (s.t === "m") {
      path.moveTo(a.x, a.y);
      if (pts.length === 1) path.lineTo(a.x + 0.1, a.y);
      for (var j = 1; j < pts.length; j += 1) {
        var m = { x: (pts[j - 1].x + pts[j].x) / 2, y: (pts[j - 1].y + pts[j].y) / 2 };
        path.quadraticCurveTo(pts[j - 1].x, pts[j - 1].y, m.x, m.y);
      }
      path.lineTo(b.x, b.y);
    } else if (s.t === "l" || s.t === "a") {
      path.moveTo(a.x, a.y);
      path.lineTo(b.x, b.y);
      if (s.t === "a") {
        var ang = Math.atan2(b.y - a.y, b.x - a.x);
        var head = Math.max(16, s.w * 4);
        path.moveTo(b.x - head * Math.cos(ang - 0.5), b.y - head * Math.sin(ang - 0.5));
        path.lineTo(b.x, b.y);
        path.lineTo(b.x - head * Math.cos(ang + 0.5), b.y - head * Math.sin(ang + 0.5));
      }
    } else if (s.t === "r") {
      path.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    } else {
      path.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
    }
    return path;
  }

  function finish(s) {
    var x0 = Infinity;
    var y0 = Infinity;
    var x1 = -Infinity;
    var y1 = -Infinity;
    for (var i = 0; i < s.pts.length; i += 1) {
      x0 = Math.min(x0, s.pts[i].x);
      y0 = Math.min(y0, s.pts[i].y);
      x1 = Math.max(x1, s.pts[i].x);
      y1 = Math.max(y1, s.pts[i].y);
    }
    var pad = s.w + (s.t === "a" ? Math.max(16, s.w * 4) : 0);
    s.box = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
    s.path = buildPath(s);
    return s;
  }

  function paintStroke(ctx, s) {
    if (s.t === "p") {
      ctx.fillStyle = s.c;
      ctx.fill(s.path);
      return;
    }
    ctx.strokeStyle = s.c;
    ctx.lineWidth = s.w;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = s.t === "m" ? 0.35 : 1;
    ctx.stroke(s.path);
    ctx.globalAlpha = 1;
  }

  /* ───────────── kâğıt ───────────── */

  function paintPitch(ctx, h) {
    var m = 40;
    var top = m;
    var ph = Math.min(h, FIRST_H) - m * 2;
    var pw = W - m * 2;
    var mid = top + ph / 2;
    ctx.fillStyle = "#e9f6ec";
    ctx.fillRect(0, 0, W, Math.min(h, FIRST_H));
    ctx.strokeStyle = "#7dbb8d";
    ctx.lineWidth = 4;
    ctx.strokeRect(m, top, pw, ph);
    ctx.beginPath();
    ctx.moveTo(m, mid);
    ctx.lineTo(m + pw, mid);
    ctx.moveTo(W / 2 + 110, mid);
    ctx.arc(W / 2, mid, 110, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(W / 2 - 230, top, 460, 190);
    ctx.strokeRect(W / 2 - 230, top + ph - 190, 460, 190);
    ctx.strokeRect(W / 2 - 90, top - 22, 180, 22);
    ctx.strokeRect(W / 2 - 90, top + ph, 180, 22);
    ctx.fillStyle = "#7dbb8d";
    [mid, top + 140, top + ph - 140].forEach(function (y) {
      ctx.beginPath();
      ctx.arc(W / 2, y, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function paintPaper(ctx, h, y0, y1) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, W, h);
    if (bg === "pitch") paintPitch(ctx, h);
    var step = bg === "lines" ? 48 : 40;
    var from = Math.max(step, Math.floor(y0 / step) * step);
    var to = Math.min(h - 1, y1);
    ctx.strokeStyle = LINE;
    ctx.fillStyle = "#c3c8dd";
    ctx.lineWidth = 1.2;
    if (bg === "lines" || bg === "grid") {
      ctx.beginPath();
      for (var y = from; y <= to; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      if (bg === "grid") {
        for (var x = step; x < W; x += step) {
          ctx.moveTo(x, Math.max(0, y0));
          ctx.lineTo(x, Math.min(h, y1));
        }
      }
      ctx.stroke();
    } else if (bg === "dots") {
      for (var dy = from; dy <= to; dy += step) for (var dx = step; dx < W; dx += step) ctx.fillRect(dx - 1.5, dy - 1.5, 3, 3);
    }
  }

  function setView(ctx) {
    ctx.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * view.x, dpr * view.y);
  }

  function paint() {
    raf = 0;
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.clearRect(0, 0, base.width, base.height);
    setView(bctx);
    var x0 = -view.x / view.s;
    var y0 = -view.y / view.s;
    var x1 = x0 + vw / view.s;
    var y1 = y0 + vh / view.s;
    bctx.save();
    bctx.beginPath();
    bctx.rect(0, 0, W, pageH);
    bctx.clip();
    paintPaper(bctx, pageH, y0, y1);
    for (var i = 0; i < strokes.length; i += 1) {
      var b = strokes[i].box;
      if (b[2] < x0 || b[0] > x1 || b[3] < y0 || b[1] > y1) continue;
      paintStroke(bctx, strokes[i]);
    }
    bctx.restore();
  }

  function repaint() {
    if (!raf) raf = requestAnimationFrame(paint);
  }

  /* ───────────── görünüm ───────────── */

  function minScale() {
    return Math.min(vw / W, vh / pageH) * 0.9;
  }

  function clampView() {
    view.s = Math.min(6, Math.max(Math.min(minScale(), vw / W), view.s));
    var pw = W * view.s;
    var ph = pageH * view.s;
    view.x = pw <= vw ? (vw - pw) / 2 : Math.min(0, Math.max(vw - pw, view.x));
    view.y = ph <= vh ? 0 : Math.min(0, Math.max(vh - ph, view.y));
  }

  function fit() {
    view.s = vw / W;
    view.x = 0;
    view.y = 0;
    clampView();
    repaint();
  }

  var fitted = false;
  function resize() {
    var nw = window.innerWidth;
    var nh = window.innerHeight;
    if (!nw || !nh) return;
    var ratio = vw ? nw / vw : 1;
    vw = nw;
    vh = nh;
    dpr = Math.min(3, window.devicePixelRatio || 1);
    [base, live].forEach(function (c) {
      c.width = Math.round(vw * dpr);
      c.height = Math.round(vh * dpr);
    });
    if (!fitted) {
      fitted = true;
      fit();
      return;
    }
    // Tablet döndürülünce aynı yer ekranda kalır.
    view.s *= ratio;
    view.x *= ratio;
    view.y *= ratio;
    clampView();
    repaint();
  }

  /* ───────────── geçmiş ve kayıt ───────────── */

  function sendState() {
    post({ type: "state", canUndo: undoStack.length > 0, canRedo: redoStack.length > 0, empty: strokes.length === 0 });
  }

  /** Değişiklik: { add: [vuruş], del: [[sıra, vuruş]] } */
  function commit(change) {
    undoStack.push(change);
    if (undoStack.length > HISTORY) undoStack.shift();
    redoStack = [];
    changed();
  }

  function changed() {
    sendState();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { sendDoc(false); }, 900);
  }

  function apply(change, back) {
    if (back) {
      strokes = strokes.filter(function (s) { return change.add.indexOf(s) < 0; });
      change.del.forEach(function (pair) { strokes.splice(pair[0], 0, pair[1]); });
    } else {
      change.del.forEach(function (pair) {
        var at = strokes.indexOf(pair[1]);
        if (at >= 0) strokes.splice(at, 1);
      });
      strokes = strokes.concat(change.add);
    }
  }

  function step(from, to, back) {
    var change = from.pop();
    if (!change) return;
    apply(change, back);
    to.push(change);
    changed();
    repaint();
  }

  function render(width, maxH, type, quality) {
    var h = Math.min(pageH, maxH);
    var c = document.createElement("canvas");
    var k = width / W;
    c.width = width;
    c.height = Math.round(h * k);
    var ctx = c.getContext("2d");
    ctx.scale(k, k);
    paintPaper(ctx, pageH, 0, h);
    strokes.forEach(function (s) { if (s.box[1] < h) paintStroke(ctx, s); });
    return c.toDataURL(type, quality);
  }

  function sendDoc(flush) {
    clearTimeout(saveTimer);
    saveTimer = 0;
    var doc = JSON.stringify({ v: 1, w: W, h: pageH, bg: bg, s: strokes.map(pack) });
    post({ type: "doc", doc: doc, preview: render(360, 480, "image/jpeg", 0.72), empty: strokes.length === 0, flush: flush });
  }

  /* ───────────── çizim ───────────── */

  var current = null; // çizilen vuruş
  var erased = null; // bu silme hareketinde silinenler
  var drawId = null;
  var touches = {};
  var gesture = null;

  function toPage(e) {
    return { x: (e.clientX - view.x) / view.s, y: (e.clientY - view.y) / view.s };
  }

  function pressureOf(e) {
    // Parmak ve fare gerçek basınç vermez: orta kalınlık.
    if (e.pointerType !== "pen") return 0.5;
    return e.pressure > 0 ? Math.min(1, e.pressure) : 0.5;
  }

  function clearLive() {
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, live.width, live.height);
  }

  function clip(ctx) {
    setView(ctx);
    ctx.beginPath();
    ctx.rect(0, 0, W, pageH);
    ctx.clip();
  }

  function begin(e, kind) {
    drawId = e.pointerId;
    var p = toPage(e);
    if (kind === "e") {
      erased = [];
      eraseAt(p);
      return;
    }
    current = { t: kind, c: tool.color, w: tool.width, pts: [{ x: p.x, y: p.y, p: pressureOf(e) }] };
    drawLive(0);
  }

  function extend(e) {
    var p = toPage(e);
    if (erased) {
      eraseAt(p);
      return false;
    }
    var pts = current.pts;
    var last = pts[pts.length - 1];
    if (current.t !== "p" && current.t !== "m") {
      pts[1] = { x: p.x, y: p.y, p: 0.5 };
      return true;
    }
    var dx = p.x - last.x;
    var dy = p.y - last.y;
    var min = 0.8 / view.s;
    if (dx * dx + dy * dy < min * min) return false;
    // Hafif yumuşatma: el titremesi ve basınç sıçraması kırılır.
    pts.push({ x: last.x + dx * 0.72, y: last.y + dy * 0.72, p: last.p + (pressureOf(e) - last.p) * 0.4 });
    return true;
  }

  /** Kalemde yalnız yeni parçalar eklenir; diğer araçlarda vuruş baştan çizilir. */
  function drawLive(from) {
    lctx.save();
    if (current.t === "p") {
      clip(lctx);
      lctx.fillStyle = current.c;
      var path = new Path2D();
      var pts = current.pts;
      if (from === 0) {
        var r = radiusOf(current, pts[0].p);
        path.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
      }
      for (var i = Math.max(1, from); i < pts.length; i += 1) addSegment(path, current, pts[i - 1], pts[i]);
      lctx.fill(path);
    } else {
      clearLive();
      clip(lctx);
      current.path = buildPath(current);
      paintStroke(lctx, current);
    }
    lctx.restore();
  }

  function eraseAt(p) {
    var r = Math.max(8, 12 / view.s);
    for (var i = strokes.length - 1; i >= 0; i -= 1) {
      if (hits(strokes[i], p, r)) {
        erased.push([i, strokes[i]]);
        strokes.splice(i, 1);
        repaint();
      }
    }
  }

  function hits(s, p, r) {
    var b = s.box;
    if (p.x < b[0] - r || p.x > b[2] + r || p.y < b[1] - r || p.y > b[3] + r) return false;
    if (s.t === "p" || s.t === "m") {
      for (var i = 0; i < s.pts.length; i += 1) {
        if (segDistance(p, s.pts[Math.max(0, i - 1)], s.pts[i]) <= r + s.w / 2) return true;
      }
      return false;
    }
    bctx.save();
    bctx.setTransform(1, 0, 0, 1, 0, 0);
    bctx.lineWidth = s.w + r * 2;
    var on = bctx.isPointInStroke(s.path, p.x, p.y);
    bctx.restore();
    return on;
  }

  function segDistance(p, a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var l2 = dx * dx + dy * dy;
    var t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    var ex = p.x - a.x - t * dx;
    var ey = p.y - a.y - t * dy;
    return Math.sqrt(ex * ex + ey * ey);
  }

  function end(cancelled) {
    drawId = null;
    if (erased) {
      var gone = erased;
      erased = null;
      // Geri almada her vuruş eski sırasına döner: silinişin tersiyle eklenir.
      if (gone.length) commit({ add: [], del: gone.reverse() });
      return;
    }
    if (!current) return;
    var s = current;
    current = null;
    clearLive();
    var shape = s.t !== "p" && s.t !== "m";
    if (cancelled || (shape && (s.pts.length < 2 || Math.abs(s.pts[1].x - s.pts[0].x) + Math.abs(s.pts[1].y - s.pts[0].y) < 4))) return;
    if (!shape && s.box === undefined && s.pts[0].y > pageH) return;
    finish(s);
    // Yuvarlanmış biçim saklanır: ekrandaki ile yeniden açılınca görünen aynıdır.
    strokes.push(s);
    if (s.box[3] > pageH - NEAR_END && pageH < MAX_H) pageH = Math.min(MAX_H, pageH + GROW);
    commit({ add: [s], del: [] });
    if (raf) cancelAnimationFrame(raf);
    paint();
  }

  /* ───────────── dokunma: kaydırma ve yakınlaştırma ───────────── */

  function startGesture() {
    var ids = Object.keys(touches);
    if (!ids.length) {
      gesture = null;
      return;
    }
    var a = touches[ids[0]];
    var b = touches[ids[1]] || a;
    gesture = { ids: ids.slice(0, 2), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s, x: view.x, y: view.y };
  }

  function moveGesture() {
    var a = touches[gesture.ids[0]];
    var b = touches[gesture.ids[1]] || a;
    if (!a) return;
    var cx = (a.x + b.x) / 2;
    var cy = (a.y + b.y) / 2;
    var d = Math.hypot(a.x - b.x, a.y - b.y);
    var s = gesture.d > 10 ? Math.min(6, Math.max(minScale(), (gesture.s * d) / gesture.d)) : gesture.s;
    view.s = s;
    view.x = cx - ((gesture.cx - gesture.x) * s) / gesture.s;
    view.y = cy - ((gesture.cy - gesture.y) * s) / gesture.s;
    clampView();
    repaint();
  }

  live.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    try { live.setPointerCapture(e.pointerId); } catch (_) { /* bazı WebView'ler yakalamayı desteklemez */ }
    var pen = e.pointerType === "pen";
    if (pen) {
      // AVUÇ KORUMASI: kalem görüldüğü an parmak yalnız kaydırır; önce değen avcun çizgisi silinir.
      if (drawId != null) end(true);
      touches = {};
      gesture = null;
      if (fingerDraws) {
        fingerDraws = false;
        post({ type: "pen" });
      }
    }
    var draws = !readOnly && tool.kind !== "h" && (e.pointerType !== "touch" || fingerDraws);
    if (e.pointerType === "touch") {
      // Kalem sayfadayken gelen avuç dokunuşu yok sayılır.
      if (drawId != null && !fingerDraws) return;
      touches[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (Object.keys(touches).length > 1 || !draws) {
        if (drawId != null) end(true);
        startGesture();
        return;
      }
    } else if (!draws) {
      touches[e.pointerId] = { x: e.clientX, y: e.clientY };
      startGesture();
      return;
    }
    if (drawId != null) return;
    // Kalemin silgi ucu (32) ya da yan düğmesi (2) basılıyken siler.
    var eraser = tool.kind === "e" || (pen && (e.buttons & 34) !== 0);
    begin(e, eraser ? "e" : tool.kind);
  });

  live.addEventListener("pointermove", function (e) {
    if (e.pointerId === drawId) {
      e.preventDefault();
      var list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      if (!list.length) list = [e];
      var from = current ? current.pts.length : 0;
      var dirty = false;
      for (var i = 0; i < list.length; i += 1) dirty = extend(list[i]) || dirty;
      if (dirty && current) drawLive(from);
      return;
    }
    if (touches[e.pointerId]) {
      touches[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (gesture) moveGesture();
    }
  });

  function up(e, cancelled) {
    if (e.pointerId === drawId) {
      if (!cancelled && current && (current.t === "p" || current.t === "m")) {
        // Yumuşatma geride bıraktıysa çizgi kalemin kalktığı yere uzar.
        var p = toPage(e);
        var last = current.pts[current.pts.length - 1];
        if (current.pts.length > 1 && Math.hypot(p.x - last.x, p.y - last.y) < 60) current.pts.push({ x: p.x, y: p.y, p: last.p * 0.8 });
      }
      end(cancelled);
    }
    if (touches[e.pointerId]) {
      delete touches[e.pointerId];
      if (gesture) startGesture();
    }
  }
  live.addEventListener("pointerup", function (e) { up(e, false); });
  live.addEventListener("pointercancel", function (e) { up(e, true); });
  live.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  // iOS WebKit: kaydırma / büyüteç hareketi kalem olayını kesmesin.
  document.addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener("touchstart", function (e) { e.preventDefault(); }, { passive: false });
  live.addEventListener("wheel", function (e) {
    e.preventDefault();
    view.x -= e.deltaX;
    view.y -= e.deltaY;
    clampView();
    repaint();
  }, { passive: false });

  /* ───────────── komutlar ───────────── */

  window.DrawCmd = function (cmd) {
    switch (cmd.type) {
      case "load": {
        var doc = null;
        try { doc = cmd.doc ? JSON.parse(cmd.doc) : null; } catch (_) { doc = null; }
        strokes = ((doc && doc.s) || []).map(unpack).filter(Boolean);
        pageH = Math.min(MAX_H, Math.max(FIRST_H, Number(doc && doc.h) || FIRST_H));
        bg = (doc && doc.bg) || cmd.bg || "plain";
        readOnly = Boolean(cmd.readOnly);
        undoStack = [];
        redoStack = [];
        fit();
        sendState();
        break;
      }
      case "tool":
        tool = { kind: cmd.kind, color: cmd.color, width: cmd.width };
        break;
      case "finger":
        fingerDraws = Boolean(cmd.on);
        break;
      case "bg":
        bg = cmd.bg;
        changed();
        repaint();
        break;
      case "undo":
        step(undoStack, redoStack, true);
        break;
      case "redo":
        step(redoStack, undoStack, false);
        break;
      case "clear":
        if (strokes.length) {
          var all = strokes.map(function (s, i) { return [i, s]; });
          strokes = [];
          commit({ add: [], del: all });
          repaint();
        }
        break;
      case "fit":
        fit();
        break;
      case "flush":
        if (drawId != null) end(false);
        sendDoc(true);
        break;
      case "export":
        post({ type: "png", data: render(1600, MAX_H, "image/png"), ratio: W / pageH });
        break;
      default:
    }
  };

  window.addEventListener("resize", resize);
  resize();
  post({ type: "ready" });
})();
