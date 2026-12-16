import React from "react";
import { CheckSquare, FileText, Film, Info, Quote } from "lucide-react";
import type { AutofocusEntryType } from "../../types";

interface AutofocusTypeIconProps {
  type: AutofocusEntryType;
  className?: string;
  style?: React.CSSProperties;
}

export const AutofocusTypeIcon: React.FC<AutofocusTypeIconProps> = ({
  type,
  className = "w-4 h-4",
  style,
}) => {
  switch (type) {
    case "t":
      return <CheckSquare className={className} style={style} aria-hidden="true" />;
    case "m":
      return <Film className={className} style={style} aria-hidden="true" />;
    case "i":
      return <Info className={className} style={style} aria-hidden="true" />;
    case "w":
      return <FileText className={className} style={style} aria-hidden="true" />;
    case "c":
      return <Quote className={className} style={style} aria-hidden="true" />;
  }
};
