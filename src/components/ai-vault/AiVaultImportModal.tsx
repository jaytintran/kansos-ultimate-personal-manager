import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  FileCode2,
  Merge,
  Pencil,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  parseConversationTranscript,
  parseVendorJsonExport,
  rebuildParsedTurnFromRaw,
  stripHtmlToPlainText,
  type ImportedVendorConversation,
  type ParsedDraftTurn,
  type TranscriptSplitMode,
} from "../../lib/aiVaultParser";
import type {
  AiChatFolder,
  AiConversationTurn,
  AiMarginAnnotation,
  AiPlatform,
  AiTurnRole,
} from "../../types/aiVault";
import { AI_PLATFORM_LIST, AI_PLATFORM_META } from "./aiVaultUiUtils";

export interface ImportedAiChatPayload {
  title: string;
  platform: AiPlatform;
  model: string;
  topic: string;
  folderId: string | null;
  tags: string[];
  sourceUrl: string;
  chatDate: string | null;
  turns: AiConversationTurn[];
  annotations: AiMarginAnnotation[];
}

interface AiVaultImportModalProps {
  open: boolean;
  folders: AiChatFolder[];
  defaultFolderId?: string | null;
  initialMode?: "paste" | "file";
  initialPasteText?: string;
  initialFiles?: File[];
  reimportTarget?: {
    id: string;
    title: string;
    platform: AiPlatform;
    model: string;
    topic?: string;
    folderId?: string | null;
    tags: string[];
    sourceUrl?: string;
    chatDate?: string | null;
  } | null;
  appendTarget?: {
    id: string;
    title: string;
  } | null;
  onClose: () => void;
  onSaveConversations: (items: ImportedAiChatPayload[]) => void;
  onAppendTurns?: (chatId: string, turns: AiConversationTurn[]) => void;
}

type CaptureMode = "paste" | "file";

function todayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toConversationTurns(
  drafts: ParsedDraftTurn[],
  swapRoles = false,
): AiConversationTurn[] {
  const now = new Date().toISOString();
  return drafts.map((d) => ({
    id: d.id,
    role:
      swapRoles && d.role !== "note"
        ? d.role === "user"
          ? "assistant"
          : "user"
        : d.role,
    contentHtml: d.contentHtml,
    thinkingText: d.thinkingText,
    sources: d.sources?.length ? d.sources : undefined,
    collapsed: d.collapsed,
    createdAt: now,
  }));
}

function cycleTurnRole(role: AiTurnRole): AiTurnRole {
  if (role === "user") return "assistant";
  if (role === "assistant") return "note";
  return "user";
}

