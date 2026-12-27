// 기기 안 데이터베이스(IndexedDB). 표 이름과 열은 db/schema.sql과 같다. 기록은 고치지 않고 쌓는다.
export const TABLES = ["consent", "profile", "day_state", "suggestion", "response", "voc", "voc_event"];
const uuid = () => crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function openDb(idb = globalThis.indexedDB) {
  let db = null;
  try {
    db = await new Promise((ok, no) => {
      const r = idb.open("hanmadi", 2);
      r.onupgradeneeded = () => { // 없는 표만 더한다. 이전 버전의 기록은 그대로 남는다
        const has = r.result.objectStoreNames;
        if (!has.contains("meta")) r.result.createObjectStore("meta");
        for (const t of TABLES) if (!has.contains(t)) r.result.createObjectStore(t, { keyPath: "seq", autoIncrement: true });
      };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  } catch { /* 저장소를 못 쓰는 미리보기에서는 메모리에만 둔다 */ }
  const mem = { meta: new Map(), rows: Object.fromEntries(TABLES.map(t => [t, []])) };
  const st = (t, m) => db.transaction(t, m).objectStore(t);
  const api = {
    persistent: !!db,
    get: k => db ? done(st("meta").get(k)) : Promise.resolve(mem.meta.get(k)),
    set: (k, v) => db ? done(st("meta", "readwrite").put(v, k)) : (mem.meta.set(k, v), Promise.resolve()),
    async add(t, row) {
      const full = { id: uuid(), ...row };
      if (db) await done(st(t, "readwrite").add(full)); else mem.rows[t].push(full);
      return full;
    },
    all: t => db ? done(st(t).getAll()) : Promise.resolve([...mem.rows[t]]),
    async removeSimulated() {
      for (const t of TABLES) {
        if (!db) { mem.rows[t] = mem.rows[t].filter(r => !r.simulated); continue; }
        const s = st(t, "readwrite"), rows = await done(s.getAll());
        await Promise.all(rows.filter(r => r.simulated).map(r => done(s.delete(r.seq))));
      }
    },
    async clear() {
      if (!db) { mem.meta.clear(); TABLES.forEach(t => mem.rows[t] = []); return; }
      await Promise.all(["meta", ...TABLES].map(t => done(st(t, "readwrite").clear())));
    },
  };
  if (!await api.get("user_id")) await api.set("user_id", uuid());
  return api;
}
// 내보내기. 직접 쓴 글(목표 이름, 한마디, 불편함 내용)은 개인정보가 섞일 수 있어 뺀다.
export async function exportData(db, version) {
  const tables = {};
  for (const t of TABLES) tables[t] = (await db.all(t)).map(({ seq, ...r }) => {
    if (t === "profile") delete r.goal;
    if (t === "suggestion" && r.reason.includes("“")) r.reason = "note"; // 이유 문장에 인용된 한마디도 뺀다
    if (t === "voc") { r.has_text = !!r.text; delete r.text; }
    if (t === "response") { r.has_note = !!r.note; delete r.note; }
    return r;
  });
  return { format: 1, app_version: version, user_id: await db.get("user_id"), exported_at: new Date().toISOString(), tables };
}
