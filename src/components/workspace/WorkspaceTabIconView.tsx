import React from "react";
import { CheckSquare, FileText, Home, Sparkles } from "lucide-react";
import type { WorkspaceTabIcon, WorkspaceTabView } from "../../types/workspaceTabs";

interface WorkspaceTabIconViewProps {
  icon: WorkspaceTabIcon;
  fallbackView: WorkspaceTabView;
  className?: string;
}

export const WorkspaceTabIconView: React.FC<WorkspaceTabIconViewProps> = ({
  icon,
  fallbackView,
  className = "w-3.5 h-3.5",
}) => {
  if (icon.kind === "emoji" && icon.emoji) {
    return (
      <span
        className="inline-flex items-center justify-center text-[13px] leading-none shrink-0"
        aria-hidden="true"
      >
        {icon.emoji}
      </span>
    );
  }
  if (icon.kind === "home") {
    return <Home className={`${className} shrink-0`} />;
  }
  const view = icon.view ?? fallbackView;
  if (view === "lists") {
    return <CheckSquare className={`${className} shrink-0`} />;
  }
  if (view === "ai-vault") {
    return <Sparkles className={`${className} shrink-0`} />;
  }
  return <FileText className={`${className} shrink-0`} />;
};
