/**
 * ÇAĞRI MERKEZİ DENETİMİ — arama masasının saf mantığı ve giden kutusu.
 *
 *   1. Sıra: iki sunucu biçimi tek satıra iner; bekleyen kayıt sırada
 *      görünmez, sonraya bırakılan sona gider.
 *   2. Süre tahmini, sonraki arama zamanları, metin yer tutucuları.
 *   3. Vitrin: rakip bekleyen önce; başkasının tuttuğu saat paylaşılmaz.
 *   4. Numara biçimi; sonucu bekleyen aramalar (sayfa bir kez açılır, yeni
 *      arama eskisini silmez); aday sonucu takım ucuna yazılamaz.
 *   5. Giden kutusu: bağlantı yokken sonuç kaybolmaz, bağlantı gelince BİR
 *      kez gider; yanıtı kaybolan istek ikinci kayıt açmaz.
 *
 * Çalıştırma: npm run check:calldesk
 */

import assert from "node:assert/strict";

import * as A from "../lib/admin/activeCalls.ts";
import * as D from "../lib/admin/callDesk.ts";
import { dialNumber } from "../lib/admin/dial.ts";
import { createOutbox, freshBody, parseEntries, readStatus } from "../lib/admin/outboxCore.ts";

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

/* ── sıra ── */

test("satış sırası ve eski sıra aynı biçime iner", () => {
  const [a] = D.fromSalesQueue([{ kind: "prospect", id: 4, name: "Yeni Takım", phone: "0532", group: "hot", reason: "Bugün" }]);
  assert.equal(a.key, "prospect:4");
  assert.equal(a.whatsapp, "0532");
  const [b] = D.fromDeskQueue({
    items: [{ team_id: 7, team_name: "Ostim", group: "list", at: null, reasons: [{ type: "list", list_id: "L1", list_name: "Kış", attempts: 2 }], slots: [], note: "", last_call: null }],
    teams: { 7: { team_id: 7, team_name: "Ostim", manager: { name: "Ali Kaya", phone: "0555" } } },
  });
  assert.deepEqual([b.key, b.phone, b.listId, b.attempts, b.reason], ["team:7", "0555", "L1", 2, "Kış"]);
  assert.equal(D.fromDeskQueue(undefined).length, 0);
});

test("görünen sıra: gizli düşer, atlanan sona, seçilen başa", () => {
  const items = [1, 2, 3].map((id) => ({ key: `team:${id}` }));
  assert.deepEqual(D.visibleQueue(items, { hidden: new Set(["team:2"]), skipped: ["team:1"] }).map((i) => i.key), ["team:3", "team:1"]);
  assert.deepEqual(D.visibleQueue(items, { pinned: { key: "team:3" } }).map((i) => i.key), ["team:3", "team:1", "team:2"]);
});

/* ── süre ve zaman ── */

test("süre tahmini", () => {
  assert.equal(A.guessDuration(0, 47_000), 45);
  assert.equal(A.guessDuration(0, 130_000), 120);
  assert.equal(A.guessDuration(0, 31 * 60_000), 0);
  assert.equal(A.guessDuration(10, 5), 0);
  assert.equal(D.stepDuration(60, -1), 45);
  assert.equal(D.stepDuration(60, 1), 120);
  assert.equal(D.stepDuration(0, -1), 0);
});

test("sonraki arama önerileri geçmişte kalmaz", () => {
  const late = new Date(2027, 0, 4, 18, 50);
  const keys = D.nextCallPresets(late).map((p) => p.key);
  assert.ok(!keys.includes("evening"));
  assert.ok(D.nextCallPresets(late).every((p) => p.at > late));
});

test("geçmiş görüşme zamanı takvim gününe göre", () => {
  const now = new Date(2027, 0, 4, 9, 0);
  assert.equal(D.agoText(new Date(2027, 0, 3, 22, 0).toISOString(), now), "dün");
  assert.equal(D.agoText(new Date(2027, 0, 4, 8, 5).toISOString(), now), "bugün 08:05");
});

