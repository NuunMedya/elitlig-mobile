/**
 * İÇERİK HAVUZU DENETİMİ — gönderi metinleri, "Bugün paylaş" önerileri, stüdyo
 * köprüsü ve cihaz hafızasının saf kuralları.
 * Çalıştırma: npm run check:pool
 */
import assert from "node:assert/strict";
import * as posts from "../lib/admin/contentPool/posts.ts";
import * as sug from "../lib/admin/contentPool/suggestions.ts";
import * as bridge from "../lib/admin/contentPool/studioBridge.ts";
import * as mem from "../lib/admin/contentPool/poolMemory.ts";
import * as codes from "../lib/matchEventCodes.ts";
import { createStudioSession } from "../lib/admin/contentPool/studioSession.ts";
import { nextTurn, shareQueue } from "../lib/admin/contentPool/turns.ts";
import { pageCount, pageOf } from "../lib/share/paging.ts";

let passed = 0;
const test = (name, fn) => {
  const result = fn();
  if (result?.then) return result.then(() => void (passed += 1));
  passed += 1;
  return undefined;
};

/* metinler */
const M = { home: "Kurtuluş SK", away: "Batıkent FK", homeScore: 4, awayScore: 3, date: "2026-12-30T00:00:00.000Z", time: "19:00:00", venue: "Elit Arena" };
const META = { league: "Elitlig", season: "2026 Kış", city: "Ankara" };
test("oynanmamış maç metninde skor yazmaz", () => {
  const t = posts.matchPost({ ...M, homeScore: 0, awayScore: 0, finished: false }, META);
  assert.match(t, /^Maç günü\nKurtuluş SK – Batıkent FK/);
  assert.match(t, /30 Aralık Çarşamba, 19:00 · Elit Arena/);
  assert.doesNotMatch(t, /0 – 0/);
});
test("biten maç: skor, golcüler gruplu, etiketler tekrarsız", () => {
  const t = posts.matchPost({ ...M, finished: true }, META, { home: [{ name: "Ali Kaya", minute: 5 }, { name: "Ali Kaya", minute: 25 }], away: [{ name: "Can Er", minute: null, ownGoal: true }] });
  assert.match(t, /Kurtuluş SK 4 – 3 Batıkent FK/);
  assert.match(t, /Kurtuluş SK: Ali Kaya 5', 25'/);
  assert.match(t, /Batıkent FK: Can Er \(kk\)/);
  assert.equal(t.split("\n").pop(), "#Elitlig #Ankara #KurtuluşSK #BatıkentFK");
});
test("bilinmeyen alan satır bırakmaz", () => {
  const t = posts.matchPost({ home: "A", away: "B", finished: true, homeScore: null, awayScore: null });
  assert.doesNotMatch(t, /null|undefined|\n\n\n/);
  assert.doesNotMatch(t, /Goller/);
  assert.equal(posts.fixturesPost("x", []), "");
  assert.equal(posts.standingsPost([]), "");
  assert.equal(posts.weeklyPost("52", [{ label: "Haftanın Oyuncusu", name: "" }]), "");
});
test("stüdyo metni yalnız gelen alanlardan", () => {
  const t = posts.studioPost("Derbi", { "match.home.name": "A Spor", "match.away.name": "B Spor", "match.date": "30 Aralık" });
  assert.match(t, /^Derbi\nA Spor – B Spor/);
  assert.equal(posts.studioPost("Sponsor", {}), "Sponsor\n\n#Elitlig");
});

/* öneriler */
const m = (id, day, state, extra = {}) => ({ id, day, time: "20:00", leagueId: 1, leagueName: "Elitlig", home: `E${id}`, away: `D${id}`, homeScore: state === "finished" ? 2 : null, awayScore: state === "finished" ? 1 : null, state, ...extra });
test("öneriler: sonuç, bugün, yarın, tablo", () => {
  const list = sug.buildSuggestions({ today: "2026-12-31", leagueId: 1, leagueName: "Elitlig", weekly: { id: 9, label: "52. Hafta", publishedDay: "2026-12-29" }, matches: [m(1, "2026-12-30", "finished"), m(2, "2026-12-30", "finished"), m(3, "2026-12-31", "upcoming"), m(4, "2027-01-01", "upcoming", { leagueId: 2 }), m(5, "2026-12-20", "finished")] });
  assert.deepEqual(list.map((s) => s.key), ["result:1", "result:2", "day-results:1:2026-12-30", "match-day:3", "match-day:4", "weekly:9", "standings:1:2026-12-30", "players:1:2026-12-30"]);
});
test("skoru girilmemiş maç sonuç olarak önerilmez; boş veride öneri yok", () => {
  assert.equal(sug.buildSuggestions({ today: "2026-12-31", leagueId: null, matches: [m(1, "2026-12-31", "finished", { homeScore: null })] }).length, 0);
});
test("hafta başı pazartesi, yıl dönümü doğru", () => {
  assert.equal(sug.weekStart("2027-01-03"), "2026-12-28");
  assert.equal(sug.weekStart("2026-12-28"), "2026-12-28");
  assert.equal(sug.addDays("2026-12-31", 1), "2027-01-01");
});

