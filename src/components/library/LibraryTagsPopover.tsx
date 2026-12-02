import {
  ArrowDownUp,
  Check,
  GitMerge,
  Pencil,
  Search,
  Settings2,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import type { TagMatchMode, TagSortMode } from "../../types/library";

interface TagEntry {
  name: string;
  count: number;
}

interface LibraryTagsPopoverProps {
  isOpen: boolean;
  allTags: TagEntry[];
  selectedTags: string[];
  tagMatchMode: TagMatchMode;
  tagSortMode: TagSortMode;
  onToggleTag: (tag: string) => void;
  onClearTags: () => void;
  onTagMatchModeChange: (mode: TagMatchMode) => void;
  onTagSortModeChange: (mode: TagSortMode) => void;
  onRenameTag: (oldName: string, newName: string) => void;
  onMergeTag: (sourceName: string, targetName: string) => void;
  onDeleteTag: (tagName: string) => void;
  onClose: () => void;
}

export const LibraryTagsPopover: React.FC<LibraryTagsPopoverProps> = ({
  isOpen,
  allTags,
  selectedTags,
  tagMatchMode,
  tagSortMode,
  onToggleTag,
  onClearTags,
  onTagMatchModeChange,
  onTagSortModeChange,
  onRenameTag,
  onMergeTag,
  onDeleteTag,
  onClose,
}) => {
  const [mode, setMode] = useState<"filter" | "manage">("filter");
  const [query, setQuery] = useState("");
  const [renamingTag, setRenamingTag] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [mergingTag, setMergingTag] = useState<string | null>(null);
  const [mergeTarget, setMergeTarget] = useState("");
  const [deletingTag, setDeletingTag] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setRenamingTag(null);
    setMergingTag(null);
    setDeletingTag(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (renamingTag) setRenamingTag(null);
        else if (mergingTag) setMergingTag(null);
        else if (deletingTag) setDeletingTag(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, renamingTag, mergingTag, deletingTag, onClose]);

  const sortedTags = useMemo(() => {
    const copy = [...allTags];
    if (tagSortMode === "alpha") {
      copy.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      copy.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    }
    return copy;
  }, [allTags, tagSortMode]);

  const filteredTags = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sortedTags;
    return sortedTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [sortedTags, query]);

  if (!isOpen) return null;

  const startRename = (tagName: string) => {
    setMergingTag(null);
    setDeletingTag(null);
    setRenamingTag(tagName);
    setRenameDraft(tagName);
  };

  const commitRename = (oldName: string) => {
    const trimmed = renameDraft.trim().replace(/^#+/, "");
    if (trimmed && trimmed !== oldName) {
      onRenameTag(oldName, trimmed);
    }
    setRenamingTag(null);
    setRenameDraft("");
  };

  const startMerge = (sourceName: string) => {
    setRenamingTag(null);
    setDeletingTag(null);
    setMergingTag(sourceName);
    const firstTarget = sortedTags.find((t) => t.name !== sourceName)?.name ?? "";
    setMergeTarget(firstTarget);
  };

  const commitMerge = (sourceName: string) => {
    if (mergeTarget && mergeTarget !== sourceName) {
      onMergeTag(sourceName, mergeTarget);
    }
    setMergingTag(null);
    setMergeTarget("");
  };

  const content = (
    <div
      role="dialog"
      aria-label="Library tags"
      onClick={(e) => e.stopPropagation()}
      className="w-full sm:w-80 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl overflow-hidden text-xs flex flex-col max-h-[75dvh] sm:max-h-[440px]"
      style={{ boxShadow: "var(--shadow-popover)" }}
    >
      {/* Header: Filter vs Manage tabs + Close */}
      <div className="px-3 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={() => setMode("filter")}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
              mode === "filter"
                ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Tag className="w-3 h-3" />
            <span>Filter</span>
          </button>
          <button
            type="button"
            onClick={() => setMode("manage")}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
              mode === "manage"
                ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Settings2 className="w-3 h-3" />
            <span>Manage</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {selectedTags.length > 0 && mode === "filter" && (
            <button
              type="button"
              onClick={onClearTags}
              className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer px-1"
            >
              Clear ({selectedTags.length})
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tags popover"
            className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search + Sort / Match Controls */}
      <div className="px-3 pt-2.5 pb-2 space-y-2 border-b border-[var(--border-subtle)] shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              mode === "filter" ? "Search tags…" : "Find tag to manage…"
            }
            autoFocus
            className="w-full h-8 pl-8 pr-7 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear tag search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2">
          {/* Match mode toggle (Any OR / All AND) */}
          {mode === "filter" ? (
            <div className="inline-flex items-center p-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={() => onTagMatchModeChange("any")}
                title="Match books with ANY selected tag (OR)"
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  tagMatchMode === "any"
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                Any (OR)
              </button>
              <button
                type="button"
                onClick={() => onTagMatchModeChange("all")}
                title="Match books with ALL selected tags (AND)"
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  tagMatchMode === "all"
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                All (AND)
              </button>
            </div>
          ) : (
            <span className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
              {allTags.length} {allTags.length === 1 ? "tag" : "tags"}
            </span>
          )}

          {/* Sort toggle: Most Used vs A-Z */}
          <button
            type="button"
            onClick={() =>
              onTagSortModeChange(tagSortMode === "count" ? "alpha" : "count")
            }
            title="Switch tag sort order"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowDownUp className="w-3 h-3 opacity-75" />
            <span>{tagSortMode === "count" ? "Most Used" : "A–Z"}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Tag List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
        {allTags.length === 0 ? (
          <div className="py-8 px-3 text-center space-y-1">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              No tags yet
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              Add tags via Edit Metadata or Organize Book.
            </p>
          </div>
        ) : filteredTags.length === 0 ? (
          <p className="py-6 text-center text-[11px] text-[var(--text-muted)]">
            No matching tags.
          </p>
        ) : mode === "filter" ? (
          filteredTags.map((tag) => {
            const active = selectedTags.includes(tag.name);
            return (
              <button
                key={tag.name}
                type="button"
                onClick={() => onToggleTag(tag.name)}
                className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-medium"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                      active
                        ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                        : "border-[var(--border-strong)] text-transparent"
                    }`}
                  >
                    <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                  </span>
                  <span className="truncate">#{tag.name}</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                  {tag.count}
                </span>
              </button>
            );
          })
        ) : (
          filteredTags.map((tag) => {
            const isRenaming = renamingTag === tag.name;
            const isMerging = mergingTag === tag.name;
            const isDeleting = deletingTag === tag.name;

            return (
              <div
                key={tag.name}
                className="rounded-lg border border-[var(--border-subtle)]/80 bg-[var(--bg-surface)]/55 p-2 space-y-1.5"
              >
                {isRenaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(tag.name);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      autoFocus
                      aria-label={`New name for ${tag.name}`}
                      className="flex-1 min-w-0 h-7 px-2 text-xs rounded border border-[var(--accent)] bg-[var(--bg-input)] text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="submit"
                      className="h-7 px-2 rounded bg-[var(--accent)] text-[var(--accent-contrast)] text-[11px] font-medium cursor-pointer shrink-0"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setRenamingTag(null)}
                      className="h-7 px-1.5 rounded border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="font-medium text-[var(--text-primary)] truncate">
                        #{tag.name}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                        ({tag.count})
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startRename(tag.name)}
                        title={`Rename #${tag.name}`}
                        aria-label={`Rename #${tag.name}`}
                        className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {sortedTags.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            isMerging
                              ? setMergingTag(null)
                              : startMerge(tag.name)
                          }
                          title={`Merge #${tag.name} into another tag`}
                          aria-label={`Merge #${tag.name}`}
                          className={`p-1.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                            isMerging
                              ? "text-[var(--accent)] bg-[var(--accent-soft)]"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <GitMerge className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingTag(null);
                          setMergingTag(null);
                          setDeletingTag(isDeleting ? null : tag.name);
                        }}
                        title={`Delete #${tag.name} from all books`}
                        aria-label={`Delete #${tag.name}`}
                        className={`p-1.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer ${
                          isDeleting
                            ? "text-[var(--danger)] bg-[var(--danger)]/10"
                            : "text-[var(--text-secondary)] hover:text-[var(--danger)]"
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {isMerging && (
                  <div className="flex items-center gap-1.5 pt-1 border-t border-[var(--border-subtle)]/70">
                    <select
                      value={mergeTarget}
                      onChange={(e) => setMergeTarget(e.target.value)}
                      aria-label={`Merge ${tag.name} into`}
                      className="flex-1 min-w-0 h-7 px-2 text-[11px] rounded border border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-primary)] outline-none cursor-pointer"
                    >
                      {sortedTags
                        .filter((t) => t.name !== tag.name)
                        .map((t) => (
                          <option key={t.name} value={t.name}>
                            Into #{t.name} ({t.count})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!mergeTarget}
                      onClick={() => commitMerge(tag.name)}
                      className="h-7 px-2 rounded bg-[var(--accent)] text-[var(--accent-contrast)] text-[11px] font-medium disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      Merge
                    </button>
                  </div>
                )}

                {isDeleting && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]/70 text-[11px]">
                    <span className="text-[var(--danger)] truncate">
                      Remove from {tag.count}{" "}
                      {tag.count === 1 ? "book" : "books"}?
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteTag(tag.name);
                          setDeletingTag(null);
                        }}
                        className="h-6 px-2 rounded bg-[var(--danger)] text-white font-medium cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingTag(null)}
                        className="h-6 px-2 rounded border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-30 bg-black/30 lg:bg-transparent"
        onClick={onClose}
      />
      <div className="fixed inset-x-3 top-28 z-40 sm:max-w-sm sm:mx-auto lg:max-w-none lg:mx-0 lg:absolute lg:inset-auto lg:left-0 lg:top-10">
        {content}
      </div>
    </>
  );
};
