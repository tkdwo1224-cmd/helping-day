import catalog from "../data/actions.json";
import * as E from "./engine.js";
import { openDb, exportData } from "./db.js";
import * as N from "./native.js";
import * as V from "./voc.js";
const VERSION = "0.2.0", CONSENT = "demo-1";
const actions = catalog.actions, byId = new Map(actions.map(a => [a.id, a]));
const QS = [["with", "혼자가 편한가요, 같이가 편한가요?", "혼자", "같이"], ["size", "어느 쪽이 덜 부담스럽나요?", "짧게 자주", "길게 가끔"], ["body", "지쳤을 때 무엇이 더 끌리나요?", "몸을 움직이기", "가만히 쉬기"], ["when", "언제가 더 여유롭나요?", "일과 시작 전", "일과 끝난 뒤"], ["tone", "어떤 말투가 좋나요?", "부드럽게", "짧고 분명하게"]];
const GOALS = ["사업 준비", "공부", "작품 만들기", "체력 기르기"];
const root = document.getElementById("app");
let db, offset = 0, tab = "today", from = "today", draft, day, busy = false, queue = Promise.resolve();
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const now = () => Date.now() + offset;
const stamp = () => ({ created_at: new Date(now()).toISOString(), simulated: offset !== 0, app_version: VERSION });
const on = (sel, f) => root.querySelectorAll(sel).forEach(e => e.addEventListener("click", async () => { if (busy) return; busy = true; try { await f(e); } finally { busy = false; } })); // 두 번 눌러도 한 번만 기록
const page = html => { root.innerHTML = html; };

function pal(mood, left) {
  const t = mood === "tired", j = mood === "joy", y = t ? 34 : 22;
  const eye = x => j ? `<path d="M${x - 7} 66q7-9 14 0"/>` : t ? `<path d="M${x - 7} 66h14"/>` : `<path d="M${x} 62v6" stroke-width="9"/>`;
  return `<svg class="pal" ${left == null ? 'style="position:static;transform:none;width:148px;height:135px"' : `style="left:${left}%"`} viewBox="0 0 132 120" role="img" aria-label="${t ? "졸린" : j ? "기쁜" : "편안한"} 표정의 비서"><g class="b"><path d="M66 ${y}C98 ${y} 112 56 112 82S96 118 66 118 20 108 20 82 34 ${y} 66 ${y}Z" fill="#f2b84b"/><g fill="none" stroke="#1c2541" stroke-width="4.5" stroke-linecap="round">${eye(48)}${eye(84)}<path d="M58 ${j ? 82 : 84}q8 ${j ? 10 : t ? 2 : 6} 16 0"/></g></g></svg>`;
}
function scene(p, rel, mood, at) {
  const bed = E.slotTimes(p).bed, pct = m => Math.max(0, Math.min(100, m / bed * 100)), x = pct(rel), w = E.toMin(p.wake);
  const f = at == null ? "" : `<div class="flag ${pct(at) < 14 ? "l" : pct(at) > 86 ? "r" : ""}" style="left:${pct(at)}%"><span>${E.clock(w + at)}</span></div>`;
  return `<div class="scene ${mood}"><div class="track"><div class="past" style="width:${x}%"></div>${f}${pal(mood, Math.max(12, Math.min(88, x)))}</div><div class="ends"><span>기상 ${esc(p.wake)}</span><span>잠 ${E.clock(w + bed)}</span></div></div>`;
}
const nav = () => `<nav>${[["today", "오늘"], ["log", "기록"], ["voc", "불편함"], ["set", "설정"]].map(([k, t]) => `<button data-tab="${k}" ${tab === k ? 'aria-current="page"' : ""}>${t}</button>`).join("")}</nav>`;
function shell(body) { page(`<main>${body}</main>${nav()}`); on("[data-tab]", e => { if (tab !== "voc") from = tab; tab = e.dataset.tab; render(); }); }

