import test from "node:test"; import assert from "node:assert/strict"; import { IDBFactory } from "fake-indexeddb";
import * as V from "../src/voc.js"; import { openDb } from "../src/db.js";
const v = (i, o) => ({ id: "v" + i, kind: "plain", text: "가".repeat(100), screen: "오늘", day: "2026-12-28", context: "스쿼트 10번", app_version: "0.2.0", ...o });
test("보내기, 해결, 다시 불편함이 쌓인 기록에서 계산된다", () => {
  const e = (voc_id, type) => ({ voc_id, type }), l = V.vocList([v(1), v(2), v(3)], [e("v1", "sent"), e("v1", "solved"), e("v2", "solved"), e("v2", "reopened"), e("v2", "sent")]);
  assert.deepEqual(l.map(x => [x.id, x.sent, x.solved]), [["v3", false, false], ["v2", true, false], ["v1", true, true]]);
});
test("길면 주소에 들어가는 만큼만 보내고 나머지는 남긴다", () => {
  const list = Array.from({ length: 40 }, (_, i) => v(i)), { url, items } = V.issueUrl(list, "2026-12-28");
  assert.ok(url.length <= 6000 && items.length >= 1 && items.length < 40); assert.equal(new URL(url).searchParams.get("body").split("\n").length, items.length);
});
test("0.1.0에서 쌓은 기록은 새 버전에서도 남는다", async () => {
  const idb = new IDBFactory(), T = ["consent", "profile", "day_state", "suggestion", "response"];
  await new Promise((ok, no) => { const r = idb.open("hanmadi", 1); r.onerror = no; r.onupgradeneeded = () => { r.result.createObjectStore("meta"); for (const t of T) r.result.createObjectStore(t, { keyPath: "seq", autoIncrement: true }); };
    r.onsuccess = () => { const x = r.result.transaction(["meta", "response"], "readwrite"); x.objectStore("meta").put("me", "user_id"); x.objectStore("response").add({ id: "r1", type: "done" }); x.oncomplete = () => { r.result.close(); ok(); }; }; });
  const db = await openDb(idb); assert.equal(await db.get("user_id"), "me"); assert.equal((await db.all("response"))[0].id, "r1");
  await db.add("voc", v(1)); assert.equal((await db.all("voc")).length, 1);
});
