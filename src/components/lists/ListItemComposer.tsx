import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ClipboardPaste,
  ExternalLink,
  Globe,
  Hash,
  Layers,
  Link2,
  Loader2,
  Plus,
  Repeat,
  UserRound,
  X,
} from "lucide-react";
import { isBookmarkList, isReferenceList } from "../../lib/listSpaceUtils";
import type {
  ListCollection,
  ListItem,
  ListItemStatus,
} from "../../types";
import type { BookRecord } from "../../types/library";
import { normalizeExternalUrl } from "../../utils/listBookLinks";
import { extractUrlFromListInput } from "../../utils/nlp";
import { BookLinkPicker } from "../library/BookLinkPicker";
import { isBookTrackingListTitle } from "./ImportLibraryBooksModal";

export type ListItemComposerDisplayMode =
  | "quick-bar"
  | "quick-dock"
  | "modal"
  | "drawer"
  | "sheet"
  | "full-tab";

export interface FetchedUrlMeta {
  title?: string;
  description?: string;
  domain?: string;
  coverImageUrl?: string;
  coverDataUrl?: string;
  faviconUrl?: string;
  faviconDataUrl?: string;
}

export interface ListItemComposerSubmitPayload {
  listId: string;
  status: ListItemStatus;
  title: string;
  url?: string;
  provider?: string;
  coverUrl?: string;
  faviconUrl?: string;
  tags: string[];
  topics: string[];
  dueDate?: string;
  content?: string;
  linkedBook?: BookRecord | null;
  keepOpen: boolean;
}

interface ListItemComposerProps {
  open: boolean;
  mode: ListItemComposerDisplayMode;
  lists: ListCollection[];
  defaultListId: string;
  defaultStatus: ListItemStatus;
  defaultKeepAdding: boolean;
  existingItems: ListItem[];
  books: BookRecord[];
  statusOptions: Array<{ id: ListItemStatus; label: string }>;
  onClose: () => void;
  onSubmit: (payload: ListItemComposerSubmitPayload) => void;
  onJumpToExistingItem?: (item: ListItem) => void;
}

function normalizeUrlForDup(raw: string): string {
  const safe = normalizeExternalUrl(raw);
  if (!safe) return "";
  return safe.replace(/\/$/, "").toLowerCase();
}

function parseChipInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,]+/)
        .map((t) => t.trim().replace(/^#+/, ""))
        .filter(Boolean),
    ),
  );
}

function parseHashtagsFromQuickText(raw: string): {
  cleaned: string;
  tags: string[];
} {
  const tags: string[] = [];
  const cleaned = raw
    .replace(/(^|\s)#([a-zA-Z0-9_-]+)/g, (_m, lead: string, tag: string) => {
      if (!tags.some((t) => t.toLowerCase() === tag.toLowerCase())) {
        tags.push(tag);
      }
      return lead;
    })
    .replace(/\s{2,}/g, " ")
    .trim();
  return { cleaned, tags };
}