// ---------- 처음 ----------
function welcome() {
  page(`<main><div class="pad"><div class="grow"></div>${pal("ok")}<h1 style="margin-top:20px">하고 싶은 일에 쓸 힘을<br>하루 한마디로 챙겨드려요</h1><p class="sub" style="margin-top:12px">습관을 바꾸라고 하지 않아요. 지금 생활에서 가장 부담 없는 한 걸음을 찾아요.</p><div class="grow"></div><p class="fine" style="margin-bottom:14px">잠이 부족했는지 같은 기록은 이 휴대폰 안에만 저장됩니다. 진단이나 치료를 위한 앱이 아닙니다.</p><button class="main" id="go">동의하고 시작하기</button></div></main>`);
  on("#go", async () => { await db.add("consent", { version: CONSENT, item: "local_wellness_log", granted: true, ...stamp() }); goal(); });
}
function goal(edit) {
  page(`<main><div class="pad"><h1>요즘 가장 이루고 싶은 것 하나만 알려주세요</h1><p class="sub" style="margin:10px 0 22px">건강이 아니어도 됩니다.</p><label>이루고 싶은 것<input type="text" id="g" maxlength="14" value="${esc(draft.goal)}" placeholder="예: 사업 준비"></label><div class="chips" style="margin-top:12px">${GOALS.map(g => `<button data-g="${g}">${g}</button>`).join("")}</div><div class="grow"></div><button class="main" id="n">${edit ? "저장" : "다음"}</button></div></main>`);
  const i = root.querySelector("#g"), mark = () => root.querySelectorAll("[data-g]").forEach(b => b.classList.toggle("on", b.dataset.g === i.value));
  on("[data-g]", b => { i.value = b.dataset.g; mark(); }); i.addEventListener("input", mark); mark();
  on("#n", () => { draft.goal = i.value.trim() || "하고 싶은 일"; edit ? saveProfile() : rhythm(); });
}
function rhythm(edit) {
  const f = (t, k) => `<label>${t}<input type="time" data-t="${k}" value="${draft[k]}"></label>`;
  page(`<main><div class="pad">${edit ? "" : '<button class="plain" id="b">이전</button>'}<h1>하루가 언제 시작하고 끝나나요?</h1><p class="sub" style="margin:10px 0 22px">낮이든 밤이든 괜찮아요. 일어난 때를 하루의 시작으로 볼게요.</p><div class="stack" style="gap:16px">${f("보통 일어나는 때", "wake")}${f("일과가 시작하는 때", "start")}${f("일과가 끝나는 때", "end")}<div class="row"><span>보통 자는 시간</span><div class="step"><button data-s="-0.5" aria-label="30분 줄이기">−</button><b id="sl"></b><button data-s="0.5" aria-label="30분 늘리기">+</button></div></div></div><div class="grow"></div><button class="main" id="n">${edit ? "저장" : "다음"}</button></div></main>`);
  const sl = () => root.querySelector("#sl").textContent = `${draft.sleep}시간`; sl();
  root.querySelectorAll("[data-t]").forEach(i => i.addEventListener("change", () => { if (i.value) draft[i.dataset.t] = i.value; }));
  on("[data-s]", b => { draft.sleep = Math.max(4, Math.min(11, draft.sleep + +b.dataset.s)); sl(); });
  on("#b", () => goal()); on("#n", () => edit ? saveProfile() : ask(0));
}
function ask(n) {
  const [k, t, a, b] = QS[n];
  page(`<main><div class="pad"><button class="plain" id="b">이전</button><p class="fine">${n + 1} / ${QS.length}</p><h1 style="margin-top:4px">${t}</h1><div class="grow"></div><div class="two pair"><button data-v="a">${a}</button><button data-v="b">${b}</button></div><div class="grow"></div></div></main>`);
  on("#b", () => n ? ask(n - 1) : rhythm()); on("[data-v]", e => { draft.answers[k] = e.dataset.v; n + 1 < QS.length ? ask(n + 1) : saveProfile(); });
}
async function saveProfile() { await db.add("profile", { ...draft, answers: { ...draft.answers }, ...stamp() }); tab = "today"; render(); }