test("metin yer tutucuları", () => {
  const slot = { date: "2027-01-04", hour: 21, minute: 0, venue_name: "Elit Arena" };
  assert.equal(D.fillTalk("Merhaba {yetkili}, {saat} için {saha}. {takim}?", { team: "Ostim", contact: "Ali Kaya", slot }), "Merhaba Ali, 4 Ocak Pazartesi 21:00 için Elit Arena. Ostim?");
  assert.equal(D.fillTalk("Merhaba {yetkili}, ben {temsilci}. Ücret {ucret}.", { agent: "Selin Ak" }), "Merhaba, ben Selin. Ücret [ücret].");
  assert.equal(D.fillTalk("{tarih} saat {saat}, {takım}", { team: "A", slot }), "4 Ocak Pazartesi saat 21:00, A");
});

/* ── vitrin ── */

const show = (over) => ({ key: Math.random().toString(), venueId: 1, venuePublicId: "", venueName: "Elit Arena", district: "Çankaya", date: "2027-01-04", hour: 20, minute: 0, night: undefined, half: false, opponent: null, fee: null, suitable: null, hold: null, ...over });

test("vitrin gün gün; rakip bekleyen ayrı; gece saati sona", () => {
  const days = D.groupShow([show({ hour: 0 }), show({ hour: 21 }), show({ half: true, opponent: { team_id: 1, team_name: "Ostim" } }), show({ date: "2027-01-03" })]);
  assert.deepEqual(days.map((d) => d.date), ["2027-01-03", "2027-01-04"]);
  assert.equal(days[1].half.length, 1);
  assert.deepEqual(days[1].venues[0].slots.map((s) => s.hour), [21, 0]);
});

test("başkasının tuttuğu saat paylaşılmaz", () => {
  const [day] = D.groupShow([show({ hour: 20 }), show({ hour: 22, hold: { id: 1, by: "Selin", mine: false, expires_at: "" } })]);
  const text = D.shareDayText(day);
  assert.ok(text.includes("20:00") && !text.includes("22:00"));
});

test("önerilen saat: rakip bekleyen önce, kendi beklediği saat değil", () => {
  const a = show({ half: true, opponent: { team_id: 7, team_name: "Ostim" } });
  const b = show({ hour: 23 });
  assert.equal(D.suggestSlot([b, a]), a);
  assert.equal(D.suggestSlot([b, a], { kind: "team", id: 7 }), b);
  assert.equal(D.suggestSlot([b, a], { kind: "prospect", id: 7 }), a);
});

test("eski sunucuda çakışan boş saatler elenir", () => {
  const raw = (hour, minute, status = "open") => ({ venue_id: 1, venue_public_id: "p", venue_name: "A", date: "2027-01-04", hour, minute, status, candidates: 0, opponent: null });
  const list = D.fromFreeSlots([raw(18, 0), raw(18, 30), raw(19, 0), raw(19, 30), raw(20, 0, "awaiting"), raw(21, 0)]);
  assert.deepEqual(list.map((s) => D.clockOf(s.hour, s.minute)).sort(), ["18:00", "19:00", "20:00", "21:00"]);
});

/* ── aday / takım ayrımı ── */

const draft = (over = {}) => ({ outcome: "no_answer", note: "", slots: [], seconds: 0, ...over });

test("aday sonucu takım ucuna yazılamaz", async () => {
  const prospect = { kind: "prospect", id: 7, campaignId: 3, listId: "" };
  assert.throws(() => D.resultBody(prospect, false, draft()));
  const body = D.resultBody(prospect, true, draft({ cityId: 2 }));
  assert.deepEqual([body.kind, body.id, body.campaign_id, body.city_id], ["prospect", 7, 3, 2]);
  assert.equal(D.resultBody({ kind: "team", id: 7, campaignId: null, listId: "L" }, false, draft()).teamId, 7);
  const w = world();
  const box = w.make();
  await box.open(1);
  await assert.rejects(box.submit(entry("a", { itemKey: "prospect:7" })));
  assert.equal(w.sends, 0);
});

test("not 500 harfi geçmez; reddedilen kayıt aynı alanlarla açılır", () => {
  const slot = show({ venueId: 4, half: true });
  const body = D.resultBody({ kind: "team", id: 1, campaignId: null, listId: "" }, true, draft({ outcome: "booked", note: "a".repeat(900), slots: [slot], seconds: 90, league: { league_id: 5, season_id: 6 } }));
  assert.equal(body.note.length, 500);
  const back = D.draftFromBody(body, true);
  assert.deepEqual([back.outcome, back.seconds, back.league], ["booked", 90, { league_id: 5, season_id: 6 }]);
  assert.deepEqual(back.pick([show({ venueId: 5 }), slot]), [slot]);
});

