import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Columns2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Globe,
  Hash,
  Inbox,
  Leaf,
  Merge,
  PanelTop,
  PauseCircle,
  Pencil,
  Pin,
  Play,
  Plus,
  Scissors,
  Sparkles,
  Star,
  StickyNote,
  Tag,
  Target,
  Trash2,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import { isReferenceList } from '../lib/listSpaceUtils';
import { getNoteDescendantIds } from '../lib/noteGraphUtils';
import { ContextMenuRecord, DetailSheetTarget, ListItemStatus } from '../types';
import type { AiChatFolder, AiVaultContextHandlers } from '../types/aiVault';
import { addDaysToKey, formatCompactDayHeading, getTodayKey, toLocalDateKey } from '../utils/date';
import { countLinkedNotesForListItems } from '../utils/listItemLinks';
import { DeleteListItemsConfirmModal } from './lists/DeleteListItemsConfirmModal';
import {
  NoteBranchActionPrompt,
  NoteDeleteBranchModal,
} from './notes/NoteDeleteBranchModal';
import { KansoCalendarPanel } from './ui/KansoDatePicker';

export interface ContextMenuState {
  record: ContextMenuRecord;
  x: number;
  y: number;
}

const LIST_ITEM_STATUS_OPTIONS: Array<{
  id: ListItemStatus;
  label: string;
  color: string;
  Icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'inbox', label: 'Inbox', color: 'var(--text-secondary)', Icon: Inbox },
  { id: 'processing', label: 'In Progress', color: 'var(--accent)', Icon: Clock },
  { id: 'done', label: 'Completed', color: 'var(--success)', Icon: CheckCircle2 },
  { id: 'evergreen', label: 'Evergreen', color: 'var(--evergreen)', Icon: Leaf },
  { id: 'maybe-later', label: 'Maybe Later', color: 'var(--text-muted)', Icon: PauseCircle },
  { id: 'dropped', label: 'Dropped', color: 'var(--danger)', Icon: XCircle },
];

interface UniversalContextMenuProps {
  state: ContextMenuState | null;
  onClose: () => void;
  onOpenDetail: (target: DetailSheetTarget) => void;
  onOpenTimestamps: (entryId: string) => void;
  onSelectListItem?: (itemId: string) => void;
  isListItemSelected?: (itemId: string) => boolean;
  onSelectNote?: (noteId: string) => void;
  isNoteSelected?: (noteId: string) => boolean;
  onOpenListItemAsTab?: (itemId: string) => void;
  onOpenNoteInTab?: (noteId: string) => void;
  onMoveNote?: (noteId: string) => void;
  focusedFocusEntryId?: string | null;
  onToggleFocusSpotlight?: (entryId: string) => void;
  aiVaultHandlersRef?: React.MutableRefObject<AiVaultContextHandlers | null>;
}

