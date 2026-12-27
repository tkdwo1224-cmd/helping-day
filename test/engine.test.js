import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import * as E from "../src/engine.js";
const { actions } = JSON.parse(readFileSync(new URL("../data/actions.json", import.meta.url))), byId = new Map(actions.map(a => [a.id, a]));
const P = { worker: { wake: "07:00", start: "09:00", end: "18:00", sleep: 7 }, student: { wake: "08:00", start: "09:30", end: "16:00", sleep: 7 }, night: { wake: "15:00", start: "19:00", end: "04:00", sleep: 7 } };
const Q = { with: "a", size: "a", body: "a", when: "b", tone: "a" };
const ctx = o => ({ profile: P.worker, rel: 0, sleep: "ok", early: false, refused: [], recent: [], answered: 9, ...o });
test("행동 목록은 고유하고 모든 때에 6개 이상 있다", () => {
  assert.equal(byId.size, actions.length);
  for (const s of Object.keys(E.SLOT)) assert.ok(actions.filter(a => a.slots.includes(s)).length >= 6, s);
});
test("하루는 일어난 때부터 시작한다", () => {
  const t = (d, h) => new Date(2026, 0, d, h).getTime();
  assert.equal(E.dayOf(t(10, 3), P.night).key, "2026-01-09"); assert.equal(E.dayOf(t(10, 3), P.worker).key, "2026-01-09");
  assert.equal(E.dayOf(t(10, 6), P.worker).key, "2026-01-10"); assert.equal(E.dayOf(t(10, 14), P.night).key, "2026-01-10");
  assert.equal(E.dayOf(t(9, 23), { ...P.worker, wake: "00:30" }).key, "2026-01-10");
  assert.equal(E.clock(E.toMin("15:00") + E.slotTimes(P.night).after), "04:10");
});
test("모든 조합에서 안전 규칙을 지킨다", () => {
  let n = 0;
  for (const p of Object.values(P)) for (const sleep of ["ok", "short", "very_short"]) for (const early of [true, false]) for (let rel = -120; rel < 1000; rel += 90) {
    const refused = [];
    for (let i = 0; i < 3; i++) {
      const c = ctx({ profile: p, sleep, early, rel, refused, recent: ["squat", "walk10"] }), s = E.choose(actions, E.startWeights(Q), c); if (!s) break; n++;
      const t = E.slotTimes(p)[s.slot], h = ((E.toMin(p.wake) + t) % 1440) / 60, a = s.action, last = refused.at(-1)?.action;
      assert.ok(t >= rel - 5); assert.ok(!(a.outdoor && (h >= 22 || h < 6))); assert.ok(!(a.load === 3 && (sleep !== "ok" || early)));
      assert.ok(!(sleep === "very_short" && a.load > 1 && a.kind !== "sleep")); assert.ok(!["squat", "walk10"].includes(a.id));
      if (last) assert.ok(a.load <= last.load && a.minutes <= last.minutes);
      assert.ok(s.propensity > 0 && s.propensity <= 1); refused.push(s);
    }
  }
  assert.ok(n > 300);
});
test("무작위 제안은 약 30%이고 처음 3일과 거절 뒤에는 없다", () => {
  const w = E.startWeights(Q); let r = 0; for (let i = 0; i < 4000; i++) r += E.choose(actions, w, ctx()).policy === "random";
  assert.ok(Math.abs(r / 4000 - 0.3) < 0.04);
  for (let i = 0; i < 200; i++) { assert.equal(E.choose(actions, w, ctx({ answered: 2 })).policy, "best"); assert.equal(E.choose(actions, w, ctx({ refused: [{ action: byId.get("walk10"), slot: "mid" }] })).policy, "best"); }
});
test("한 때만 받아들이면 그 때로 옮겨간다", () => {
  for (const want of ["wake", "after", "wind"]) {
    const S = [], R = [], recent = []; let hit = 0;
    for (let d = 0; d < 28; d++) { const refused = [];
      for (let i = 0; i < 3; i++) {
        const w = E.replay(Q, S, R, byId), s = E.choose(actions, w, ctx({ refused, recent, answered: 0 })); if (!s) break;
        if (d >= 21 && !i && s.slot === want) hit++; const id = `${d}-${i}`; S.push({ id, action_id: s.action.id, slot: s.slot });
        if (s.slot === want) { R.push({ suggestion_id: id, type: "accept" }, { suggestion_id: id, type: "done" }); recent.push(s.action.id); break; }
        R.push({ suggestion_id: id, type: "refuse" }); refused.push(s);
      } }
    assert.ok(hit >= 5, `${want} ${hit}/7`);
  }
});
test("기록 화면의 횟수는 답이 나온 제안만 센다", () => {
  const S = [1, 2, 3, 4].map(i => ({ id: i, slot: i < 4 ? "after" : "wake" })), R = [[1, "accept"], [1, "done"], [2, "refuse"], [3, "accept"], [3, "not_done"], [4, "accept"]].map(([s, type]) => ({ suggestion_id: s, type }));
  assert.deepEqual(E.evidence(S, R), [{ slot: "after", n: 2, done: 1 }]);
});