test("maç almış aday takım olarak aranır", () => {
  const p = { id: 7, team_name: "Yeni", phone: "0532", status: "won", team_id: 40 };
  assert.equal(D.fromProspect(p).key, "team:40");
  assert.equal(D.fromProspect({ ...p, team_id: null }), null);
  assert.equal(D.fromProspect({ ...p, status: "new", team_id: null }).key, "prospect:7");
});

/* ── ileri saat, gece, tutma, numara ── */

test("bugün ileri saate söz verilen, atlananlardan da sonra; karta gelmez", () => {
  const now = new Date(2027, 0, 4, 12, 0);
  const at = new Date(2027, 0, 4, 19, 0).toISOString();
  const queue = D.fromSalesQueue([{ kind: "team", id: 2, name: "L", group: "later", next_call_at: at }, { kind: "team", id: 1, name: "T", group: "team" }], now);
  const list = D.visibleQueue(queue, { skipped: ["team:1"] });
  assert.deepEqual(list.map((i) => i.key), ["team:1", "team:2"]);
  assert.equal(list[1].reason, "Bugün 19:00'da aranacak");
  assert.deepEqual(D.splitQueue(list).ready.map((i) => i.key), ["team:1"]);
  assert.deepEqual(D.splitQueue(list, "team:2").later, []);
  assert.deepEqual([[15, 0], [20, 0], [20, 40], [10, 5], [0, 0]].map(([h, m]) => D.atClock(new Date(2027, 0, 1, h, m))), ["15:00'te", "20:00'de", "20:40'ta", "10:05'te", "00:00'da"]);
});

test("gece saati müşteriye iki tarihle yazılır", () => {
  const night = { date: "2027-01-01", hour: 1, minute: 0 };
  const full = "1 Ocak Cuma gecesi 01:00 (2 Ocak)";
  assert.equal(D.slotText(night), full);
  assert.ok(D.shareSlotText(show(night)).includes(full));
  assert.ok(D.shareDayText(D.groupShow([show(night), show({ date: "2027-01-01", hour: 21 })])[0]).includes(`21:00, ${full}`));
  assert.equal(D.fillTalk("{saat} uygun mu?", { slot: night }), `${full} uygun mu?`);
  assert.equal(D.fillTalk("{tarih} {saat}", { slot: night }), full);
  assert.equal(D.slotText({ date: "2027-01-31", hour: 0, minute: 30 }), "31 Ocak Pazar gecesi 00:30 (1 Şubat)");
});

test("gece kararı: başlangıç anı, yoksa saat adı, yoksa saat", () => {
  const at = { date: "2027-01-01", hour: 3, minute: 0 };
  assert.equal(D.isNight(at), true);
  assert.equal(D.isNight({ ...at, label: "01.01 Cuma 03:00" }), false);
  assert.equal(D.isNight({ ...at, label: "1 Ocak Cuma gecesi 03:00 (2 Ocak)" }), true);
  assert.equal(D.isNight({ ...at, starts_at: "2027-01-01T00:00:00.000Z" }), false);
  assert.equal(D.isNight({ ...at, starts_at: "2027-01-02T00:00:00.000Z", label: "x" }), true);
  assert.equal(D.slotText({ ...at, starts_at: "2027-01-01T00:00:00.000Z" }), "1 Ocak Cuma 03:00");
  const items = [{ venue_id: 1, venue_name: "A", ...at, status: "open", starts_at: "2027-01-01T00:00:00.000Z" }, { venue_id: 1, venue_name: "A", ...at, hour: 9, status: "open", starts_at: "2027-01-01T06:00:00.000Z" }];
  assert.deepEqual(D.groupShow(D.fromInventory(items))[0].venues[0].slots.map((s) => s.hour), [3, 9]);
});

