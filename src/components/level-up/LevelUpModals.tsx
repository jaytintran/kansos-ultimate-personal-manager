import React, { useRef, useState } from "react";
import {
  Check,
  Clock,
  Columns2,
  Layers,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  type LevelUpConfig,
  type LevelUpFamily,
  type LevelUpResource,
  type LevelUpResourceMode,
  type LevelUpResourceType,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
  type LevelUpSkillStatus,
} from "../../types/levelUp";
import {
  formatResourceKindLabel,
  getAllResourceFormats,
  getFamilySlotLimit,
  MAX_FAMILY_SLOT_LIMIT,
  MIN_FAMILY_SLOT_LIMIT,
} from "../../lib/levelUpUtils";
import {
  ARCHITECT_AI_SEED_DOMAINS,
  ARCHITECT_AI_SEED_JUNIOR_COUNT,
  ARCHITECT_AI_SEED_SENIOR_LEADER_COUNT,
  ARCHITECT_AI_SEED_SKILL_COUNT,
} from "../../lib/architectSkillSeed";
import { EXTRA_FAMILY_SEED_PACKS, getPackStats } from "../../lib/familySeeds";

// ============================================================================
// Swap-One-Out Modal (Hard Cap of 3 Active Slots)
// ============================================================================

export const SwapSlotModal: React.FC<{
  incoming: LevelUpResource;
  activeResources: LevelUpResource[];
  slotLimit?: number;
  familyLabel?: string | null;
  onClose: () => void;
  onConfirmSwap: (
    swapOutId: string,
    swapAction: "backlog" | "dropped",
    dropReason?: string,
  ) => void;
}> = ({ incoming, activeResources, slotLimit, familyLabel, onClose, onConfirmSwap }) => {
  const [selectedOutId, setSelectedOutId] = useState<string>(
    activeResources[0]?.id ?? "",
  );
  const [swapAction, setSwapAction] = useState<"backlog" | "dropped">("backlog");
  const [dropReason, setDropReason] = useState("");
  const effectiveLimit = slotLimit ?? Math.max(1, activeResources.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              className="text-base font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              All {effectiveLimit} Active Slots Are Full
            </h2>
            <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
              Choose one active resource{familyLabel ? ` in ${familyLabel}` : ""} to move out so{" "}
              <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                {incoming.title}
              </span>{" "}
              can take its slot.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {activeResources
            .slice()
            .sort((a, b) => (a.slotIndex ?? 9) - (b.slotIndex ?? 9))
            .map((res) => {
              const selected = selectedOutId === res.id;
              return (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => setSelectedOutId(res.id)}
                  className="w-full text-left rounded-lg border px-3 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  style={{
                    borderColor: selected ? "var(--accent)" : "var(--border-subtle)",
                    backgroundColor: selected ? "var(--accent-soft)" : "var(--bg-surface)",
                  }}
                >
                  <div className="min-w-0">
                    <div
                      className="text-xs font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Slot {res.slotIndex}: {res.title}
                    </div>
                    <div
                      className="text-[11px] mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {res.progressPercent}% complete · {res.mode === "build" ? "Build" : "Learn"}
                    </div>
                  </div>
                  <span
                    className="w-4 h-4 rounded-full border shrink-0 flex items-center justify-center"
                    style={{
                      borderColor: selected ? "var(--accent)" : "var(--border-strong)",
                      backgroundColor: selected ? "var(--accent)" : "transparent",
                      color: "var(--accent-fg)",
                    }}
                  >
                    {selected && <Check className="w-2.5 h-2.5" />}
                  </span>
                </button>
              );
            })}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg border" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}>
          <button
            type="button"
            onClick={() => setSwapAction("backlog")}
            className="flex-1 h-7 rounded-md text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: swapAction === "backlog" ? "var(--bg-elevated)" : "transparent",
              color: swapAction === "backlog" ? "var(--text-primary)" : "var(--text-muted)",
            }}
          >
            Return to Backlog
          </button>
          <button
            type="button"
            onClick={() => setSwapAction("dropped")}
            className="flex-1 h-7 rounded-md text-xs font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: swapAction === "dropped" ? "var(--bg-elevated)" : "transparent",
              color: swapAction === "dropped" ? "var(--danger)" : "var(--text-muted)",
            }}
          >
            Consciously Drop
          </button>
        </div>

        {swapAction === "dropped" && (
          <input
            type="text"
            value={dropReason}
            onChange={(e) => setDropReason(e.target.value)}
            placeholder="Optional drop reason (saved to Conscious Drops log)"
            className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          />
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedOutId}
            onClick={() =>
              onConfirmSwap(selectedOutId, swapAction, dropReason.trim() || undefined)
            }
            className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Swap Into Active Slot
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Log Session Modal (Update Timestamp + Optional Checklist Tick & Timeline Log)
// ============================================================================

export const LogSessionModal: React.FC<{
  resource: LevelUpResource;
  onClose: () => void;
  onSubmit: (options: {
    checkItemId?: string;
    manualProgressPercent?: number;
    logToTimeline: boolean;
    sessionNote: string;
  }) => void;
}> = ({ resource, onClose, onSubmit }) => {
  const openItems = resource.checklist.filter((c) => !c.completed);
  const [checkItemId, setCheckItemId] = useState<string>(openItems[0]?.id ?? "");
  const [manualProgress, setManualProgress] = useState<number>(
    resource.manualProgressPercent,
  );
  const [logToTimeline, setLogToTimeline] = useState(false);
  const [sessionNote, setSessionNote] = useState("");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2
              className="text-base font-semibold"
              style={{ color: "var(--text-primary)" }}
            >
              Log Session
            </h2>
            <p className="text-xs mt-0.5 truncate max-w-[320px]" style={{ color: "var(--text-muted)" }}>
              {resource.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {openItems.length > 0 ? (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
              Tick a completed step (optional)
            </label>
            <select
              value={checkItemId}
              onChange={(e) => setCheckItemId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">Just log session time (no step checked)</option>
              {openItems.map((item) => (
                <option key={item.id} value={item.id}>
                  ✓ {item.label}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: "var(--text-secondary)" }}>Update progress</span>
              <span className="font-semibold tabular-nums" style={{ color: "var(--text-primary)" }}>
                {manualProgress}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={manualProgress}
              onChange={(e) => setManualProgress(Number(e.target.value))}
              className="w-full h-1.5 accent-[var(--accent)] cursor-pointer"
            />
          </div>
        )}

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: "var(--text-primary)" }}>
            <input
              type="checkbox"
              checked={logToTimeline}
              onChange={(e) => setLogToTimeline(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Also add a log entry to Timeline</span>
          </label>
          {logToTimeline && (
            <textarea
              rows={2}
              value={sessionNote}
              onChange={(e) => setSessionNote(e.target.value)}
              placeholder="What clicked or what did you build? (optional)"
              className="w-full px-3 py-2 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] resize-none"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            />
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() =>
              onSubmit({
                checkItemId: checkItemId || undefined,
                manualProgressPercent: openItems.length === 0 ? manualProgress : undefined,
                logToTimeline,
                sessionNote,
              })
            }
            className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Save Session
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Drop Reason Modal (Conscious Drops Log)
// ============================================================================

export const DropResourceModal: React.FC<{
  resource: LevelUpResource;
  onClose: () => void;
  onConfirm: (dropReason?: string) => void;
}> = ({ resource, onClose, onConfirm }) => {
  const [reason, setReason] = useState(resource.dropReason ?? "");
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-xl border p-5 space-y-3.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
            Consciously Drop Resource
          </h2>
          <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>
            Move <span className="font-medium">{resource.title}</span> out of active rotation into Conscious Drops.
          </p>
        </div>
        <textarea
          rows={3}
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Optional: Why are you letting this go?"
          className="w-full px-3 py-2 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] resize-none"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(reason.trim() || undefined)}
            className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
            style={{ backgroundColor: "var(--danger)", color: "#fff" }}
          >
            Drop Resource
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Create Resource Modal
// ============================================================================

export const CreateResourceModal: React.FC<{
  config: LevelUpConfig;
  families: LevelUpFamily[];
  skills: LevelUpSkillNode[];
  targetSlot?: number | null;
  defaultFamily?: LevelUpFamily | null;
  defaultSkillId?: string | null;
  onClose: () => void;
  onCreate: (draft: Partial<LevelUpResource> & { title: string }) => void;
}> = ({
  config,
  families,
  skills,
  targetSlot,
  defaultFamily,
  defaultSkillId,
  onClose,
  onCreate,
}) => {
  const formats = getAllResourceFormats(config);
  const initialSkill = defaultSkillId
    ? skills.find((s) => s.id === defaultSkillId)
    : undefined;
  const resolvedDefaultFamily: LevelUpFamily | null =
    defaultFamily !== undefined
      ? defaultFamily
      : initialSkill
        ? initialSkill.family
        : families[0] ?? null;

  const titleInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [platformOrAuthor, setPlatformOrAuthor] = useState("");
  const [url, setUrl] = useState("");
  const [family, setFamily] = useState<string>(resolvedDefaultFamily ?? "");
  const [format, setFormat] = useState(formats[0] ?? "course");
  const [type, setType] = useState<LevelUpResourceType>("just-in-time");
  const [mode, setMode] = useState<LevelUpResourceMode>("learn");
  const [reason, setReason] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [skillIds, setSkillIds] = useState<string[]>(
    defaultSkillId ? [defaultSkillId] : [],
  );
  const [addedCount, setAddedCount] = useState(0);

  const resetForm = () => {
    setTitle("");
    setPlatformOrAuthor("");
    setUrl("");
    setFamily(resolvedDefaultFamily ?? "");
    setFormat(formats[0] ?? "course");
    setType("just-in-time");
    setMode("learn");
    setReason("");
    setNextStep("");
    setSkillIds(defaultSkillId ? [defaultSkillId] : []);
  };

  const toggleSkill = (id: string) => {
    setSkillIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          onCreate({
            title: title.trim(),
            platformOrAuthor: platformOrAuthor.trim(),
            url: url.trim() || null,
            family: family ? family : null,
            format,
            type,
            mode,
            status: targetSlot ? "active" : "backlog",
            slotIndex: targetSlot ?? null,
            reason: reason.trim() || null,
            nextStep: nextStep.trim() || null,
            skillIds,
          });
          setAddedCount((c) => c + 1);
          resetForm();
          requestAnimationFrame(() => titleInputRef.current?.focus());
        }}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border p-5 space-y-3.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
            {targetSlot ? `Add Resource to Slot ${targetSlot}` : "Add Resource"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={titleInputRef}
          type="text"
          autoFocus
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Resource title"
          className="w-full h-9 px-3 rounded-lg border text-sm bg-transparent focus:outline-none focus:border-[var(--accent)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={platformOrAuthor}
            onChange={(e) => setPlatformOrAuthor(e.target.value)}
            placeholder="Platform or author (e.g. Boot.dev)"
            className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          />
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="URL (optional)"
            className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          />
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
            Family Cockpit
          </span>
          <select
            value={family}
            onChange={(e) => setFamily(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-primary)",
            }}
            aria-label="Skill family"
          >
            <option value="">Unassigned</option>
            {families.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-3 gap-2">
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="h-9 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            aria-label="Format"
          >
            {formats.map((f) => (
              <option key={f} value={f}>
                {formatResourceKindLabel(f)}
              </option>
            ))}
          </select>

          <select
            value={type}
            onChange={(e) => setType(e.target.value as LevelUpResourceType)}
            className="h-9 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            aria-label="Priority timing"
          >
            <option value="just-in-time">Just-in-Time</option>
            <option value="just-in-case">Just-in-Case</option>
          </select>

          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as LevelUpResourceMode)}
            className="h-9 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            aria-label="Mode"
          >
            <option value="learn">Learn</option>
            <option value="build">Build</option>
          </select>
        </div>

        <input
          type="text"
          value={nextStep}
          onChange={(e) => setNextStep(e.target.value)}
          placeholder="Concrete next step (optional)"
          className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        />

        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={
            type === "just-in-case"
              ? "Why should it be here? When relevant? (optional)"
              : "Why this resource right now? (optional)"
          }
          className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        />

        {skills.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
              Link to Skill Nodes
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-lg border" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}>
              {skills.map((sk) => {
                const active = skillIds.includes(sk.id);
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => toggleSkill(sk.id)}
                    className="h-6 px-2 rounded-md border text-[11px] cursor-pointer transition-colors"
                    style={{
                      borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                      backgroundColor: active ? "var(--accent-soft)" : "var(--bg-canvas)",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {sk.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
            {addedCount > 0
              ? `${addedCount} ${addedCount === 1 ? "resource" : "resources"} added`
              : ""}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              {addedCount > 0 ? "Done" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              {targetSlot ? "Add to Slot" : "Save to Backlog"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// Create Skill Modal
// ============================================================================

export const CreateSkillModal: React.FC<{
  config: LevelUpConfig;
  families: LevelUpFamily[];
  defaultFamily?: LevelUpFamily;
  defaultDomain?: string;
  defaultLevel?: LevelUpSkillLevel;
  onClose: () => void;
  onCreate: (draft: Partial<LevelUpSkillNode> & { name: string }) => void;
}> = ({
  config,
  families,
  defaultFamily,
  defaultDomain,
  defaultLevel,
  onClose,
  onCreate,
}) => {
  const resolvedFamily: LevelUpFamily =
    defaultFamily && families.includes(defaultFamily)
      ? defaultFamily
      : families[0] ?? "AI & Technology";
  const resolvedDomains = config.domainsByFamily[resolvedFamily] ?? ["Foundations"];
  const resolvedDomain = defaultDomain || resolvedDomains[0] || "Foundations";
  const resolvedLevel: LevelUpSkillLevel = defaultLevel ?? "novice";

  const nameInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [family, setFamily] = useState<LevelUpFamily>(resolvedFamily);
  const domains = config.domainsByFamily[family] ?? ["Foundations"];
  const [domain, setDomain] = useState<string>(resolvedDomain);
  const [level, setLevel] = useState<LevelUpSkillLevel>(resolvedLevel);
  const [status, setStatus] = useState<LevelUpSkillStatus>("leveling-up");
  const [addedCount, setAddedCount] = useState(0);

  const resetForm = () => {
    setName("");
    setFamily(resolvedFamily);
    setDomain(resolvedDomain);
    setLevel(resolvedLevel);
    setStatus("leveling-up");
  };

  const handleFamilyChange = (next: LevelUpFamily) => {
    setFamily(next);
    const nextDomains = config.domainsByFamily[next] ?? ["General"];
    setDomain(nextDomains[0] ?? "General");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          onCreate({
            name: name.trim(),
            family,
            domain: domain.trim() || "General",
            level,
            status,
            parentSkillId: null,
            prerequisiteIds: [],
            proofOfWork: [],
            notes: null,
          });
          setAddedCount((c) => c + 1);
          resetForm();
          requestAnimationFrame(() => nameInputRef.current?.focus());
        }}
        className="w-full max-w-md rounded-xl border p-5 space-y-3.5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              Add Skill Node
            </h2>
            {defaultDomain && defaultLevel && (
              <p className="text-[11px] truncate mt-0.5" style={{ color: "var(--text-muted)" }}>
                {resolvedFamily} · {resolvedDomain} · {SKILL_LEVEL_LABELS[resolvedLevel]}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={nameInputRef}
          type="text"
          autoFocus
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Skill name (e.g. Docker, Boxing Footwork)"
          className="w-full h-9 px-3 rounded-lg border text-sm bg-transparent focus:outline-none focus:border-[var(--accent)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <select
            value={family}
            onChange={(e) => handleFamilyChange(e.target.value as LevelUpFamily)}
            className="h-9 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
          >
            {families.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>

          <select
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            className="h-9 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
          >
            {!domains.includes(domain) && domain && (
              <option value={domain}>{domain}</option>
            )}
            {domains.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value as LevelUpSkillLevel)}
            className="h-9 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
          >
            {SKILL_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>{SKILL_LEVEL_LABELS[lvl]}</option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as LevelUpSkillStatus)}
            className="h-9 px-2 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
          >
            <option value="locked">Locked</option>
            <option value="leveling-up">Leveling Up</option>
            <option value="self-identity">Self-Identity</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
            {addedCount > 0
              ? `${addedCount} ${addedCount === 1 ? "skill" : "skills"} added`
              : ""}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              {addedCount > 0 ? "Done" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              Create Skill
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// Create Family Modal (Creates Family + 3 Seeded Empty Starter Skills)
// ============================================================================

export const CreateFamilyModal: React.FC<{
  existingFamilies: LevelUpFamily[];
  onClose: () => void;
  onCreate: (name: string, initialDomain: string) => void;
}> = ({ existingFamilies, onClose, onCreate }) => {
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("Foundations");
  const cleanName = name.trim();
  const isDuplicate =
    cleanName.length > 0 &&
    existingFamilies.some((f) => f.toLowerCase() === cleanName.toLowerCase());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!cleanName || isDuplicate) return;
          onCreate(cleanName, domain.trim() || "Foundations");
        }}
        className="w-full max-w-md rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              New Skill Family
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Creates its own cockpit, backlog, and 3 starter empty skill nodes.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
            Family name
          </span>
          <input
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Music & Audio, Languages, Wealth"
            className="w-full h-9 px-3 rounded-lg border text-sm bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          />
          {isDuplicate && (
            <span className="text-[11px]" style={{ color: "var(--danger)" }}>
              A family with this name already exists.
            </span>
          )}
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
            Initial domain
          </span>
          <input
            type="text"
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="Foundations"
            className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!cleanName || isDuplicate}
            className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Create Family
          </button>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// Options Modal / Popover Panel (Split View + Slot Limits + Quiet/Stale Days + Formats + Domains)
// ============================================================================

export const LevelUpOptionsModal: React.FC<{
  config: LevelUpConfig;
  families: LevelUpFamily[];
  onUpdateConfig: (patch: Partial<LevelUpConfig>) => void;
  onLoadArchitectPack?: () => void;
  onLoadFamilyPack?: (packId: string) => void;
  onLoadStarters: () => void;
  onClose: () => void;
}> = ({
  config,
  families,
  onUpdateConfig,
  onLoadArchitectPack,
  onLoadFamilyPack,
  onLoadStarters,
  onClose,
}) => {
  const [newFormat, setNewFormat] = useState("");
  const [activeFamily, setActiveFamily] = useState<LevelUpFamily>(
    families[0] ?? "AI & Technology",
  );
  const [newDomain, setNewDomain] = useState("");

  const addCustomFormat = () => {
    const clean = newFormat.trim();
    if (!clean) return;
    if (
      config.customResourceFormats.some((f) => f.toLowerCase() === clean.toLowerCase())
    ) {
      setNewFormat("");
      return;
    }
    onUpdateConfig({
      customResourceFormats: [...config.customResourceFormats, clean],
    });
    setNewFormat("");
  };

  const removeCustomFormat = (fmt: string) => {
    onUpdateConfig({
      customResourceFormats: config.customResourceFormats.filter((f) => f !== fmt),
    });
  };

  const addDomain = () => {
    const clean = newDomain.trim();
    if (!clean) return;
    const current = config.domainsByFamily[activeFamily] ?? [];
    if (current.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      setNewDomain("");
      return;
    }
    onUpdateConfig({
      domainsByFamily: {
        ...config.domainsByFamily,
        [activeFamily]: [...current, clean],
      },
    });
    setNewDomain("");
  };

  const removeDomain = (dom: string) => {
    const current = config.domainsByFamily[activeFamily] ?? [];
    if (current.length <= 1) return;
    onUpdateConfig({
      domainsByFamily: {
        ...config.domainsByFamily,
        [activeFamily]: current.filter((d) => d !== dom),
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-xl border p-5 space-y-5"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              Level-Up Settings
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Layout mode, staleness thresholds, formats, and custom domains.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Split View Toggle */}
        <div
          className="flex items-center justify-between gap-3 pb-4 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-start gap-2.5">
            <Columns2 className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "var(--text-secondary)" }} />
            <div>
              <div className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                Split View (Desktop)
              </div>
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                Show Family Cockpit &amp; Backlog side-by-side with the Skill Tree.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateConfig({ splitView: !config.splitView })}
            className="h-7 px-3 rounded-lg border text-xs font-medium cursor-pointer shrink-0 transition-colors"
            style={{
              backgroundColor: config.splitView ? "var(--accent)" : "var(--bg-surface)",
              borderColor: config.splitView ? "var(--accent)" : "var(--border-strong)",
              color: config.splitView ? "var(--accent-fg)" : "var(--text-secondary)",
            }}
          >
            {config.splitView ? "On" : "Off"}
          </button>
        </div>

        {/* Quiet & Stale Day Thresholds */}
        <div
          className="space-y-3 pb-4 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-sm font-medium" style={{ color: "var(--text-primary)" }}>
            <Clock className="w-4 h-4" style={{ color: "var(--text-secondary)" }} />
            <span>Session Staleness Thresholds</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Quiet after (days)
              </span>
              <input
                type="number"
                min={1}
                max={90}
                value={config.quietDays}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value) || 1);
                  onUpdateConfig({
                    quietDays: val,
                    staleDays: Math.max(val + 1, config.staleDays),
                  });
                }}
                className="w-full h-9 px-3 rounded-lg border text-xs tabular-nums bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Stale after (days)
              </span>
              <input
                type="number"
                min={config.quietDays + 1}
                max={180}
                value={config.staleDays}
                onChange={(e) =>
                  onUpdateConfig({
                    staleDays: Math.max(config.quietDays + 1, Number(e.target.value) || config.quietDays + 1),
                  })
                }
                className="w-full h-9 px-3 rounded-lg border text-xs tabular-nums bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
              />
            </label>
          </div>
        </div>

        {/* Active Slot Limit per Family */}
        <div
          className="space-y-2.5 pb-4 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <div className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
              Active Slot Limit per Family
            </div>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Set how many active resources each family cockpit can hold at once ({MIN_FAMILY_SLOT_LIMIT}–{MAX_FAMILY_SLOT_LIMIT}).
            </p>
          </div>
          <div className="space-y-1.5">
            {families.map((fam) => {
              const limit = getFamilySlotLimit(config, fam);
              return (
                <div
                  key={fam}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                  }}
                >
                  <span className="truncate font-medium">{fam}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={limit <= MIN_FAMILY_SLOT_LIMIT}
                      onClick={() =>
                        onUpdateConfig({
                          slotLimitByFamily: {
                            ...config.slotLimitByFamily,
                            [fam]: Math.max(MIN_FAMILY_SLOT_LIMIT, limit - 1),
                          },
                        })
                      }
                      className="w-6 h-6 rounded border text-xs flex items-center justify-center cursor-pointer disabled:opacity-40 hover:bg-[var(--bg-surface-hover)]"
                      style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                      aria-label={`Decrease slot limit for ${fam}`}
                    >
                      −
                    </button>
                    <span className="w-6 text-center font-semibold tabular-nums">
                      {limit}
                    </span>
                    <button
                      type="button"
                      disabled={limit >= MAX_FAMILY_SLOT_LIMIT}
                      onClick={() =>
                        onUpdateConfig({
                          slotLimitByFamily: {
                            ...config.slotLimitByFamily,
                            [fam]: Math.min(MAX_FAMILY_SLOT_LIMIT, limit + 1),
                          },
                        })
                      }
                      className="w-6 h-6 rounded border text-xs flex items-center justify-center cursor-pointer disabled:opacity-40 hover:bg-[var(--bg-surface-hover)]"
                      style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
                      aria-label={`Increase slot limit for ${fam}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Custom Resource Formats */}
        <div
          className="space-y-2.5 pb-4 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
            Custom Resource Formats
          </div>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Built-in: Course, Article, Video, Book, Project, Docs.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newFormat}
              onChange={(e) => setNewFormat(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomFormat();
                }
              }}
              placeholder="Add custom type (e.g. Podcast, Workshop)"
              className="flex-1 h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
            <button
              type="button"
              onClick={addCustomFormat}
              className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          {config.customResourceFormats.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {config.customResourceFormats.map((fmt) => (
                <span
                  key={fmt}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs"
                  style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)", backgroundColor: "var(--bg-surface)" }}
                >
                  <span>{formatResourceKindLabel(fmt)}</span>
                  <button
                    type="button"
                    onClick={() => removeCustomFormat(fmt)}
                    className="hover:text-[var(--danger)] cursor-pointer"
                    aria-label={`Remove ${fmt}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Custom Domains Per Family */}
        <div className="space-y-2.5">
          <div className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
            Domains by Family
          </div>
          <div className="flex flex-wrap gap-1">
            {families.map((fam) => {
              const active = activeFamily === fam;
              return (
                <button
                  key={fam}
                  type="button"
                  onClick={() => setActiveFamily(fam)}
                  className="h-7 px-2.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                  style={{
                    borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    backgroundColor: active ? "var(--accent-soft)" : "var(--bg-surface)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {fam}
                </button>
              );
            })}
          </div>
          <div className="space-y-1.5">
            {(config.domainsByFamily[activeFamily] ?? []).map((dom) => (
              <div
                key={dom}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-md border text-xs"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
              >
                <span>{dom}</span>
                {(config.domainsByFamily[activeFamily] ?? []).length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeDomain(dom)}
                    className="p-0.5 hover:text-[var(--danger)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    aria-label={`Remove ${dom}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addDomain();
                }
              }}
              placeholder={`Add domain in ${activeFamily}`}
              className="flex-1 h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
            <button
              type="button"
              onClick={addDomain}
              className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
        </div>

        {onLoadArchitectPack && (
          <div
            className="rounded-lg border px-3 py-2.5 flex items-center justify-between gap-3"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <div className="min-w-0 space-y-0.5">
              <div
                className="text-xs font-medium flex items-center gap-1.5"
                style={{ color: "var(--text-primary)" }}
              >
                <Layers
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <span className="truncate">
                  Lean AI Back-End, Architect &amp; Leader Pack
                </span>
              </div>
              <div
                className="text-[11px] leading-snug"
                style={{ color: "var(--text-muted)" }}
              >
                Replaces AI &amp; Technology with{" "}
                {ARCHITECT_AI_SEED_SKILL_COUNT} handbook-documented skills &amp;
                tech sub-skills across {ARCHITECT_AI_SEED_DOMAINS.length}{" "}
                domains ({ARCHITECT_AI_SEED_JUNIOR_COUNT} Junior Leveling Up,{" "}
                {ARCHITECT_AI_SEED_SENIOR_LEADER_COUNT} Senior/Leader Locked).
                Other families stay untouched.
              </div>
            </div>
            <button
              type="button"
              onClick={onLoadArchitectPack}
              className="h-8 px-3 rounded-lg border text-xs font-medium shrink-0 cursor-pointer transition-colors hover:bg-[var(--accent-soft)]"
              style={{
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              Load pack
            </button>
          </div>
        )}

        {onLoadFamilyPack &&
          EXTRA_FAMILY_SEED_PACKS.map((pack) => {
            const stats = getPackStats(pack);
            return (
              <div
                key={pack.id}
                className="rounded-lg border px-3 py-2.5 flex items-center justify-between gap-3"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <div className="min-w-0 space-y-0.5">
                  <div
                    className="text-xs font-medium flex items-center gap-1.5"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Layers
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span className="truncate">{pack.title}</span>
                  </div>
                  <div
                    className="text-[11px] leading-snug"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Replaces {pack.family} with {stats.total} handbook skills
                    across {stats.domains} domains ({stats.foundation}{" "}
                    Foundation Leveling Up, {stats.higher} Intermediate/Mastery
                    Locked). Other families stay untouched.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onLoadFamilyPack(pack.id)}
                  className="h-8 px-3 rounded-lg border text-xs font-medium shrink-0 cursor-pointer transition-colors hover:bg-[var(--accent-soft)]"
                  style={{
                    borderColor: "var(--accent)",
                    color: "var(--accent)",
                  }}
                >
                  Load pack
                </button>
              </div>
            );
          })}

        <div
          className="flex items-center justify-between pt-3 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => {
              onLoadStarters();
              onClose();
            }}
            className="text-xs hover:underline cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            Reset starter examples
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
