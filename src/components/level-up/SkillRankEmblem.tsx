import React from "react";
import type { LevelUpSkillLevel, LevelUpSkillStatus } from "../../types/levelUp";

export const SKILL_LEVEL_ROMAN: Record<LevelUpSkillLevel, string> = {
  novice: "I",
  "power-user": "II",
  competent: "III",
  proficient: "IV",
  "automated-expert": "V",
};

export const SKILL_LEVEL_SHORT: Record<LevelUpSkillLevel, string> = {
  novice: "Novice",
  "power-user": "Power User",
  competent: "Competent",
  proficient: "Proficient",
  "automated-expert": "Automated / Expert",
};

export function getSkillAccentColor(status?: LevelUpSkillStatus): string {
  if (status === "self-identity") return "var(--evergreen)";
  if (status === "leveling-up") return "var(--accent)";
  return "var(--text-muted)";
}

interface SkillRankEmblemProps {
  level: LevelUpSkillLevel;
  status?: LevelUpSkillStatus;
  size?: number;
  className?: string;
}

/**
 * Crisp geometric rank emblem representing the 5-step mastery ladder.
 * Uses CSS theme tokens strictly so it adapts seamlessly across all Kanso themes.
 */
export const SkillRankEmblem: React.FC<SkillRankEmblemProps> = ({
  level,
  status = "leveling-up",
  size = 18,
  className = "",
}) => {
  const stroke = getSkillAccentColor(status);
  const filledOpacity = status === "locked" ? 0.35 : 0.92;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {level === "novice" && (
        <>
          <circle cx="12" cy="12" r="7" stroke={stroke} strokeWidth="1.5" strokeDasharray="3 2" />
          <circle cx="12" cy="12" r="2.2" fill={stroke} fillOpacity={filledOpacity} />
        </>
      )}

      {level === "power-user" && (
        <>
          <path
            d="M12 4L20 12L12 20L4 12Z"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="miter"
          />
          <line x1="8.5" y1="12" x2="15.5" y2="12" stroke={stroke} strokeWidth="1.6" />
          <circle cx="12" cy="12" r="1.8" fill={stroke} fillOpacity={filledOpacity} />
        </>
      )}

      {level === "competent" && (
        <>
          <path
            d="M12 4.5L20 18.5H4L12 4.5Z"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="miter"
          />
          <path
            d="M12 10L15.6 16.2H8.4L12 10Z"
            fill={stroke}
            fillOpacity={status === "locked" ? 0.25 : 0.72}
          />
        </>
      )}

      {level === "proficient" && (
        <>
          <polygon
            points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="miter"
          />
          <polygon
            points="12,8 16,10.3 16,13.7 12,16 8,13.7 8,10.3"
            fill={stroke}
            fillOpacity={filledOpacity}
          />
        </>
      )}

      {level === "automated-expert" && (
        <>
          <polygon
            points="12,2 14.8,6.5 20,6.8 17.5,12 20,17.2 14.8,17.5 12,22 9.2,17.5 4,17.2 6.5,12 4,6.8 9.2,6.5"
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="miter"
            fill={stroke}
            fillOpacity={status === "locked" ? 0.14 : 0.22}
          />
          <polygon
            points="12,6.8 16.5,9.4 16.5,14.6 12,17.2 7.5,14.6 7.5,9.4"
            fill={stroke}
            fillOpacity={filledOpacity}
          />
          <circle cx="12" cy="12" r="2" fill="var(--bg-canvas)" />
        </>
      )}
    </svg>
  );
};
