// 휴대폰 기능. 웹 미리보기에서는 조용히 건너뛴다.
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { Share } from "@capacitor/share";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
export const isApp = Capacitor.isNativePlatform();
export async function notifyStatus() { return isApp ? (await LocalNotifications.checkPermissions()).display : "web"; }
export async function askNotify() { return isApp ? (await LocalNotifications.requestPermissions()).display : "web"; }
export async function remind(at, body) {
  if (!isApp || at <= Date.now()) return false;
  if (await notifyStatus() !== "granted" && await askNotify() !== "granted") return false;
  await cancelReminders();
  await LocalNotifications.schedule({ notifications: [{ id: 1, title: "오늘의 한마디", body, schedule: { at: new Date(at), allowWhileIdle: true } }] });
  return true;
}
export async function cancelReminders() { if (isApp) await LocalNotifications.cancel({ notifications: [{ id: 1 }] }); }
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래 방법으로 한 번 더 */ }
  const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { t.remove(); }
}
export async function saveFile(name, text) {
  if (!isApp) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000); return;
  }
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: name, files: [uri] });
}
