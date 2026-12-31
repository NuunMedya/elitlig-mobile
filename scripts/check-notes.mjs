/**
 * NOT DEFTERİ DENETİMİ — web blok düzenleyicisinin yazdığı metnin önizlemesi ve
 * yeniden adlandırmada bağlantıların ne zaman çevrileceği, kayıt sırası ve çakışma.
 * Çalıştırma: npm run check:notes
 */
import assert from "node:assert/strict";
import { createRenameQueue, firstLine, parseBlocks, parseInline, plainText, tableCells } from "../components/admin/tools/notes/noteUtils.ts";
import { createNoteSaver } from "../components/admin/tools/notes/noteSave.ts";

let passed = 0;
const test = (_name, fn) => {
  fn();
  passed += 1;
};
const words = (tokens) => tokens.map((t) => (t.children ? words(t.children) : t.text)).join("");

test("vurgu ve rengi", () => {
  assert.deepEqual(parseInline("a ==b== ==🟩c **d**=="), [
    { type: "text", text: "a " },
    { type: "mark", color: "y", children: [{ type: "text", text: "b" }] },
    { type: "text", text: " " },
    { type: "mark", color: "g", children: [{ type: "text", text: "c " }, { type: "bold", children: [{ type: "text", text: "d" }] }] },
  ]);
  assert.equal(parseInline("a == b")[0].type, "text");
});
test("bilgi kutusu: ton, simge, içerik", () => {
  const [box, own, unknown] = parseBlocks("> [!uyarı] Dikkat\n> - a\n\n> [!🎯 info] Hedef\n\n> [!x] b");
  assert.deepEqual([box.type, box.tone, box.icon, words(box.title), box.children[0].type], ["callout", "warn", "⚠️", "Dikkat", "list"]);
  assert.deepEqual([own.tone, own.icon], ["info", "🎯"]);
  assert.equal(unknown.tone, "info");
  assert.equal(parseBlocks("> [!INFO] a")[0].tone, "info");
});
test("açılır bölüm ve sıradan alıntı", () => {
  const [fold, quote] = parseBlocks("> [+] Başlık\n> içerik\n\n> söz");
  assert.deepEqual([fold.type, fold.label, fold.children.length], ["toggle", "Başlık", 1]);
  assert.equal(quote.type, "quote");
});
test("içindekiler / çizim satırı yazı olarak görünmez; kart özeti temizdir", () => {
  assert.deepEqual(parseBlocks("[İçindekiler]\n\n[Çizim #3]"), []);
  assert.equal(plainText("> [!info] a ==🟦b==\n> [+] c"), "a b\nc");
  assert.equal(firstLine("> [!warn] Ara"), "Ara");
});
test("tablo hücresinde bağlantı ve kod bölünmez", () => assert.deepEqual(tableCells("| [[A|B]] | `a|b` | c |"), ["[[A|B]]", "`a|b`", "c"]));
test("bağlantılar not bırakılınca ilk adla bir kez çevrilir", () => {
  const q = createRenameQueue();
  q.saved(1, "Saha", "Sah");
  q.saved(1, "Sah", "");
  assert.deepEqual(q.take(null), []); // başlık boş
  q.saved(1, "", "Stadyum");
  assert.deepEqual(q.take(1), []); // hâlâ açık
  assert.deepEqual(q.take(2), [{ id: 1, from: "Saha" }]);
  assert.deepEqual(q.take(null), []);
  q.saved(3, "A", "B");
  q.saved(3, "B", "A");
  assert.deepEqual(q.take(null), []); // eski ada dönüldü
  q.saved(4, null, "Yeni");
  assert.deepEqual(q.take(null), []); // eskiden adsızdı
});

/* kayıt sırası ve sürüm */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const later = async (_name, fn) => {
  await fn();
  passed += 1;
};
const NOTE = { id: 1, kind: "text", title: "T", body: "ilk", checklist: [], tags: ["a"], color: null, version: 1 };
/** Sürüm tutan sunucu; `versioned: false` eski sunucu. */
const setup = ({ versioned = true, note = NOTE } = {}) => {
  const s = { item: { ...note }, log: [], busy: 0, most: 0, stored: null, down: false, lose: false };
  if (!versioned) delete s.item.version;
  s.saver = createNoteSaver({
    delay: 5,
    store: (l) => (s.stored = structuredClone(l)),
    conflictOf: (e) => e.theirs ?? null,
    send: async (_id, input) => {
      s.busy += 1;
      s.most = Math.max(s.most, s.busy);
      await wait(15);
      s.busy -= 1;
      if (s.down) throw new Error("bağlantı yok");
      s.log.push(input);
      const { base_version: base, ...values } = input;
      const changed = ["title", "body", "checklist"].some((k) => k in values && JSON.stringify(values[k]) !== JSON.stringify(s.item[k]));
      if (versioned && base != null && changed && base !== s.item.version) throw Object.assign(new Error("409"), { theirs: { ...s.item } });
      s.item = { ...s.item, ...values, ...(versioned && changed ? { version: s.item.version + 1 } : {}) };
      if (s.lose) throw new Error("yanıt kayboldu");
      return { ...s.item };
    },
  });
  s.desktop = (values) => (s.item = { ...s.item, ...values, version: s.item.version + 1 });
  s.first = { ...s.item };
  s.saver.track(s.first);
  return s;
};

