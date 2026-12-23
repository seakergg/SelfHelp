// Browser-safe fallback. The Android build replaces this file with the bundled Capacitor adapter.
window.SelfHelpNativeNotifications = window.SelfHelpNativeNotifications || {
  requestPermission: async () => false,
  scheduleReminder: async () => { throw new Error("A natív értesítések csak az Android alkalmazásban érhetők el."); },
  cancelReminder: async () => {},
  testNotification: async () => { throw new Error("A natív tesztértesítés csak az Android alkalmazásban érhető el."); }
};
