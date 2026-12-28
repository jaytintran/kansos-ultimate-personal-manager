export type MobileNavMode = "bottom-bar" | "top-drawer";

const MOBILE_NAV_MODE_KEY = "kanso_mobile_nav_mode_v1";
const MOBILE_NAV_MODE_EVENT = "kanso-mobile-nav-mode-change";

export function loadMobileNavMode(): MobileNavMode {
  try {
    const raw = localStorage.getItem(MOBILE_NAV_MODE_KEY);
    return raw === "top-drawer" ? "top-drawer" : "bottom-bar";
  } catch {
    return "bottom-bar";
  }
}

export function saveMobileNavMode(mode: MobileNavMode): MobileNavMode {
  try {
    if (mode === "top-drawer") {
      localStorage.setItem(MOBILE_NAV_MODE_KEY, "top-drawer");
    } else {
      localStorage.removeItem(MOBILE_NAV_MODE_KEY);
    }
    window.dispatchEvent(new CustomEvent(MOBILE_NAV_MODE_EVENT));
  } catch {
    // Ignore storage errors
  }
  return mode;
}

export function subscribeMobileNavMode(
  listener: (mode: MobileNavMode) => void,
): () => void {
  const handleSync = () => listener(loadMobileNavMode());
  window.addEventListener(MOBILE_NAV_MODE_EVENT, handleSync);
  window.addEventListener("storage", handleSync);
  return () => {
    window.removeEventListener(MOBILE_NAV_MODE_EVENT, handleSync);
    window.removeEventListener("storage", handleSync);
  };
}