// ---------- 하루 ----------
async function load() {
  const [profiles, states, sugg, resp] = await Promise.all(["profile", "day_state", "suggestion", "response"].map(t => db.all(t)));
  const profile = profiles.at(-1); if (!profile) return null;
  const today = E.dayOf(now(), profile), of = (s, ...ty) => resp.find(r => r.suggestion_id === s.id && ty.includes(r.type));
  const mine = sugg.filter(s => s.day === today.key), state = states.filter(s => s.day === today.key).at(-1);
  const accepted = sugg.filter(s => of(s, "accept"));
  const days = new Map(); for (const s of sugg) { if (!days.has(s.day)) days.set(s.day, []); days.get(s.day).push(s); }
  const w = E.replay(profile.answers, sugg, resp, byId), refused = mine.filter(s => of(s, "refuse")).map(s => ({ action: byId.get(s.action_id), slot: s.slot }));
  const pending = accepted.filter(s => !of(s, "done", "not_done")).at(-1);
  const answered = [...days.values()].filter(l => l.some(s => of(s, "accept", "refuse"))).length;
  return { profile, today, sugg, resp, of, mine, state, accepted, days, w, refused, pending, answered,
    note: resp.filter(r => r.note && [...days.keys()].filter(k => k !== today.key).at(-1) === sugg.find(s => s.id === r.suggestion_id)?.day).at(-1), // 바로 전날 남긴 말만 다시 꺼낸다
    ctx: state && { profile, rel: today.rel, sleep: state.sleep, early: state.early, refused, recent: accepted.map(s => s.action_id), answered } };
}
const render = () => (queue = queue.catch(() => {}).then(draw)); // 겹쳐 그리면 제안이 두 번 만들어질 수 있어 차례로 처리
async function draw() {
  day = await load();
  if (!day) { draft = { goal: "", wake: "07:00", start: "09:00", end: "18:00", sleep: 7, answers: {} }; return welcome(); }
  draft = { ...day.profile, answers: { ...day.profile.answers } }; for (const k of ["id", "seq", "created_at", "simulated", "app_version"]) delete draft[k];
  if (tab === "log") return logView(); if (tab === "voc") return vocView(); if (tab === "set") return settings();
  const p = day.pending;
  if (p && p.day !== day.today.key) return check(p, true);
  if (!day.state) return morning();
  const cur = day.mine.at(-1);
  if (cur && day.of(cur, "accept")) {
    if (day.of(cur, "done", "not_done")) return closed(cur);
    return day.today.rel >= cur.slot_rel ? check(cur) : accepted(cur);
  }
  if (cur && !day.of(cur, "refuse", "expire")) {
    if (day.today.rel <= cur.slot_rel + 30) return offer(cur);
    await respond(cur, "expire"); // 답하기 전에 제안한 때가 지나갔다
  }
  if (day.refused.length >= 3) return rest("오늘은 아무것도 안 해도 돼요.", "싫다고 하신 것들은 기억해 둘게요. 다음엔 다르게 골라볼게요.");
  const s = E.choose(actions, day.w, day.ctx);
  if (!s) return rest("오늘은 이만 쉬어요.", "남은 시간에 권할 만한 것이 없어요. 내일 다시 골라볼게요.");
  const t = E.slotTimes(day.profile)[s.slot];
  await db.add("suggestion", { day: day.today.key, attempt: day.refused.length + 1, action_id: s.action.id, slot: s.slot, slot_rel: t, policy: s.policy, propensity: s.propensity, score: s.score,
    candidates: s.candidates.map(c => [c.action.id, c.slot, c.score]), reason: E.reason(s, day.ctx, day.w, day.note?.note), engine_version: E.ENGINE_VERSION, catalog_version: catalog.version, ...stamp() });
  return draw();
}
const mood = () => day.state && day.state.sleep !== "ok" ? "tired" : "ok";
function morning() {
  shell(`${scene(day.profile, day.today.rel, "ok")}<div class="pad"><h1>지난 잠은 어땠나요?</h1><label class="row" style="margin-top:18px"><span>다음 날 중요한 일정이 일러요</span><input type="checkbox" class="switch" id="early"></label><div class="grow"></div><div class="stack"><button data-v="ok">평소만큼 잤어요</button><button data-v="short">조금 덜 잤어요</button><button data-v="very_short">많이 못 잤어요</button></div></div>`);
  on("[data-v]", async e => { await db.add("day_state", { day: day.today.key, sleep: e.dataset.v, early: root.querySelector("#early").checked, ...stamp() }); render(); });
}
const respond = (s, type, note) => db.add("response", { suggestion_id: s.id, type, note: note || null, ...stamp() });
function offer(s) {
  const a = byId.get(s.action_id);
  shell(`${scene(day.profile, day.today.rel, mood(), s.slot_rel)}<div class="pad"><p class="say">${esc(E.sentence(a, s.slot, day.profile.goal, day.profile.answers.tone))}</p><p class="sub">${esc(s.reason)}</p><p class="fine" style="margin-top:6px">${a.minutes}분 정도 걸려요</p><div class="grow"></div><div class="two"><button id="no">이건 싫어</button><button class="main" id="yes">할게</button></div></div>`);
  on("#yes", async () => { await respond(s, "accept"); if (!offset) N.remind(day.today.wakeAt + s.slot_rel * 60000, E.actionName(a, day.profile.goal)).catch(() => {}); render(); });
  on("#no", async () => { await respond(s, "refuse"); render(); });
}
function accepted(s) {
  const a = byId.get(s.action_id);
  shell(`${scene(day.profile, day.today.rel, "joy", s.slot_rel)}<div class="pad"><p class="say">좋아요. ${E.clock(E.toMin(day.profile.wake) + s.slot_rel)}쯤 만나요.</p><p class="sub">${esc(E.actionName(a, day.profile.goal))}</p><div class="grow"></div><button id="early">벌써 했어요</button></div>`);
  on("#early", async () => { await respond(s, "done"); N.cancelReminders().catch(() => {}); render(); });
}
function check(s, past) {
  const a = byId.get(s.action_id);
  shell(`${scene(day.profile, day.today.rel, "ok")}<div class="pad"><p class="say">${past ? "지난번에 고른 " : ""}${esc(E.actionName(a, day.profile.goal))}, 해보셨어요?</p><p class="sub">못 했어도 괜찮아요. 맞는 방법을 찾는 데 쓸게요.</p><div class="grow"></div><label>한마디 남기기 (안 써도 돼요)<input type="text" id="m" maxlength="30"></label><div class="two" style="margin-top:12px"><button data-v="not_done">못 했어요</button><button class="main" data-v="done">했어요</button></div></div>`);
  on("[data-v]", async e => { await respond(s, e.dataset.v, root.querySelector("#m").value.trim()); render(); });
}
function closed(s) {
  const ok = day.of(s, "done");
  shell(`${scene(day.profile, day.today.rel, ok ? "joy" : "ok")}<div class="pad"><p class="say">${ok ? "해냈네요. 오늘 할 일은 끝났어요." : "알려줘서 고마워요. 오늘은 이걸로 충분해요."}</p><p class="sub">${E.clock(E.toMin(day.profile.wake))}에 새 하루가 시작되면 다시 만나요.</p></div>`);
}
function rest(t, d) { shell(`${scene(day.profile, day.today.rel, "ok")}<div class="pad"><p class="say">${t}</p><p class="sub">${d}</p></div>`); }

