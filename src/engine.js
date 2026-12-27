// 제안 엔진. 화면이나 저장소를 모르는 순수 함수만 둔다.
// 모든 시각은 "일어난 뒤 몇 분"으로 다룬다. 낮밤과 직업을 가정하지 않는다.
export const DAY = 1440, EXPLORE = 0.3, EXPLORE_AFTER = 3, NO_REPEAT = 5, ENGINE_VERSION = "rules-1";
export const SLOT = { wake: "일어나서 바로", go: "나가는 길에", mid: "중간에 쉴 때", after: "일과가 끝나면 바로", pre: "시작하기 전에", wind: "잠들기 한 시간 전에" };
export const KIND = { move: "몸 움직이기", rest: "쉬기", care: "먹고 마시기", step: "목표 한 걸음", sleep: "잠 준비" };
const BOUNDARY = 120; // 정한 기상 시각보다 2시간 일찍 일어나도 새 하루로 본다

export const toMin = s => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
export const clock = m => { m = ((Math.round(m) % DAY) + DAY) % DAY; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
const pad = n => String(n).padStart(2, "0");
export const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 지금이 어느 하루에 속하는지. 새벽 4시에 끝나는 사람의 새벽 3시는 전날이다.
export function dayOf(now, p) {
  const w = toMin(p.wake), d = new Date(now);
  let wakeAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, w);
  if (now < wakeAt.getTime() - BOUNDARY * 60000) wakeAt = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 0, w);
  const next = new Date(wakeAt.getFullYear(), wakeAt.getMonth(), wakeAt.getDate() + 1, 0, w);
  if (now >= next.getTime() - BOUNDARY * 60000) wakeAt = next;
  return { key: dateKey(wakeAt), wakeAt: wakeAt.getTime(), rel: Math.round((now - wakeAt.getTime()) / 60000) };
}
export function slotTimes(p) {
  const w = toMin(p.wake), rel = t => (toMin(t) - w + DAY) % DAY;
  const start = rel(p.start); let end = rel(p.end); if (end <= start) end += DAY;
  const bed = (24 - p.sleep) * 60, wind = bed - 60, cut = x => Math.max(20, Math.min(x, wind - 20));
  return { wake: 10, go: cut(start - 30), mid: cut((start + end) / 2), after: cut(end + 10), pre: cut(end + 90), wind, bed };
}
export function startWeights(q) {
  const w = { kind: {}, slot: {}, load: { 1: 0, 2: 0, 3: 0 }, social: q.with === "b" ? 0.8 : -2.5 };
  for (const k in KIND) w.kind[k] = 0;
  for (const k in SLOT) w.slot[k] = 0;
  if (q.size === "a") { w.load[1] = 0.8; w.load[3] = -0.8; } else { w.load[2] = 0.5; w.load[3] = 0.5; }
  w.kind[q.body === "a" ? "move" : "rest"] = 1;
  for (const s of q.when === "a" ? ["wake", "go"] : ["after", "pre"]) w.slot[s] = 0.8;
  return w;
}
const DELTA = { accept: 0.6, refuse: -0.7, done: 0.5, not_done: -0.4 };
const clamp = x => Math.max(-3, Math.min(3, x));
// 성향은 저장하지 않고 기록에서 매번 다시 계산한다. 규칙을 바꾸면 과거 기록에도 바로 적용된다.
export function replay(q, suggestions, responses, byId) {
  const w = startWeights(q), sug = new Map(suggestions.map(s => [s.id, s]));
  for (const r of responses) {
    const s = sug.get(r.suggestion_id), a = s && byId.get(s.action_id), d = DELTA[r.type];
    if (!a || !d) continue;
    w.kind[a.kind] = clamp(w.kind[a.kind] + d);
    w.slot[s.slot] = clamp(w.slot[s.slot] + d);
    w.load[a.load] = clamp(w.load[a.load] + d * 0.5);
    if (a.social) w.social = clamp(w.social + d * 0.5);
  }
  return w;
}
// 1단계: 상태에 맞지 않는 행동을 뺀다. 거부감보다 안전이 먼저다.
export function allowed(a, slot, c) {
  const rel = slotTimes(c.profile)[slot], h = ((toMin(c.profile.wake) + rel) % DAY) / 60;
  if (rel < c.rel - 5) return false;                                  // 이미 지난 때
  if (a.outdoor && (h >= 22 || h < 6)) return false;                  // 늦은 밤과 새벽의 바깥 행동
  if (c.sleep !== "ok" && a.load === 3) return false;                 // 잠이 부족한 날의 힘든 행동
  if (c.sleep === "very_short" && a.load > 1 && a.kind !== "sleep") return false;
  if (c.early && a.load === 3) return false;
  return true;
}
function benefit(a, c) {
  const short = c.sleep !== "ok"; let b = 1;
  if (short && (a.kind === "rest" || a.kind === "sleep")) b += 1.4;
  if (short && a.kind === "step") b -= 0.4;
  if (!short && (a.kind === "move" || a.kind === "step")) b += 0.7;
  if (!short && a.kind === "sleep") b -= 0.5;
  if (c.early && a.kind === "sleep") b += 1.2;
  return b;
}
// 2단계: 남은 것에 점수를 매긴다. c.recent는 최근에 받아들인 행동, c.refused는 오늘 거절한 제안.
export function candidates(actions, w, c) {
  const last = c.refused[c.refused.length - 1], out = [], recent = c.recent.slice(-NO_REPEAT);
  const byId = new Map(actions.map(a => [a.id, a])), lastKinds = c.recent.slice(-2).map(id => byId.get(id)?.kind);
  for (const a of actions) {
    if (recent.includes(a.id) || c.refused.some(r => r.action.id === a.id)) continue;
    if (last && (a.load > last.action.load || a.minutes > last.action.minutes)) continue; // 거절 뒤에는 더 힘들지 않게
    for (const slot of a.slots) {
      if (!allowed(a, slot, c)) continue;
      let v = benefit(a, c) + w.kind[a.kind] + w.slot[slot] + w.load[a.load] + (a.social ? w.social : 0);
      lastKinds.forEach((k, i) => { if (k === a.kind) v -= i === lastKinds.length - 1 ? 1.8 : 0.9; });
      if (c.refused.some(r => r.action.kind === a.kind)) v -= 1;
      if (c.refused.some(r => r.slot === slot)) v -= 0.6;
      out.push({ action: a, slot, score: Math.round(v * 100) / 100 });
    }
  }
  return out.sort((x, y) => y.score - x.score);
}
// 3단계: 고른다. 첫 제안의 30%는 무작위로 골라 맞춤의 효과를 비교할 수 있게 한다.
export function choose(actions, w, c, rnd = Math.random) {
  const list = candidates(actions, w, c); if (!list.length) return null;
  const canExplore = !c.refused.length && c.answered >= EXPLORE_AFTER;
  const random = canExplore && rnd() < EXPLORE;
  const pick = random ? list[Math.floor(rnd() * list.length)] : list[0];
  const e = canExplore ? EXPLORE : 0;
  return { ...pick, policy: random ? "random" : "best", propensity: Math.round(((pick === list[0] ? 1 - e : 0) + e / list.length) * 1e4) / 1e4, candidates: list };
}
// 기록 화면의 근거. 고른 제안 가운데 답이 나온 것만 센다.
export const ENOUGH = 5;
export function evidence(suggestions, responses) {
  const did = new Map(responses.filter(r => r.type === "done" || r.type === "not_done").map(r => [r.suggestion_id, r.type === "done"])), m = {};
  for (const s of suggestions) if (did.has(s.id)) { const e = m[s.slot] ??= { slot: s.slot, n: 0, done: 0 }; e.n++; e.done += did.get(s.id); }
  return Object.values(m).sort((a, b) => b.n - a.n || b.done - a.done);
}
export function actionName(a, goal) { return a.name.replace("{g}", goal); }
export function sentence(a, slot, goal, tone) {
  const when = slot === "pre" ? `${goal} ${SLOT.pre}` : SLOT[slot], n = actionName(a, goal);
  return tone === "b" ? `${when} ${n}. 이것만 하세요.` : `${when} ${n}, 어때요?`;
}
export function reason(s, c, w, note) {
  if (c.refused.length) return "알겠어요. 더 힘들지 않은 걸로 바꿨어요.";
  if (s.policy === "random") return "오늘은 새로운 것도 한번 골라봤어요.";
  if (c.sleep !== "ok") return "잠이 부족한 날이라 가볍게 골랐어요.";
  if (c.early && s.action.kind === "sleep") return "다음 날 일정이 일러서 잠을 먼저 챙겼어요.";
  if (note) return `지난번에 “${note}” 하고 남기셨죠. 기억하고 있어요.`;
  if (c.answered >= 3 && w.slot[s.slot] >= 1.5) return "이때 제안을 잘 받아주셔서 이 시간으로 골랐어요.";
  return { move: "몸을 조금 움직이면 시작이 수월할 수 있어요.", rest: "쉬어야 이어서 할 힘이 남아요.", care: "작지만 바로 할 수 있어요.", step: "작게 시작하면 이어가기 쉬워요.", sleep: "잘 자야 다음 날 쓸 힘이 생겨요." }[s.action.kind];
}
