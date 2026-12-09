import { Capacitor } from "@capacitor/core";
import { registerSW } from "virtual:pwa-register";

let registered = false;

export function initPwaServiceWorker(): void {
  if (registered) return;
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (Capacitor.isNativePlatform()) return;

  registered = true;

  const updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const checkUpdate = () => {
        if (typeof navigator !== "undefined" && !navigator.onLine) return;
        void registration.update().catch(() => {
          // Ignore transient offline update check errors
        });
      };

      window.setInterval(checkUpdate, 60 * 60 * 1000);
      window.addEventListener("online", checkUpdate);
    },
    onNeedRefresh() {
      void updateSW(true);
    },
  });
}
