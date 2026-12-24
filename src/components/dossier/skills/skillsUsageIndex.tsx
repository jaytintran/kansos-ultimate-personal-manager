import React, { memo, useEffect, useRef, useState } from "react";
import { Link2 } from "lucide-react";
import type {
  BioSkillGroup,
  BioSkillToken,
  DossierResume,
} from "../../../types/dossier";
import { dossierUid } from "../../../lib/dossierUtils";

export interface SkillResumeUsageEntry {
  id: string;
  title: string;
  targetRole: string;
  linked: boolean;
}

export interface SkillResumeUsageIndex {
  bySkillId: Map<string, SkillResumeUsageEntry[]>;
  byGroupId: Map<string, SkillResumeUsageEntry[]>;
  totalUsedSkills: number;
}

/**
 * Single-pass O(resumes * sections * items) index mapping every Bio skill ID
 * and skill group ID to the resumes that reference it (linked or local copy).
 */
export function buildSkillResumeUsageIndex(
  skillGroups: BioSkillGroup[],
  resumes: DossierResume[],
): SkillResumeUsageIndex {
  const bySkillId = new Map<string, SkillResumeUsageEntry[]>();
  const byGroupId = new Map<string, SkillResumeUsageEntry[]>();

  const skillToGroup = new Map<string, string>();
  for (const grp of skillGroups) {
    for (const sk of grp.skills) {
      skillToGroup.set(sk.id, grp.id);
    }
  }

  // Deduplicate entries per target ID & resume ID
  const seenSkillResume = new Map<string, Set<string>>();
  const seenGroupResume = new Map<string, Set<string>>();

  const addEntry = (
    map: Map<string, SkillResumeUsageEntry[]>,
    seenMap: Map<string, Set<string>>,
    keyId: string,
    entry: SkillResumeUsageEntry,
  ) => {
    let seen = seenMap.get(keyId);
    if (!seen) {
      seen = new Set();
      seenMap.set(keyId, seen);
    }
    if (seen.has(entry.id)) {
      if (entry.linked) {
        const list = map.get(keyId);
        const existing = list?.find((x) => x.id === entry.id);
        if (existing) existing.linked = true;
      }
      return;
    }
    seen.add(entry.id);
    let list = map.get(keyId);
    if (!list) {
      list = [];
      map.set(keyId, list);
    }
    list.push(entry);
  };

  for (const res of resumes) {
    const baseEntry: Omit<SkillResumeUsageEntry, "linked"> = {
      id: res.id,
      title: res.title,
      targetRole: res.targetRole,
    };
    for (const sec of res.sections) {
      if (sec.kind !== "skills") continue;
      for (const item of sec.items) {
        if (!("bioSourceId" in item) || !item.bioSourceId) continue;
        const skillId = item.bioSourceId;
        const linked = Boolean(item.linkWithBio);
        const entry: SkillResumeUsageEntry = { ...baseEntry, linked };
        addEntry(bySkillId, seenSkillResume, skillId, entry);

        const inferredGroupId =
          skillToGroup.get(skillId) ??
          ("bioGroupId" in item ? item.bioGroupId : undefined);
        if (inferredGroupId) {
          addEntry(byGroupId, seenGroupResume, inferredGroupId, entry);
        }
      }
    }
  }

  return {
    bySkillId,
    byGroupId,
    totalUsedSkills: bySkillId.size,
  };
}

/**
 * Parse comma or semicolon separated skill text into trimmed non-empty names.
 */
