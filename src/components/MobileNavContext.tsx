import React, { createContext, useContext } from "react";
import { Menu } from "lucide-react";
import type { MobileNavMode } from "../lib/mobileNavModePref";

export interface MobileNavContextValue {
  navMode: MobileNavMode;
  showMobileHeader: boolean;
  shouldShowInViewHeader: boolean;
  openDrawer: () => void;
}

const MobileNavContext = createContext<MobileNavContextValue>({
  navMode: "bottom-bar",
  showMobileHeader: false,
  shouldShowInViewHeader: false,
  openDrawer: () => {},
});

export const MobileNavProvider: React.FC<{
  value: MobileNavContextValue;
  children: React.ReactNode;
}> = ({ value, children }) => (
  <MobileNavContext.Provider value={value}>
    {children}
  </MobileNavContext.Provider>
);

export function useMobileNav(): MobileNavContextValue {
  return useContext(MobileNavContext);
}

export const MobileNavDrawerTrigger: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  const { shouldShowInViewHeader, openDrawer } = useMobileNav();
  if (!shouldShowInViewHeader) return null;

  return (
    <button
      type="button"
      onClick={openDrawer}
      className={`lg:hidden h-8 w-8 -ml-1 flex items-center justify-center rounded-lg shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer ${className}`}
      style={{ color: "var(--text-primary)" }}
      aria-label="Open navigation menu"
      title="Menu"
    >
      <Menu className="w-5 h-5" />
    </button>
  );
};
