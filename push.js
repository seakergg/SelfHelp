(function () {
  "use strict";
  const API = "https://byjgizbdkatasysihsgv.supabase.co/functions/v1/selfhelp-reminders";
  const STORAGE = "selfhelp-push-device-v1";
  const NATIVE_REMINDERS = "selfhelp-native-reminders-v1";
  let device = null;
  let nativeScheduleRefreshed = false;
  const nativeNotifications = window.SelfHelpNativeNotifications;
  const isNativeAndroid = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  try { device = JSON.parse(localStorage.getItem(STORAGE) || "null"); } catch (_) {}

  const esc = value => String(value == null ? "" : value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
  function status(message, error) {
    ["#pushStatus", "#pushOnboardingStatus"].forEach(selector => {
      const el = document.querySelector(selector);
      if (el) {
        el.textContent = message;
        el.classList.toggle("error", !!error);
      }
    });
  }
  function markPushEnabled() {
    localStorage.setItem("selfhelp-push-enabled", "1");
    document.querySelector("#pushOnboarding")?.classList.add("hidden");
  }
  async function api(action, data = {}) {
    const headers = { "Content-Type": "application/json", "apikey": "sb_publishable_5pwqYGZdwKcJYP2PsDrUKQ_D3nYRDcn" };
    if (device?.token && device?.id) {
      headers.Authorization = "Bearer " + device.token;
      headers["x-selfhelp-device-id"] = device.id;
    }
    const response = await fetch(API, {
      method: "POST", headers, body: JSON.stringify({ action, ...data })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || ("Szerverhiba: " + response.status));
    return result;
  }
  async function ensureDevice() {
    if (device?.id && device?.token) return;
    const result = await api("register");
    device = { id: result.deviceId, token: result.deviceToken };
    localStorage.setItem(STORAGE, JSON.stringify(device));
  }
  function decodeKey(value) {
    const padding = "=".repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  }
  async function enablePush() {
    if (isNativeAndroid) {
      if (!nativeNotifications) throw new Error("A natív értesítési modul nem töltődött be. Indítsd újra az alkalmazást.");
      const granted = await nativeNotifications.requestPermission();
      if (!granted) throw new Error("Az értesítési engedélyt nem kaptuk meg. Androidon: Beállítások → Alkalmazások → SelfHelp → Értesítések → Engedélyezés. Ezután nyisd meg újra ezt az oldalt.");
      markPushEnabled();
      status("Az Android értesítési engedélye aktív ezen az eszközön.");
      await loadReminders();
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      throw new Error("Ez a böngésző nem támogatja a háttérben érkező webes push értesítéseket.");
    }
    const permission = Notification.permission === "granted"
      ? "granted" : await Notification.requestPermission();
    if (permission !== "granted") {
      throw new Error("Az értesítési engedély nincs megadva. Engedélyezd a böngésző vagy az Android beállításaiban.");
    }
    await ensureDevice();
    const registration = await navigator.serviceWorker.ready;
    const config = await api("config");
    if (!config.configured || !config.publicKey) throw new Error("A push-kulcs nincs konfigurálva a szerveren.");
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(config.publicKey)
      });
    }
    await api("subscribe", { subscription: subscription.toJSON(), userAgent: navigator.userAgent });
    markPushEnabled();
    status("A háttérben érkező push értesítés aktív ezen az eszközön.");
    await loadReminders();
  }
  function localDateTimeValue(date) {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }
  function getNativeReminders() {
    try {
      const value = JSON.parse(localStorage.getItem(NATIVE_REMINDERS) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
  }
  function saveNativeReminders(reminders) {
    localStorage.setItem(NATIVE_REMINDERS, JSON.stringify(reminders));
  }
  async function loadReminders() {
    const list = document.querySelector("#pushReminderList");
    if (!list) return;
    if (!isNativeAndroid && (!device?.id || !device?.token)) {
      list.innerHTML = '<p class="gm-muted">A listához előbb kapcsold be a push értesítéseket ezen az eszközön.</p>';
      return;
    }
    try {
      const reminders = isNativeAndroid ? getNativeReminders() : ((await api("list")).reminders || []);
      if (isNativeAndroid && !nativeScheduleRefreshed && await nativeNotifications.hasPermission()) {
        for (const reminder of reminders.filter(item => item.status === "active")) {
          await nativeNotifications.scheduleReminder({
            id: reminder.id, title: reminder.title, body: reminder.body,
            dueAt: reminder.due_at, repeatMinutes: reminder.repeat_minutes,
            dailyLimit: reminder.daily_limit, quietStart: reminder.quiet_start, quietEnd: reminder.quiet_end
          });
        }
        nativeScheduleRefreshed = true;
      }
      if (!reminders.length) {
        list.innerHTML = '<p class="gm-muted">Még nincs emlékeztetőd. Hozz létre egyet fent.</p>';
        return;
      }
      list.innerHTML = reminders.map(reminder => {
        const active = reminder.status === "active";
        const paused = reminder.status === "paused";
        const state = {
          active: "Aktív", paused: "Szüneteltetve", acknowledged: "Nyugtázva", completed: "Teljesítve"
        }[reminder.status] || reminder.status;
        return '<article class="push-reminder">' +
          '<div class="push-reminder-head"><div><b>' + esc(reminder.title) + '</b><small>' +
          esc(reminder.category) + ' · ' + state + '</small></div><span class="push-next">' +
          (active ? 'Következő: ' + esc(new Date(reminder.next_fire_at || reminder.due_at).toLocaleString("hu-HU")) : '') +
          '</span></div><p>' + esc(reminder.body) + '</p><div class="push-actions">' +
          (active ? '<button class="btn ghost" data-action="pause" data-id="' + esc(reminder.id) + '">Szünet</button>' : '') +
          (paused ? '<button class="btn ghost" data-action="resume" data-id="' + esc(reminder.id) + '">Folytatás</button>' : '') +
          (active ? '<button class="btn ghost" data-action="snooze" data-id="' + esc(reminder.id) + '">30 perc halasztás</button>' : '') +
          (active || paused ? '<button class="btn ghost" data-action="acknowledge" data-id="' + esc(reminder.id) + '">Nyugtázás</button>' : '') +
          '<button class="btn danger" data-action="delete" data-id="' + esc(reminder.id) + '">Törlés</button>' +
          '</div></article>';
      }).join("");
    } catch (error) {
      list.innerHTML = '<p class="gm-muted">' + esc(error.message) + '</p>';
      if (/eszközazonosító/i.test(error.message)) {
        device = null;
        localStorage.removeItem(STORAGE);
      }
    }
  }
  async function createReminder(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const title = form.elements.title.value.trim();
    const dueValue = form.elements.dueAt.value;
    if (!title || !dueValue) return;
    if (!isNativeAndroid && (!device?.id || !device?.token)) throw new Error("Előbb kapcsold be a push értesítéseket.");
    if (isNativeAndroid) {
      const granted = await nativeNotifications.requestPermission();
      if (!granted) throw new Error("Az Android értesítési engedélye nincs megadva. Kapcsold be: Beállítások → Alkalmazások → SelfHelp → Értesítések.");
      const reminder = {
        id: crypto.randomUUID(), title, body: title, category: form.elements.category.value,
        due_at: new Date(dueValue).toISOString(), next_fire_at: new Date(dueValue).toISOString(),
        repeat_minutes: Number(form.elements.repeatMinutes.value), daily_limit: Number(form.elements.dailyLimit.value),
        quiet_start: form.elements.quietStart.value, quiet_end: form.elements.quietEnd.value,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Budapest", status: "active"
      };
      const reminders = getNativeReminders();
      reminders.push(reminder);
      saveNativeReminders(reminders);
      const scheduledCount = await nativeNotifications.scheduleReminder({
        id: reminder.id, title, body: title, dueAt: reminder.due_at,
        repeatMinutes: reminder.repeat_minutes, dailyLimit: reminder.daily_limit,
        quietStart: reminder.quiet_start, quietEnd: reminder.quiet_end
      });
      status("Az emlékeztető mentve ezen az eszközön. " + scheduledCount + " Android-értesítés előre beütemezve; az app bezárása nem állítja le őket.");
    } else {
      const registration = await navigator.serviceWorker.ready;
      if (!(await registration.pushManager.getSubscription())) throw new Error("Ezen az eszközön még nincs aktív push-feliratkozás.");
      await api("upsert", {
        title, body: title, category: form.elements.category.value,
        dueAt: new Date(dueValue).toISOString(),
        repeatMinutes: Number(form.elements.repeatMinutes.value),
        dailyLimit: Number(form.elements.dailyLimit.value),
        quietStart: form.elements.quietStart.value,
        quietEnd: form.elements.quietEnd.value,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Budapest"
      });
      status("Az emlékeztető mentve. A szerver percenként ellenőrzi az esedékes értesítéseket.");
    }
    form.reset();
    form.elements.dueAt.value = localDateTimeValue(new Date(Date.now() + 10 * 60000));
    await loadReminders();
  }
  async function handleListAction(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const action = button.dataset.action;
    const id = button.dataset.id;
    if (action === "delete" && !confirm("Biztosan törlöd ezt az emlékeztetőt?")) return;
    button.disabled = true;
    try {
      if (isNativeAndroid) {
        const reminders = getNativeReminders();
        const index = reminders.findIndex(item => item.id === id);
        if (index < 0) throw new Error("Az emlékeztető nem található ezen az eszközön.");
        const reminder = reminders[index];
        if (action === "delete") {
          await nativeNotifications.cancelReminder(id);
          reminders.splice(index, 1);
        } else if (action === "pause") {
          await nativeNotifications.cancelReminder(id);
          reminder.status = "paused";
        } else if (action === "acknowledge") {
          await nativeNotifications.cancelReminder(id);
          reminder.status = "acknowledged";
        } else if (action === "resume") {
          reminder.status = "active";
          await nativeNotifications.scheduleReminder({
            id, title: reminder.title, body: reminder.body, dueAt: reminder.due_at,
            repeatMinutes: reminder.repeat_minutes, dailyLimit: reminder.daily_limit,
            quietStart: reminder.quiet_start, quietEnd: reminder.quiet_end
          });
        } else if (action === "snooze") {
          await nativeNotifications.scheduleSnooze({ id, title: reminder.title, body: reminder.body, minutes: 30 });
        }
        saveNativeReminders(reminders);
      } else {
        await api(action, { id, minutes: 30 });
      }
      status("Az emlékeztető frissítve.");
      await loadReminders();
    } catch (error) {
      status(error.message, true);
      button.disabled = false;
    }
  }
  function install() {
    const nav = document.querySelector("nav");
    const main = document.querySelector("main");
    if (!nav || !main || document.querySelector("#reminders")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.page = "reminders";
    button.textContent = "Emlékeztetők";
    button.addEventListener("click", () => {
      window.show("reminders");
      loadReminders();
    });
    nav.append(button);

    const page = document.createElement("section");
    page.id = "reminders";
    page.className = "page hidden stack";
    page.innerHTML = '<div class="hero"><div class="eyebrow">Valódi háttérértesítések</div>' +
      '<h2>Az app bezárása után is.</h2><p>A szerver ütemezi az emlékeztetőket, a telefon vagy böngésző pedig push értesítésként kapja meg őket. Nem kell nyitva tartanod a SelfHelpet.</p></div>' +
      '<div class="card full push-card"><div class="row"><div><h3>Push értesítések</h3><p class="gm-muted">Eszközönként egyszer kell engedélyezni.</p></div>' +
      '<button class="btn primary" id="pushEnable">Push bekapcsolása</button></div><p id="pushStatus" class="push-status">Még nincs ellenőrizve ezen az eszközön.</p>' +
      '<button class="btn ghost" id="pushTest">Tesztértesítés küldése</button></div>' +
      '<div class="card full"><h3>Új emlékeztető</h3><form id="pushReminderForm" class="stack">' +
      '<input name="title" maxlength="120" placeholder="Mire emlékeztessen?" required>' +
      '<div class="push-form-grid"><label>Első értesítés<input name="dueAt" id="pushDueAt" type="datetime-local" required></label>' +
      '<label>Ismétlés<select name="repeatMinutes"><option value="30">30 percenként</option><option value="60">Óránként</option><option value="180" selected>3 óránként</option><option value="360">6 óránként</option><option value="1440">Naponta</option></select></label>' +
      '<label>Napi maximum<select name="dailyLimit"><option value="1">1</option><option value="2">2</option><option value="3" selected>3</option><option value="4">4</option><option value="5">5</option></select></label>' +
      '<label>Kategória<select name="category"><option>Tanulás</option><option>Házimunka</option><option>Kapcsolatok</option><option selected>Saját idő</option></select></label>' +
      '<label>Csendes idő kezdete<input name="quietStart" type="time" value="22:00"></label>' +
      '<label>Csendes idő vége<input name="quietEnd" type="time" value="07:00"></label></div>' +
      '<p class="gm-muted">A csendes idő alatt nem küld értesítést. Az ismétlés 30 perctől 24 óráig állítható.</p>' +
      '<button class="btn primary" type="submit">Emlékeztető mentése</button></form></div>' +
      '<div class="card full"><h3>Mentett emlékeztetők</h3><div id="pushReminderList" class="push-reminder-list"><p class="gm-muted">Kapcsold be a push értesítéseket a kezdéshez.</p></div></div>';
    main.append(page);

    const home = document.querySelector("#home");
    if (home && !document.querySelector("#pushOnboarding")) {
      const onboarding = document.createElement("div");
      onboarding.id = "pushOnboarding";
      onboarding.className = "card full push-onboarding";
      onboarding.innerHTML = '<div class="row"><div><h3>Ne maradj le az emlékeztetőkről</h3><p class="gm-muted">Engedélyezd az értesítéseket, hogy a SelfHelp akkor is szólhasson, ha bezárod az alkalmazást.</p></div><button class="btn primary" id="pushOnboardingButton" type="button">Értesítések engedélyezése</button></div><p id="pushOnboardingStatus" class="push-status">Ezt egyszer kell beállítanod ezen az eszközön.</p>';
      home.insertBefore(onboarding, home.firstChild);
      if (localStorage.getItem("selfhelp-push-enabled") === "1") onboarding.classList.add("hidden");
      onboarding.querySelector("#pushOnboardingButton").addEventListener("click", async event => {
        const button = event.currentTarget;
        button.disabled = true;
        try { await enablePush(); }
        catch (error) { status(error.message, true); }
        finally { button.disabled = false; }
      });
    }

    const style = document.createElement("style");
    style.textContent = '.push-status{font-size:13px;color:#8de9e2;margin:12px 0}.push-status.error{color:#ffb5b5}.push-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.push-form-grid label{display:grid;gap:5px;color:var(--muted);font-size:12px}.push-reminder-list{display:grid;gap:10px}.push-reminder{padding:14px;border:1px solid var(--line);border-radius:14px;background:#101d31}.push-reminder-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.push-reminder small{display:block;color:var(--muted);font-size:11px;margin-top:4px}.push-reminder p{color:var(--muted);font-size:13px;margin:10px 0}.push-next{font-size:11px;color:#8de9e2;text-align:right}.push-actions{display:flex;gap:7px;flex-wrap:wrap}.push-actions .btn{font-size:12px;padding:7px 10px}.push-card .row,.push-onboarding .row{flex-wrap:wrap}.push-onboarding .gm-muted{max-width:560px;font-size:13px;margin:5px 0}.push-onboarding .row{align-items:center}@media(max-width:600px){.push-form-grid{grid-template-columns:1fr}.push-reminder-head{display:block}.push-next{display:block;text-align:left;margin-top:8px}}';
    document.head.append(style);
    document.querySelector("#pushEnable").addEventListener("click", async () => {
      const button = document.querySelector("#pushEnable");
      button.disabled = true;
      try { await enablePush(); }
      catch (error) { status(error.message, true); }
      finally { button.disabled = false; }
    });
    document.querySelector("#pushTest").addEventListener("click", async () => {
      try {
        if (isNativeAndroid) {
          await nativeNotifications.testNotification();
          status("A tesztértesítés rövidesen megjelenik az Android értesítései között. Az appot be is zárhatod.");
          return;
        }
        await ensureDevice();
        const result = await api("test");
        if (result.sent) status("A teszt push elküldve. Zárd be az appot is, és ellenőrizd az értesítést.");
        else status("A szerver nem talált aktív push-feliratkozást ezen az eszközön.", true);
      } catch (error) { status(error.message, true); }
    });
    document.querySelector("#pushReminderForm").addEventListener("submit", async event => {
      const button = event.submitter;
      if (button) button.disabled = true;
      try { await createReminder(event); }
      catch (error) { status(error.message, true); }
      finally { if (button) button.disabled = false; }
    });
    document.querySelector("#pushReminderList").addEventListener("click", handleListAction);
    document.querySelector("#pushDueAt").value = localDateTimeValue(new Date(Date.now() + 10 * 60000));
    document.querySelectorAll("nav button").forEach(navButton => {
      if (navButton.dataset.page === "reminders") return;
      // The original navigation handler remains untouched.
    });
    if (isNativeAndroid) loadReminders();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", install);
  else install();
  window.addEventListener("load", () => {
    if (new URLSearchParams(location.search).has("reminderId")) {
      window.show("reminders");
      loadReminders();
    }
  });
})();