await later("kayıtlar sıraya girer, sürüm yanıttan ilerler, yalnız değişen alan gider", async () => {
  const s = setup();
  s.saver.edit(s.first, { body: "a" });
  await wait(10);
  s.saver.edit(s.first, { body: "ab" });
  void s.saver.flush(1);
  s.saver.edit(s.first, { body: "abc" });
  await wait(80);
  assert.equal(s.most, 1);
  assert.deepEqual(s.log, [{ body: "a", base_version: 1 }, { body: "abc", base_version: 2 }]);
  assert.equal(s.saver.status(1).kind, "saved");
  assert.deepEqual(s.stored, []);
});
await later("sürümsüz alan sürüm istemez ve başka yerde yazılan metni sessizce benimsetmez", async () => {
  const s = setup();
  s.desktop({ body: "masaüstü" });
  s.saver.edit(s.first, { color: "#fff" });
  await wait(40);
  assert.deepEqual(s.log, [{ color: "#fff" }]);
  s.saver.edit(s.first, { body: "telefon" }); // ekran yeni metni henüz göstermedi
  await wait(40);
  assert.equal(s.saver.status(1).kind, "conflict");
  assert.equal(s.item.body, "masaüstü");
});
await later("çakışmada kayıt durur, yazı bellekte ve cihazda kalır; iki seçim de çalışır", async () => {
  for (const pick of ["mine", "theirs"]) {
    const s = setup();
    s.desktop({ body: "masaüstü" });
    s.saver.edit(s.first, { body: "telefon" });
    await wait(40);
    s.saver.edit(s.first, { body: "telefon ve devamı" });
    await wait(40);
    assert.equal(s.log.length, 1);
    assert.deepEqual(s.stored, [{ id: 1, version: 1, changes: { body: "telefon ve devamı" } }]);
    if (pick === "mine") {
      await s.saver.keepMine(1, { title: "T", body: "telefon ve devamı" });
      assert.equal(s.item.body, "telefon ve devamı");
      assert.equal(s.log.at(-1).base_version, 2);
    } else {
      let shown = null;
      s.saver.onSaved = (n) => (shown = n);
      assert.equal(s.saver.takeTheirs(1, { body: "telefon" }), false); // saklanandan sonra yazılmış
      assert.equal(s.saver.unsaved(1).body, "telefon ve devamı");
      assert.equal(s.saver.takeTheirs(1, { body: "telefon ve devamı" }), true);
      assert.equal(shown.body, "masaüstü");
      assert.equal(s.saver.track(shown), true); // ekran metni yeniler
      s.saver.edit(shown, { body: "masaüstü +" });
      await wait(40);
      assert.equal(s.item.body, "masaüstü +");
    }
    assert.equal(s.saver.status(1).kind, "saved");
    assert.deepEqual(s.stored, []);
  }
});
await later("yanıtı kaybolan kayıt yeniden gidince sahte çakışma çıkmaz", async () => {
  const s = setup();
  s.lose = true;
  s.saver.edit(s.first, { body: "yazı" });
  await wait(40);
  assert.equal(s.saver.status(1).kind, "error");
  s.lose = false;
  await s.saver.flush(1);
  assert.equal(s.saver.status(1).kind, "saved");
  assert.equal(s.item.body, "yazı");
});
await later("geç gelen eski liste yeni metnin yerine geçmez", async () => {
  const s = setup();
  s.saver.edit(s.first, { body: "yeni" });
  await wait(40);
  assert.equal(s.saver.track(s.first), false);
  assert.equal(s.saver.latest(s.first).body, "yeni");
});
await later("karttaki görev işareti çakışırsa sorulmaz, yenisi alınır", async () => {
  const s = setup();
  let stale = 0;
  s.saver.onStale = () => (stale += 1);
  s.desktop({ body: "masaüstü" });
  s.saver.edit(s.first, { body: "- [x] iş" }, { soft: true });
  await wait(40);
  assert.deepEqual([stale, s.item.body, s.saver.status(1).kind], [1, "masaüstü", "saved"]);
  s.saver.edit({ ...s.item }, { body: "masaüstü ve iş" }, { soft: true }); // liste yenilendi, yeniden işaretlendi
  await wait(40);
  assert.deepEqual([stale, s.item.body], [1, "masaüstü ve iş"]);
});
await later("uygulama kapanınca kaydedilemeyen metin geri gelir; not değişmişse sorulur", async () => {
  const s = setup();
  s.down = true;
  s.saver.edit(s.first, { body: "çevrimdışı", color: "#000" });
  await wait(40);
  const kept = s.stored;
  assert.deepEqual(kept, [{ id: 1, version: 1, changes: { body: "çevrimdışı" } }]);
  const same = setup();
  const again = setup();
  again.desktop({ body: "masaüstü" });
  for (const x of [same, again]) {
    x.saver.sync([{ ...x.item }]);
    x.saver.restore(kept);
    assert.equal(x.saver.latest({ ...x.item }).body, "çevrimdışı");
    await wait(40);
  }
  assert.equal(same.item.body, "çevrimdışı");
  assert.equal(again.saver.status(1).kind, "conflict");
});
await later("sürüm göndermeyen eski sunucuda sürüm istenmez, son yazan kazanır; hesap değişince hiçbir şey gitmez", async () => {
  const s = setup({ versioned: false });
  s.saver.edit(s.first, { body: "x" });
  await wait(40);
  assert.deepEqual(s.log, [{ body: "x" }]);
  s.saver.edit(s.first, { body: "y" });
  s.saver.stop();
  void s.saver.flush(1);
  await wait(40);
  assert.equal(s.log.length, 1);
});

console.log(`Not Defteri: ${passed} denetim geçti.`);