export const ListItemComposer: React.FC<ListItemComposerProps> = ({
  open,
  mode,
  lists,
  defaultListId,
  defaultStatus,
  defaultKeepAdding,
  existingItems,
  books,
  statusOptions,
  onClose,
  onSubmit,
  onJumpToExistingItem,
}) => {
  const isQuickMode = mode === "quick-bar" || mode === "quick-dock";

  const [targetListId, setTargetListId] = useState(defaultListId);
  const [status, setStatus] = useState<ListItemStatus>(defaultStatus);
  const [title, setTitle] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [quickInput, setQuickInput] = useState("");
  const [provider, setProvider] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [topicsInput, setTopicsInput] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [content, setContent] = useState("");
  const [linkedBook, setLinkedBook] = useState<BookRecord | null>(null);
  const [keepAdding, setKeepAdding] = useState(defaultKeepAdding);

  // URL auto-fetch preview state
  const [metaLoading, setMetaLoading] = useState(false);
  const [fetchedMeta, setFetchedMeta] = useState<FetchedUrlMeta | null>(null);
  const [fetchedForUrl, setFetchedForUrl] = useState("");
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);
  const [contentManuallyEdited, setContentManuallyEdited] = useState(false);
  const [providerManuallyEdited, setProviderManuallyEdited] = useState(false);

  const primaryInputRef = useRef<HTMLInputElement | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);

  const selectedList = useMemo(
    () => lists.find((l) => l.id === targetListId) || lists[0] || null,
    [lists, targetListId],
  );
  const isBookmarkScope = isBookmarkList(selectedList);
  const isBookScope = isBookTrackingListTitle(selectedList?.title);
  const isRefScope = isReferenceList(selectedList);

  const resetDraftFields = (refocus = false) => {
    setTitle("");
    setUrlInput("");
    setQuickInput("");
    setProvider("");
    setTagsInput("");
    setTopicsInput("");
    setDueDate("");
    setContent("");
    setLinkedBook(null);
    setFetchedMeta(null);
    setFetchedForUrl("");
    setMetaLoading(false);
    setTitleManuallyEdited(false);
    setContentManuallyEdited(false);
    setProviderManuallyEdited(false);
    fetchAbortRef.current?.abort();
    if (refocus) {
      window.setTimeout(() => {
        primaryInputRef.current?.focus();
      }, 30);
    }
  };

  useEffect(() => {
    if (!open) return;
    setTargetListId(defaultListId || lists[0]?.id || "");
    setStatus(defaultStatus);
    setKeepAdding(defaultKeepAdding);
    resetDraftFields(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Derived active URL (works for both Quick mode and structured modes)
  const detectedQuickParsed = useMemo(() => {
    if (!isQuickMode) return { url: "", cleanedTitle: "", tags: [] as string[] };
    const { url, strippedText } = extractUrlFromListInput(quickInput.trim());
    const { cleaned, tags } = parseHashtagsFromQuickText(strippedText || "");
    return { url: url || "", cleanedTitle: cleaned, tags };
  }, [isQuickMode, quickInput]);

  const activeNormalizedUrl = useMemo(() => {
    const raw = isQuickMode ? detectedQuickParsed.url : urlInput.trim();
    return normalizeUrlForDup(raw);
  }, [isQuickMode, detectedQuickParsed.url, urlInput]);

  const duplicateItem = useMemo(() => {
    if (!activeNormalizedUrl) return null;
    return (
      existingItems.find(
        (it) => it.url && normalizeUrlForDup(it.url) === activeNormalizedUrl,
      ) || null
    );
  }, [activeNormalizedUrl, existingItems]);

  // Debounced URL metadata auto-fetch
  useEffect(() => {
    if (!open) return;
    const rawCandidate = isQuickMode ? detectedQuickParsed.url : urlInput.trim();
    const safeUrl = normalizeExternalUrl(rawCandidate);
    if (!safeUrl || safeUrl === fetchedForUrl) return;

    const timer = window.setTimeout(() => {
      fetchAbortRef.current?.abort();
      const ctrl = new AbortController();
      fetchAbortRef.current = ctrl;
      setMetaLoading(true);
      void fetch("/api/fetch-url-meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: safeUrl }),
        signal: ctrl.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((meta: FetchedUrlMeta | null) => {
          if (ctrl.signal.aborted) return;
          setFetchedForUrl(safeUrl);
          setMetaLoading(false);
          if (!meta) return;
          setFetchedMeta(meta);
          if (!isQuickMode) {
            if (!titleManuallyEdited && meta.title?.trim()) {
              setTitle(meta.title.trim());
            }
            if (!contentManuallyEdited && meta.description?.trim()) {
              setContent(meta.description.trim());
            }
            if (!providerManuallyEdited && meta.domain?.trim()) {
              setProvider(meta.domain.trim());
            }
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) {
            setMetaLoading(false);
          }
        });
    }, 450);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    open,
    isQuickMode,
    detectedQuickParsed.url,
    urlInput,
    fetchedForUrl,
    titleManuallyEdited,
    contentManuallyEdited,
    providerManuallyEdited,
  ]);

  if (!open) return null;

  const canSubmit = (() => {
    if (!selectedList) return false;
    if (isQuickMode) {
      return Boolean(quickInput.trim() || linkedBook);
    }
    return Boolean(title.trim() || normalizeExternalUrl(urlInput) || linkedBook);
  })();

  const handlePasteUrl = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) return;
      if (isQuickMode) {
        setQuickInput((prev) => (prev ? `${prev} ${text}` : text));
      } else {
        setUrlInput(text);
      }
      primaryInputRef.current?.focus();
    } catch {
      // Clipboard API may be blocked in some contexts; silently ignore
    }
  };

  const handleSelectBook = (book: BookRecord | null) => {
    setLinkedBook(book);
    if (!book) return;
    if (!titleManuallyEdited && book.title?.trim()) {
      setTitle(book.title.trim());
    }
    if (!providerManuallyEdited && book.author?.trim()) {
      setProvider(book.author.trim());
    }
    if (!tagsInput.trim() && book.tags?.length) {
      setTagsInput(book.tags.join(", "));
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!canSubmit || !selectedList) return;

    const effectiveStatus: ListItemStatus = isRefScope ? "evergreen" : status;

    if (isQuickMode) {
      const rawUrl = detectedQuickParsed.url;
      const safeUrl = normalizeExternalUrl(rawUrl) || undefined;
      const resolvedTitle =
        detectedQuickParsed.cleanedTitle ||
        fetchedMeta?.title?.trim() ||
        linkedBook?.title?.trim() ||
        (safeUrl
          ? (() => {
              try {
                return new URL(safeUrl).hostname.replace(/^www\./i, "");
              } catch {
                return safeUrl;
              }
            })()
          : quickInput.trim());

      onSubmit({
        listId: selectedList.id,
        status: effectiveStatus,
        title: resolvedTitle || "Untitled Item",
        url: safeUrl,
        provider:
          linkedBook?.author?.trim() || fetchedMeta?.domain?.trim() || undefined,
        coverUrl:
          linkedBook?.coverDataUrl ||
          fetchedMeta?.coverDataUrl ||
          fetchedMeta?.coverImageUrl ||
          undefined,
        faviconUrl:
          fetchedMeta?.faviconDataUrl || fetchedMeta?.faviconUrl || undefined,
        tags: Array.from(
          new Set([
            ...detectedQuickParsed.tags,
            ...(linkedBook?.tags || []),
          ]),
        ),
        topics: [],
        content: fetchedMeta?.description?.trim() || undefined,
        linkedBook,
        keepOpen: keepAdding,
      });
    } else {
      const safeUrl = normalizeExternalUrl(urlInput) || undefined;
      const resolvedTitle =
        title.trim() ||
        fetchedMeta?.title?.trim() ||
        linkedBook?.title?.trim() ||
        (safeUrl
          ? (() => {
              try {
                return new URL(safeUrl).hostname.replace(/^www\./i, "");
              } catch {
                return safeUrl;
              }
            })()
          : "Untitled Item");

      onSubmit({
        listId: selectedList.id,
        status: effectiveStatus,
        title: resolvedTitle,
        url: safeUrl,
        provider:
          provider.trim() ||
          linkedBook?.author?.trim() ||
          fetchedMeta?.domain?.trim() ||
          undefined,
        coverUrl:
          linkedBook?.coverDataUrl ||
          fetchedMeta?.coverDataUrl ||
          fetchedMeta?.coverImageUrl ||
          undefined,
        faviconUrl:
          fetchedMeta?.faviconDataUrl || fetchedMeta?.faviconUrl || undefined,
        tags: parseChipInput(tagsInput),
        topics: parseChipInput(topicsInput),
        dueDate: dueDate || undefined,
        content: content.trim() || undefined,
        linkedBook,
        keepOpen: keepAdding,
      });
    }

    if (keepAdding) {
      resetDraftFields(true);
    } else {
      onClose();
    }
  };

  const renderHeaderBadge = () => {
    if (isBookmarkScope) {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border shrink-0"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <Bookmark className="w-2.5 h-2.5" />
          Bookmark
        </span>
      );
    }
    if (isBookScope) {
      return (
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium border shrink-0"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <BookOpen className="w-2.5 h-2.5" />
          Book
        </span>
      );
    }
    return null;
  };

  const renderUrlPreviewCard = () => {
    if (!metaLoading && !fetchedMeta && !duplicateItem) return null;
    const previewCover =
      fetchedMeta?.coverDataUrl || fetchedMeta?.coverImageUrl || "";
    const previewFavicon =
      fetchedMeta?.faviconDataUrl || fetchedMeta?.faviconUrl || "";

    return (
      <div className="space-y-2">
        {duplicateItem && (
          <div
            className="px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: "rgba(245, 158, 11, 0.1)",
              borderColor: "rgba(245, 158, 11, 0.35)",
              color: "var(--text-primary)",
            }}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <AlertTriangle
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "#d97706" }}
              />
              <span className="truncate">
                Already saved as <strong>{duplicateItem.title}</strong>
              </span>
            </span>
            {onJumpToExistingItem && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onJumpToExistingItem(duplicateItem);
                }}
                className="inline-flex items-center gap-0.5 font-semibold shrink-0 hover:underline cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <span>Open</span>
                <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {(metaLoading || fetchedMeta) && (
          <div
            className="p-2.5 rounded-xl border flex items-center gap-2.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {metaLoading ? (
              <div
                className="flex items-center gap-2 text-xs py-1"
                style={{ color: "var(--text-muted)" }}
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>Fetching link details…</span>
              </div>
            ) : (
              <>
                {previewCover ? (
                  <img
                    src={previewCover}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-cover border shrink-0"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                ) : (
                  <div
                    className="w-10 h-10 rounded-lg border flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {previewFavicon ? (
                      <img
                        src={previewFavicon}
                        alt=""
                        className="w-5 h-5 object-contain"
                      />
                    ) : (
                      <Globe
                        className="w-4 h-4"
                        style={{ color: "var(--text-muted)" }}
                      />
                    )}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div
                    className="text-xs font-semibold truncate"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {fetchedMeta?.title || fetchedMeta?.domain || "Link preview"}
                  </div>
                  {fetchedMeta?.description && (
                    <div
                      className="text-[11px] line-clamp-1 mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {fetchedMeta.description}
                    </div>
                  )}
                  {fetchedMeta?.domain && (
                    <div
                      className="text-[10px] font-mono truncate mt-0.5 inline-flex items-center gap-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {previewFavicon && previewCover && (
                        <img
                          src={previewFavicon}
                          alt=""
                          className="w-3 h-3 object-contain"
                        />
                      )}
                      <span>{fetchedMeta.domain}</span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderKeepAddingToggle = () => (
    <button
      type="button"
      onClick={() => setKeepAdding((v) => !v)}
      aria-pressed={keepAdding}
      className="inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-lg transition-colors cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
      style={{
        color: keepAdding ? "var(--accent)" : "var(--text-muted)",
      }}
    >
      <span
        className="w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors"
        style={{
          backgroundColor: keepAdding ? "var(--accent)" : "var(--bg-surface)",
          borderColor: keepAdding ? "var(--accent)" : "var(--border-strong)",
          color: "var(--accent-fg)",
        }}
      >
        {keepAdding && <Check className="w-3 h-3 stroke-[2.5]" />}
      </span>
      <Repeat className="w-3 h-3 shrink-0" />
      <span className="whitespace-nowrap">Keep adding</span>
    </button>
  );

  const renderUrlField = (autoFocusField: boolean) => (
    <div className="space-y-1.5">
      <label
        className="text-[11px] font-semibold flex items-center gap-1.5"
        style={{ color: "var(--text-secondary)" }}
      >
        <Link2 className="w-3.5 h-3.5" />
        <span>URL</span>
        {isBookmarkScope && (
          <span
            className="text-[10px] font-normal"
            style={{ color: "var(--text-muted)" }}
          >
            (auto-fetches title, cover & favicon)
          </span>
        )}
      </label>
      <div className="flex items-center gap-1.5">
        <div
          className="flex-1 h-9 px-2.5 rounded-lg border flex items-center gap-2 focus-within:border-[var(--accent)]"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <ExternalLink
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            ref={autoFocusField ? primaryInputRef : undefined}
            type="url"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="https://example.com/article"
            className="flex-1 bg-transparent text-xs focus:outline-none min-w-0"
            style={{ color: "var(--text-primary)" }}
          />
          {urlInput && (
            <button
              type="button"
              onClick={() => {
                setUrlInput("");
                setFetchedMeta(null);
                setFetchedForUrl("");
              }}
              className="p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              aria-label="Clear URL"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => void handlePasteUrl()}
          title="Paste URL from clipboard"
          aria-label="Paste URL from clipboard"
          className="h-9 px-2.5 rounded-lg border inline-flex items-center gap-1 text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <ClipboardPaste className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Paste</span>
        </button>
      </div>
      {renderUrlPreviewCard()}
    </div>
  );

  const renderTitleField = (autoFocusField: boolean) => (
    <div className="space-y-1.5">
      <label
        className="text-[11px] font-semibold block"
        style={{ color: "var(--text-secondary)" }}
      >
        Title
      </label>
      <input
        ref={autoFocusField ? primaryInputRef : undefined}
        type="text"
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          setTitleManuallyEdited(true);
        }}
        placeholder={
          isBookScope
            ? "Book title…"
            : isBookmarkScope
              ? "Auto-filled from link (optional)"
              : "What would you like to add?"
        }
        className="w-full h-10 px-3 rounded-lg border text-sm font-medium focus:outline-none focus:border-[var(--accent)]"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      />
    </div>
  );

  const renderBookPickerField = () => {
    if (!isBookScope || books.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <label
          className="text-[11px] font-semibold flex items-center gap-1.5"
          style={{ color: "var(--text-secondary)" }}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Link Library Book</span>
        </label>
        <BookLinkPicker
          books={books}
          selectedBook={linkedBook}
          emptyLabel="None (track without linking)"
          onSelectBook={handleSelectBook}
        />
      </div>
    );
  };

  const renderStructuredFields = () => (
    <div className="space-y-3.5">
      {isBookmarkScope ? (
        <>
          {renderUrlField(true)}
          {renderTitleField(false)}
        </>
      ) : (
        <>
          {renderTitleField(true)}
          {renderBookPickerField()}
        </>
      )}

      {/* Target List + Status */}
      <div
        className={`grid gap-2.5 ${isRefScope ? "grid-cols-1" : "grid-cols-2"}`}
      >
        <div className="space-y-1">
          <label
            className="text-[11px] font-semibold block"
            style={{ color: "var(--text-secondary)" }}
          >
            List
          </label>
          <select
            value={targetListId}
            onChange={(e) => setTargetListId(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border text-xs font-medium focus:outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </div>

        {!isRefScope && (
          <div className="space-y-1">
            <label
              className="text-[11px] font-semibold block"
              style={{ color: "var(--text-secondary)" }}
            >
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ListItemStatus)}
              className="w-full h-9 px-2.5 rounded-lg border text-xs font-medium focus:outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              {statusOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Author / Source + Due Date */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label
            className="text-[11px] font-semibold flex items-center gap-1"
            style={{ color: "var(--text-secondary)" }}
          >
            <UserRound className="w-3 h-3" />
            <span>{isBookScope ? "Author" : "Source / Author"}</span>
          </label>
          <input
            type="text"
            value={provider}
            onChange={(e) => {
              setProvider(e.target.value);
              setProviderManuallyEdited(true);
            }}
            placeholder={isBookScope ? "e.g. Cal Newport" : "Author or weblinks"}
            className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="space-y-1">
          <label
            className="text-[11px] font-semibold flex items-center gap-1"
            style={{ color: "var(--text-secondary)" }}
          >
            <Calendar className="w-3 h-3" />
            <span>Due Date</span>
          </label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>

      {!isBookmarkScope && renderUrlField(false)}

      {/* Tags & Topics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label
            className="text-[11px] font-semibold flex items-center gap-1"
            style={{ color: "var(--text-secondary)" }}
          >
            <Hash className="w-3 h-3" />
            <span>Tags</span>
          </label>
          <input
            type="text"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="reading, design, reference"
            className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="space-y-1">
          <label
            className="text-[11px] font-semibold flex items-center gap-1"
            style={{ color: "var(--text-secondary)" }}
          >
            <Layers className="w-3 h-3" />
            <span>Topics</span>
          </label>
          <input
            type="text"
            value={topicsInput}
            onChange={(e) => setTopicsInput(e.target.value)}
            placeholder="productivity, systems"
            className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>

      {/* Note / Description */}
      <div className="space-y-1">
        <label
          className="text-[11px] font-semibold block"
          style={{ color: "var(--text-secondary)" }}
        >
          Notes
        </label>
        <textarea
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setContentManuallyEdited(true);
          }}
          rows={mode === "full-tab" ? 10 : 3}
          placeholder={
            isBookmarkScope
              ? "Why you saved this link, highlights, or summary…"
              : "Optional notes or context…"
          }
          className="w-full px-3 py-2 rounded-lg border text-xs leading-relaxed resize-y focus:outline-none focus:border-[var(--accent)]"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
      </div>
    </div>
  );

  /* ================= QUICK BAR (DESKTOP) & QUICK DOCK (MOBILE) ================= */
  if (isQuickMode) {
    const isDock = mode === "quick-dock";
    return (
      <div
        className={`fixed inset-0 z-50 flex ${
          isDock
            ? "items-end p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
            : "items-start justify-center pt-[16vh] px-4"
        }`}
        role="dialog"
        aria-modal="true"
        aria-label="Quick add list item"
      >
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
          onClick={onClose}
        />
        <form
          onSubmit={handleSubmit}
          className="relative z-10 w-full max-w-xl rounded-2xl border overflow-hidden"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
            boxShadow: "var(--shadow-popover)",
          }}
        >
          <div className="p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <div
                className="flex-1 min-w-0 h-10 px-3 rounded-xl border flex items-center gap-2 focus-within:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {isBookmarkScope ? (
                  <Bookmark
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : isBookScope ? (
                  <BookOpen
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                ) : (
                  <Plus
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                )}
                <input
                  ref={primaryInputRef}
                  type="text"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                  placeholder={
                    isBookmarkScope
                      ? "Paste URL + optional title or #tags…"
                      : "Type title, paste URL, or add #tags…"
                  }
                  className="flex-1 bg-transparent text-sm focus:outline-none min-w-0"
                  style={{ color: "var(--text-primary)" }}
                />
                {quickInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickInput("");
                      setFetchedMeta(null);
                      setFetchedForUrl("");
                    }}
                    className="p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Clear input"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handlePasteUrl()}
                title="Paste from clipboard"
                aria-label="Paste from clipboard"
                className="h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <ClipboardPaste className="w-4 h-4" />
              </button>
            </div>

            {renderBookPickerField()}
            {renderUrlPreviewCard()}

            {detectedQuickParsed.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {detectedQuickParsed.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-md text-[11px] font-medium border"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent)",
                      color: "var(--accent)",
                    }}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <select
                  value={targetListId}
                  onChange={(e) => setTargetListId(e.target.value)}
                  aria-label="Target list"
                  className="h-7 px-2 rounded-lg border text-[11px] font-medium max-w-[140px] focus:outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {lists.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.title}
                    </option>
                  ))}
                </select>
                {!isRefScope && (
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as ListItemStatus)
                    }
                    aria-label="Initial status"
                    className="h-7 px-2 rounded-lg border text-[11px] font-medium focus:outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {statusOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}
                {renderKeepAddingToggle()}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-8 px-2.5 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Add Item
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    );
  }

  /* ================= FULL-TAB, DRAWER, SHEET, MODAL ================= */
  const containerClass =
    mode === "full-tab"
      ? "fixed inset-0 z-50 flex flex-col"
      : mode === "drawer"
        ? "fixed inset-0 z-50 flex justify-end"
        : mode === "sheet"
          ? "fixed inset-0 z-50 flex items-end justify-center p-0"
          : "fixed inset-0 z-50 flex items-center justify-center p-4";

  const panelClass =
    mode === "full-tab"
      ? "relative z-10 w-full h-full flex flex-col"
      : mode === "drawer"
        ? "relative z-10 w-full max-w-md h-full border-l flex flex-col"
        : mode === "sheet"
          ? "relative z-10 w-full rounded-t-2xl border-t border-x flex flex-col max-h-[88dvh] animate-folio-sheet-up"
          : "relative z-10 w-full max-w-lg rounded-2xl border flex flex-col max-h-[88dvh]";

  return (
    <div
      className={containerClass}
      role="dialog"
      aria-modal="true"
      aria-label="New List Item"
    >
      {mode !== "full-tab" && (
        <div
          className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          onClick={onClose}
        />
      )}
      <form
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canSubmit) {
            e.preventDefault();
            handleSubmit();
          }
        }}
        className={panelClass}
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: mode === "full-tab" ? "none" : "var(--shadow-popover)",
        }}
      >
        {mode === "sheet" && (
          <div className="flex justify-center pt-2.5 pb-1 shrink-0">
            <span
              className="w-10 h-1 rounded-full"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </div>
        )}

        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <h2
              className="text-sm font-semibold truncate"
              style={{ color: "var(--text-primary)" }}
            >
              New List Item
            </h2>
            {renderHeaderBadge()}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto px-5 py-4 ${
            mode === "full-tab" ? "max-w-2xl w-full mx-auto" : ""
          }`}
        >
          {renderStructuredFields()}
        </div>

        {/* Footer */}
        <div
          className="px-5 pt-3 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] sm:py-3.5 border-t flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-elevated)",
          }}
        >
          {renderKeepAddingToggle()}

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="h-9 px-4 rounded-lg text-xs font-semibold disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Create Item
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
