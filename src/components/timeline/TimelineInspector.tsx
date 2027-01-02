import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  Eye,
  GitBranch,
  Hash,
  Link2,
  ListChecks,
  MapPin,
  Maximize2,
  Pin,
  Sparkles,
  Tag,
  Timer,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useBodyDraftSync } from "../../hooks/useBodyDraftSync";
import {
  formatDurationMinutesCompact,
  isAutofocusDurationEligibleType,
  parseDurationTextInput,
  resolveEntryCompletedAt,
} from "../../lib/autofocusUtils";
import { useEntryContent } from "../../lib/bodyStore";
import { getNoteDescendantIds } from "../../lib/noteGraphUtils";
import type {
  BookNoteLink,
  Entry,
  EntryType,
  EventAttendance,
  EventCategory,
  ListItemNoteLink,
} from "../../types";
import type { BookRecord } from "../../types/library";
import {
  getAchievementIdentities,
  normalizeIdentityKey,
} from "../../utils/achievementEvidence";
import {
  combineLocalDateAndTime,
  formatTime,
  getEntryDayKey,
  replaceIsoDateKeepingTime,
  toTimeInputValue,
} from "../../utils/date";
import { AchievementEvidenceEditorBlock } from "../achievements/AchievementEvidenceEditorBlock";
import { DynamicIcon, EntryTypeIcon, NotePageIcon } from "../IconLibrary";
import { IconPickerPopover } from "../IconPicker";
import { BookLinkPicker, buildBookNoteLink } from "../library/BookLinkPicker";
import { ListItemLinksPicker } from "../lists/ListItemLinksPicker";
import {
  ListsPropertyPicker,
  NotebookPropertyPicker,
  ParentPagePropertyPicker,
} from "../notes/NoteLocationPickers";
import { TiptapEditor } from "../TiptapEditor";
import type { TimestampFieldFocus } from "../TimestampsModal";

interface TimelineInspectorProps {
  entry: Entry;
  allTags: string[];
  onClose: () => void;
  onSelectEntry?: (entryId: string) => void;
  onOpenModal: (entry: Entry) => void;
  onOpenTimestamps: (entryId: string, focus?: TimestampFieldFocus) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onJumpToListItem?: (listItemId: string) => void;
}

const ENTRY_TYPE_OPTIONS: Array<{ id: EntryType; label: string }> = [
  { id: "task", label: "Task" },
  { id: "log", label: "Log" },
  { id: "note", label: "Note" },
  { id: "event", label: "Event" },
  { id: "timeblock", label: "Time Block" },
];

const InspectorRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  alignTop?: boolean;
}> = ({ icon, label, children, alignTop = false }) => (
  <div
    className={`flex ${
      alignTop ? "items-start" : "items-center"
    } gap-2 py-0.5 min-h-[28px] text-xs`}
  >
    <div
      className={`w-[88px] shrink-0 flex items-center gap-1.5 select-none ${
        alignTop ? "pt-1" : ""
      }`}
      style={{ color: "var(--text-muted)" }}
    >
      <span className="shrink-0 opacity-80">{icon}</span>
      <span className="truncate font-medium">{label}</span>
    </div>
    <div className="flex-1 min-w-0">{children}</div>
  </div>
);