/* köprü */
const BASE = "https://elitlig.com";
test("yalnız site kökeni ve stüdyo yolu", () => {
  for (const good of ["https://elitlig.com/icerik-havuzu/studyo/tasarim?app=1", "https://ELITLIG.com/icerik-havuzu/studyo"]) assert.equal(bridge.isStudioUrl(good, BASE), true, good);
  for (const bad of ["https://elitlig.com/yonetim", "https://elitlig.com.kotu.net/icerik-havuzu/studyo", "https://elitlig.com@kotu.net/icerik-havuzu/studyo", "http://elitlig.com/icerik-havuzu/studyo", "https://elitlig.com/icerik-havuzu/studyo/../../yonetim", "https://elitlig.com/icerik-havuzu/studyokotu", "javascript:alert(1)", "https://elitlig.com\\@kotu.net/icerik-havuzu/studyo", ""]) assert.equal(bridge.isStudioUrl(bad, BASE), false, bad);
});
test("komut kökeni denetler ve betiği bölemez", () => {
  const js = bridge.studioCommand({ type: "session", token: "a</script>\u2028" }, BASE);
  assert.match(js, /location\.origin!=="https:\/\/elitlig\.com"/);
  assert.doesNotMatch(js, /<|\u2028/);
  let got = null;
  const run = (origin) => new Function("window", "location", js.replace(/true;$/, ""))({ top: null, ElitligAppCmd: (c) => { got = c; } }, { origin });
  const w = { ElitligAppCmd: (c) => { got = c; } };
  w.top = w;
  new Function("window", "location", js)(w, { origin: "https://kotu.net" });
  run(BASE);
  assert.equal(got, null);
  new Function("window", "location", js)(w, { origin: BASE });
  assert.equal(got.token, "a</script>\u2028");
});
const png = new Uint8Array(1000).map((_, i) => ([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10][i] ?? (i * 7) % 256));
const send = (bytes, { chunk = 300, mime = "image/png", size = bytes.length, order = null, name = "Maç/../x.png" } = {}) => {
  const receive = bridge.createReceiver();
  const parts = [];
  for (let i = 0; i < bytes.length; i += chunk) parts.push(Buffer.from(bytes.slice(i, i + chunk)).toString("base64"));
  const step = (msg) => receive(bridge.parseStudioMessage(JSON.stringify({ id: "f", ...msg })));
  let last = step({ type: "file:begin", name, mime, size, chunks: parts.length, index: 0, count: 1, meta: null });
  for (const i of order ?? parts.keys()) if (last.reply.type !== "file:error") last = step({ type: "file:chunk", i, data: parts[i] });
  return last.reply.type === "file:error" ? last : step({ type: "file:end" });
};
test("parçalar bayt bayt birleşir, dosya adı temizlenir", () => {
  const r = send(png);
  assert.equal(r.reply.type, "file:done");
  assert.deepEqual(r.file.bytes, png);
  assert.match(r.file.name, /^[a-z0-9-]+$/i);
  for (const n of [1, 2, 3, 4, 5]) assert.deepEqual(Buffer.from(bridge.base64ToBytes(Buffer.from(png.slice(0, n)).toString("base64"))), Buffer.from(png.slice(0, n)));
});
test("sıra dışı, eksik, büyük ya da görsel olmayan dosya reddedilir", () => {
  for (const bad of [send(png, { order: [1, 0, 2, 3] }), send(png, { order: [0, 1] }), send(png, { size: 999 }), send(png, { size: 2000 }), send(png, { mime: "text/html" }), send(png, { size: bridge.MAX_FILE_BYTES + 1 }), send(new Uint8Array(900))]) {
    assert.equal(bad.reply.type, "file:error");
    assert.equal(bad.file, undefined);
  }
});
test("bozuk mesaj yok sayılır", () => {
  for (const raw of ["", "null", "{}", "[1]", '{"type":"file:begin","id":1}', '{"type":"baska"}']) assert.equal(bridge.parseStudioMessage(raw), null);
});

