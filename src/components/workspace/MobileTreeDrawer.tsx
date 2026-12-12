import React from "react";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { BottomSheet } from "../ui/BottomSheet";

interface MobileTreeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export const MobileTreeDrawer: React.FC<MobileTreeDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  headerActions,
  children,
}) => {
  useBackHandler(isOpen, BACK_PRIORITY.SHEET, onClose);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      ariaLabel={title}
      headerActions={headerActions}
      maxHeightClass="max-h-[90dvh]"
    >
      <div className="pb-4">{children}</div>
    </BottomSheet>
  );
};
