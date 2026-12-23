import { LocalNotifications } from "@capacitor/local-notifications";

const channelId = "selfhelp-reminders";
async function ensureChannel() {
  await LocalNotifications.createChannel({
    id: channelId,
    name: "SelfHelp emlékeztetők",
    description: "A SelfHelp által ütemezett emlékeztetők",
    importance: 4,
    visibility: 1,
    vibration: true
  });
}
async function requestPermission() {
  await ensureChannel();
  let permission = await LocalNotifications.checkPermissions();
  if (permission.display !== "granted") permission = await LocalNotifications.requestPermissions();
  return permission.display === "granted";
}
function stableId(value, offset) {
  let hash = 2166136261;
  for (const char of String(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return ((hash >>> 0) % 1000000000) + offset;
}
async function scheduleReminder({ id, title, body, dueAt, repeatMinutes, dailyLimit }) {
  const granted = await requestPermission();
  if (!granted) throw new Error("Az Android értesítési engedélye nincs megadva.");
  const first = new Date(dueAt);
  if (!Number.isFinite(first.getTime()) || first.getTime() <= Date.now()) throw new Error("Válassz jövőbeli időpontot.");
  const interval = Math.max(30, Number(repeatMinutes) || 1440) * 60000;
  const perDay = Math.max(1, Math.min(5, Number(dailyLimit) || 1));
  const notifications = [];
  // Keep a rolling local schedule. It continues while the app is closed; it is refreshed on the next app launch.
  for (let day = 0; day < 7; day++) {
    for (let n = 0; n < perDay; n++) {
      const at = new Date(first.getTime() + day * 86400000 + n * interval);
      if (at.getTime() <= Date.now()) continue;
      notifications.push({
        id: stableId(id, day * 10 + n + 1),
        title,
        body,
        channelId,
        schedule: { at, allowWhileIdle: true },
        extra: { reminderId: String(id) }
      });
    }
  }
  if (notifications.length) await LocalNotifications.schedule({ notifications });
  return notifications.length;
}
async function cancelReminder(id) {
  const pending = await LocalNotifications.getPending();
  const ids = pending.notifications.filter(item => String(item.extra?.reminderId) === String(id)).map(item => ({ id: item.id }));
  if (ids.length) await LocalNotifications.cancel({ notifications: ids });
}
async function testNotification() {
  const granted = await requestPermission();
  if (!granted) throw new Error("Az értesítési engedély nincs megadva.");
  await LocalNotifications.schedule({ notifications: [{
    id: 2147483000,
    title: "SelfHelp · Tesztértesítés",
    body: "Az Android értesítései működnek. Az appot most be is zárhatod.",
    channelId,
    schedule: { at: new Date(Date.now() + 2500), allowWhileIdle: true }
  }] });
}
window.SelfHelpNativeNotifications = { requestPermission, scheduleReminder, cancelReminder, testNotification };