export function parseSkillInputTokens(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Deduplicate new skill names case-insensitively against an existing token list.
 */
export function buildDedupedSkillTokens(
  existing: BioSkillToken[],
  rawNames: string[],
): { added: BioSkillToken[]; skippedCount: number } {
  const seen = new Set(existing.map((s) => s.name.trim().toLowerCase()));
  const added: BioSkillToken[] = [];
  let skippedCount = 0;

  for (const name of rawNames) {
    const lower = name.trim().toLowerCase();
    if (!lower) continue;
    if (seen.has(lower)) {
      skippedCount += 1;
      continue;
    }
    seen.add(lower);
    added.push({ id: dossierUid("sk"), name: name.trim() });
  }

  return { added, skippedCount };
}

export function reorderById<T extends { id: string }>(
  arr: T[],
  draggedId: string,
  targetId: string,
  position: "before" | "after",
): T[] {
  const fromIdx = arr.findIndex((x) => x.id === draggedId);
  const targetIdx = arr.findIndex((x) => x.id === targetId);
  if (fromIdx < 0 || targetIdx < 0 || draggedId === targetId) return arr;
  const next = [...arr];
  const [picked] = next.splice(fromIdx, 1);
  const adjusted = next.findIndex((x) => x.id === targetId);
  if (adjusted < 0) return arr;
  next.splice(position === "before" ? adjusted : adjusted + 1, 0, picked);
  return next;
}

export function moveSkillToGroup(
  groups: BioSkillGroup[],
  skillId: string,
  sourceGroupId: string,
  targetGroupId: string,
): {
  nextGroups: BioSkillGroup[];
  status: "moved" | "duplicate" | "noop";
  skillName: string;
} {
  if (sourceGroupId === targetGroupId) {
    return { nextGroups: groups, status: "noop", skillName: "" };
  }
  const sourceGrp = groups.find((g) => g.id === sourceGroupId);
  const targetGrp = groups.find((g) => g.id === targetGroupId);
  if (!sourceGrp || !targetGrp) {
    return { nextGroups: groups, status: "noop", skillName: "" };
  }
  const token = sourceGrp.skills.find((s) => s.id === skillId);
  if (!token) {
    return { nextGroups: groups, status: "noop", skillName: "" };
  }
  const lower = token.name.trim().toLowerCase();
  if (targetGrp.skills.some((s) => s.name.trim().toLowerCase() === lower)) {
    return { nextGroups: groups, status: "duplicate", skillName: token.name };
  }
  const now = new Date().toISOString();
  const nextGroups = groups.map((g) => {
    if (g.id === sourceGroupId) {
      return {
        ...g,
        skills: g.skills.filter((s) => s.id !== skillId),
        updatedAt: now,
      };
    }
    if (g.id === targetGroupId) {
      return {
        ...g,
        skills: [...g.skills, token],
        updatedAt: now,
      };
    }
    return g;
  });
  return { nextGroups, status: "moved", skillName: token.name };
}

/**
 * Lightweight click-to-open resume usage popover using pre-indexed O(1) entries.
 * Popover DOM only mounts when opened.
 */
export const SkillUsagePopover = memo<{
  entries: SkillResumeUsageEntry[] | undefined;
  onOpenResume: (resumeId: string) => void;
  compact?: boolean;
  label?: string;
}>(({ entries, onOpenResume, compact = false, label }) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!entries || entries.length === 0) return null;

  const count = entries.length;
  const textLabel =
    label ??
    (compact
      ? `${count}`
      : `${count} ${count === 1 ? "resume" : "resumes"}`);

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0">
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={
          compact
            ? "inline-flex items-center gap-0.5 text-[11px] font-medium tabular-nums cursor-pointer hover:opacity-80 px-1 py-0.5 rounded transition-opacity"
            : "h-7 px-2 rounded-md inline-flex items-center gap-1.5 text-xs font-medium tabular-nums cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors whitespace-nowrap"
        }
        style={{
          color: "var(--accent)",
          backgroundColor: compact ? "transparent" : "var(--accent-soft)",
        }}
        title={`Used in ${count} ${count === 1 ? "resume" : "resumes"} — click to view`}
        aria-label={`Used in ${count} ${count === 1 ? "resume" : "resumes"}`}
      >
        <Link2 className="w-3 h-3 shrink-0" />
        <span>{textLabel}</span>
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
          />
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 top-full mt-1.5 z-50 w-60 rounded-lg border p-1.5 space-y-0.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="px-2 py-1 text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              Used in {count} {count === 1 ? "resume" : "resumes"}
            </div>
            <div className="max-h-52 overflow-y-auto space-y-0.5">
              {entries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenResume(entry.id);
                  }}
                  className="w-full text-left px-2 py-1.5 rounded-md flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <div
                      className="text-xs font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {entry.title || "Untitled Resume"}
                    </div>
                    {entry.targetRole && (
                      <div
                        className="text-[11px] truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {entry.targetRole}
                      </div>
                    )}
                  </div>
                  <span
                    className="text-[11px] shrink-0"
                    style={{
                      color: entry.linked
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                  >
                    {entry.linked ? "Linked" : "Local"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
});
SkillUsagePopover.displayName = "SkillUsagePopover";
