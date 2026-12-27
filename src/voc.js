// 불편함 기록. 상태는 고쳐 쓰지 않고 voc_event를 쌓아 계산한다.
export const VOC_KIND = { plain: "뻔해요", mismatch: "나랑 안 맞아요", pointless: "의미를 모르겠어요", same: "매일 똑같아요", hard: "쓰기 번거로워요", broken: "작동이 이상해요", etc: "그 밖에" };
export const REPO = "https://github.com/tkdwo1224-cmd/helping-day";
const MAX_URL = 6000;
export function vocList(voc, events) {
  return voc.map(v => {
    const mine = events.filter(e => e.voc_id === v.id), last = mine.filter(e => e.type !== "sent").at(-1);
    return { ...v, sent: mine.some(e => e.type === "sent"), solved: last?.type === "solved" };
  }).reverse();
}
export function counts(list) {
  const m = {}; for (const v of list) m[v.kind] = (m[v.kind] || 0) + 1;
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}
const line = v => `- [${v.solved ? "x" : " "}] **${VOC_KIND[v.kind]}** ${v.text ? v.text.replace(/\s+/g, " ") + " " : ""}(${v.day}, ${v.screen}${v.context ? ", " + v.context : ""}, v${v.app_version})`;
export function vocText(list) { return list.map(line).join("\n"); }
// 주소가 너무 길면 열리지 않으므로 들어가는 만큼만 담고, 담은 것만 돌려준다.
export function issueUrl(list, date) {
  const make = l => `${REPO}/issues/new?labels=voc&title=${encodeURIComponent(`불편함 ${l.length}건 (${date})`)}&body=${encodeURIComponent(vocText(l))}`;
  let items = [...list]; while (items.length > 1 && make(items).length > MAX_URL) items.pop();
  return { url: make(items), items };
}
