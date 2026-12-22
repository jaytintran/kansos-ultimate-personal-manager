import React, { useMemo, useState } from "react";
import {
  BookOpenText,
  Copy,
  GitFork,
  ListTree,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type {
  CompassLensMode,
  CompassNorthStarKey,
  Entry,
  LevelUpCompass,
  LevelUpResource,
  LevelUpSkillNode,
  ListCollection,
  ListItem,
} from "../../../types";
import {
  createDefaultCompass,
  createStarterCompass,
  formatCompassAsMarkdown,
  isCompassEmpty,
} from "../../../lib/compassUtils";
import { levelUpUid } from "../../../lib/levelUpUtils";
import { CompassFlowLens } from "./CompassFlowLens";
import { CompassMapLens } from "./CompassMapLens";
import { CompassDocumentLens } from "./CompassDocumentLens";
import { CompassMeaningPage } from "./CompassMeaningPage";
import { CompassSectionsPage } from "./CompassSectionsPage";
import { CompassVisionGalleryPage } from "./CompassVisionGalleryPage";
import {
  ConfirmCompassActionModal,
  CreateCodeCardModal,
  LogFeedbackModal,
  ManageCategoriesModal,
} from "./CompassModals";
import type { CompassSelection } from "./CompassTypes";

type CompassDrillTarget = null | "meaning" | CompassNorthStarKey;

interface CompassViewProps {
  compass: LevelUpCompass;
  selection: CompassSelection | null;
  families: string[];
  skills: LevelUpSkillNode[];
  resources: LevelUpResource[];
  lists: ListCollection[];
  listItems: ListItem[];
  notes: Entry[];
  focusCount: number;
  recentLogsCount: number;
  achievementsCount: number;
  onSelect: (sel: CompassSelection | null) => void;
  onUpdateCompass: (updater: (prev: LevelUpCompass) => LevelUpCompass) => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToList: (listId: string) => void;
  onJumpToNote: (noteId: string) => void;
  onJumpToView: (view: "focus" | "timeline" | "achievements" | "lists") => void;
  onToast: (message: string, tone?: "neutral" | "success") => void;
}

export const CompassView: React.FC<CompassViewProps> = ({
  compass,
  selection,
  families,
  skills,
  resources,
  lists,
  listItems,
  notes,
  focusCount,
  recentLogsCount,
  achievementsCount,
  onSelect,
  onUpdateCompass,
  onJumpToFamily,
  onJumpToList,
  onJumpToNote,
  onJumpToView,
  onToast,
}) => {
  const [addCardState, setAddCardState] = useState<{
    open: boolean;
    categoryId?: string;
  }>({ open: false });
  const [logFeedbackOpen, setLogFeedbackOpen] = useState(false);
  const [manageCategoriesOpen, setManageCategoriesOpen] = useState(false);
  const [drillTarget, setDrillTarget] = useState<CompassDrillTarget>(null);
  const [confirmAction, setConfirmAction] = useState<
    null | "starter" | "clear"
  >(null);

  const empty = isCompassEmpty(compass);
  const activeLens = compass.preferredLens;

  const handleSelect = (sel: CompassSelection | null) => {
    if (!sel) {
      onSelect(null);
      return;
    }
    if (sel.kind === "meaning") {
      onSelect(null);
      setDrillTarget("meaning");
      return;
    }
    if (sel.kind === "north-star") {
      onSelect(null);
      setDrillTarget(sel.key);
      return;
    }
    setDrillTarget(null);
    onSelect(sel);
  };

  const cardCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of compass.coreCards) {
      map.set(c.categoryId, (map.get(c.categoryId) ?? 0) + 1);
    }
    return map;
  }, [compass.coreCards]);

  const setLens = (lens: CompassLensMode) => {
    onUpdateCompass((prev) => ({ ...prev, preferredLens: lens }));
  };

  const applyStarter = () => {
    const starter = createStarterCompass(families, lists, notes);
    onUpdateCompass(() => ({ ...starter, preferredLens: activeLens }));
    setConfirmAction(null);
    onToast("Loaded starter example — edit or clear anytime", "success");
  };

  const applyClear = () => {
    const fresh = createDefaultCompass();
    onUpdateCompass(() => ({ ...fresh, preferredLens: activeLens }));
    onSelect(null);
    setConfirmAction(null);
    onToast("Cleared Compass back to guided prompts");
  };

  const handleCopyMarkdown = (md: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(md)
        .then(() => onToast("Copied manifesto as Markdown", "success"))
        .catch(() => onToast("Could not access clipboard"));
    } else {
      onToast("Clipboard not available in this browser");
    }
  };

  const lensButtons: Array<{
    id: CompassLensMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "flow", label: "Flow", icon: <ListTree className="w-3.5 h-3.5" /> },
    { id: "map", label: "Map", icon: <GitFork className="w-3.5 h-3.5" /> },
    {
      id: "document",
      label: "Document",
      icon: <BookOpenText className="w-3.5 h-3.5" />,
    },
  ];

  if (drillTarget === "meaning") {
    return (
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <CompassMeaningPage
          meaning={compass.meaning}
          notes={notes}
          onBack={() => setDrillTarget(null)}
          onUpdate={(patch) =>
            onUpdateCompass((prev) => ({
              ...prev,
              meaning: { ...prev.meaning, ...patch },
            }))
          }
          onJumpToNote={onJumpToNote}
        />
      </div>
    );
  }

  if (drillTarget === "purpose" || drillTarget === "mission") {
    return (
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <CompassSectionsPage
          star={compass.northStars[drillTarget]}
          families={families}
          lists={lists}
          notes={notes}
          onBack={() => setDrillTarget(null)}
          onUpdate={(patch) =>
            onUpdateCompass((prev) => ({
              ...prev,
              northStars: {
                ...prev.northStars,
                [drillTarget]: {
                  ...prev.northStars[drillTarget],
                  ...patch,
                },
              },
            }))
          }
          onJumpToFamily={onJumpToFamily}
          onJumpToList={onJumpToList}
          onJumpToNote={onJumpToNote}
        />
      </div>
    );
  }

  if (drillTarget === "vision") {
    return (
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <CompassVisionGalleryPage
          star={compass.northStars.vision}
          onBack={() => setDrillTarget(null)}
          onUpdate={(patch) =>
            onUpdateCompass((prev) => ({
              ...prev,
              northStars: {
                ...prev.northStars,
                vision: {
                  ...prev.northStars.vision,
                  ...patch,
                },
              },
            }))
          }
          onToast={onToast}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
      {/* Compact Lens Switcher & Compass Toolbar */}
      <div
        className="px-2.5 sm:px-5 py-1.5 sm:py-2 border-b flex items-center justify-between gap-2 shrink-0 overflow-x-auto no-scrollbar"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div
          className="flex items-center p-0.5 rounded-lg border shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-canvas)",
          }}
        >
          {lensButtons.map((btn) => {
            const active = activeLens === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setLens(btn.id)}
                className="h-7 px-2 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-medium inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
                style={{
                  backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-muted)",
                  boxShadow: active ? "var(--shadow-card)" : "none",
                }}
              >
                {btn.icon}
                <span className="sm:hidden">
                  {btn.id === "document" ? "Doc" : btn.label}
                </span>
                <span className="hidden sm:inline">{btn.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {empty ? (
            <button
              type="button"
              onClick={applyStarter}
              className="h-7 w-7 sm:w-auto sm:px-2.5 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--accent)",
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
              title="Load Starter Example"
              aria-label="Load Starter Example"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Load Starter Example</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  handleCopyMarkdown(
                    formatCompassAsMarkdown(
                      compass,
                      families,
                      skills,
                      lists,
                      notes,
                    ),
                  )
                }
                className="h-7 w-7 sm:w-auto sm:px-2.5 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-secondary)",
                }}
                title="Copy full Compass as Markdown"
                aria-label="Copy Markdown"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Copy MD</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction("clear")}
                className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-muted)",
                }}
                title="Clear Compass"
                aria-label="Clear Compass"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setAddCardState({ open: true })}
            className="h-7 w-7 sm:w-auto sm:px-2.5 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
            title="Add Code Card"
            aria-label="Add Code Card"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Code Card</span>
          </button>

          <button
            type="button"
            onClick={() => setLogFeedbackOpen(true)}
            className="h-7 w-7 sm:w-auto sm:px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
            title="Log Feedback"
            aria-label="Log Feedback"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Feedback</span>
          </button>
        </div>
      </div>

      {/* Active Lens */}
      {activeLens === "flow" && (
        <CompassFlowLens
          compass={compass}
          selection={selection}
          families={families}
          skills={skills}
          resources={resources}
          lists={lists}
          listItems={listItems}
          notes={notes}
          focusCount={focusCount}
          recentLogsCount={recentLogsCount}
          achievementsCount={achievementsCount}
          onSelect={handleSelect}
          onOpenAddCard={(categoryId) => setAddCardState({ open: true, categoryId })}
          onOpenManageCategories={() => setManageCategoriesOpen(true)}
          onOpenLogFeedback={() => setLogFeedbackOpen(true)}
          onJumpToFamily={onJumpToFamily}
          onJumpToList={onJumpToList}
          onJumpToNote={onJumpToNote}
          onJumpToView={onJumpToView}
          onToggleFeedbackResolved={(id) =>
            onUpdateCompass((prev) => ({
              ...prev,
              feedbackEntries: prev.feedbackEntries.map((fb) =>
                fb.id === id ? { ...fb, resolved: !fb.resolved } : fb,
              ),
            }))
          }
        />
      )}

      {activeLens === "map" && (
        <CompassMapLens
          compass={compass}
          selection={selection}
          families={families}
          skills={skills}
          resources={resources}
          lists={lists}
          listItems={listItems}
          notes={notes}
          focusCount={focusCount}
          recentLogsCount={recentLogsCount}
          achievementsCount={achievementsCount}
          onSelect={handleSelect}
          onUpdateCompass={onUpdateCompass}
          onOpenAddCard={(categoryId) => setAddCardState({ open: true, categoryId })}
          onJumpToFamily={onJumpToFamily}
          onJumpToList={onJumpToList}
          onJumpToNote={onJumpToNote}
          onJumpToView={onJumpToView}
          onOpenLogFeedback={() => setLogFeedbackOpen(true)}
          onToast={onToast}
        />
      )}

      {activeLens === "document" && (
        <CompassDocumentLens
          compass={compass}
          families={families}
          skills={skills}
          lists={lists}
          listItems={listItems}
          notes={notes}
          focusCount={focusCount}
          recentLogsCount={recentLogsCount}
          achievementsCount={achievementsCount}
          onSelect={handleSelect}
          onUpdateCompass={onUpdateCompass}
          onOpenAddCard={(categoryId) => setAddCardState({ open: true, categoryId })}
          onOpenManageCategories={() => setManageCategoriesOpen(true)}
          onOpenLogFeedback={() => setLogFeedbackOpen(true)}
          onJumpToNote={onJumpToNote}
          onJumpToList={onJumpToList}
          onJumpToFamily={onJumpToFamily}
          onJumpToView={onJumpToView}
          onCopyMarkdown={handleCopyMarkdown}
        />
      )}

      {/* Modals */}
      {addCardState.open && (
        <CreateCodeCardModal
          categories={compass.categories}
          defaultCategoryId={addCardState.categoryId}
          families={families}
          notes={notes}
          onClose={() => setAddCardState({ open: false })}
          onCreate={(draft) => {
            const now = new Date().toISOString();
            onUpdateCompass((prev) => ({
              ...prev,
              coreCards: [
                ...prev.coreCards,
                {
                  ...draft,
                  id: levelUpUid("ccard"),
                  sortOrder: prev.coreCards.length,
                  createdAt: now,
                  updatedAt: now,
                },
              ],
            }));
            onToast(`Added "${draft.title}" to Core of Code`, "success");
          }}
        />
      )}

      {logFeedbackOpen && (
        <LogFeedbackModal
          families={families}
          lists={lists}
          notes={notes}
          onClose={() => setLogFeedbackOpen(false)}
          onCreate={(draft) => {
            const now = new Date().toISOString();
            onUpdateCompass((prev) => ({
              ...prev,
              feedbackEntries: [
                {
                  ...draft,
                  id: levelUpUid("cfb"),
                  resolved: false,
                  createdAt: now,
                },
                ...prev.feedbackEntries,
              ],
            }));
            onToast(`Logged feedback "${draft.title}"`, "success");
          }}
        />
      )}

      {manageCategoriesOpen && (
        <ManageCategoriesModal
          categories={compass.categories}
          cardCountByCategory={cardCountByCategory}
          onClose={() => setManageCategoriesOpen(false)}
          onSave={(nextCategories) => {
            onUpdateCompass((prev) => {
              const validIds = new Set(nextCategories.map((c) => c.id));
              const fallback = nextCategories[0]?.id ?? "cat-values";
              return {
                ...prev,
                categories: nextCategories,
                coreCards: prev.coreCards.map((card) =>
                  validIds.has(card.categoryId)
                    ? card
                    : { ...card, categoryId: fallback },
                ),
              };
            });
            onToast("Updated Core of Code categories", "success");
          }}
        />
      )}

      {confirmAction === "starter" && (
        <ConfirmCompassActionModal
          title="Load starter example?"
          description="This will replace your current Compass entries with the editable starter template."
          confirmLabel="Load Starter"
          onCancel={() => setConfirmAction(null)}
          onConfirm={applyStarter}
        />
      )}

      {confirmAction === "clear" && (
        <ConfirmCompassActionModal
          title="Clear Compass?"
          description="This clears your Meaning statement, Core of Code cards, North Stars, linked strategy lists, and feedback entries back to guided empty prompts. Your Notes, Lists, and Skills are never touched."
          confirmLabel="Clear Compass"
          danger
          onCancel={() => setConfirmAction(null)}
          onConfirm={applyClear}
        />
      )}
    </div>
  );
};
