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
async function hasPermission() {
  const permission = await LocalNotifications.checkPermissions();
  return permission.display === "granted";
}
function isQuiet(at, start, end) {
  if (!start || !end || start === end) return false;
  const minute = at.getHours() * 60 + at.getMinutes();
  const toMinute = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const a = toMinute(start), b = toMinute(end);
  return a < b ? minute >= a && minute < b : minute >= a || minute < b;
}
async function scheduleReminder({ id, title, body, dueAt, repeatMinutes, dailyLimit, quietStart, quietEnd }) {
  const granted = await requestPermission();
  if (!granted) throw new Error("Az Android értesítési engedélye nincs megadva.");
  await cancelReminder(id);
  let first = new Date(dueAt);
  if (!Number.isFinite(first.getTime())) throw new Error("Érvénytelen időpont.");
  while (first.getTime() <= Date.now()) first = new Date(first.getTime() + 86400000);
  const interval = Math.max(30, Number(repeatMinutes) || 1440) * 60000;
  const perDay = Math.max(1, Math.min(5, Number(dailyLimit) || 1));
  const notifications = [];
  // Keep a rolling local schedule. It continues while the app is closed; it is refreshed on the next app launch.
  for (let day = 0; day < 7; day++) {
    for (let n = 0; n < perDay; n++) {
      const at = new Date(first.getTime() + day * 86400000 + n * interval);
      if (at.getTime() <= Date.now() || isQuiet(at, quietStart, quietEnd)) continue;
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
async function scheduleSnooze({ id, title, body, minutes = 30 }) {
  const granted = await requestPermission();
  if (!granted) throw new Error("Az Android értesítési engedélye nincs megadva.");
  await LocalNotifications.schedule({ notifications: [{
    id: stableId(id, 999999), title, body, channelId,
    schedule: { at: new Date(Date.now() + Math.max(5, Number(minutes) || 30) * 60000), allowWhileIdle: true },
    extra: { reminderId: String(id) }
  }] });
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
window.SelfHelpNativeNotifications = { requestPermission, hasPermission, scheduleReminder, scheduleSnooze, cancelReminder, testNotification };