test("süresi dolan tutma yok sayılır; başkası için tutulan önerilmez", () => {
  const hold = (over) => ({ id: 1, by: "Ben", mine: true, expires_at: new Date(5000).toISOString(), kind: "team", ref_id: 7, ...over });
  const mine = show({ hold: hold() });
  const free = show({ hour: 23 });
  assert.equal(D.liveHolds([mine], 6000)[0].hold, null);
  assert.equal(D.liveHolds([mine], 4000)[0].hold.id, 1);
  assert.equal(D.nextHoldEnd([mine, free], 4000), 5000);
  assert.equal(D.suggestSlot([free, mine], { kind: "team", id: 7 }), mine);
  assert.equal(D.suggestSlot([mine, free], { kind: "prospect", id: 7 }), free);
  assert.equal(D.suggestSlot([show({ hold: hold({ mine: false }) }), free], { kind: "team", id: 7 }), free);
});

test("aranacak numara", () => {
  const cases = { "0532 111 22 33": "+905321112233", "532 111 22 33": "+905321112233", "905321112233": "+905321112233", "+90 (0532) 111 22 33": "+905321112233", "+49 151 23456789": "+4915123456789", "0049 151 23456789": "+4915123456789", "0850 222 33 44": "08502223344", "+90 850 222 33 44": "08502223344", "444 1 234": "4441234", 155: "155", "0312 444 55 66": "+903124445566", "": "" };
  for (const [raw, want] of Object.entries(cases)) assert.equal(dialNumber(raw), want, raw);
});

/* ── sonucu bekleyen aramalar ── */

const person = (id) => ({ sales: true, cityId: null, person: { kind: "team", id, name: `T${id}`, campaignId: null, listId: "" }, match: null });

test("aramadan dönüş bir kez sorulur, süre ilk dönüşte sabitlenir", () => {
  let list = A.leaveApp(A.beginCall([], person(1), 0), 1000);
  const first = A.backToApp(list, 61_000);
  assert.equal(first.returned.seconds, 60);
  list = A.leaveApp(first.list, 90_000);
  const second = A.backToApp(list, 500_000);
  assert.equal(second.returned, null);
  assert.equal(A.openCalls(second.list)[0].seconds, 60);
});

test("yeni arama sonucu bekleyeni silmez; hiç çıkılmayan arama kalmaz", () => {
  let list = A.backToApp(A.leaveApp(A.beginCall([], person(1), 0), 1000), 61_000).list;
  list = A.beginCall(list, person(2), 70_000);
  list = A.beginCall(list, person(3), 80_000);
  assert.deepEqual(list.map((c) => c.person.id), [1, 3]);
  assert.equal(A.openCalls(list).length, 1);
  list = A.backToApp(A.leaveApp(list, 81_000), 100_000).list;
  assert.deepEqual(A.openCalls(list).map((c) => c.person.id), [3, 1]);
  assert.deepEqual(A.endCall(list, list[1].id).map((c) => c.person.id), [1]);
});

test("kısa ayrılış arama sayılmaz; kapanan uygulamada süre bilinmez", () => {
  const left = A.leaveApp(A.beginCall([], person(1), 0), 1000);
  assert.equal(A.backToApp(left, 2000).returned, null);
  const read = A.readCalls(JSON.stringify(left), 60_000);
  assert.equal(read.returned.seconds, 0);
  assert.equal(A.readCalls(JSON.stringify(read.list), 70_000).returned, null);
  assert.equal(A.readCalls(JSON.stringify(left), 25 * 3_600_000).list.length, 0);
  assert.equal(A.readCalls("{", 0).list.length, 0);
});

/* ── giden kutusu ── */

/** Sahte sunucu: `mode` bağlantının halini, `rows` gerçekten yazılan kayıtları tutar. */
function world({ idempotent = false } = {}) {
  const w = { mode: "ok", rows: [], disk: new Map(), sends: 0 };
  w.make = () =>
    createOutbox({
      read: async (u) => w.disk.get(u) ?? null,
      write: async (u, v) => void w.disk.set(u, v),
      send: async (e) => {
        w.sends += 1;
        await new Promise((r) => setTimeout(r, 2));
        if (w.mode === "offline") throw { kind: "offline", ambiguous: true };
        if (w.mode === "busy") throw { kind: "later", ambiguous: false };
        if (w.mode === "reject") throw { kind: "reject", ambiguous: false, message: "Saat dolu" };
        const old = idempotent ? w.rows.find((r) => r.id === e.id) : null;
        if (!old) w.rows.push({ id: e.id });
        if (w.mode === "lost") throw { kind: "offline", ambiguous: true };
        return { id: e.id };
      },
      already: async (e) => {
        if (w.mode === "offline") throw { kind: "offline", ambiguous: true };
        const row = w.rows.find((r) => r.id === e.id);
        return { found: Boolean(row), data: row };
      },
      undo: async (e) => void (w.rows = w.rows.filter((r) => r.id !== e.id)),
      classify: (error) => ({ message: "", ...error }),
    });
  return w;
}
const entry = (id, over = {}) => ({ id, type: "desk", itemKey: `team:${id}`, title: "A", label: "Cevap yok", body: {}, idempotent: false, ...over });