export const UniversalContextMenu: React.FC<UniversalContextMenuProps> = ({
  state,
  onClose,
  onOpenDetail,
  onOpenTimestamps,
  onSelectListItem,
  isListItemSelected,
  onSelectNote,
  isNoteSelected,
  onOpenListItemAsTab,
  onOpenNoteInTab,
  onMoveNote,
  focusedFocusEntryId,
  onToggleFocusSpotlight,
  aiVaultHandlersRef,
}) => {
  const {
    workspace,
    pushToast,
    updateEntry,
    moveFocusItem,
    toggleEntryAchievement,
    setEventAttendance,
    duplicateEntry,
    duplicateNotePage,
    moveEntryToDate,
    deleteEntry,
    deleteNotePage,
    updateListItem,
    deleteListItem,
    updateAiChat,
    deleteAiChat,
    deleteAiChatFolder,
  } = useWorkspace();

  const [subPanel, setSubPanel] = useState<
    'none' | 'reschedule' | 'tags' | 'move' | 'due_date' | 'ai_rename' | 'ai_folder'
  >('none');
  const [tagDraft, setTagDraft] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [branchPrompt, setBranchPrompt] = useState<NoteBranchActionPrompt | null>(null);
  const [pendingListItemDelete, setPendingListItemDelete] = useState<{
    id: string;
    title: string;
    exclusivelyLinkedNotesCount: number;
    sharedNotesCount: number;
  } | null>(null);

  useEffect(() => {
    setSubPanel('none');
    setTagDraft('');
    setRenameDraft('');
  }, [state]);

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (subPanel !== 'none') setSubPanel('none');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state, subPanel, onClose]);

  const modals = (
    <>
      <NoteDeleteBranchModal
        prompt={branchPrompt}
        onCancel={() => setBranchPrompt(null)}
        onChoose={(mode) => {
          if (branchPrompt) {
            deleteNotePage(branchPrompt.noteId, mode);
          }
          setBranchPrompt(null);
        }}
      />
      {pendingListItemDelete && (
        <DeleteListItemsConfirmModal
          open={Boolean(pendingListItemDelete)}
          itemCount={1}
          itemTitle={pendingListItemDelete.title}
          exclusivelyLinkedNotesCount={pendingListItemDelete.exclusivelyLinkedNotesCount}
          sharedNotesCount={pendingListItemDelete.sharedNotesCount}
          onCancel={() => setPendingListItemDelete(null)}
          onConfirm={(linkedNotesBehavior) => {
            deleteListItem(pendingListItemDelete.id, linkedNotesBehavior);
            setPendingListItemDelete(null);
          }}
        />
      )}
    </>
  );

  if (!state) return modals;

  const { record } = state;
  // Pull fresh entity from workspace so inline tag edits stay live
  const freshEntry =
    record.kind === 'entry'
      ? workspace.entries.find((e) => e.id === record.entry.id) || record.entry
      : null;
  const freshListItem =
    record.kind === 'list_item'
      ? workspace.listItems.find((i) => i.id === record.item.id) || record.item
      : null;
  const freshListItemCollection = freshListItem
    ? workspace.lists.find((l) => l.id === freshListItem.listId) || null
    : null;
  const hideListItemStatus = isReferenceList(freshListItemCollection);
  const freshAiChat =
    record.kind === 'ai_chat'
      ? (workspace.aiChats || []).find((c) => c.id === record.chat.id) || record.chat
      : null;
  const freshAiFolder =
    record.kind === 'ai_chat_folder'
      ? (workspace.aiChatFolders || []).find((f) => f.id === record.folder.id) || record.folder
      : null;
  const aiHandlers = aiVaultHandlersRef?.current ?? null;

  const isEntry = Boolean(freshEntry);
  const isAiVaultRecord =
    record.kind === 'ai_chat' ||
    record.kind === 'ai_chat_folder' ||
    record.kind === 'ai_chat_topic' ||
    record.kind === 'ai_chat_tag' ||
    record.kind === 'ai_chat_turn';

  const title = freshEntry
    ? freshEntry.title
    : freshListItem
      ? freshListItem.title
      : freshAiChat
        ? freshAiChat.title || 'Untitled AI Chat'
        : freshAiFolder
          ? freshAiFolder.name
          : record.kind === 'ai_chat_topic'
            ? `# ${record.topic}`
            : record.kind === 'ai_chat_tag'
              ? `#${record.tag}`
              : record.kind === 'ai_chat_turn'
                ? `${record.roleBadge} · ${record.roleLabel}`
                : '';

  const currentTags = freshEntry
    ? freshEntry.tags || []
    : freshListItem
      ? freshListItem.tags || []
      : freshAiChat
        ? freshAiChat.tags || []
        : [];

  // Eligibility rules
  const canAchievement = Boolean(
    freshEntry &&
      (freshEntry.type === 'log' ||
        freshEntry.type === 'event' ||
        (freshEntry.type === 'task' && freshEntry.completed))
  );
  const canTimestamps = Boolean(freshEntry);
  const canDuplicate = Boolean(freshEntry);
  const isEvent = Boolean(freshEntry && freshEntry.type === 'event');
  const canReschedule = Boolean(
    freshEntry &&
      !freshEntry.completed &&
      (freshEntry.type === 'task' || freshEntry.type === 'event' || freshEntry.type === 'timeblock')
  );
  const canMoveFocusBucket = Boolean(
    freshEntry && freshEntry.type === 'task' && !freshEntry.completed
  );
  const canFocusSpotlight = Boolean(
    freshEntry &&
      !freshEntry.completed &&
      (freshEntry.source === 'focus-active' ||
        freshEntry.focusBucket === 'x-active' ||
        freshEntry.source === 'focus-anchor' ||
        freshEntry.focusBucket === 'anchor'),
  );
  const isInFocusSpotlight = Boolean(
    freshEntry && focusedFocusEntryId === freshEntry.id,
  );

  const handleOpenDetails = () => {
    if (freshEntry) {
      const mode =
        freshEntry.type === 'note'
          ? 'note'
          : freshEntry.type === 'event'
          ? 'event'
          : freshEntry.type === 'log'
          ? 'log'
          : 'task';
      onOpenDetail({ mode, id: freshEntry.id });
    } else if (freshListItem) {
      onOpenDetail({ mode: 'list_item', id: freshListItem.id });
    }
    onClose();
  };

  const handleAddTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, '').toLowerCase();
    if (!clean || currentTags.includes(clean)) {
      setTagDraft('');
      return;
    }
    const next = [...currentTags, clean];
    if (freshEntry) updateEntry(freshEntry.id, { tags: next });
    else if (freshListItem) updateListItem(freshListItem.id, { tags: next });
    else if (freshAiChat) updateAiChat(freshAiChat.id, { tags: next });
    setTagDraft('');
  };

  const handleRemoveTag = (tag: string) => {
    const next = currentTags.filter((t) => t !== tag);
    if (freshEntry) updateEntry(freshEntry.id, { tags: next });
    else if (freshListItem) updateListItem(freshListItem.id, { tags: next });
    else if (freshAiChat) updateAiChat(freshAiChat.id, { tags: next });
  };

  const handleDelete = () => {
    if (freshEntry) {
      if (freshEntry.type === 'note' && !freshEntry.archived) {
        const activeNotes = workspace.entries.filter(
          (e) => e.type === 'note' && !e.archived
        );
        const descendants = getNoteDescendantIds(freshEntry.id, activeNotes);
        if (descendants.size > 0) {
          const directChildCount = activeNotes.filter(
            (e) => e.parentId === freshEntry.id
          ).length;
          setBranchPrompt({
            action: 'delete',
            noteId: freshEntry.id,
            noteTitle: freshEntry.title || 'Untitled Note',
            directChildCount,
            totalDescendantCount: descendants.size,
          });
          onClose();
          return;
        }
      }
      if (freshEntry.type === 'note') {
        deleteNotePage(freshEntry.id, 'promote');
      } else {
        deleteEntry(freshEntry.id);
      }
    } else if (freshListItem) {
      const impact = countLinkedNotesForListItems(workspace.entries, [freshListItem.id]);
      if (impact.totalAffectedNotes > 0) {
        setPendingListItemDelete({
          id: freshListItem.id,
          title: freshListItem.title || 'Untitled Item',
          exclusivelyLinkedNotesCount: impact.exclusivelyLinkedNotes,
          sharedNotesCount: impact.sharedNotes,
        });
        onClose();
        return;
      }
      deleteListItem(freshListItem.id, 'keep');
    }
    onClose();
  };

  const todayKey = getTodayKey();
  const currentListItemDueKey = freshListItem?.scheduledAt
    ? toLocalDateKey(freshListItem.scheduledAt)
    : '';

  // Compute safe desktop viewport position
  const menuWidth = subPanel === 'due_date' ? 296 : 248;
  const menuHeight = subPanel === 'due_date' ? 380 : isAiVaultRecord ? 430 : 360;
  const safeX =
    typeof window !== 'undefined'
      ? Math.min(Math.max(12, state.x), window.innerWidth - menuWidth - 12)
      : state.x;
  const safeY =
    typeof window !== 'undefined'
      ? Math.min(Math.max(12, state.y), window.innerHeight - menuHeight - 12)
      : state.y;

  const btnCls =
    'w-full flex items-center gap-2.5 px-3 py-2.5 sm:py-2 rounded-lg text-xs font-medium text-left transition-colors hover:bg-[var(--bg-surface-subtle)]';

  const menuContent = (
    <div className="space-y-0.5">
      <div
        className="px-3 py-1.5 text-[11px] font-semibold truncate border-b mb-1"
        style={{ color: 'var(--text-muted)', borderColor: 'var(--border-subtle)' }}
      >
        {title || 'Untitled'}
      </div>

      {subPanel === 'none' && (
        <>
          {freshListItem && !hideListItemStatus && (
            <div
              className="grid grid-cols-6 gap-1 px-1 pb-1.5 pt-0.5 mb-1 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
              role="group"
              aria-label="Status"
            >
              {LIST_ITEM_STATUS_OPTIONS.map(({ id, label, color, Icon }) => {
                const isActive = freshListItem.status === id;
                return (
                  <button
                    key={id}
                    type="button"
                    title={label}
                    aria-label={label}
                    aria-pressed={isActive}
                    onClick={() => {
                      if (freshListItem.status !== id) {
                        updateListItem(freshListItem.id, { status: id });
                      }
                      onClose();
                    }}
                    className="flex items-center justify-center h-9 sm:h-8 rounded-lg border transition-colors hover:bg-[var(--bg-surface-subtle)]"
                    style={{
                      backgroundColor: isActive ? 'var(--bg-surface-subtle)' : 'transparent',
                      borderColor: isActive ? 'var(--border-strong)' : 'transparent',
                    }}
                  >
                    <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" style={{ color }} />
                  </button>
                );
              })}
            </div>
          )}

          {freshListItem && onOpenListItemAsTab && (
            <button
              type="button"
              onClick={() => {
                onOpenListItemAsTab(freshListItem.id);
                onClose();
              }}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <PanelTop className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>Open as Tab</span>
            </button>
          )}

          {freshListItem &&
            freshListItem.url &&
            /^https?:\/\//i.test(freshListItem.url.trim()) && (
              <button
                type="button"
                onClick={() => {
                  const safeUrl = freshListItem.url!.trim();
                  void navigator.clipboard?.writeText(safeUrl);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Copy URL</span>
              </button>
            )}

          {freshEntry && freshEntry.type === 'note' && onOpenNoteInTab && (
            <button
              type="button"
              onClick={() => {
                onOpenNoteInTab(freshEntry.id);
                onClose();
              }}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <PanelTop className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>Open in Tab</span>
            </button>
          )}

          {freshEntry && (
            <button
              type="button"
              onClick={handleOpenDetails}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <Edit3 className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
              <span>Edit Details</span>
            </button>
          )}

          {canFocusSpotlight && freshEntry && onToggleFocusSpotlight && (
            <button
              type="button"
              onClick={() => {
                onToggleFocusSpotlight(freshEntry.id);
                onClose();
              }}
              className={btnCls}
              style={{
                color: isInFocusSpotlight ? 'var(--accent)' : 'var(--text-primary)',
                backgroundColor: isInFocusSpotlight ? 'var(--accent-soft)' : undefined,
              }}
            >
              <Play
                className="w-3.5 h-3.5"
                style={{ color: 'var(--accent)' }}
              />
              <span>
                {isInFocusSpotlight ? 'Exit Spotlight' : 'Focus in Spotlight'}
              </span>
            </button>
          )}

          {freshEntry &&
            freshEntry.type === 'note' &&
            !freshEntry.archived && (
              <button
                type="button"
                onClick={() => {
                  updateEntry(freshEntry.id, { pinned: !freshEntry.pinned });
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Pin
                  className="w-3.5 h-3.5"
                  style={{
                    color: freshEntry.pinned
                      ? 'var(--accent)'
                      : 'var(--text-secondary)',
                  }}
                />
                <span>{freshEntry.pinned ? 'Unpin' : 'Pin'}</span>
              </button>
            )}

          {freshEntry &&
            freshEntry.type === 'note' &&
            !freshEntry.archived &&
            onMoveNote && (
              <button
                type="button"
                onClick={() => {
                  onMoveNote(freshEntry.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <FolderInput
                  className="w-3.5 h-3.5"
                  style={{ color: 'var(--text-secondary)' }}
                />
                <span>Move to Notebook...</span>
              </button>
            )}

          {freshEntry &&
            freshEntry.type === 'note' &&
            !freshEntry.archived &&
            onSelectNote && (
              <button
                type="button"
                onClick={() => {
                  onSelectNote(freshEntry.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <CheckSquare
                  className="w-3.5 h-3.5"
                  style={{
                    color: isNoteSelected?.(freshEntry.id)
                      ? 'var(--accent)'
                      : 'var(--text-secondary)',
                  }}
                />
                <span>
                  {isNoteSelected?.(freshEntry.id) ? 'Deselect' : 'Select'}
                </span>
              </button>
            )}

          {freshListItem && onSelectListItem && (
            <button
              type="button"
              onClick={() => {
                onSelectListItem(freshListItem.id);
                onClose();
              }}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <CheckSquare
                className="w-3.5 h-3.5"
                style={{
                  color: isListItemSelected?.(freshListItem.id)
                    ? 'var(--accent)'
                    : 'var(--text-secondary)',
                }}
              />
              <span>
                {isListItemSelected?.(freshListItem.id) ? 'Deselect' : 'Select'}
              </span>
            </button>
          )}

          {canAchievement && freshEntry && (
            <button
              type="button"
              onClick={() => {
                toggleEntryAchievement(freshEntry.id);
                onClose();
              }}
              className={btnCls}
              style={{
                color: freshEntry.isAchievement ? 'var(--warning)' : 'var(--text-primary)',
              }}
            >
              <Trophy className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
              <span>
                {freshEntry.isAchievement ? 'Unmark Achievement' : 'Mark as Achievement'}
              </span>
            </button>
          )}

          {freshEntry &&
            freshEntry.isAchievement &&
            (freshEntry.type !== 'task' || freshEntry.completed) && (
              <button
                type="button"
                onClick={() => {
                  const next = !freshEntry.coreProof;
                  updateEntry(freshEntry.id, { coreProof: next });
                  pushToast(
                    next ? 'Pinned as Core Proof' : 'Removed from Core Proof',
                    'success',
                  );
                  onClose();
                }}
                className={btnCls}
                style={{
                  color: freshEntry.coreProof ? 'var(--warning)' : 'var(--text-primary)',
                }}
              >
                <Star
                  className="w-3.5 h-3.5"
                  style={{ color: 'var(--warning)' }}
                  fill={freshEntry.coreProof ? 'currentColor' : 'none'}
                />
                <span>
                  {freshEntry.coreProof ? 'Unpin Core Proof' : 'Pin as Core Proof'}
                </span>
              </button>
            )}

          {freshListItem && freshListItem.status === 'done' && (
            <button
              type="button"
              onClick={() => {
                const next = !freshListItem.coreProof;
                updateListItem(freshListItem.id, { coreProof: next });
                pushToast(
                  next ? 'Pinned as Core Proof' : 'Removed from Core Proof',
                  'success',
                );
                onClose();
              }}
              className={btnCls}
              style={{
                color: freshListItem.coreProof ? 'var(--warning)' : 'var(--text-primary)',
              }}
            >
              <Star
                className="w-3.5 h-3.5"
                style={{ color: 'var(--warning)' }}
                fill={freshListItem.coreProof ? 'currentColor' : 'none'}
              />
              <span>
                {freshListItem.coreProof ? 'Unpin Core Proof' : 'Pin as Core Proof'}
              </span>
            </button>
          )}

          {canTimestamps && freshEntry && (
            <button
              type="button"
              onClick={() => {
                const id = freshEntry.id;
                onClose();
                onOpenTimestamps(id);
              }}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <Clock className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
              <span>Edit Timestamps</span>
            </button>
          )}

          {canDuplicate && freshEntry && (
            <button
              type="button"
              onClick={() => {
                if (freshEntry.type === 'note') {
                  duplicateNotePage(freshEntry.id);
                } else {
                  duplicateEntry(freshEntry.id);
                }
                onClose();
              }}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
              <span>Duplicate</span>
            </button>
          )}

          {isEvent && freshEntry && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEventAttendance(
                    freshEntry.id,
                    freshEntry.attendance === 'attended' ? null : 'attended'
                  );
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--success)' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {freshEntry.attendance === 'attended' ? 'Clear attended' : 'Mark attended'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEventAttendance(
                    freshEntry.id,
                    freshEntry.attendance === 'missed' ? null : 'missed'
                  );
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--danger)' }}
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>
                  {freshEntry.attendance === 'missed' ? 'Clear missed' : 'Mark missed'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEventAttendance(
                    freshEntry.id,
                    freshEntry.attendance === 'universal' ? null : 'universal'
                  );
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--accent)' }}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>
                  {freshEntry.attendance === 'universal' ? 'Clear universal' : 'Mark universal'}
                </span>
              </button>
            </>
          )}

          {canReschedule && (
            <button
              type="button"
              onClick={() => setSubPanel('reschedule')}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <CalendarClock className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
              <span>Reschedule</span>
            </button>
          )}

          {canMoveFocusBucket && (
            <button
              type="button"
              onClick={() => setSubPanel('move')}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>Move Bucket</span>
            </button>
          )}

          {freshListItem && (
            <button
              type="button"
              onClick={() => setSubPanel('due_date')}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <Calendar
                className="w-3.5 h-3.5"
                style={{
                  color: currentListItemDueKey ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              />
              <span>Due Date</span>
              {currentListItemDueKey && (
                <span
                  className="ml-auto font-mono text-[10px] tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {formatCompactDayHeading(currentListItemDueKey)}
                </span>
              )}
            </button>
          )}

          {(freshEntry || freshListItem) && (
            <>
              <button
                type="button"
                onClick={() => setSubPanel('tags')}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Tag className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Tags {currentTags.length > 0 ? `(${currentTags.length})` : ''}</span>
              </button>

              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

              <button
                type="button"
                onClick={handleDelete}
                className={btnCls}
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </>
          )}

          {/* Adaptive Menu: AI Chat (Cards, List rows, Split items, Reader header) */}
          {freshAiChat && (
            <>
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.openChatTab(freshAiChat.id);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <PanelTop className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Open in Tab</span>
                </button>
              )}

              {aiHandlers?.toggleSplitChat && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.toggleSplitChat?.(freshAiChat.id);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Columns2 className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                  <span>Open in Split View</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  updateAiChat(freshAiChat.id, { favorite: !freshAiChat.favorite });
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    freshAiChat.favorite ? 'fill-amber-400 text-amber-400' : ''
                  }`}
                  style={{ color: freshAiChat.favorite ? undefined : 'var(--text-secondary)' }}
                />
                <span>{freshAiChat.favorite ? 'Remove Favorite' : 'Favorite'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRenameDraft(freshAiChat.title || '');
                  setSubPanel('ai_rename');
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Pencil className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Rename</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (aiHandlers?.requestMoveChat) {
                    aiHandlers.requestMoveChat(freshAiChat);
                    onClose();
                    return;
                  }
                  setSubPanel('ai_folder');
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <FolderOpen className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Move to Folder…</span>
              </button>

              <button
                type="button"
                onClick={() => setSubPanel('tags')}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Tag className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Tags {currentTags.length > 0 ? `(${currentTags.length})` : ''}</span>
              </button>

              {aiHandlers && (
                <>
                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
                  <button
                    type="button"
                    onClick={() => {
                      aiHandlers.appendMarkdown(freshAiChat);
                      onClose();
                    }}
                    className={btnCls}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Plus className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                    <span>Append Markdown</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      aiHandlers.sendChatToNote(freshAiChat);
                      onClose();
                    }}
                    className={btnCls}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <FileText className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Send to Note</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      aiHandlers.copyChatMarkdown(freshAiChat);
                      onClose();
                    }}
                    className={btnCls}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                    <span>Copy Thread</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      aiHandlers.exportChatMarkdown(freshAiChat);
                      onClose();
                    }}
                    className={btnCls}
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Download className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                    <span>Export Markdown</span>
                  </button>
                </>
              )}

              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

              <button
                type="button"
                onClick={() => {
                  if (aiHandlers) {
                    aiHandlers.requestDeleteChat(freshAiChat);
                  } else {
                    deleteAiChat(freshAiChat.id);
                  }
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </>
          )}

          {/* Adaptive Menu: AI Vault Sidebar Folder */}
          {freshAiFolder && (
            <>
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.selectScope({ kind: 'folder', folderId: freshAiFolder.id });
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <FolderOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Open Folder</span>
                </button>
              )}
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.selectScope(
                      { kind: 'folder', folderId: freshAiFolder.id },
                      { newTab: true },
                    );
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Open in New Tab</span>
                </button>
              )}
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.createBlankChatInFolder(freshAiFolder.id);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>New AI Chat Here</span>
                </button>
              )}
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.createFolder(freshAiFolder.id);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <FolderPlus className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                  <span>New Subfolder</span>
                </button>
              )}
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.editFolder(freshAiFolder);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Pencil className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                  <span>Rename &amp; Icon</span>
                </button>
              )}

              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

              <button
                type="button"
                onClick={() => {
                  if (aiHandlers) {
                    aiHandlers.deleteFolder(freshAiFolder);
                  } else {
                    deleteAiChatFolder(freshAiFolder.id);
                  }
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Folder</span>
              </button>
            </>
          )}

          {/* Adaptive Menu: AI Vault Sidebar Topic */}
          {record.kind === 'ai_chat_topic' && (
            <>
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.selectScope({ kind: 'topic', topic: record.topic });
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Hash className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Filter by Topic</span>
                </button>
              )}
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.selectScope(
                      { kind: 'topic', topic: record.topic },
                      { newTab: true },
                    );
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Open in New Tab</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRenameDraft(record.topic);
                  setSubPanel('ai_rename');
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Pencil className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Rename Topic</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(record.topic);
                    pushToast(`Copied "${record.topic}"`, 'success');
                  }
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Copy Topic</span>
              </button>
              {aiHandlers && (
                <>
                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
                  <button
                    type="button"
                    onClick={() => {
                      aiHandlers.removeTopic(record.topic);
                      onClose();
                    }}
                    className={btnCls}
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove from All Chats</span>
                  </button>
                </>
              )}
            </>
          )}

          {/* Adaptive Menu: AI Vault Sidebar Tag */}
          {record.kind === 'ai_chat_tag' && (
            <>
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.selectScope({ kind: 'tag', tag: record.tag });
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Tag className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Filter by Tag</span>
                </button>
              )}
              {aiHandlers && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.selectScope(
                      { kind: 'tag', tag: record.tag },
                      { newTab: true },
                    );
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <ExternalLink className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Open in New Tab</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRenameDraft(record.tag);
                  setSubPanel('ai_rename');
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Pencil className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Rename Tag</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof navigator !== 'undefined' && navigator.clipboard) {
                    void navigator.clipboard.writeText(`#${record.tag}`);
                    pushToast(`Copied #${record.tag}`, 'success');
                  }
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Copy #{record.tag}</span>
              </button>
              {aiHandlers && (
                <>
                  <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />
                  <button
                    type="button"
                    onClick={() => {
                      aiHandlers.removeTagGlobally(record.tag);
                      onClose();
                    }}
                    className={btnCls}
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove Tag from All</span>
                  </button>
                </>
              )}
            </>
          )}

          {/* Adaptive Menu: Conversation Turn inside AiVaultReader */}
          {record.kind === 'ai_chat_turn' && aiHandlers && (
            <>
              <button
                type="button"
                onClick={() => {
                  aiHandlers.copyTurnMarkdown?.(record.turn);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Copy className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Copy Turn</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  aiHandlers.toggleEditTurn?.(record.turn.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Pencil className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>{record.isEditing ? 'Finish Editing' : 'Edit Turn'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  aiHandlers.toggleCollapseTurn?.(record.turn.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                {record.turn.collapsed ? (
                  <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                )}
                <span>{record.turn.collapsed ? 'Expand Turn' : 'Collapse Turn'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  aiHandlers.sendTurnToNote?.(record.chat, record.turn);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <FileText className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Send Turn to Note</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  aiHandlers.splitTurn?.(record.turn.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <Scissors className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Split Turn Blocks</span>
              </button>

              {record.turnIndex < record.totalTurns - 1 && (
                <button
                  type="button"
                  onClick={() => {
                    aiHandlers.mergeWithNextTurn?.(record.turn.id);
                    onClose();
                  }}
                  className={btnCls}
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Merge className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                  <span>Merge with Next</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  aiHandlers.insertNoteBelowTurn?.(record.turn.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--text-primary)' }}
              >
                <StickyNote className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Insert Note Below</span>
              </button>

              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

              <button
                type="button"
                disabled={record.turnIndex === 0}
                onClick={() => {
                  aiHandlers.moveTurn?.(record.turn.id, -1);
                  onClose();
                }}
                className={`${btnCls} disabled:opacity-35 disabled:cursor-not-allowed`}
                style={{ color: 'var(--text-primary)' }}
              >
                <ArrowUp className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Move Up</span>
              </button>

              <button
                type="button"
                disabled={record.turnIndex >= record.totalTurns - 1}
                onClick={() => {
                  aiHandlers.moveTurn?.(record.turn.id, 1);
                  onClose();
                }}
                className={`${btnCls} disabled:opacity-35 disabled:cursor-not-allowed`}
                style={{ color: 'var(--text-primary)' }}
              >
                <ArrowDown className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
                <span>Move Down</span>
              </button>

              <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

              <button
                type="button"
                onClick={() => {
                  aiHandlers.deleteTurn?.(record.turn.id);
                  onClose();
                }}
                className={btnCls}
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Turn</span>
              </button>
            </>
          )}
        </>
      )}

      {subPanel === 'move' && freshEntry && (
        <div className="space-y-1 p-1">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Move to bucket
            </span>
            <button
              type="button"
              onClick={() => setSubPanel('none')}
              className="text-[11px]"
              style={{ color: 'var(--accent)' }}
            >
              Back
            </button>
          </div>
          {[
            {
              id: 'x-active' as const,
              label: 'X-Active Tasks',
              active:
                freshEntry.source === 'focus-active' ||
                freshEntry.focusBucket === 'x-active',
            },
            {
              id: 'anchor' as const,
              label: 'Daily Anchors',
              active:
                freshEntry.source === 'focus-anchor' ||
                freshEntry.focusBucket === 'anchor',
            },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                const res = moveFocusItem(freshEntry.id, opt.id);
                onClose();
                if (!res.ok && res.reason === 'capacity') {
                  window.dispatchEvent(
                    new CustomEvent('kanso:focus-swap-request', {
                      detail: { entryId: freshEntry.id },
                    }),
                  );
                }
              }}
              className={btnCls}
              style={{
                color: opt.active ? 'var(--accent)' : 'var(--text-primary)',
                backgroundColor: opt.active ? 'var(--accent-soft)' : undefined,
              }}
            >
              {opt.id === 'x-active' ? (
                <Target className="w-3.5 h-3.5" style={{ color: 'var(--color-entity-blue)' }} />
              ) : (
                <Clock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              )}
              <span>{opt.label}</span>
            </button>
          ))}
          {(workspace.customTabs ?? []).map((ct) => {
            const active =
              freshEntry.source === 'custom-tab' && freshEntry.tabId === ct.id;
            return (
              <button
                key={ct.id}
                type="button"
                onClick={() => {
                  moveFocusItem(freshEntry.id, 'custom-tab', { tabId: ct.id });
                  onClose();
                }}
                className={btnCls}
                style={{
                  color: active ? ct.color : 'var(--text-primary)',
                  backgroundColor: active ? 'var(--accent-soft)' : undefined,
                }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: ct.color }}
                />
                <span className="truncate">{ct.name}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              moveFocusItem(freshEntry.id, 'timeline');
              onClose();
            }}
            className={btnCls}
            style={{ color: 'var(--text-secondary)' }}
          >
            <CalendarClock className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
            <span>Timeline only</span>
          </button>
        </div>
      )}

      {subPanel === 'reschedule' && freshEntry && (
        <div className="space-y-1 p-1">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Reschedule to
            </span>
            <button
              type="button"
              onClick={() => setSubPanel('none')}
              className="text-[11px]"
              style={{ color: 'var(--accent)' }}
            >
              Back
            </button>
          </div>
          {[
            { label: 'Today', key: todayKey },
            { label: 'Tomorrow', key: addDaysToKey(todayKey, 1) },
            { label: '+2 Days', key: addDaysToKey(todayKey, 2) },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => {
                moveEntryToDate(freshEntry.id, opt.key);
                onClose();
              }}
              className={btnCls}
              style={{ color: 'var(--text-primary)' }}
            >
              <CalendarClock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              <span>{opt.label}</span>
              <span className="ml-auto font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {opt.key.slice(5)}
              </span>
            </button>
          ))}
        </div>
      )}

      {subPanel === 'due_date' && freshListItem && (
        <div className="space-y-2 p-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Due Date
            </span>
            <button
              type="button"
              onClick={() => setSubPanel('none')}
              className="text-[11px] cursor-pointer"
              style={{ color: 'var(--accent)' }}
            >
              Back
            </button>
          </div>
          <KansoCalendarPanel
            compact
            value={currentListItemDueKey}
            onSelectDate={(dateKey) => {
              updateListItem(freshListItem.id, {
                scheduledAt: dateKey
                  ? new Date(`${dateKey}T12:00:00`).toISOString()
                  : null,
              });
              onClose();
            }}
          />
        </div>
      )}

      {subPanel === 'tags' && (
        <div className="space-y-2.5 p-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {isEntry ? 'Entry Tags' : freshAiChat ? 'Chat Tags' : 'Item Tags'}
            </span>
            <button
              type="button"
              onClick={() => setSubPanel('none')}
              className="text-[11px]"
              style={{ color: 'var(--accent)' }}
            >
              Done
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAddTag(tagDraft);
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              placeholder="Add tag..."
              autoFocus
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              className="h-8 w-8 flex items-center justify-center rounded-lg shrink-0"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              aria-label="Add tag"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>

          {currentTags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {currentTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => handleRemoveTag(tag)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-mono"
                  style={{
                    backgroundColor: 'var(--bg-surface-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span>#{tag}</span>
                  <X className="w-3 h-3 opacity-60" />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              No tags yet.
            </p>
          )}
        </div>
      )}

      {subPanel === 'ai_rename' &&
        (freshAiChat || record.kind === 'ai_chat_topic' || record.kind === 'ai_chat_tag') && (
          <div className="space-y-2.5 p-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {freshAiChat
                  ? 'Rename Chat'
                  : record.kind === 'ai_chat_topic'
                    ? 'Rename Topic'
                    : 'Rename Tag'}
              </span>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                className="text-[11px]"
                style={{ color: 'var(--accent)' }}
              >
                Back
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = renameDraft.trim();
                if (!clean) return;
                if (freshAiChat) {
                  updateAiChat(freshAiChat.id, { title: clean });
                } else if (record.kind === 'ai_chat_topic') {
                  aiHandlers?.renameTopic(record.topic, clean);
                } else if (record.kind === 'ai_chat_tag') {
                  aiHandlers?.renameTag(record.tag, clean.replace(/^#/, '').toLowerCase());
                }
                onClose();
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                placeholder="Enter name..."
                autoFocus
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                className="h-8 w-8 flex items-center justify-center rounded-lg shrink-0"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                aria-label="Save name"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}

      {subPanel === 'ai_folder' && freshAiChat && (
        <div className="space-y-1 p-1">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Move to Folder
            </span>
            <button
              type="button"
              onClick={() => setSubPanel('none')}
              className="text-[11px]"
              style={{ color: 'var(--accent)' }}
            >
              Back
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto space-y-0.5">
            <button
              type="button"
              onClick={() => {
                updateAiChat(freshAiChat.id, { folderId: null });
                pushToast('Moved to Unfiled', 'success');
                onClose();
              }}
              className={btnCls}
              style={{
                color: !freshAiChat.folderId ? 'var(--accent)' : 'var(--text-primary)',
                backgroundColor: !freshAiChat.folderId ? 'var(--accent-soft)' : undefined,
              }}
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span className="truncate">Unfiled</span>
              {!freshAiChat.folderId && <Check className="w-3.5 h-3.5 ml-auto shrink-0" />}
            </button>
            {(() => {
              const allFolders = [...(workspace.aiChatFolders || [])].sort(
                (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name),
              );
              const renderFolderOptions = (
                parentId: string | null,
                depth: number,
              ): React.ReactNode =>
                allFolders
                  .filter((f) => (f.parentId ?? null) === parentId)
                  .map((folder: AiChatFolder) => {
                    const selected = freshAiChat.folderId === folder.id;
                    return (
                      <React.Fragment key={folder.id}>
                        <button
                          type="button"
                          onClick={() => {
                            updateAiChat(freshAiChat.id, { folderId: folder.id });
                            pushToast(`Moved to ${folder.name}`, 'success');
                            onClose();
                          }}
                          className={btnCls}
                          style={{
                            paddingLeft: `${12 + depth * 14}px`,
                            color: selected ? 'var(--accent)' : 'var(--text-primary)',
                            backgroundColor: selected ? 'var(--accent-soft)' : undefined,
                          }}
                        >
                          <FolderOpen className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          <span className="truncate">{folder.name}</span>
                          {selected && <Check className="w-3.5 h-3.5 ml-auto shrink-0" />}
                        </button>
                        {renderFolderOptions(folder.id, depth + 1)}
                      </React.Fragment>
                    );
                  });
              return renderFolderOptions(null, 0);
            })()}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="Actions menu">
      <div className="fixed inset-0 bg-black/25 sm:bg-transparent" onClick={onClose} />

      {/* Desktop Floating Popover */}
      <div
        className="hidden sm:block fixed z-10 rounded-xl border p-1.5 max-h-[min(82vh,520px)] overflow-y-auto"
        style={{
          width: menuWidth,
          left: safeX,
          top: safeY,
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {menuContent}
      </div>

      {/* Mobile Slide-Up Bottom Action Sheet */}
      <div
        className="sm:hidden fixed bottom-0 left-0 right-0 z-10 rounded-t-2xl border-t px-3 pt-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] max-h-[80vh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pb-2">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>
        {menuContent}
      </div>
      {modals}
    </div>
  );
};