// ---------- 기록 ----------
function logView() {
  const keys = [...day.days.keys()].sort(), info = k => {
    const l = day.days.get(k), s = l.find(x => day.of(x, "accept")); if (!s) return l.length >= 3 && l.every(x => day.of(x, "refuse")) ? ["rest", "쉼", null] : ["", "답 없음", l.at(-1)];
    return day.of(s, "done") ? ["done", "함", s] : day.of(s, "not_done") ? ["miss", "못 함", s] : ["miss", "아직", s];
  };
  const ev = E.evidence(day.sugg, day.resp), when = s => s === "pre" ? `${esc(day.profile.goal)} 시작하기 전에` : E.SLOT[s];
  shell(`<div class="pad"><h1>기록</h1>${keys.length ? `<section class="sec"><h2>최근 4주</h2><div class="days">${keys.slice(-28).map(x => `<i class="${info(x)[0]}" title="${x} ${info(x)[1]}">${+x.slice(8)}</i>`).join("")}</div><div class="key"><span><b class="d"></b>함</span><span><b></b>고르고 못 함</span><span><b class="r"></b>쉼</span></div></section><section class="sec"><h2>언제 잘 되나요</h2>${ev.length ? `<ul style="margin-top:4px">${ev.map(e => `<li><span>${when(e.slot)}<br><span class="fine">${e.n < E.ENOUGH ? `아직 몰라요. ${E.ENOUGH - e.n}번 더 해보면 짐작할 수 있어요` : e.done / e.n >= 0.8 ? "잘 맞는 때 같아요" : e.done / e.n <= 0.4 ? "잘 안 맞는 때 같아요" : "반반이에요"}</span></span><span>${e.n}번 중 ${e.done}번</span></li>`).join("")}</ul>` : '<p class="sub" style="margin-top:8px">“했어요”나 “못 했어요”를 누르면 여기에 쌓여요.</p>'}</section><section class="sec"><h2>지난 한마디</h2><ul style="margin-top:4px">${keys.slice(-10).reverse().map(x => { const i = info(x); return `<li><span>${i[2] ? esc(E.actionName(byId.get(i[2].action_id), day.profile.goal)) : "아무것도 안 한 날"}</span><span>${i[1]}</span></li>`; }).join("")}</ul></section>` : '<p class="sub" style="margin-top:10px">첫 한마디를 받으면 여기에 쌓여요.</p>'}</div>`);
}
// ---------- 불편함 ----------
const SCREEN = { today: "오늘", log: "기록", set: "설정", voc: "불편함" };
async function vocView() {
  const list = V.vocList(await db.all("voc"), await db.all("voc_event")), open = list.filter(v => !v.solved), unsent = open.filter(v => !v.sent), solved = list.filter(v => v.solved), top = V.counts(open);
  const row = v => `<li><span>${V.VOC_KIND[v.kind]}${v.text ? `<br><span class="sub">${esc(v.text)}</span>` : ""}<br><span class="fine">${v.day} ${v.screen}, ${v.app_version} 버전${v.sent ? ", 보냄" : ""}${!v.solved && v.app_version !== VERSION ? ". 새 버전에서 확인해 주세요" : ""}</span></span><button class="mini" data-id="${v.id}" data-to="${v.solved ? "reopened" : "solved"}">${v.solved ? "다시 불편해요" : "해결됐어요"}</button></li>`;
  shell(`<div class="pad"><h1>무엇이 불편했나요?</h1><p class="sub" style="margin-top:8px">하나만 누르면 바로 남아요. ${SCREEN[from]} 화면에서 온 것도 함께 적어둘게요.</p><label style="margin-top:18px">자세히 (안 써도 돼요)<input type="text" id="vt" maxlength="100"></label><div class="chips" style="margin-top:12px">${Object.entries(V.VOC_KIND).map(([k, t]) => `<button data-k="${k}">${t}</button>`).join("")}</div><p class="fine" id="vm" role="status" style="min-height:20px;margin:10px 0 8px"></p>
${open.length ? `<section class="sec"><h2>아직 불편한 것 ${open.length}건</h2><p class="sub">가장 많은 이유는 “${V.VOC_KIND[top[0][0]]}” ${top[0][1]}건이에요.</p><ul>${open.map(row).join("")}</ul></section><section class="sec stack"><h2>고쳐달라고 보내기</h2><button class="main" id="cp">모두 복사하기</button>${unsent.length ? `<button id="gh">GitHub에 ${unsent.length}건 보내기</button>` : ""}<p class="fine">저장소가 공개 상태면 GitHub에 보낸 글을 누구나 볼 수 있어요.</p></section>` : ""}${solved.length ? `<section class="sec"><h2>해결된 것 ${solved.length}건</h2><ul>${solved.map(row).join("")}</ul></section>` : ""}</div>`);
  const mark = (id, type) => db.add("voc_event", { voc_id: id, type, ...stamp() }), say = t => { root.querySelector("#vm").textContent = t; };
  on("[data-k]", async b => {
    const s = day.mine.at(-1);
    await db.add("voc", { kind: b.dataset.k, text: root.querySelector("#vt").value.trim() || null, screen: SCREEN[from], day: day.today.key, suggestion_id: s?.id || null, context: s ? byId.get(s.action_id).name.replace("{g}", "목표") : null, ...stamp() });
    await draw(); say(`“${V.VOC_KIND[b.dataset.k]}” 남겼어요.`);
  });
  on("[data-id]", async b => { await mark(b.dataset.id, b.dataset.to); await draw(); });
  on("#cp", async () => { const ok = await N.copy(V.vocText(open)); const b = root.querySelector("#cp"); b.textContent = ok ? "복사했어요. 대화창에 붙여 넣으세요" : "복사하지 못했어요. 다시 눌러주세요"; });
  on("#gh", async () => { const { url, items } = V.issueUrl(unsent, day.today.key); window.open(url, "_blank"); for (const v of items) await mark(v.id, "sent"); await draw(); });
}
// ---------- 설정 ----------
async function settings() {
  const n = await N.notifyStatus().catch(() => "web"), p = day.profile, cur = day.mine.at(-1), wait = cur && day.of(cur, "accept") && !day.of(cur, "done", "not_done") && day.today.rel < cur.slot_rel;
  shell(`<div class="pad"><h1>설정</h1><section class="sec stack"><h2>나의 하루</h2><p class="sub">${esc(p.goal)}. ${esc(p.wake)}에 일어나고, 일과는 ${esc(p.start)}부터 ${esc(p.end)}까지예요.</p><div class="two"><button id="eg">목표 바꾸기</button><button id="er">시간 바꾸기</button></div></section>
<section class="sec stack"><h2>알림</h2><p class="sub">${n === "granted" ? "고른 시간에 하루 한 번만 알려요." : n === "web" ? "알림은 휴대폰에 설치한 앱에서만 울려요." : "알림이 꺼져 있어요."}</p>${n === "granted" || n === "web" ? "" : '<button id="nt">알림 켜기</button>'}</section>
<section class="sec stack"><h2>내 기록</h2><p class="sub">${db.persistent ? "이 휴대폰 안에만 있어요. 앱을 지우면 함께 사라져요." : "지금은 미리보기라 창을 닫으면 사라져요."} 내보낼 때는 직접 쓴 글을 빼요.</p><button id="ex">기록 내보내기</button><button id="rm">모두 지우기</button></section>
<section class="sec stack"><h2>제안을 고르는 방법</h2><p class="sub">3일이 지나면 열 번 중 세 번쯤은 무작위로 골라요. 맞춤이 정말 도움이 되는지 비교하기 위해서예요.</p></section>
<section class="sec stack"><h2>시험 도구</h2><p class="sub">${offset ? `지금 앱의 시각은 ${E.dateKey(new Date(now()))} ${E.clock(new Date(now()).getHours() * 60 + new Date(now()).getMinutes())}이에요.` : "기다리지 않고 며칠 뒤를 미리 볼 수 있어요."}</p>${wait ? '<button id="t1">고른 시각으로 가기</button>' : ""}<button id="t2">다음 날 아침으로 가기</button>${offset ? '<button id="t0">시험 기록 지우고 돌아오기</button>' : ""}</section><p class="fine">버전 ${VERSION}</p></div>`);
  const jump = async t => { offset = t - Date.now(); await db.set("offset", offset); tab = "today"; render(); };
  on("#eg", () => goal(true)); on("#er", () => rhythm(true)); on("#nt", async () => { await N.askNotify(); render(); });
  on("#ex", async b => { try { await N.saveFile(`hanmadi-${(await db.get("user_id")).slice(0, 8)}-${E.dateKey(new Date())}.json`, JSON.stringify(await exportData(db, VERSION), null, 1)); } catch (e) { if (!/cancel/i.test(e?.message || "")) b.textContent = "내보내지 못했어요. 다시 눌러주세요"; } });
  on("#rm", async b => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "되돌릴 수 없어요. 한 번 더 누르면 지워요"; return; } await N.cancelReminders().catch(() => {}); offset = 0; await db.clear(); db = await openDb(); tab = "today"; render(); });
  on("#t1", () => jump(day.today.wakeAt + cur.slot_rel * 60000 + 60000));
  on("#t2", () => { const d = new Date(day.today.wakeAt); d.setDate(d.getDate() + 1); jump(d.getTime() + 60000); });
  on("#t0", async () => { offset = 0; await db.set("offset", 0); await db.removeSimulated(); tab = "today"; render(); });
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && day && tab === "today" && !root.querySelector("input[type=text]") && root.querySelector("nav")) render(); });
(async () => { db = await openDb(); offset = (await db.get("offset")) || 0; await render(); })().catch(e => { page('<main><div class="pad"><h1>앱을 열지 못했어요</h1><p class="sub">앱을 껐다가 다시 열어주세요.</p></div></main>'); console.error(e); });