export const AiVaultImportModal: React.FC<AiVaultImportModalProps> = ({
  open,
  folders,
  defaultFolderId = null,
  initialMode = "paste",
  initialPasteText = "",
  initialFiles = [],
  reimportTarget = null,
  appendTarget = null,
  onClose,
  onSaveConversations,
  onAppendTurns,
}) => {
  const isAppendMode = Boolean(appendTarget);

  const [mode, setMode] = useState<CaptureMode>(
    initialFiles.length > 0 ? "file" : initialMode,
  );
  const [rawText, setRawText] = useState(initialPasteText);
  const [splitMode, setSplitMode] = useState<TranscriptSplitMode>("auto");
  const [customDelimiter, setCustomDelimiter] = useState("---");
  const [autoCollapseLongPrompts, setAutoCollapseLongPrompts] = useState(false);
  const [swapRoles, setSwapRoles] = useState(false);
  const [moreMetaOpen, setMoreMetaOpen] = useState(false);

  // Editable metadata fields (zero-friction auto-populated)
  const [title, setTitle] = useState(reimportTarget?.title || "");
  const [platform, setPlatform] = useState<AiPlatform>(
    reimportTarget?.platform || "chatgpt",
  );
  const [model, setModel] = useState(reimportTarget?.model || "");
  const [topic, setTopic] = useState(reimportTarget?.topic || "");
  const [folderId, setFolderId] = useState<string>(
    reimportTarget?.folderId ?? defaultFolderId ?? "",
  );
  const [sourceUrl, setSourceUrl] = useState(reimportTarget?.sourceUrl || "");
  const [chatDate, setChatDate] = useState(
    reimportTarget?.chatDate || todayDateInput(),
  );
  const [chatDateDirty, setChatDateDirty] = useState(false);
  const [platformDirty, setPlatformDirty] = useState(false);
  const [tagsInput, setTagsInput] = useState(
    reimportTarget?.tags?.join(", ") || "",
  );

  // Interactive editable draft overrides for Paste mode
  const [editedTurns, setEditedTurns] = useState<ParsedDraftTurn[] | null>(null);
  const [editingTurnIdx, setEditingTurnIdx] = useState<number | null>(null);

  // File importer state (supports batch multi-file .md, .txt, .json)
  const [fileError, setFileError] = useState("");
  const [loadedFileNames, setLoadedFileNames] = useState<string[]>([]);
  const [batchDrafts, setBatchDrafts] = useState<ImportedVendorConversation[]>([]);
  const [selectedDraftIndices, setSelectedDraftIndices] = useState<Set<number>>(
    () => new Set(),
  );
  const [activeBatchIdx, setActiveBatchIdx] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsedPaste = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseConversationTranscript(rawText, {
      splitMode,
      customDelimiter: splitMode === "custom" ? customDelimiter : undefined,
      autoCollapseLongPrompts,
    });
  }, [rawText, splitMode, customDelimiter, autoCollapseLongPrompts]);

  // Reset edited turns whenever parser input changes
  useEffect(() => {
    setEditedTurns(null);
    setEditingTurnIdx(null);
  }, [rawText, splitMode, customDelimiter, autoCollapseLongPrompts]);

  // Apply parsed frontmatter suggestions gently when fields haven't been manually edited
  useEffect(() => {
    if (!parsedPaste || isAppendMode || reimportTarget) return;
    if (!platformDirty && parsedPaste.detectedPlatform !== "other") {
      setPlatform(parsedPaste.detectedPlatform);
    }
    if (!chatDateDirty && parsedPaste.suggestedDate) {
      setChatDate(parsedPaste.suggestedDate);
    }
  }, [parsedPaste, isAppendMode, reimportTarget, platformDirty, chatDateDirty]);

  const activePasteTurns = useMemo<ParsedDraftTurn[]>(() => {
    const base = editedTurns ?? parsedPaste?.turns ?? [];
    if (!swapRoles) return base;
    return base.map((t) => ({
      ...t,
      role:
        t.role === "user"
          ? "assistant"
          : t.role === "assistant"
            ? "user"
            : t.role,
    }));
  }, [editedTurns, parsedPaste?.turns, swapRoles]);

  const updatePasteTurns = (updater: (prev: ParsedDraftTurn[]) => ParsedDraftTurn[]) => {
    const seed = (editedTurns ?? parsedPaste?.turns ?? []).map((t) => ({ ...t }));
    setEditedTurns(updater(seed));
  };

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      setFileError("");
      setLoadedFileNames(files.map((f) => f.name));
      setBatchDrafts([]);
      setSelectedDraftIndices(new Set());
      setActiveBatchIdx(0);

      try {
        // Single Markdown/Text file (not append mode? actually works great in paste editor!)
        if (
          files.length === 1 &&
          !files[0].name.toLowerCase().endsWith(".json")
        ) {
          const content = await files[0].text();
          setRawText(content);
          const parsed = parseConversationTranscript(content, {
            splitMode,
            customDelimiter:
              splitMode === "custom" ? customDelimiter : undefined,
            autoCollapseLongPrompts,
          });
          if (!title.trim() && !isAppendMode) {
            const fallbackName = files[0].name.replace(
              /\.(md|markdown|txt)$/i,
              "",
            );
            setTitle(parsed.suggestedTitle || fallbackName);
          }
          if (parsed.detectedPlatform && parsed.detectedPlatform !== "other") {
            setPlatform(parsed.detectedPlatform);
          }
          if (parsed.suggestedModel && !model.trim()) {
            setModel(parsed.suggestedModel);
          }
          if (parsed.suggestedTopic && !topic.trim()) {
            setTopic(parsed.suggestedTopic);
          }
          if (parsed.suggestedDate) {
            setChatDate(parsed.suggestedDate);
          }
          if (parsed.suggestedTags.length > 0 && !tagsInput.trim()) {
            setTagsInput(parsed.suggestedTags.join(", "));
          }
          if (parsed.sourceUrl && !sourceUrl.trim()) {
            setSourceUrl(parsed.sourceUrl);
          }
          setMode("paste");
          return;
        }

        // Batch files (.md, .txt, and/or .json)
        const aggregated: ImportedVendorConversation[] = [];
        for (const file of files) {
          const content = await file.text();
          const lower = file.name.toLowerCase();
          if (lower.endsWith(".json")) {
            const drafts = parseVendorJsonExport(content);
            drafts.forEach((d) =>
              aggregated.push({ ...d, fileName: file.name }),
            );
          } else {
            const parsed = parseConversationTranscript(content, {
              splitMode,
              customDelimiter:
                splitMode === "custom" ? customDelimiter : undefined,
              autoCollapseLongPrompts,
            });
            if (parsed.turns.length > 0) {
              const fallbackName = file.name.replace(
                /\.(md|markdown|txt)$/i,
                "",
              );
              aggregated.push({
                tempId: `batch-${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                fileName: file.name,
                title: parsed.suggestedTitle || fallbackName,
                platform: parsed.detectedPlatform,
                model: parsed.suggestedModel,
                chatDate: parsed.suggestedDate || todayDateInput(),
                topic: parsed.suggestedTopic,
                tags: parsed.suggestedTags,
                sourceUrl: parsed.sourceUrl,
                turns: parsed.turns,
              });
            }
          }
        }

        if (aggregated.length === 0) {
          setFileError(
            "No valid conversation turns were found in the selected file(s).",
          );
          return;
        }

        setBatchDrafts(aggregated);
        setSelectedDraftIndices(new Set(aggregated.map((_, i) => i)));
        setActiveBatchIdx(0);
      } catch {
        setFileError(
          "Failed to read one or more files. Ensure they are valid UTF-8 Markdown, text, or JSON.",
        );
      }
    },
    [
      splitMode,
      customDelimiter,
      autoCollapseLongPrompts,
      title,
      model,
      topic,
      tagsInput,
      sourceUrl,
      isAppendMode,
    ],
  );

  useEffect(() => {
    if (open && initialFiles.length > 0) {
      void handleFilesSelected(initialFiles);
    }
    // Run only when modal opens with initialFiles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const parseTags = (raw: string): string[] =>
    Array.from(
      new Set(
        raw
          .split(",")
          .map((t) => t.trim().replace(/^#/, ""))
          .filter(Boolean),
      ),
    );

  const handleSave = () => {
    const parsedTags = parseTags(tagsInput);

    // Append mode into existing open chat
    if (isAppendMode && appendTarget && onAppendTurns) {
      let turnsToAppend: AiConversationTurn[] = [];
      if (mode === "file" && batchDrafts.length > 0) {
        const chosen = batchDrafts.filter((_, idx) =>
          selectedDraftIndices.has(idx),
        );
        turnsToAppend = chosen.flatMap((d) =>
          toConversationTurns(d.turns, swapRoles),
        );
      } else {
        turnsToAppend = toConversationTurns(activePasteTurns, false);
      }
      if (turnsToAppend.length === 0) return;
      onAppendTurns(appendTarget.id, turnsToAppend);
      onClose();
      return;
    }

    // Batch / JSON File mode
    if (mode === "file" && batchDrafts.length > 0) {
      const chosen = batchDrafts.filter((_, idx) =>
        selectedDraftIndices.has(idx),
      );
      if (chosen.length === 0) return;
      if (chosen.length === 1) {
        const d = chosen[0];
        onSaveConversations([
          {
            title: title.trim() || d.title || "Imported AI Chat",
            platform: platform !== "chatgpt" || d.platform === "other" ? platform : d.platform,
            model: model.trim() || d.model || "",
            topic: topic.trim() || d.topic || "",
            folderId: folderId || null,
            tags: parsedTags.length > 0 ? parsedTags : d.tags || [],
            sourceUrl: sourceUrl.trim() || d.sourceUrl || "",
            chatDate: chatDate || d.chatDate || todayDateInput(),
            turns: toConversationTurns(d.turns, swapRoles),
            annotations: d.annotations || [],
          },
        ]);
      } else {
        onSaveConversations(
          chosen.map((d) => ({
            title: d.title || "Imported AI Chat",
            platform: d.platform || platform,
            model: d.model || model.trim() || "",
            topic: d.topic || topic.trim(),
            folderId: folderId || null,
            tags: Array.from(new Set([...parsedTags, ...(d.tags || [])])),
            sourceUrl: d.sourceUrl || "",
            chatDate: d.chatDate || chatDate || todayDateInput(),
            turns: toConversationTurns(d.turns, swapRoles),
            annotations: d.annotations || [],
          })),
        );
      }
      onClose();
      return;
    }

    if (activePasteTurns.length === 0) return;

    const mergedTags =
      parsedTags.length > 0 ? parsedTags : parsedPaste?.suggestedTags || [];

    onSaveConversations([
      {
        title: title.trim() || parsedPaste?.suggestedTitle || "Saved AI Chat",
        platform:
          !reimportTarget &&
          parsedPaste &&
          parsedPaste.detectedPlatform !== "other" &&
          platform === "chatgpt"
            ? parsedPaste.detectedPlatform
            : platform,
        model: model.trim() || parsedPaste?.suggestedModel || "",
        topic: topic.trim() || parsedPaste?.suggestedTopic || "",
        folderId: folderId || null,
        tags: mergedTags,
        sourceUrl: sourceUrl.trim() || parsedPaste?.sourceUrl || "",
        chatDate:
          chatDate || parsedPaste?.suggestedDate || todayDateInput(),
        turns: toConversationTurns(activePasteTurns, false),
        annotations: [],
      },
    ]);
    onClose();
  };

  const canSave =
    (mode === "file" &&
      batchDrafts.length > 0 &&
      selectedDraftIndices.size > 0) ||
    (mode === "paste" && activePasteTurns.length > 0);

  const activeBatchDraft = batchDrafts[activeBatchIdx] ?? null;

  const renderInteractiveTurnList = (
    list: ParsedDraftTurn[],
    onUpdateTurn: (idx: number, updater: (t: ParsedDraftTurn) => ParsedDraftTurn) => void,
    onDeleteTurn: (idx: number) => void,
    onMergeWithNext: (idx: number) => void,
    onSplitTurn: (idx: number) => void,
  ) => {
    if (list.length === 0) {
      return (
        <div
          className="h-full flex flex-col items-center justify-center text-center px-5 py-12 space-y-2"
          style={{ color: "var(--text-muted)" }}
        >
          <ClipboardPaste className="w-6 h-6 opacity-40" />
          <p className="text-xs leading-relaxed max-w-xs">
            Paste any Markdown file or chat thread from ChatGPT, Claude, Gemini, DeepSeek, or Perplexity. YAML frontmatter and speaker headers are parsed automatically.
          </p>
        </div>
      );
    }

    return list.map((turn, idx) => {
      const plain = stripHtmlToPlainText(turn.contentHtml);
      const isUser = turn.role === "user";
      const isNote = turn.role === "note";
      const isEditingThis = editingTurnIdx === idx;
      const canSplit =
        turn.rawText.includes("\n\n") || turn.rawText.split("\n").length >= 2;

      return (
        <div
          key={turn.id}
          className="group rounded-xl border p-3 space-y-1.5 transition-colors"
          style={{
            backgroundColor: isUser
              ? "var(--bg-surface-subtle)"
              : isNote
                ? "color-mix(in srgb, var(--accent-soft) 45%, var(--bg-surface))"
                : "var(--bg-surface)",
            borderColor: isEditingThis ? "var(--accent)" : "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() =>
                  onUpdateTurn(idx, (t) => ({
                    ...t,
                    role: cycleTurnRole(t.role),
                  }))
                }
                title="Click to switch role (You / AI / Note)"
                className="px-1.5 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer hover:border-[var(--accent)] whitespace-nowrap"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color:
                    isUser || isNote ? "var(--accent)" : "var(--text-primary)",
                }}
              >
                {isUser ? "You" : isNote ? "Note" : "AI Reply"}
              </button>
              <span
                className="font-mono tabular-nums text-[10.5px]"
                style={{ color: "var(--text-muted)" }}
              >
                #{idx + 1}
                {turn.thinkingText ? " · Thinking" : ""}
                {turn.sources?.length ? ` · ${turn.sources.length} sources` : ""}
                {` · ${plain.length} chars`}
              </span>
            </div>

            <div className="flex items-center gap-0.5 shrink-0 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() =>
                  setEditingTurnIdx((cur) => (cur === idx ? null : idx))
                }
                title={isEditingThis ? "Done editing" : "Edit turn markdown"}
                className="h-6 px-1.5 rounded hover:bg-[var(--bg-surface-hover)] inline-flex items-center gap-1 cursor-pointer"
                style={{
                  color: isEditingThis ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Pencil className="w-3 h-3" />
                <span className="text-[10.5px]">
                  {isEditingThis ? "Done" : "Edit"}
                </span>
              </button>

              {canSplit && (
                <button
                  type="button"
                  onClick={() => onSplitTurn(idx)}
                  title="Split turn at midpoint paragraph"
                  className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Scissors className="w-3 h-3" />
                </button>
              )}

              {idx < list.length - 1 && (
                <button
                  type="button"
                  onClick={() => onMergeWithNext(idx)}
                  title="Merge with next turn"
                  className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Merge className="w-3 h-3" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onDeleteTurn(idx)}
                title="Remove turn"
                className="h-6 w-6 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {isEditingThis ? (
            <textarea
              value={turn.rawText}
              onChange={(e) => {
                const nextRaw = e.target.value;
                onUpdateTurn(idx, (t) =>
                  rebuildParsedTurnFromRaw(
                    t.role,
                    nextRaw,
                    autoCollapseLongPrompts,
                    { id: t.id, collapsed: t.collapsed },
                  ),
                );
              }}
              rows={5}
              autoFocus
              className="w-full p-2 rounded-lg border text-xs font-mono leading-relaxed outline-none focus:border-[var(--accent)] resize-y"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            />
          ) : (
            <p
              onClick={() => setEditingTurnIdx(idx)}
              className="text-xs line-clamp-3 leading-relaxed cursor-text"
              style={{ color: "var(--text-secondary)" }}
            >
              {plain || "(Empty turn)"}
            </p>
          )}
        </div>
      );
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={
        isAppendMode
          ? "Append Markdown to AI Chat"
          : reimportTarget
            ? "Populate AI chat transcript"
            : "Import AI Conversations"
      }
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full max-w-5xl max-h-[94dvh] sm:max-h-[92dvh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0 animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>
        {/* Clean Header */}
        <div
          className="px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
            <h2 className="font-display text-sm sm:text-base font-semibold tracking-tight truncate">
              {isAppendMode
                ? `Append Turns · ${appendTarget?.title || "Untitled"}`
                : reimportTarget
                  ? `Populate Transcript · ${reimportTarget.title}`
                  : "Import Markdown & AI Transcripts"}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="inline-flex items-center p-0.5 rounded-xl border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {(
                [
                  { id: "paste", label: "Paste / Markdown", icon: ClipboardPaste },
                  { id: "file", label: "Import Files", icon: Upload },
                ] as Array<{
                  id: CaptureMode;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                }>
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor:
                      mode === id ? "var(--bg-surface)" : "transparent",
                    color:
                      mode === id ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3.5">
          {/* Zero-Friction Compact Metadata Strip (Hidden in Append mode) */}
          {!isAppendMode && (
            <div
              className="rounded-xl border px-3.5 py-2.5 space-y-2.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    parsedPaste?.suggestedTitle ||
                    "Auto-detected title from first prompt or YAML..."
                  }
                  className="flex-1 min-w-[200px] h-8 px-2.5 rounded-lg border text-xs font-medium outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                />

                <select
                  value={platform}
                  onChange={(e) => {
                    setPlatformDirty(true);
                    setPlatform(e.target.value as AiPlatform);
                  }}
                  aria-label="Platform"
                  className="h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {AI_PLATFORM_LIST.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>

                <select
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  aria-label="Folder"
                  className="h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer max-w-[160px]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="">Unfiled</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setMoreMetaOpen((v) => !v)}
                  className="h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: moreMetaOpen
                      ? "var(--accent-soft)"
                      : "var(--bg-canvas)",
                    borderColor: moreMetaOpen
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: moreMetaOpen
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>More details</span>
                  {moreMetaOpen ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                </button>
              </div>

              {moreMetaOpen && (
                <div
                  className="pt-2.5 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder={
                      parsedPaste?.suggestedModel || "Model (e.g. Claude 3.7 Sonnet)"
                    }
                    className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <input
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder={parsedPaste?.suggestedTopic || "Topic (optional)"}
                    className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <input
                    type="date"
                    value={chatDate}
                    onChange={(e) => {
                      setChatDateDirty(true);
                      setChatDate(e.target.value);
                    }}
                    className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder={
                      parsedPaste?.suggestedTags?.length
                        ? parsedPaste.suggestedTags.join(", ")
                        : "Tags (comma-separated)"
                    }
                    className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <input
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder={
                      parsedPaste?.sourceUrl || "Source URL (https://...)"
                    }
                    className="sm:col-span-2 lg:col-span-4 h-8 px-2.5 rounded-lg border text-xs font-mono outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Split Strategy & Cleanup Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex items-center p-0.5 rounded-lg border overflow-x-auto max-w-full"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "auto", label: "Auto" },
                    { id: "headings", label: "Headings (##)" },
                    { id: "divider", label: "Divider (---)" },
                    { id: "custom", label: "Custom" },
                    { id: "single", label: "Single Turn" },
                  ] as Array<{ id: TranscriptSplitMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSplitMode(opt.id)}
                    className="px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor:
                        splitMode === opt.id
                          ? "var(--bg-surface)"
                          : "transparent",
                      color:
                        splitMode === opt.id
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {splitMode === "custom" && (
                <input
                  type="text"
                  value={customDelimiter}
                  onChange={(e) => setCustomDelimiter(e.target.value)}
                  placeholder="Delimiter (e.g. ===)"
                  className="h-7 w-32 px-2 rounded-md border text-[11px] font-mono outline-none"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCollapseLongPrompts}
                  onChange={(e) => setAutoCollapseLongPrompts(e.target.checked)}
                  className="accent-[var(--accent)]"
                />
                <span>Fold long prompts</span>
              </label>

              <button
                type="button"
                onClick={() => setSwapRoles((v) => !v)}
                className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: swapRoles
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: swapRoles
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: swapRoles ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <ArrowLeftRight className="w-3 h-3" />
                <span>Flip All Roles</span>
              </button>
            </div>
          </div>

          {/* PASTE / MARKDOWN EDITOR & LIVE INTERACTIVE TURN PREVIEW */}
          {mode === "paste" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="flex flex-col space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span style={{ color: "var(--text-muted)" }}>
                    Raw Markdown or pasted transcript
                  </span>
                  <div className="flex items-center gap-2">
                    {editedTurns && (
                      <button
                        type="button"
                        onClick={() => setEditedTurns(null)}
                        className="hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        Reset edits
                      </button>
                    )}
                    {rawText && (
                      <button
                        type="button"
                        onClick={() => setRawText("")}
                        className="hover:underline cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder={`---\ntitle: Local-first Architecture\nplatform: claude\ntags: [architecture, sync]\n---\n\n## User\nHow do I structure an indexed local-first queue?\n\n## Assistant\nHere is a clean architecture with IndexedDB...`}
                  rows={15}
                  className="w-full p-3 rounded-xl border text-xs font-mono leading-relaxed outline-none focus:border-[var(--accent)] resize-y min-h-[290px]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>

              <div className="flex flex-col space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Interactive Turn Preview
                  </span>
                  <span
                    className="font-mono tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {activePasteTurns.length > 0
                      ? `${activePasteTurns.length} turns · ${
                          AI_PLATFORM_META[
                            parsedPaste?.detectedPlatform || platform
                          ]?.label
                        }`
                      : "Waiting for transcript"}
                  </span>
                </div>

                <div
                  className="flex-1 rounded-xl border p-2.5 overflow-y-auto space-y-2 min-h-[290px] max-h-[400px]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {renderInteractiveTurnList(
                    activePasteTurns,
                    (idx, updater) =>
                      updatePasteTurns((prev) =>
                        prev.map((t, i) => (i === idx ? updater(t) : t)),
                      ),
                    (idx) =>
                      updatePasteTurns((prev) =>
                        prev.filter((_, i) => i !== idx),
                      ),
                    (idx) =>
                      updatePasteTurns((prev) => {
                        if (idx >= prev.length - 1) return prev;
                        const a = prev[idx];
                        const b = prev[idx + 1];
                        const combinedRaw = [a.rawText, b.rawText]
                          .filter(Boolean)
                          .join("\n\n");
                        const merged = rebuildParsedTurnFromRaw(
                          a.role,
                          combinedRaw,
                          autoCollapseLongPrompts,
                          { id: a.id },
                        );
                        return [
                          ...prev.slice(0, idx),
                          merged,
                          ...prev.slice(idx + 2),
                        ];
                      }),
                    (idx) =>
                      updatePasteTurns((prev) => {
                        const target = prev[idx];
                        const blocks = target.rawText.includes("\n\n")
                          ? target.rawText.split(/\n{2,}/)
                          : target.rawText.split("\n");
                        if (blocks.length < 2) return prev;
                        const mid = Math.ceil(blocks.length / 2);
                        const sep = target.rawText.includes("\n\n")
                          ? "\n\n"
                          : "\n";
                        const first = rebuildParsedTurnFromRaw(
                          target.role,
                          blocks.slice(0, mid).join(sep),
                          autoCollapseLongPrompts,
                          { id: target.id },
                        );
                        const second = rebuildParsedTurnFromRaw(
                          target.role === "user" ? "assistant" : target.role,
                          blocks.slice(mid).join(sep),
                          autoCollapseLongPrompts,
                        );
                        return [
                          ...prev.slice(0, idx),
                          first,
                          second,
                          ...prev.slice(idx + 1),
                        ];
                      }),
                  )}
                </div>
              </div>
            </div>
          )}

          {/* BATCH / FILE IMPORT MODE */}
          {mode === "file" && (
            <div className="space-y-3">
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.length) {
                    void handleFilesSelected(e.dataTransfer.files);
                  }
                }}
                className="rounded-xl border border-dashed p-7 flex flex-col items-center justify-center text-center gap-2 cursor-pointer hover:border-[var(--accent)] transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-strong)",
                }}
              >
                <FileCode2 className="w-7 h-7" style={{ color: "var(--accent)" }} />
                <p className="text-sm font-medium">
                  Drop or choose one or multiple `.md`, `.json`, or `.txt` files
                </p>
                <p
                  className="text-xs max-w-lg"
                  style={{ color: "var(--text-muted)" }}
                >
                  Batch-imports folders of Markdown notes with YAML frontmatter, Obsidian callouts, ChatGPT `conversations.json`, Claude exports, Gemini JSON, and Kanso backups.
                </p>
                {loadedFileNames.length > 0 && (
                  <span
                    className="text-xs font-mono mt-1"
                    style={{ color: "var(--accent)" }}
                  >
                    Loaded {loadedFileNames.length}{" "}
                    {loadedFileNames.length === 1
                      ? `file (${loadedFileNames[0]})`
                      : "files"}
                  </span>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".md,.markdown,.json,.txt,text/markdown,application/json,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void handleFilesSelected(e.target.files);
                    }
                    e.target.value = "";
                  }}
                />
              </div>

              {fileError && (
                <div
                  className="rounded-xl border px-3 py-2 flex items-center gap-2 text-xs"
                  style={{
                    borderColor: "var(--danger)",
                    color: "var(--danger)",
                  }}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{fileError}</span>
                </div>
              )}

              {batchDrafts.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div
                    className="rounded-xl border overflow-hidden flex flex-col"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div
                      className="px-3 py-2 border-b flex items-center justify-between text-xs shrink-0"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <span className="font-semibold">
                        {batchDrafts.length} parsed{" "}
                        {batchDrafts.length === 1
                          ? "conversation"
                          : "conversations"}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedDraftIndices(
                              new Set(batchDrafts.map((_, i) => i)),
                            )
                          }
                          className="text-[11px] hover:underline cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedDraftIndices(new Set())}
                          className="text-[11px] hover:underline cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          None
                        </button>
                      </div>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                      {batchDrafts.map((d, idx) => {
                        const checked = selectedDraftIndices.has(idx);
                        const isInspecting = activeBatchIdx === idx;
                        return (
                          <div
                            key={`${d.tempId}-${idx}`}
                            onClick={() => setActiveBatchIdx(idx)}
                            className="flex items-center justify-between gap-2.5 px-3 py-2 text-xs cursor-pointer transition-colors"
                            style={{
                              backgroundColor: isInspecting
                                ? "color-mix(in srgb, var(--accent) 8%, transparent)"
                                : undefined,
                            }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onClick={(e) => e.stopPropagation()}
                                onChange={() => {
                                  setSelectedDraftIndices((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(idx)) next.delete(idx);
                                    else next.add(idx);
                                    return next;
                                  });
                                }}
                                className="accent-[var(--accent)]"
                              />
                              <div className="min-w-0">
                                <div className="font-medium truncate">
                                  {d.title}
                                </div>
                                {d.fileName && (
                                  <div
                                    className="text-[10px] font-mono truncate"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {d.fileName}
                                  </div>
                                )}
                              </div>
                            </div>
                            <span
                              className="text-[11px] font-mono tabular-nums shrink-0"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {d.model || d.platform} · {d.turns.length} turns
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive preview of highlighted batch item */}
                  <div
                    className="rounded-xl border p-2.5 max-h-80 overflow-y-auto space-y-2"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {activeBatchDraft ? (
                      renderInteractiveTurnList(
                        activeBatchDraft.turns,
                        (turnIdx, updater) => {
                          setBatchDrafts((prev) =>
                            prev.map((d, dIdx) =>
                              dIdx === activeBatchIdx
                                ? {
                                    ...d,
                                    turns: d.turns.map((t, i) =>
                                      i === turnIdx ? updater(t) : t,
                                    ),
                                  }
                                : d,
                            ),
                          );
                        },
                        (turnIdx) => {
                          setBatchDrafts((prev) =>
                            prev.map((d, dIdx) =>
                              dIdx === activeBatchIdx
                                ? {
                                    ...d,
                                    turns: d.turns.filter(
                                      (_, i) => i !== turnIdx,
                                    ),
                                  }
                                : d,
                            ),
                          );
                        },
                        (turnIdx) => {
                          setBatchDrafts((prev) =>
                            prev.map((d, dIdx) => {
                              if (
                                dIdx !== activeBatchIdx ||
                                turnIdx >= d.turns.length - 1
                              ) {
                                return d;
                              }
                              const a = d.turns[turnIdx];
                              const b = d.turns[turnIdx + 1];
                              const merged = rebuildParsedTurnFromRaw(
                                a.role,
                                [a.rawText, b.rawText]
                                  .filter(Boolean)
                                  .join("\n\n"),
                                autoCollapseLongPrompts,
                                { id: a.id },
                              );
                              return {
                                ...d,
                                turns: [
                                  ...d.turns.slice(0, turnIdx),
                                  merged,
                                  ...d.turns.slice(turnIdx + 2),
                                ],
                              };
                            }),
                          );
                        },
                        (turnIdx) => {
                          setBatchDrafts((prev) =>
                            prev.map((d, dIdx) => {
                              if (dIdx !== activeBatchIdx) return d;
                              const target = d.turns[turnIdx];
                              const blocks = target.rawText.includes("\n\n")
                                ? target.rawText.split(/\n{2,}/)
                                : target.rawText.split("\n");
                              if (blocks.length < 2) return d;
                              const mid = Math.ceil(blocks.length / 2);
                              const sep = target.rawText.includes("\n\n")
                                ? "\n\n"
                                : "\n";
                              const first = rebuildParsedTurnFromRaw(
                                target.role,
                                blocks.slice(0, mid).join(sep),
                                autoCollapseLongPrompts,
                                { id: target.id },
                              );
                              const second = rebuildParsedTurnFromRaw(
                                target.role === "user"
                                  ? "assistant"
                                  : target.role,
                                blocks.slice(mid).join(sep),
                                autoCollapseLongPrompts,
                              );
                              return {
                                ...d,
                                turns: [
                                  ...d.turns.slice(0, turnIdx),
                                  first,
                                  second,
                                  ...d.turns.slice(turnIdx + 1),
                                ],
                              };
                            }),
                          );
                        },
                      )
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-4 sm:px-5 py-3 border-t flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            {isAppendMode
              ? "Appends parsed turns to the end of this conversation"
              : "Click any turn in preview to edit text, switch roles, split, or merge"}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={handleSave}
              className="h-8 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>
                {isAppendMode
                  ? `Append ${activePasteTurns.length || selectedDraftIndices.size} Turns`
                  : mode === "file" && selectedDraftIndices.size > 1
                    ? `Import ${selectedDraftIndices.size} Chats`
                    : reimportTarget
                      ? "Save Transcript"
                      : "Save to AI Vault"}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
