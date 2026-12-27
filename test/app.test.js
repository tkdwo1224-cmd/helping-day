import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { JSDOM } from "jsdom"; import { IDBFactory } from "fake-indexeddb";
const js = readFileSync("www/app.js", "utf8"), wait = ms => new Promise(r => setTimeout(r, ms));
function open(idb) {
  const { window: w } = new JSDOM('<div id="app"></div>', { runScripts: "outside-only", url: "https://localhost" });
  Object.defineProperty(w, "indexedDB", { value: idb }); w.structuredClone = structuredClone; const errs = []; w.console.error = e => errs.push(e);
  w.URL.createObjectURL = b => { w.saved = b; return "blob:x"; }; w.URL.revokeObjectURL = () => {}; w.HTMLAnchorElement.prototype.click = () => {}; w.eval(js);
  const d = w.document, text = () => d.getElementById("app").textContent;
  const until = async f => { for (let i = 0; i < 100; i++) { if (f()) return; await wait(10); } throw Error("화면이 바뀌지 않음: " + text()); };
  const click = async t => { const f = () => [...d.querySelectorAll("button")].find(b => b.textContent === t); await until(f); f().click(); await wait(25); };
  return { w, d, text, until, click, errs };
}
test("처음부터 며칠 사용, 다시 열기, 내보내기, 지우기", async () => {
  const idb = new IDBFactory(), a = open(idb);
  await a.click("동의하고 시작하기"); a.d.querySelector("#g").value = "<b>사업</b>"; await a.click("다음"); await a.click("다음");
  for (const t of ["혼자", "짧게 자주", "몸을 움직이기", "일과 끝난 뒤", "부드럽게"]) await a.click(t);
  await a.until(() => /지난 잠은/.test(a.text())); await a.click("설정"); await a.click("다음 날 아침으로 가기");
  for (let i = 0; i < 6; i++) {
    await a.click(["평소만큼 잤어요", "조금 덜 잤어요", "많이 못 잤어요"][i % 3]);
    if (i === 1) for (let k = 0; k < 3; k++) await a.click("이건 싫어"); else {
      if (i === 2) await a.click("이건 싫어"); await a.click("할게"); await a.until(() => /쯤 만나요/.test(a.text()));
      if (i !== 4) { await a.click("설정"); await a.click("고른 시각으로 가기"); a.d.querySelector("#m").value = "괜찮음"; await a.click(i % 2 ? "못 했어요" : "했어요"); }
    }
    await a.click("설정"); await a.click("다음 날 아침으로 가기");
    if (i === 4) await a.click("못 했어요"); // 답하지 않은 어제 제안을 먼저 묻는다
  }
  await a.click("기록"); assert.match(a.text(), /언제 잘 되나요/); assert.match(a.text(), /번 중/); assert.equal(a.d.querySelectorAll(".days i").length, 6); assert.equal(a.d.querySelector("main b b"), null);
  await a.click("불편함"); a.d.querySelector("#vt").value = "<i>비밀글</i>"; await a.click("뻔해요"); await a.until(() => /뻔해요” 남겼어요/.test(a.text())); await a.click("매일 똑같아요");
  assert.match(a.text(), /아직 불편한 것 2건/); assert.equal(a.d.querySelector("main i"), null);
  let url; a.w.open = u => { url = u; }; await a.click("GitHub에 2건 보내기"); await a.until(() => /보냄/.test(a.text())); assert.match(decodeURIComponent(url), /helping-day\/issues\/new.*비밀글.*기록/s);
  await a.click("해결됐어요"); await a.until(() => /해결된 것 1건/.test(a.text())); await a.click("다시 불편해요"); await a.until(() => /아직 불편한 것 2건/.test(a.text()));
  const b = open(idb); await b.until(() => /지난 잠은/.test(b.text())); // 다시 열어도 남아 있다
  await b.click("설정"); await b.click("기록 내보내기"); await b.until(() => b.w.saved);
  const out = await new Promise(r => { const f = new b.w.FileReader(); f.onload = () => r(f.result); f.readAsText(b.w.saved); }), x = JSON.parse(out);
  assert.ok(!out.includes("사업")); assert.ok(!out.includes("괜찮음")); assert.ok(!out.includes("비밀글")); assert.equal(x.tables.voc.length, 2); assert.equal(x.tables.day_state.length, 6);
  assert.equal(new Set(x.tables.suggestion.map(s => s.day + s.attempt)).size, x.tables.suggestion.length);
  mkdirSync("build", { recursive: true }); writeFileSync("build/sample-export.json", out);
  await b.click("설정"); await b.click("시험 기록 지우고 돌아오기"); await b.click("기록"); assert.match(b.text(), /첫 한마디를 받으면/);
  await b.click("설정"); await b.click("모두 지우기"); await b.click("되돌릴 수 없어요. 한 번 더 누르면 지워요"); await b.until(() => /동의하고 시작하기/.test(b.text()));
  assert.deepEqual(a.errs.concat(b.errs), []);
});