test("bağlantı varken kaydedilir, kutu boş kalır", async () => {
  const w = world();
  const box = w.make();
  await box.open(1);
  assert.equal((await box.submit(entry("a"))).status, "saved");
  assert.equal(w.sends, 1);
  assert.equal(box.get().length, 0);
  assert.equal(w.disk.get(1), "[]");
});

test("bağlantı yokken kaybolmaz; uygulama kapanıp açılınca bir kez gider", async () => {
  const w = world();
  w.mode = "offline";
  const first = w.make();
  await first.open(1);
  const wait = first.submit(entry("a"));
  while (!w.sends) await new Promise((r) => setTimeout(r, 0));
  assert.ok(!first.get()[0].parked, "yoldaki kayıt bekleyen sayılmaz");
  assert.equal((await wait).status, "queued");
  assert.ok(first.get()[0].parked);
  const second = w.make();
  await second.open(1);
  assert.equal(second.get().length, 1);
  assert.equal(await second.flush(), 0);
  w.mode = "ok";
  const [x, y] = await Promise.all([second.flush(), second.flush()]);
  assert.equal(x, y);
  assert.equal(w.rows.length, 1);
  await second.flush();
  assert.equal(w.rows.length, 1);
});

for (const idempotent of [true, false]) {
  test(`yanıtı kaybolan istek ikinci kayıt açmaz (client_id ${idempotent ? "var" : "yok"})`, async () => {
    const w = world({ idempotent });
    const box = w.make();
    await box.open(1);
    w.mode = "lost";
    assert.equal((await box.submit(entry("a", { idempotent }))).status, "queued");
    w.mode = "ok";
    await box.flush();
    assert.equal(w.rows.length, 1);
    assert.equal(box.get().length, 0);
  });
  test(`yanıtı kaybolan kaydı geri almak sunucudakini de siler (client_id ${idempotent ? "var" : "yok"})`, async () => {
    const w = world({ idempotent });
    const box = w.make();
    await box.open(1);
    w.mode = "lost";
    await box.submit(entry("a", { idempotent }));
    await box.cancel("a");
    w.mode = "ok";
    await box.flush();
    assert.equal(w.rows.length, 0);
    assert.equal(box.get().length, 0);
  });
}

test("ekrandayken ret kutuda kalmaz, hata çağırana gider", async () => {
  const w = world();
  const box = w.make();
  await box.open(1);
  w.mode = "reject";
  await assert.rejects(box.submit(entry("a")));
  assert.equal(box.get().length, 0);
});

test("sonradan reddedilen kayıt silinmez, nedeniyle bekler; diğerleri gider", async () => {
  const w = world();
  const box = w.make();
  await box.open(1);
  w.mode = "busy";
  await box.submit(entry("a"));
  await box.submit(entry("b"));
  w.mode = "reject";
  await box.flush();
  assert.deepEqual(box.get().map((e) => e.state), ["failed", "failed"]);
  w.mode = "ok";
  await box.retry("a");
  await box.flush();
  assert.deepEqual(box.get().map((e) => e.id), ["b"]);
});

test("arka plana bırakılan kayıt reddedilirse kaybolmaz", async () => {
  const w = world();
  const box = w.make();
  await box.open(1);
  w.mode = "reject";
  const wait = box.submit(entry("a"));
  while (!w.sends) await new Promise((r) => setTimeout(r, 0));
  box.detach("a");
  assert.equal((await wait).status, "queued");
  assert.equal(box.get()[0].state, "failed");
});