export const TimelineInspector: React.FC<TimelineInspectorProps> = ({
  entry,
  allTags,
  onClose,
  onSelectEntry,
  onOpenModal,
  onOpenTimestamps,
  onJumpToBookLocation,
  onJumpToListItem,
}) => {
  const {
    workspace,
    updateEntry,
    deleteEntry,
    deleteNotePage,
    addNotePage,
    toggleEntryCompleted,
    toggleEntryAchievement,
    setEventAttendance,
    moveFocusItem,
    addAchievementIdentity,
    pushToast,
  } = useWorkspace();

  const { content: resolvedEntryContent, isLoading: isBodyLoading } =
    useEntryContent(entry);

  const commitEntryBody = useCallback(
    (id: string, nextContent: string) => {
      updateEntry(id, { content: nextContent });
    },
    [updateEntry],
  );

  const {
    draft: content,
    setDraft: setContent,
    flushNow: flushBodySave,
  } = useBodyDraftSync({
    entityId: entry.id,
    persistedContent: resolvedEntryContent,
    isLoading: isBodyLoading,
    debounceMs: 350,
    onCommit: commitEntryBody,
  });

  const [title, setTitle] = useState(entry.title);
  const [noteIcon, setNoteIcon] = useState(entry.icon || "");
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [tags, setTags] = useState<string[]>(entry.tags || []);
  const [tagInput, setTagInput] = useState("");
  const [pinned, setPinned] = useState(Boolean(entry.pinned));
  const [location, setLocation] = useState(entry.location || "");
  const [eventCategory, setEventCategory] = useState<EventCategory>(
    entry.eventCategory || "personal",
  );
  const [attendance, setAttendance] = useState<EventAttendance>(
    entry.attendance ?? null,
  );
  const [listIds, setListIds] = useState<string[]>(entry.listIds || []);
  const [syncToTimeline, setSyncToTimeline] = useState(
    entry.syncToTimeline ?? true,
  );
  const [notebookId, setNotebookId] = useState<string | null>(
    entry.notebookId ?? null,
  );
  const [parentId, setParentId] = useState<string | null>(
    entry.parentId ?? null,
  );
  const [bookLink, setBookLink] = useState<BookNoteLink | null>(
    entry.bookLink ?? null,
  );
  const [listItemLinks, setListItemLinks] = useState<ListItemNoteLink[]>(
    entry.listItemLinks ?? [],
  );
  const [coreProof, setCoreProof] = useState(Boolean(entry.coreProof));
  const [proofTakeaway, setProofTakeaway] = useState(entry.proofTakeaway ?? "");
  const [proofUrl, setProofUrl] = useState(entry.proofUrl ?? "");
  const [proofImageUrl, setProofImageUrl] = useState(
    entry.proofImageUrl ?? "",
  );
  const [identityLabels, setIdentityLabels] = useState<string[]>(
    entry.identityLabels ?? [],
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [durationDraft, setDurationDraft] = useState<string>(
    () => formatDurationMinutesCompact(entry.durationMinutes) ?? "",
  );

  useEffect(() => {
    setDurationDraft(formatDurationMinutesCompact(entry.durationMinutes) ?? "");
  }, [entry.id, entry.durationMinutes]);

  const buildSnap = (e: {
    title: string;
    noteIcon: string;
    tags: string[];
    pinned: boolean;
    location: string;
    eventCategory: EventCategory;
    attendance: EventAttendance;
    listIds: string[];
    syncToTimeline: boolean;
    notebookId: string | null;
    parentId: string | null;
    bookLink: BookNoteLink | null;
    listItemLinks: ListItemNoteLink[];
    coreProof: boolean;
    proofTakeaway: string;
    proofUrl: string;
    proofImageUrl: string;
    identityLabels: string[];
  }) => JSON.stringify(e);

  const lastSavedRef = useRef(
    buildSnap({
      title: entry.title,
      noteIcon: entry.icon || "",
      tags: entry.tags || [],
      pinned: Boolean(entry.pinned),
      location: entry.location || "",
      eventCategory: entry.eventCategory || "personal",
      attendance: entry.attendance ?? null,
      listIds: entry.listIds || [],
      syncToTimeline: entry.syncToTimeline ?? true,
      notebookId: entry.notebookId ?? null,
      parentId: entry.parentId ?? null,
      bookLink: entry.bookLink ?? null,
      listItemLinks: entry.listItemLinks ?? [],
      coreProof: Boolean(entry.coreProof),
      proofTakeaway: entry.proofTakeaway ?? "",
      proofUrl: entry.proofUrl ?? "",
      proofImageUrl: entry.proofImageUrl ?? "",
      identityLabels: entry.identityLabels ?? [],
    }),
  );

  // Sync external updates (e.g. toggling from timeline or context menu)
  useEffect(() => {
    const incoming = {
      title: entry.title,
      noteIcon: entry.icon || "",
      tags: entry.tags || [],
      pinned: Boolean(entry.pinned),
      location: entry.location || "",
      eventCategory: entry.eventCategory || ("personal" as EventCategory),
      attendance: entry.attendance ?? (null as EventAttendance),
      listIds: entry.listIds || [],
      syncToTimeline: entry.syncToTimeline ?? true,
      notebookId: entry.notebookId ?? null,
      parentId: entry.parentId ?? null,
      bookLink: entry.bookLink ?? null,
      listItemLinks: entry.listItemLinks ?? [],
      coreProof: Boolean(entry.coreProof),
      proofTakeaway: entry.proofTakeaway ?? "",
      proofUrl: entry.proofUrl ?? "",
      proofImageUrl: entry.proofImageUrl ?? "",
      identityLabels: entry.identityLabels ?? [],
    };
    const incomingSnap = buildSnap(incoming);
    if (incomingSnap === lastSavedRef.current) return;
    lastSavedRef.current = incomingSnap;
    setTitle(incoming.title);
    setNoteIcon(incoming.noteIcon);
    setTags(incoming.tags);
    setPinned(incoming.pinned);
    setLocation(incoming.location);
    setEventCategory(incoming.eventCategory);
    setAttendance(incoming.attendance);
    setListIds(incoming.listIds);
    setSyncToTimeline(incoming.syncToTimeline);
    setNotebookId(incoming.notebookId);
    setParentId(incoming.parentId);
    setBookLink(incoming.bookLink);
    setListItemLinks(incoming.listItemLinks);
    setCoreProof(incoming.coreProof);
    setProofTakeaway(incoming.proofTakeaway);
    setProofUrl(incoming.proofUrl);
    setProofImageUrl(incoming.proofImageUrl);
    setIdentityLabels(incoming.identityLabels);
  }, [entry]);

  const flushChanges = useCallback(() => {
    const cleanTitle =
      title.trim() || (entry.type === "note" ? "Untitled Note" : "Untitled");
    const nextState = {
      title: cleanTitle,
      noteIcon,
      tags,
      pinned,
      location,
      eventCategory,
      attendance,
      listIds,
      syncToTimeline,
      notebookId,
      parentId,
      bookLink,
      listItemLinks,
      coreProof,
      proofTakeaway,
      proofUrl,
      proofImageUrl,
      identityLabels,
    };
    const snap = buildSnap(nextState);
    if (snap === lastSavedRef.current) return;

    updateEntry(entry.id, {
      title: cleanTitle,
      icon:
        entry.type === "note" || entry.type === "event"
          ? noteIcon || ""
          : undefined,
      tags,
      pinned,
      location,
      eventCategory: entry.type === "event" ? eventCategory : undefined,
      attendance: entry.type === "event" ? attendance : undefined,
      listIds,
      syncToTimeline: entry.type === "note" ? syncToTimeline : undefined,
      notebookId: entry.type === "note" ? notebookId : undefined,
      parentId: entry.type === "note" ? parentId : undefined,
      bookLink: entry.type === "note" ? bookLink : undefined,
      listItemLinks:
        entry.type === "note"
          ? listItemLinks.length > 0
            ? listItemLinks
            : undefined
          : undefined,
      coreProof,
      proofTakeaway: proofTakeaway.trim() || undefined,
      proofUrl: proofUrl.trim() || undefined,
      proofImageUrl: proofImageUrl.trim() || undefined,
      identityLabels: identityLabels.length > 0 ? identityLabels : undefined,
    });

    lastSavedRef.current = snap;
  }, [
    entry.id,
    entry.type,
    title,
    noteIcon,
    tags,
    pinned,
    location,
    eventCategory,
    attendance,
    listIds,
    syncToTimeline,
    notebookId,
    parentId,
    bookLink,
    listItemLinks,
    coreProof,
    proofTakeaway,
    proofUrl,
    proofImageUrl,
    identityLabels,
    updateEntry,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      flushChanges();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [flushChanges]);

  useEffect(() => {
    if (!confirmDelete) return;
    const t = window.setTimeout(() => setConfirmDelete(false), 3000);
    return () => window.clearTimeout(t);
  }, [confirmDelete]);

  const logCreatedOnly =
    (workspace.settings.logTimestampMode ?? "created-only") === "created-only";
  const hideLogExtraTimestamps = entry.type === "log" && logCreatedOnly;

  const dayKey = getEntryDayKey(entry, { logCreatedOnly });
  const createdTimeStr = toTimeInputValue(entry.createdAt);
  const scheduledTimeStr = toTimeInputValue(entry.scheduledAt);
  const endTimeStr = toTimeInputValue(entry.endAt);
  const completedTimeStr = toTimeInputValue(entry.completedAt);

  const allActiveNotes = useMemo(
    () =>
      workspace.entries.filter(
        (e) =>
          e.type === "note" && !e.archived && e.noteStatus !== "archived",
      ),
    [workspace.entries],
  );
  const noteMap = useMemo(
    () => new Map(allActiveNotes.map((n) => [n.id, n])),
    [allActiveNotes],
  );
  const descendantIds = useMemo(
    () =>
      entry.type === "note"
        ? getNoteDescendantIds(entry.id, allActiveNotes)
        : new Set<string>(),
    [entry.id, entry.type, allActiveNotes],
  );
  const availableParentNotes = useMemo(
    () =>
      allActiveNotes.filter(
        (n) => n.id !== entry.id && !descendantIds.has(n.id),
      ),
    [allActiveNotes, entry.id, descendantIds],
  );

  const availableAchievementIdentities = useMemo(() => {
    const set = new Set<string>();
    for (const k of workspace.achievementIdentities ?? []) {
      const n = normalizeIdentityKey(k);
      if (n) set.add(n);
    }
    for (const e of workspace.entries) {
      if (!e.isAchievement) continue;
      for (const idKey of getAchievementIdentities(e.tags, e.identityLabels)) {
        set.add(idKey);
      }
    }
    for (const item of workspace.listItems) {
      if (item.status !== "done") continue;
      for (const idKey of getAchievementIdentities(
        item.tags,
        item.identityLabels,
      )) {
        set.add(idKey);
      }
    }
    return Array.from(set).sort();
  }, [workspace.achievementIdentities, workspace.entries, workspace.listItems]);

  const handleChangeEntryType = (nextType: EntryType) => {
    if (nextType === entry.type) return;
    const baseIso = entry.scheduledAt || entry.createdAt;
    const patch: Partial<Entry> = { type: nextType };
    if (nextType === "log" && logCreatedOnly) {
      patch.scheduledAt = null;
      patch.endAt = null;
      patch.completedAt = null;
      patch.completed = false;
    } else if (nextType === "timeblock") {
      const startIso = entry.scheduledAt || baseIso;
      patch.scheduledAt = startIso;
      if (!entry.endAt) {
        patch.endAt = new Date(
          new Date(startIso).getTime() + 60 * 60 * 1000,
        ).toISOString();
      }
    } else if (nextType === "event") {
      patch.scheduledAt = entry.scheduledAt || baseIso;
      patch.eventCategory = entry.eventCategory || "personal";
      patch.attendance = entry.attendance ?? null;
    } else if (nextType === "note" && entry.syncToTimeline === undefined) {
      patch.syncToTimeline = true;
    }
    updateEntry(entry.id, patch);
  };

  const handleDateChange = (nextDateKey: string) => {
    if (!nextDateKey) return;
    const patch: Partial<Entry> = {
      createdAt: replaceIsoDateKeepingTime(entry.createdAt, nextDateKey),
    };
    if (entry.scheduledAt) {
      patch.scheduledAt = replaceIsoDateKeepingTime(
        entry.scheduledAt,
        nextDateKey,
      );
    }
    if (entry.endAt) {
      patch.endAt = replaceIsoDateKeepingTime(entry.endAt, nextDateKey);
    }
    if (entry.completedAt) {
      patch.completedAt = replaceIsoDateKeepingTime(
        entry.completedAt,
        nextDateKey,
      );
    }
    updateEntry(entry.id, patch);
  };

  const handleCreatedTimeChange = (hhmm: string) => {
    const nextIso = combineLocalDateAndTime(dayKey, hhmm);
    if (nextIso) updateEntry(entry.id, { createdAt: nextIso });
  };

  const handleScheduledTimeChange = (hhmm: string) => {
    if (!hhmm) {
      updateEntry(entry.id, { scheduledAt: null });
      return;
    }
    const baseDate = entry.scheduledAt
      ? getEntryDayKey({ ...entry, createdAt: entry.scheduledAt }, { logCreatedOnly: false })
      : dayKey;
    const nextIso = combineLocalDateAndTime(baseDate, hhmm);
    if (nextIso) updateEntry(entry.id, { scheduledAt: nextIso });
  };

  const handleEndTimeChange = (hhmm: string) => {
    if (!hhmm) {
      updateEntry(entry.id, { endAt: null });
      return;
    }
    const baseDate = entry.endAt
      ? getEntryDayKey({ ...entry, createdAt: entry.endAt }, { logCreatedOnly: false })
      : dayKey;
    const nextIso = combineLocalDateAndTime(baseDate, hhmm);
    if (nextIso) updateEntry(entry.id, { endAt: nextIso });
  };

  const handleCompletedTimeChange = (hhmm: string) => {
    if (!hhmm) {
      updateEntry(entry.id, { completedAt: null, completed: false });
      return;
    }
    const nextIso = combineLocalDateAndTime(dayKey, hhmm);
    if (nextIso) {
      updateEntry(entry.id, { completedAt: nextIso, completed: true });
    }
  };

  const handleSetDurationMinutes = (minutes: number | null) => {
    setDurationDraft(formatDurationMinutesCompact(minutes) ?? "");
    updateEntry(entry.id, { durationMinutes: minutes });
  };

  const commitDurationDraft = () => {
    const trimmed = durationDraft.trim();
    if (!trimmed) {
      if (entry.durationMinutes != null) {
        updateEntry(entry.id, { durationMinutes: null });
      }
      return;
    }
    const parsed = parseDurationTextInput(trimmed);
    if (parsed !== null) {
      setDurationDraft(formatDurationMinutesCompact(parsed) ?? "");
      if (parsed !== entry.durationMinutes) {
        updateEntry(entry.id, { durationMinutes: parsed });
      }
    } else {
      setDurationDraft(formatDurationMinutesCompact(entry.durationMinutes) ?? "");
    }
  };

  const handleAddTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, "").toLowerCase();
    if (!clean) {
      setTagInput("");
      return;
    }
    if (!tags.includes(clean)) {
      setTags((prev) => [...prev, clean]);
    }
    setTagInput("");
  };

  const handleDelete = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    if (entry.type === "note") {
      if (descendantIds.size > 0) {
        flushChanges();
        onOpenModal(entry);
        return;
      }
      deleteNotePage(entry.id, "promote");
    } else {
      deleteEntry(entry.id);
    }
    pushToast("Entry deleted");
    onClose();
  };

  const activeLists = workspace.lists;

  return (
    <div
      className="h-full flex flex-col overflow-hidden"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Inspector Header */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-3 border-b shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <EntryTypeIcon
            type={entry.type}
            className="w-3.5 h-3.5 shrink-0"
            style={{
              color:
                entry.type === "task"
                  ? "var(--color-entity-blue)"
                  : entry.type === "event"
                    ? "var(--success)"
                    : entry.type === "note"
                      ? "var(--color-entity-violet)"
                      : entry.type === "timeblock"
                        ? "var(--warning)"
                        : "var(--accent)",
            }}
          />
          <div className="relative inline-flex items-center max-w-full">
            <select
              value={entry.type}
              onChange={(e) => handleChangeEntryType(e.target.value as EntryType)}
              aria-label="Entry type"
              className="appearance-none h-8 pl-2.5 pr-7 rounded-lg border text-xs font-semibold outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {ENTRY_TYPE_OPTIONS.map((opt) => (
                <option
                  key={opt.id}
                  value={opt.id}
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    color: "var(--text-primary)",
                  }}
                >
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="w-3.5 h-3.5 pointer-events-none absolute right-2 opacity-50"
            />
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => toggleEntryAchievement(entry.id)}
            aria-pressed={Boolean(entry.isAchievement)}
            title={
              entry.isAchievement
                ? "Unmark achievement"
                : "Mark as achievement"
            }
            aria-label={
              entry.isAchievement
                ? "Unmark achievement"
                : "Mark as achievement"
            }
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: entry.isAchievement
                ? "rgba(217, 119, 6, 0.14)"
                : "transparent",
              color: entry.isAchievement
                ? "var(--warning)"
                : "var(--text-muted)",
            }}
          >
            <Trophy className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setPinned((v) => !v)}
            aria-pressed={pinned}
            title={pinned ? "Unpin entry" : "Pin entry"}
            aria-label={pinned ? "Unpin entry" : "Pin entry"}
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{
              backgroundColor: pinned ? "var(--accent-soft)" : "transparent",
              color: pinned ? "var(--accent)" : "var(--text-muted)",
            }}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              flushChanges();
              flushBodySave();
              onOpenModal(entry);
            }}
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            title="Open full modal"
            aria-label="Open full modal"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            title="Close inspector"
            aria-label="Close inspector"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
        {/* Editable Title (+ optional Note/Event icon picker) */}
        <div className="flex items-start gap-2 relative">
          {(entry.type === "note" || entry.type === "event") && (
            <div className="relative shrink-0 mt-1">
              <button
                type="button"
                onClick={() => setIconPickerOpen((v) => !v)}
                aria-label="Choose icon"
                title="Change icon"
                className="h-9 w-9 sm:h-7 sm:w-7 rounded-md flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  color: noteIcon ? "var(--accent)" : "var(--text-muted)",
                }}
              >
                {entry.type === "note" ? (
                  <NotePageIcon icon={noteIcon} className="w-4 h-4" />
                ) : noteIcon ? (
                  <DynamicIcon name={noteIcon} className="w-4 h-4" />
                ) : (
                  <Calendar className="w-4 h-4" />
                )}
              </button>
              <IconPickerPopover
                open={iconPickerOpen}
                value={noteIcon}
                onChange={(next) => {
                  setNoteIcon(next);
                  setIconPickerOpen(false);
                }}
                onClear={() => {
                  setNoteIcon("");
                  setIconPickerOpen(false);
                }}
                allowClear
                onClose={() => setIconPickerOpen(false)}
              />
            </div>
          )}

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              entry.type === "note" ? "Untitled Note..." : "Entry title..."
            }
            aria-label="Entry title"
            className="flex-1 min-w-0 bg-transparent font-display text-lg font-semibold tracking-tight outline-none rounded-md px-1.5 py-1 -mx-1.5 transition-colors hover:bg-[var(--bg-surface-subtle)] focus:bg-[var(--bg-surface-subtle)]"
            style={{ color: "var(--text-primary)" }}
          />
        </div>

        {/* Properties Matrix */}
        <div
          className="space-y-1.5 pb-4 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {/* Task Status */}
          {entry.type === "task" && (
            <InspectorRow
              icon={<CheckCircle2 className="w-3.5 h-3.5" />}
              label="Status"
            >
              <button
                type="button"
                onClick={() => toggleEntryCompleted(entry.id)}
                className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 -mx-1 text-xs font-medium transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  color: entry.completed
                    ? "var(--success)"
                    : "var(--text-primary)",
                }}
              >
                {entry.completed ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Circle className="w-3.5 h-3.5 opacity-60" />
                )}
                <span>{entry.completed ? "Completed" : "Open"}</span>
              </button>
            </InspectorRow>
          )}

          {/* Focus Bucket Switcher (open Tasks) */}
          {entry.type === "task" && !entry.completed && (
            <InspectorRow
              icon={<Sparkles className="w-3.5 h-3.5" />}
              label="Focus"
              alignTop
            >
              <div className="flex flex-wrap items-center gap-1 -mx-1">
                {(() => {
                  const isAnchor =
                    entry.source === "focus-anchor" ||
                    entry.focusBucket === "anchor";
                  const isXActive =
                    entry.source === "focus-active" ||
                    entry.focusBucket === "x-active";
                  const customTabId =
                    entry.source === "custom-tab" ? entry.tabId : null;
                  const isTimelineOnly =
                    !isAnchor && !isXActive && !customTabId;

                  const applyMove = (
                    targetBucket:
                      | "anchor"
                      | "x-active"
                      | "custom-tab"
                      | "timeline",
                    tabId?: string,
                  ) => {
                    const res = moveFocusItem(entry.id, targetBucket, {
                      tabId,
                    });
                    if (!res.ok && res.reason === "capacity") {
                      window.dispatchEvent(
                        new CustomEvent("kanso:focus-swap-request", {
                          detail: { entryId: entry.id },
                        }),
                      );
                    }
                  };

                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => applyMove("x-active")}
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: isXActive
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: isXActive
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        X-Active
                      </button>
                      <button
                        type="button"
                        onClick={() => applyMove("anchor")}
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: isAnchor
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: isAnchor
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        Anchor
                      </button>
                      {(workspace.customTabs ?? []).map((ct) => {
                        const active = customTabId === ct.id;
                        return (
                          <button
                            key={ct.id}
                            type="button"
                            onClick={() => applyMove("custom-tab", ct.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "transparent",
                              color: active
                                ? ct.color
                                : "var(--text-secondary)",
                            }}
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: ct.color }}
                            />
                            <span>{ct.name}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => applyMove("timeline")}
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer"
                        style={{
                          backgroundColor: isTimelineOnly
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: isTimelineOnly
                            ? "var(--text-primary)"
                            : "var(--text-muted)",
                        }}
                      >
                        Timeline
                      </button>
                    </>
                  );
                })()}
              </div>
            </InspectorRow>
          )}

          {/* Inline Date */}
          <InspectorRow
            icon={<Calendar className="w-3.5 h-3.5" />}
            label="Date"
          >
            <div className="flex items-center justify-between gap-1 -mx-1">
              <input
                type="date"
                value={dayKey}
                onChange={(e) => handleDateChange(e.target.value)}
                aria-label="Entry date"
                className="h-8 rounded-lg border px-2.5 text-xs font-mono tabular-nums outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
              <button
                type="button"
                onClick={() => onOpenTimestamps(entry.id, "date")}
                className="text-[11px] font-medium px-1.5 py-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
                style={{ color: "var(--text-muted)" }}
                title="Open timestamp details"
              >
                All times
              </button>
            </div>
          </InspectorRow>

          {/* Created Time */}
          <InspectorRow
            icon={<Clock className="w-3.5 h-3.5" />}
            label="Created"
          >
            <input
              type="time"
              value={createdTimeStr}
              onChange={(e) => {
                if (e.target.value) handleCreatedTimeChange(e.target.value);
              }}
              aria-label="Created time"
              className="h-8 rounded-lg border px-2.5 text-xs font-mono tabular-nums outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            />
          </InspectorRow>

          {/* Scheduled Time */}
          {!hideLogExtraTimestamps &&
            (entry.scheduledAt ||
              entry.type === "task" ||
              entry.type === "event" ||
              entry.type === "timeblock" ||
              (entry.type === "log" && !logCreatedOnly)) && (
              <InspectorRow
                icon={<CalendarClock className="w-3.5 h-3.5" />}
                label="Scheduled"
              >
                <div className="flex items-center gap-1 -mx-1">
                  <input
                    type="time"
                    value={scheduledTimeStr}
                    onChange={(e) => handleScheduledTimeChange(e.target.value)}
                    aria-label="Scheduled time"
                    className="h-8 rounded-lg border px-2.5 text-xs font-mono tabular-nums outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: entry.scheduledAt
                        ? "var(--color-entity-blue)"
                        : "var(--text-muted)",
                    }}
                  />
                  {entry.scheduledAt && entry.type !== "timeblock" && (
                    <button
                      type="button"
                      onClick={() => handleScheduledTimeChange("")}
                      aria-label="Clear scheduled time"
                      className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </InspectorRow>
            )}

          {/* End Time (Time Blocks & Events) */}
          {(entry.type === "timeblock" ||
            entry.type === "event" ||
            Boolean(entry.endAt)) && (
            <InspectorRow
              icon={<Clock className="w-3.5 h-3.5" />}
              label="End Time"
            >
              <div className="flex items-center gap-1 -mx-1">
                <input
                  type="time"
                  value={endTimeStr}
                  onChange={(e) => handleEndTimeChange(e.target.value)}
                  aria-label="End time"
                  className="h-8 rounded-lg border px-2.5 text-xs font-mono tabular-nums outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: entry.endAt
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                  }}
                />
                {entry.endAt && entry.type !== "timeblock" && (
                  <button
                    type="button"
                    onClick={() => handleEndTimeChange("")}
                    aria-label="Clear end time"
                    className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </InspectorRow>
          )}

          {/* Completed Time */}
          {!hideLogExtraTimestamps &&
            (entry.completedAt ||
              entry.type === "task" ||
              (entry.type === "log" && !logCreatedOnly)) && (
              <InspectorRow
                icon={<Check className="w-3.5 h-3.5" />}
                label="Completed"
              >
                <div className="flex items-center gap-1 -mx-1">
                  <input
                    type="time"
                    value={completedTimeStr}
                    onChange={(e) => handleCompletedTimeChange(e.target.value)}
                    aria-label="Completed time"
                    className="h-8 rounded-lg border px-2.5 text-xs font-mono tabular-nums outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: entry.completedAt
                        ? "var(--success)"
                        : "var(--text-muted)",
                    }}
                  />
                  {entry.completedAt && (
                    <button
                      type="button"
                      onClick={() => handleCompletedTimeChange("")}
                      aria-label="Clear completed time"
                      className="h-5 w-5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </InspectorRow>
            )}

          {/* Duration Cap (Timeline & eligible Autofocus tasks) */}
          {entry.type === "task" &&
            (entry.source !== "autofocus" ||
              isAutofocusDurationEligibleType(entry.autofocusType ?? "t")) &&
            (() => {
              const formattedCurrent = formatDurationMinutesCompact(
                entry.durationMinutes,
              );
              const capPreview =
                entry.durationMinutes && !entry.completed
                  ? resolveEntryCompletedAt(
                      entry,
                      new Date(Date.now() + 365 * 86400_000),
                    )
                  : null;
              const presets: Array<{ label: string; minutes: number | null }> = [
                { label: "Off", minutes: null },
                { label: "15m", minutes: 15 },
                { label: "30m", minutes: 30 },
                { label: "1h", minutes: 60 },
                { label: "2h", minutes: 120 },
              ];
              return (
                <InspectorRow
                  icon={<Timer className="w-3.5 h-3.5" />}
                  label="Duration"
                  alignTop
                >
                  <div className="space-y-1.5 -mx-1">
                    <div className="flex flex-wrap items-center gap-1">
                      {presets.map((preset) => {
                        const active =
                          (entry.durationMinutes ?? null) === preset.minutes;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              handleSetDurationMinutes(preset.minutes)
                            }
                            className="px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums transition-colors cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "transparent",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                      <input
                        type="text"
                        value={durationDraft}
                        onChange={(e) => setDurationDraft(e.target.value)}
                        onBlur={commitDurationDraft}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitDurationDraft();
                            (e.currentTarget as HTMLInputElement).blur();
                          } else if (e.key === "Escape") {
                            setDurationDraft(formattedCurrent ?? "");
                            (e.currentTarget as HTMLInputElement).blur();
                          }
                        }}
                        placeholder="Custom (45m)"
                        aria-label="Custom task duration"
                        className="w-28 h-8 rounded-lg border px-2.5 text-[11px] font-mono tabular-nums outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    {capPreview?.usedDurationCap &&
                      capPreview.anchorIso &&
                      formattedCurrent && (
                        <p
                          className="px-1 text-[10.5px] font-mono tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Caps at{" "}
                          {formatTime(
                            capPreview.completedAtIso,
                            workspace.settings.timeFormat,
                          )}{" "}
                          ({capPreview.anchorKind}{" "}
                          {formatTime(
                            capPreview.anchorIso,
                            workspace.settings.timeFormat,
                          )}{" "}
                          + {formattedCurrent})
                        </p>
                      )}
                  </div>
                </InspectorRow>
              );
            })()}

          {/* Event Category, Attendance, Location */}
          {entry.type === "event" && (
            <>
              <InspectorRow
                icon={<Tag className="w-3.5 h-3.5" />}
                label="Category"
              >
                <div className="relative inline-flex items-center max-w-full">
                  <select
                    value={eventCategory}
                    onChange={(e) =>
                      setEventCategory(e.target.value as EventCategory)
                    }
                    aria-label="Event category"
                    className="appearance-none h-8 pl-2.5 pr-7 rounded-lg border text-xs font-medium capitalize outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <option
                      value="official"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Official
                    </option>
                    <option
                      value="personal"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Personal
                    </option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="w-3.5 h-3.5 pointer-events-none absolute right-2 opacity-50"
                  />
                </div>
              </InspectorRow>

              <InspectorRow
                icon={<Users className="w-3.5 h-3.5" />}
                label="Attendance"
              >
                <div className="relative inline-flex items-center max-w-full">
                  <select
                    value={attendance ?? ""}
                    onChange={(e) => {
                      const nextVal = (e.target.value || null) as EventAttendance;
                      setAttendance(nextVal);
                      setEventAttendance(entry.id, nextVal);
                    }}
                    aria-label="Event attendance"
                    className="appearance-none h-8 pl-2.5 pr-7 rounded-lg border text-xs font-medium outline-none cursor-pointer transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color:
                        attendance === "attended"
                          ? "var(--success)"
                          : attendance === "missed"
                            ? "var(--danger)"
                            : "var(--text-primary)",
                    }}
                  >
                    <option
                      value=""
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Pending
                    </option>
                    <option
                      value="attended"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Attended
                    </option>
                    <option
                      value="missed"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Missed
                    </option>
                    <option
                      value="universal"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Universal
                    </option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="w-3.5 h-3.5 pointer-events-none absolute right-2 opacity-50"
                  />
                </div>
              </InspectorRow>

              <InspectorRow
                icon={<MapPin className="w-3.5 h-3.5" />}
                label="Location"
              >
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Empty"
                  className="w-full max-w-[210px] h-8 rounded-lg border px-2.5 text-xs outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] placeholder:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </InspectorRow>
            </>
          )}

          {/* Note Properties */}
          {entry.type === "note" && (
            <>
              <InspectorRow
                icon={<BookOpen className="w-3.5 h-3.5" />}
                label="Notebook"
              >
                <NotebookPropertyPicker
                  notebooks={workspace.noteNotebooks || []}
                  selectedNotebookId={notebookId}
                  onSelectNotebook={setNotebookId}
                />
              </InspectorRow>

              <InspectorRow
                icon={<GitBranch className="w-3.5 h-3.5" />}
                label="Parent Page"
              >
                <ParentPagePropertyPicker
                  candidateNotes={availableParentNotes}
                  notebooks={workspace.noteNotebooks || []}
                  currentNotebookId={notebookId}
                  selectedParentId={parentId}
                  onSelectParent={(pn) => setParentId(pn ? pn.id : null)}
                />
              </InspectorRow>

              <InspectorRow
                icon={<Eye className="w-3.5 h-3.5" />}
                label="Timeline"
              >
                <button
                  type="button"
                  onClick={() => setSyncToTimeline((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-md px-2 py-1 -mx-1 text-xs transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  aria-pressed={syncToTimeline}
                >
                  <span
                    className="h-4 w-7 rounded-full p-0.5 transition-colors flex items-center"
                    style={{
                      backgroundColor: syncToTimeline
                        ? "var(--accent)"
                        : "var(--border-strong)",
                      justifyContent: syncToTimeline
                        ? "flex-end"
                        : "flex-start",
                    }}
                  >
                    <span className="w-3 h-3 rounded-full bg-white shadow-xs" />
                  </span>
                  <span
                    style={{
                      color: syncToTimeline
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                    }}
                  >
                    {syncToTimeline ? "Shown on spine" : "Notes only"}
                  </span>
                </button>
              </InspectorRow>

              {(() => {
                const linkedBook: BookRecord | null = bookLink?.bookId
                  ? workspace.books.find((b) => b.id === bookLink.bookId) ||
                    null
                  : null;
                const isRemovedSnapshot = Boolean(bookLink && !linkedBook);

                return (
                  <InspectorRow
                    icon={<BookOpen className="w-3.5 h-3.5" />}
                    label="Book"
                    alignTop
                  >
                    <div className="space-y-1.5 -mx-1 px-1">
                      <BookLinkPicker
                        books={workspace.books}
                        selectedBook={linkedBook}
                        removedBookTitle={
                          isRemovedSnapshot && bookLink
                            ? bookLink.bookTitle
                            : null
                        }
                        emptyLabel="None (unlinked)"
                        onSelectBook={(chosen) => {
                          if (!chosen) {
                            setBookLink(null);
                            return;
                          }
                          setBookLink(buildBookNoteLink(chosen, bookLink?.quote));
                        }}
                      />

                      {bookLink && linkedBook && (
                        <div className="flex flex-wrap items-center gap-2">
                          {onJumpToBookLocation && (
                            <button
                              type="button"
                              onClick={() => {
                                flushChanges();
                                flushBodySave();
                                onJumpToBookLocation(bookLink);
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              <span>Jump to {bookLink.locationLabel}</span>
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setBookLink(null)}
                            className="text-[11px] hover:underline cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Unlink
                          </button>
                        </div>
                      )}
                    </div>
                  </InspectorRow>
                );
              })()}
            </>
          )}

          {/* Tags */}
          <InspectorRow
            icon={<Hash className="w-3.5 h-3.5" />}
            label="Tags"
            alignTop
          >
            <div className="space-y-1 -mx-1 px-1 py-0.5">
              <div className="flex flex-wrap items-center gap-1">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setTags((prev) => prev.filter((t) => t !== tag))
                    }
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-mono cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    <span>#{tag}</span>
                    <X className="w-2.5 h-2.5 opacity-65" />
                  </button>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAddTag(tagInput);
                  }}
                  className="inline-flex items-center"
                >
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onBlur={() => {
                      if (tagInput.trim()) handleAddTag(tagInput);
                    }}
                    placeholder="+ Add tag"
                    className="w-28 h-7 rounded-lg border px-2 text-[11px] font-mono outline-none transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] placeholder:opacity-55"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                </form>
              </div>
              {allTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {allTags
                    .filter((t) => !tags.includes(t))
                    .slice(0, 6)
                    .map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => handleAddTag(t)}
                        className="text-[11px] font-mono hover:underline cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        +#{t}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </InspectorRow>

          {/* Linked Lists (Notes & Events or entries with linked lists) */}
          {(entry.type === "note" ||
            entry.type === "event" ||
            listIds.length > 0) &&
            activeLists.length > 0 && (
              <InspectorRow
                icon={<Link2 className="w-3.5 h-3.5" />}
                label="Lists"
                alignTop
              >
                <ListsPropertyPicker
                  lists={activeLists}
                  selectedListIds={listIds}
                  onToggleList={(targetId) =>
                    setListIds((prev) =>
                      prev.includes(targetId)
                        ? prev.filter((id) => id !== targetId)
                        : [...prev, targetId],
                    )
                  }
                  onClearAll={() => setListIds([])}
                />
              </InspectorRow>
            )}

          {/* Linked List Items (Notes) */}
          {entry.type === "note" && (
            <InspectorRow
              icon={<ListChecks className="w-3.5 h-3.5" />}
              label="List Items"
              alignTop
            >
              <ListItemLinksPicker
                links={listItemLinks}
                onChangeLinks={setListItemLinks}
                onJumpToListItem={onJumpToListItem}
                onBeforeJump={() => {
                  flushChanges();
                  flushBodySave();
                }}
              />
            </InspectorRow>
          )}
        </div>

        {/* Achievement Evidence Properties */}
        {entry.isAchievement && (
          <div
            className="pb-4 border-b"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <AchievementEvidenceEditorBlock
              compact
              coreProof={coreProof}
              onChangeCoreProof={setCoreProof}
              proofTakeaway={proofTakeaway}
              onChangeProofTakeaway={setProofTakeaway}
              proofUrl={proofUrl}
              onChangeProofUrl={setProofUrl}
              proofImageUrl={proofImageUrl}
              onChangeProofImageUrl={setProofImageUrl}
              identityLabels={identityLabels}
              onChangeIdentityLabels={setIdentityLabels}
              availableIdentities={availableAchievementIdentities}
              onCreateIdentity={(key) => {
                addAchievementIdentity(key);
              }}
            />
          </div>
        )}

        {/* Rich Notes Editor */}
        <div className="space-y-1.5">
          <div
            className="text-[11px] font-semibold tracking-wide"
            style={{ color: "var(--text-muted)" }}
          >
            Notes
          </div>
          <TiptapEditor
            docId={entry.id}
            content={content}
            onChange={setContent}
            onBlur={(ed) => {
              const html = ed.getHTML();
              const normalized = html === "<p></p>" ? "" : html;
              if (normalized !== content) setContent(normalized);
              flushBodySave();
            }}
            variant="borderless"
            placeholder="Write details, reflections, or type / for blocks..."
            minHeight={200}
            allNotes={entry.type === "note" ? allActiveNotes : undefined}
            onOpenNote={
              entry.type === "note" && onSelectEntry
                ? (noteId, linkTitle) => {
                    const found =
                      noteMap.get(noteId) ??
                      (linkTitle
                        ? allActiveNotes.find(
                            (n) =>
                              (n.title || "").trim().toLowerCase() ===
                              linkTitle.trim().toLowerCase(),
                          )
                        : undefined);
                    if (found) {
                      flushChanges();
                      flushBodySave();
                      onSelectEntry(found.id);
                    }
                  }
                : undefined
            }
            onCreateLinkedNote={
              entry.type === "note"
                ? (linkTitle) =>
                    addNotePage({
                      title: linkTitle,
                      notebookId,
                    })
                : undefined
            }
          />
        </div>
      </div>

      {/* Footer Actions */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-3 border-t shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-canvas)",
        }}
      >
        <button
          type="button"
          onClick={() => toggleEntryAchievement(entry.id)}
          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap shrink-0"
          style={{
            backgroundColor: entry.isAchievement
              ? "rgba(217, 119, 6, 0.14)"
              : "var(--bg-surface)",
            borderColor: entry.isAchievement
              ? "var(--warning)"
              : "var(--border-subtle)",
            color: entry.isAchievement
              ? "var(--warning)"
              : "var(--text-secondary)",
          }}
        >
          <Trophy className="w-3.5 h-3.5 shrink-0" />
          <span>
            {entry.isAchievement ? "Achievement" : "Mark Achievement"}
          </span>
        </button>

        <button
          type="button"
          onClick={handleDelete}
          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          style={{
            backgroundColor: confirmDelete
              ? "rgba(220, 38, 38, 0.12)"
              : "var(--bg-surface)",
            borderColor: confirmDelete
              ? "var(--danger)"
              : "var(--border-subtle)",
            color: confirmDelete ? "var(--danger)" : "var(--text-muted)",
          }}
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>{confirmDelete ? "Confirm delete" : "Delete"}</span>
        </button>
      </div>
    </div>
  );
};