/* hafıza */
test("hafıza: bozuk veri varsayılan, eski işaret düşer, sık kullanılan sırası", () => {
  assert.deepEqual(mem.cleanMemory("x"), mem.EMPTY_MEMORY);
  const now = 1e12;
  assert.deepEqual(Object.keys(mem.cleanMemory({ shared: { a: now - 1000, b: now - 90 * 86400000, c: "x" } }, now).shared), ["a"]);
  let s = mem.EMPTY_MEMORY;
  for (const [id, at] of [["a", 1], ["a", 2], ["a", 3], ["b", 4], ["c", 5]]) s = mem.markUsed(s, id, at);
  assert.deepEqual(mem.frequentIds(s, 3), ["c", "b", "a"]);
  assert.equal(mem.markShared(mem.markShared(s, "k"), "k", false).shared.k, undefined);
});

test("geçmiş sezon seçiliyken bu haftanın gün ve tablo önerileri çıkmaz", () => {
  const input = { today: "2026-12-31", leagueId: 1, matches: [m(1, "2026-12-30", "finished", { seasonId: 7 }), m(2, "2026-12-30", "finished", { seasonId: 7 })] };
  const kinds = (seasonId) => sug.buildSuggestions({ ...input, seasonId }).map((s) => s.kind);
  assert.deepEqual(kinds(7), ["result", "result", "day-results", "standings", "players"]);
  assert.deepEqual(kinds(5), ["result", "result"]);
});

/* gol kodları ve gün görselleri */
test("eski ve yeni gol kodları tanınır, kendi kalesine gol rakibe yazılır", () => {
  for (const c of ["GOAL_RIGHT_FOOT", "goal", "gol", "penalti_gol", "kafa_gol"]) assert.equal(codes.creditedSide({ olay_kodu: c, takim_id: 13 }, 13, 14), "home", c);
  for (const c of ["OG", "GOAL_OWN", "own_goal", "kendi_kalesine"]) {
    assert.equal(codes.creditedSide({ olay_kodu: c, takim_id: 13 }, 13, 14), "away", c);
    assert.equal(codes.creditedSide({ olay_kodu: c, takim_id: "14" }, 13, 14), "home", c);
  }
  for (const e of [{ olay_kodu: "asist", takim_id: 13 }, { olay_kodu: "kendi_kalesine", takim_id: null }, { olay_kodu: "gol", takim_id: 99 }]) assert.equal(codes.creditedSide(e, 13, 14), null);
});
test("günün maçları görsellere bölünür, hiçbiri kaybolmaz", () => {
  for (const total of [1, 5, 6, 7, 8, 9, 13, 17, 25]) for (const fit of [6, 8]) {
    const all = Array.from({ length: total }, (_, i) => i);
    const pages = Array.from({ length: pageCount(total, fit) }, (_, p) => pageOf(all, fit, p));
    assert.deepEqual(pages.flat(), all);
    assert.ok(pages.every((p) => p.length <= fit && p.length >= 1));
  }
});

await test("stüdyo tek web oturumu açar, yenilenen ve kapanan sunucuda sonlanır", async () => {
  let n = 0;
  const closed = [];
  const s = createStudioSession(async () => `t${(n += 1)}`, async (t) => void closed.push(t));
  assert.equal(await s.token(), "t1");
  assert.equal(await s.token(), "t1");
  s.renew();
  assert.equal(await s.token(), "t2");
  const late = s.token();
  s.end();
  s.end();
  await late;
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(closed, ["t1", "t2"]);
});
test("sıralı paylaşım: işaretlenmeyen kuyrukta kalır, sonuncudan sonra biter", () => {
  const items = [{ key: "a" }, { key: "b" }, { key: "c" }];
  assert.deepEqual(shareQueue(items, new Set(["a"])).map((x) => x.key), ["b", "c"]);
  assert.equal(shareQueue(items, new Set(["a", "b", "c"])).length, 3);
  assert.deepEqual(nextTurn({ index: 0, total: 2 }), { index: 1, total: 2 });
  assert.equal(nextTurn({ index: 1, total: 2 }), null);
});

console.log(`İçerik havuzu denetimi: ${passed} kural geçti.`);