test("sunucuya ulaşan kayıt oradan geri alınır", async () => {
  const w = world();
  const box = w.make();
  await box.open(1);
  const e = entry("a");
  await box.submit(e);
  assert.equal(w.rows.length, 1);
  await box.cancel(e);
  assert.equal(w.rows.length, 0);
});

test("başka kullanıcının kutusu görünmez", async () => {
  const w = world();
  w.mode = "offline";
  const box = w.make();
  await box.open(1);
  await box.submit(entry("a"));
  await box.open(2);
  assert.equal(box.get().length, 0);
  await box.open(1);
  assert.equal(box.get().length, 1);
});

test("bozuk depo uygulamayı düşürmez", () => {
  assert.deepEqual(parseEntries("{"), []);
  assert.deepEqual(parseEntries('[null,{"id":1}]'), []);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Davranışı testte yazılan kutu. */
const custom = (deps, disk = new Map()) => createOutbox({ read: async (u) => disk.get(u) ?? null, write: async (u, v) => void disk.set(u, v), already: async () => ({ found: false }), undo: async () => undefined, classify: (e) => ({ message: "", ...e }), ...deps });
const confirm = (id) => entry(id, { type: "confirm", itemKey: "c:1", body: { status: id } });

test("eski teyit yanıtı yenisini ezmez", async () => {
  let status = null;
  let slow = true;
  const sent = [];
  const box = custom({
    send: async (e) => {
      sent.push(e.id);
      if (e.id === "no_answer" && slow) {
        await sleep(15);
        throw { kind: "offline", ambiguous: true };
      }
      status = e.body.status;
      return {};
    },
  });
  await box.open(1);
  const old = box.submit(confirm("no_answer"));
  await sleep(3);
  await box.submit(confirm("confirmed"));
  await old;
  slow = false;
  await box.flush();
  assert.deepEqual([status, sent, box.get().length], ["confirmed", ["no_answer", "confirmed"], 0]);
});

test("yazma sürerken hesap değişirse kayıt yeni kişinin oturumuyla gitmez", async () => {
  const sent = [];
  let hold = null;
  let writes = 0;
  const disk = new Map();
  const box = custom({
    write: async (u, v) => {
      writes += 1;
      if (u === 1 && writes === 2) await new Promise((r) => (hold = r));
      disk.set(u, v);
    },
    send: async (e) => void sent.push(e.id),
  }, disk);
  await box.open(1);
  const going = box.submit(entry("a"));
  while (!hold) await sleep(1);
  const other = box.open(2);
  hold();
  await Promise.all([other, going]);
  assert.deepEqual(sent, []);
  await box.open(1);
  await box.flush();
  assert.deepEqual([sent, box.get().length], [["a"], 0]);
});

test("telefona yazılamayan bekleyen kayıt saklandı sayılmaz", async () => {
  let full = true;
  const box = custom({
    write: async () => {
      if (full) throw new Error("disk dolu");
    },
    send: async () => {
      throw { kind: "offline", ambiguous: true };
    },
  });
  await box.open(1);
  assert.equal((await box.submit(entry("a"))).status, "queued");
  assert.equal(box.stored(), false);
  full = false;
  await box.submit(entry("b"));
  assert.equal(box.stored(), true);
});

test("aynı kişinin sonuçları yazıldığı sırayla gider", async () => {
  let up = false;
  const sent = [];
  const box = custom({
    send: async (e) => {
      if (!up) throw { kind: "later", ambiguous: false };
      sent.push(e.id);
      return {};
    },
  });
  await box.open(1);
  await box.submit(entry("a", { itemKey: "team:1" }));
  up = true;
  assert.equal((await box.submit(entry("b", { itemKey: "team:1" }))).status, "saved");
  assert.deepEqual(sent, ["a", "b"]);
});

test("geri alma reddedilirse nedeniyle görünür", async () => {
  let lost = true;
  const box = custom({
    send: async () => {
      if (lost) throw { kind: "offline", ambiguous: true };
      return {};
    },
    undo: async () => {
      throw { kind: "reject", ambiguous: false, message: "Süre doldu", code: "UNDO_EXPIRED" };
    },
  });
  await box.open(1);
  await box.submit(entry("a", { idempotent: true }));
  await box.cancel("a");
  lost = false;
  assert.equal(await box.flush(), 1, "liste yenilensin");
  assert.equal(await box.flush(), 0, "yeniden denenmez");
  const [e] = box.get();
  assert.deepEqual([e.state, e.undoFailed, e.error, e.code], ["failed", true, "Süre doldu", "UNDO_EXPIRED"]);
});

test("ret kodu ve ayrıntısı saklanır; düzeltilen kayıt eskisinin yerine geçer", async () => {
  let mode = "busy";
  // İlk istek yolda kaldı; sonraki kesin ret, işlenmediğini gösterir.
  const box = custom({
    send: async (e) => {
      if (mode === "busy") throw { kind: "offline", ambiguous: true };
      if (mode === "exists" && !e.body.team_id) throw { kind: "reject", ambiguous: false, message: "Var", code: "TEAM_EXISTS", details: [{ team_id: 4 }] };
      return {};
    },
  });
  await box.open(1);
  await box.submit(entry("a"));
  mode = "exists";
  await box.flush();
  assert.equal(box.get()[0].uncertain, false);
  assert.deepEqual([box.get()[0].code, box.get()[0].details], ["TEAM_EXISTS", [{ team_id: 4 }]]);
  await assert.rejects(box.submit(entry("b", { itemKey: "team:a" }), { replace: "a" }));
  assert.deepEqual(box.get().map((e) => e.id), ["a"]);
  await box.submit(entry("c", { itemKey: "team:a", body: { team_id: 4 } }), { replace: "a" });
  assert.equal(box.get().length, 0);
});

test("beklerken geçmişte kalan arama zamanı ileri alınır", () => {
  const now = Date.UTC(2027, 0, 4, 12);
  const at = (ms) => new Date(now + ms).toISOString();
  assert.equal(freshBody({ next_call_at: at(-3_600_000) }, now).next_call_at, at(120_000));
  assert.equal(freshBody({ callbackAt: at(-1) }, now).callbackAt, at(120_000));
  assert.equal(freshBody({ next_call_at: at(3_600_000) }, now).next_call_at, at(3_600_000));
  assert.ok(!("next_call_at" in freshBody({}, now)));
});

test("kodsuz 503 sunucuya ulaşmış sayılabilir, kodlusu sayılmaz", () => {
  assert.deepEqual(readStatus(503), { kind: "later", ambiguous: true });
  assert.deepEqual(readStatus(503, "CONFIRM_UNAVAILABLE"), { kind: "later", ambiguous: false });
  assert.equal(readStatus(409, "IN_PROGRESS").kind, "later");
  assert.equal(readStatus(409, "SLOT_BUSY").kind, "later");
  assert.equal(readStatus(409, "SLOT_HELD").kind, "reject");
});

test("yoldaki istek sürerken hesap değişirse kutular karışmaz", async () => {
  const waiting = JSON.stringify([{ ...entry("b"), state: "waiting", createdAt: Date.now(), attempts: 0, uncertain: false }]);
  const disk = new Map([[2, waiting]]);
  const box = custom({ send: () => sleep(10).then(() => ({})) }, disk);
  await box.open(1);
  const wait = box.submit(entry("a"));
  await sleep(3);
  void box.open(null);
  await box.open(2);
  await wait;
  await sleep(5);
  assert.deepEqual([box.get().map((e) => e.id), JSON.parse(disk.get(1)).length, disk.get(2)], [["b"], 0, waiting]);
});

test("7 günden eski kayıt silinir ve sahibine söylenir", () => {
  const now = Date.UTC(2027, 0, 20);
  const row = (id, days, over = {}) => ({ ...entry(id, { body: { note: "x" } }), createdAt: now - days * 86_400_000, state: "waiting", attempts: 0, uncertain: false, ...over });
  const list = parseEntries(JSON.stringify([row("a", 8), row("b", 2), row("c", 9, { cancelled: true })]), now);
  assert.deepEqual(list.map((e) => [e.id, Boolean(e.expired), e.state, e.body]), [["a", true, "failed", {}], ["b", false, "waiting", { note: "x" }]]);
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
  } catch (error) {
    failed += 1;
    console.error(`✗ ${name}\n  ${error.message}`);
  }
}
console.log(failed ? `${failed} denetim başarısız.` : `Çağrı merkezi denetimi temiz: ${tests.length} kural.`);
process.exit(failed ? 1 : 0);
