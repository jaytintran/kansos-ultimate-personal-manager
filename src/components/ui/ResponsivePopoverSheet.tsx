import React, { useEffect } from "react";
import { BottomSheet } from "./BottomSheet";

interface ResponsivePopoverSheetProps {
  isOpen: boolean;
  onClose: () => void;
  isMobile: boolean;
  title: string;
  subtitle?: string;
  ariaLabel: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  maxHeightClass?: string;
  desktopClassName: string;
  desktopStyle?: React.CSSProperties;
  desktopBackdrop?: boolean;
  desktopBackdropClassName?: string;
  desktopRole?: React.AriaRole;
  desktopDataNoPreviewPromote?: boolean;
  children: React.ReactNode;
}

/**
 * Renders an anchored floating popover on desktop and the shared slide-up
 * BottomSheet (portaled to document.body) on mobile.
 */
export const ResponsivePopoverSheet: React.FC<ResponsivePopoverSheetProps> = ({
  isOpen,
  onClose,
  isMobile,
  title,
  subtitle,
  ariaLabel,
  headerActions,
  footer,
  maxHeightClass = "max-h-[85dvh]",
  desktopClassName,
  desktopStyle,
  desktopBackdrop = false,
  desktopBackdropClassName = "fixed inset-0 z-30",
  desktopRole = "dialog",
  desktopDataNoPreviewPromote = false,
  children,
}) => {
  useEffect(() => {
    if (!isOpen || isMobile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isMobile, onClose]);

  if (!isOpen) return null;

  if (isMobile) {
    return (
      <BottomSheet
        isOpen={true}
        onClose={onClose}
        title={title}
        subtitle={subtitle}
        ariaLabel={ariaLabel}
        headerActions={headerActions}
        footer={footer}
        maxHeightClass={maxHeightClass}
      >
        <div className="p-4">{children}</div>
      </BottomSheet>
    );
  }

  return (
    <>
      {desktopBackdrop && (
        <div
          className={desktopBackdropClassName}
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <div
        role={desktopRole}
        aria-label={ariaLabel}
        data-no-preview-promote={desktopDataNoPreviewPromote ? "true" : undefined}
        className={desktopClassName}
        style={desktopStyle}
      >
        {children}
      </div>
    </>
  );
};
