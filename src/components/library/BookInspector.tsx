import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudDownload,
  CloudOff,
  FileText,
  FileUp,
  Folder,
  Highlighter,
  Link2,
  Loader2,
  Palette,
  Pencil,
  Plus,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  flattenFoldersHierarchy,
  formatFileSize,
  formatRelativeDate,
  formatShortDate,
  getBookFolderIds,
  getFolderColorHex,
  HIGHLIGHT_COLORS,
  sanitizeFileBaseName,
  splitFileName,
  withBookFolderIds,
} from "../../lib/formatters";
import { DynamicIcon } from "../IconLibrary";
import type {
  BookRecord,
  BookmarkRecord,
  CategoryRecord,
  CoverStyle,
  FolderRecord,
  HighlightRecord,
  ReadingStatus,
} from "../../types/library";
import { isAndroidCapacitor } from "../../utils/androidSaf";
import { resolveBookCoverFromUrlInput } from "../../utils/bookCoverUrl";
import {
  ensureRichHtml,
  isEmptyRichHtml,
  stripHtmlToText,
} from "../../utils/noteMarkdown";
import { RichContent } from "../RichContent";
import { TiptapEditor } from "../TiptapEditor";
import { BookCover } from "./BookCover";
import { CoverCustomizer } from "./CoverCustomizer";

interface BookInspectorProps {
  book: BookRecord | null;
  isOpen: boolean;
  isMissing?: boolean;
  isBrokenAndroidLink?: boolean;
  canDownloadCloudBooks?: boolean;
  isDownloading?: boolean;
  folders: FolderRecord[];
  categories: CategoryRecord[];
  existingTags: string[];
  highlights: HighlightRecord[];
  bookmarks: BookmarkRecord[];
  onClose: () => void;
  onOpenBook: (book: BookRecord, unitIndex?: number) => void;
  onUpdateBook: (updated: BookRecord) => void;
  onSaveMetadata: (updated: BookRecord) => void;
  onReplaceFile: (bookId: string, file: File) => Promise<void>;
  onRelinkBook?: (book: BookRecord) => void;
  onDownloadBook?: (book: BookRecord) => void;
  onOffloadBook?: (book: BookRecord) => void;
  onCreateFolder: (name: string) => Promise<FolderRecord>;
  onCreateCategory: (name: string) => Promise<CategoryRecord>;
  onDeleteBook: (bookId: string) => void;
}

export const BookInspector: React.FC<BookInspectorProps> = ({
  book,
  isOpen,
  isMissing = false,
  isBrokenAndroidLink = false,
  canDownloadCloudBooks = false,
  isDownloading = false,
  folders,
  categories,
  existingTags,
  highlights,
  bookmarks,
  onClose,
  onOpenBook,
  onUpdateBook,
  onSaveMetadata,
  onReplaceFile,
  onRelinkBook,
  onDownloadBook,
  onOffloadBook,
  onCreateFolder,
  onCreateCategory,
  onDeleteBook,
}) => {
  const initialFileParts = useMemo(
    () =>
      book
        ? splitFileName(book.fileName, book.format)
        : { baseName: "", extension: "" },
    [book?.fileName, book?.format],
  );

  const initialDescription = useMemo(
    () => (book ? ensureRichHtml(book.description) : ""),
    [book?.id, book?.description],
  );

  // Editable draft metadata fields
  const [title, setTitle] = useState(book?.title ?? "");
  const [subtitle, setSubtitle] = useState(book?.subtitle ?? "");
  const [fileBaseName, setFileBaseName] = useState(initialFileParts.baseName);
  const [author, setAuthor] = useState(book?.author ?? "");
  const [series, setSeries] = useState(book?.series ?? "");
  const [publisher, setPublisher] = useState(book?.publisher ?? "");
  const [year, setYear] = useState(book?.year ?? "");
  const [language, setLanguage] = useState(book?.language ?? "");
  const [description, setDescription] = useState(initialDescription);
  const [categoryId, setCategoryId] = useState<string>(book?.categoryId ?? "");
  const [folderIds, setFolderIds] = useState<string[]>(() =>
    book ? getBookFolderIds(book) : [],
  );
  const [tags, setTags] = useState<string[]>(book?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(
    book?.coverDataUrl ?? null,
  );
  const [coverPaletteIndex, setCoverPaletteIndex] = useState<number>(
    book?.coverPaletteIndex ?? 0,
  );
  const [coverStyle, setCoverStyle] = useState<CoverStyle>(
    book?.coverStyle ?? "editorial",
  );

  // Inline progressive UI toggles
  const [showCoverEditor, setShowCoverEditor] = useState(false);
  const [showCoverUrlPopover, setShowCoverUrlPopover] = useState(false);
  const [coverUrlInput, setCoverUrlInput] = useState("");
  const [isExtractingCoverUrl, setIsExtractingCoverUrl] = useState(false);
  const [coverUrlError, setCoverUrlError] = useState<string | null>(null);
  const [coverUrlStatus, setCoverUrlStatus] = useState<string | null>(null);

  const [editingSynopsis, setEditingSynopsis] = useState(false);
  const [showQuickFolder, setShowQuickFolder] = useState(false);
  const [quickFolder, setQuickFolder] = useState("");
  const [showQuickCategory, setShowQuickCategory] = useState(false);
  const [quickCategory, setQuickCategory] = useState("");
  const [isReplacingFile, setIsReplacingFile] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const replaceFileInputRef = useRef<HTMLInputElement>(null);
  const coverUrlPopoverRef = useRef<HTMLDivElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);

  const resetDraftToBook = useCallback(
    (target: BookRecord | null) => {
      if (!target) {
        setTitle("");
        setSubtitle("");
        setFileBaseName("");
        setAuthor("");
        setSeries("");
        setPublisher("");
        setYear("");
        setLanguage("");
        setDescription("");
        setCategoryId("");
        setFolderIds([]);
        setTags([]);
        setTagInput("");
        setCoverDataUrl(null);
        setCoverPaletteIndex(0);
        setCoverStyle("editorial");
        return;
      }
      const parts = splitFileName(target.fileName, target.format);
      setTitle(target.title);
      setSubtitle(target.subtitle ?? "");
      setFileBaseName(parts.baseName);
      setAuthor(target.author);
      setSeries(target.series ?? "");
      setPublisher(target.publisher ?? "");
      setYear(target.year ?? "");
      setLanguage(target.language ?? "");
      setDescription(ensureRichHtml(target.description));
      setCategoryId(target.categoryId ?? "");
      setFolderIds(getBookFolderIds(target));
      setTags(target.tags);
      setTagInput("");
      setCoverDataUrl(target.coverDataUrl);
      setCoverPaletteIndex(target.coverPaletteIndex);
      setCoverStyle(target.coverStyle ?? "editorial");
    },
    [],
  );

  // Sync draft when switching selected book or opening/closing
  useEffect(() => {
    resetDraftToBook(book);
    setShowCoverEditor(false);
    setShowCoverUrlPopover(false);
    setCoverUrlInput("");
    setCoverUrlError(null);
    setCoverUrlStatus(null);
    setEditingSynopsis(false);
    setShowQuickFolder(false);
    setQuickFolder("");
    setShowQuickCategory(false);
    setQuickCategory("");
    setConfirmDelete(false);
  }, [book?.id, isOpen, resetDraftToBook]);

  // Sync fileBaseName & coverDataUrl if an external file replace happens while open
  useEffect(() => {
    if (!book) return;
    setFileBaseName(initialFileParts.baseName);
  }, [book?.id, initialFileParts.baseName]);

  useEffect(() => {
    if (!book) return;
    if (!coverDataUrl && book.coverDataUrl) {
      setCoverDataUrl(book.coverDataUrl);
    }
  }, [book?.coverDataUrl, coverDataUrl]);

  // Click outside closes the inline Cover URL popover
  useEffect(() => {
    if (!showCoverUrlPopover) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        coverUrlPopoverRef.current &&
        !coverUrlPopoverRef.current.contains(e.target as Node)
      ) {
        setShowCoverUrlPopover(false);
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [showCoverUrlPopover]);

  // Escape closes popover/editor first, then drawer
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showCoverUrlPopover) {
        e.stopPropagation();
        setShowCoverUrlPopover(false);
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable)
      ) {
        active.blur();
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose, showCoverUrlPopover]);

  const flatFolders = useMemo(
    () => flattenFoldersHierarchy(folders),
    [folders],
  );

  const isDirty = useMemo(() => {
    if (!book) return false;
    const bookFolders = [...getBookFolderIds(book)].sort().join("|");
    const draftFolders = [...folderIds].sort().join("|");
    const descriptionChanged =
      isEmptyRichHtml(description) && isEmptyRichHtml(book.description ?? "")
        ? false
        : description !== ensureRichHtml(book.description);

    return (
      title !== book.title ||
      subtitle !== (book.subtitle ?? "") ||
      fileBaseName !== initialFileParts.baseName ||
      author !== book.author ||
      series !== (book.series ?? "") ||
      publisher !== (book.publisher ?? "") ||
      year !== (book.year ?? "") ||
      language !== (book.language ?? "") ||
      categoryId !== (book.categoryId ?? "") ||
      draftFolders !== bookFolders ||
      tags.join("|") !== book.tags.join("|") ||
      tagInput.trim().length > 0 ||
      coverDataUrl !== book.coverDataUrl ||
      coverPaletteIndex !== book.coverPaletteIndex ||
      coverStyle !== (book.coverStyle ?? "editorial") ||
      descriptionChanged
    );
  }, [
    book,
    title,
    subtitle,
    fileBaseName,
    initialFileParts.baseName,
    author,
    series,
    publisher,
    year,
    language,
    categoryId,
    folderIds,
    tags,
    tagInput,
    coverDataUrl,
    coverPaletteIndex,
    coverStyle,
    description,
  ]);

  if (!isOpen) return null;

  // Instant Quick Action: Reading Status
  const handleStatusChange = (nextStatus: ReadingStatus) => {
    if (!book) return;
    const nextProgress =
      nextStatus === "finished"
        ? 100
        : nextStatus === "unread"
          ? 0
          : Math.max(1, book.progress);
    onUpdateBook({
      ...book,
      status: nextStatus,
      progress: nextStatus === book.status ? book.progress : nextProgress,
    });
  };

  // Draft Cover Change (committed via Save Changes)
  const handleCoverPatch = (patch: {
    coverDataUrl?: string | null;
    coverPaletteIndex?: number;
    coverStyle?: CoverStyle;
  }) => {
    if ("coverDataUrl" in patch) {
      setCoverDataUrl(patch.coverDataUrl ?? null);
    }
    if (patch.coverPaletteIndex !== undefined) {
      setCoverPaletteIndex(patch.coverPaletteIndex);
    }
    if (patch.coverStyle !== undefined) {
      setCoverStyle(patch.coverStyle);
    }
  };

  const handleExtractCoverFromUrl = async () => {
    const trimmed = coverUrlInput.trim();
    if (!trimmed || isExtractingCoverUrl) return;
    setCoverUrlError(null);
    setCoverUrlStatus(null);
    setIsExtractingCoverUrl(true);
    try {
      const result = await resolveBookCoverFromUrlInput(trimmed);
      setCoverDataUrl(result.coverDataUrl);
      setCoverUrlInput("");
      setCoverUrlStatus(
        result.sourceKind === "webpage"
          ? result.storedLocally
            ? "Webpage cover extracted and saved locally."
            : "Webpage cover image linked."
          : result.storedLocally
            ? "Cover image cached locally."
            : "Cover image linked.",
      );
      window.setTimeout(() => {
        setShowCoverUrlPopover(false);
      }, 650);
    } catch (err) {
      setCoverUrlError(
        err instanceof Error
          ? err.message
          : "Could not extract a cover image from that URL.",
      );
    } finally {
      setIsExtractingCoverUrl(false);
    }
  };

  const addTagsFromString = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setTags((prev) => {
      const next = [...prev];
      for (const t of parts) {
        if (
          !next.some((existing) => existing.toLowerCase() === t.toLowerCase())
        ) {
          next.push(t);
        }
      }
      return next;
    });
    setTagInput("");
  };

  const removeTag = (tagToRemove: string) => {
    setTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const handleSaveSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!book) return;
    const pendingTag = tagInput.trim();
    const finalTags = pendingTag
      ? Array.from(
          new Set([
            ...tags,
            ...pendingTag
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          ]),
        )
      : tags;

    const cleanBaseName =
      sanitizeFileBaseName(fileBaseName) || initialFileParts.baseName;
    const nextFileName = `${cleanBaseName}${initialFileParts.extension}`;

    const updated = withBookFolderIds(
      {
        ...book,
        title: title.trim() || book.title,
        subtitle: subtitle.trim(),
        fileName: nextFileName,
        author: author.trim() || "Unknown Author",
        series: series.trim(),
        publisher: publisher.trim(),
        year: year.trim(),
        language: language.trim() || "en",
        description: isEmptyRichHtml(description) ? "" : description,
        categoryId: categoryId || null,
        tags: finalTags,
        coverDataUrl,
        coverPaletteIndex,
        coverStyle,
      },
      folderIds,
    );

    setTags(finalTags);
    setTagInput("");
    setEditingSynopsis(false);
    onSaveMetadata(updated);
  };

  const handleCancelDraft = () => {
    resetDraftToBook(book);
    setEditingSynopsis(false);
    setShowCoverEditor(false);
    setShowCoverUrlPopover(false);
  };

  const availableUnusedTags = existingTags.filter(
    (t) => !tags.some((curr) => curr.toLowerCase() === t.toLowerCase()),
  );
  const trimmedTagQuery = tagInput.trim();
  const filteredTagSuggestions = trimmedTagQuery
    ? availableUnusedTags.filter((t) =>
        t.toLowerCase().includes(trimmedTagQuery.toLowerCase()),
      )
    : availableUnusedTags;
  const tagAlreadyAppliedExact = trimmedTagQuery
    ? tags.some((t) => t.toLowerCase() === trimmedTagQuery.toLowerCase())
    : false;
  const canCreateNewTagFromInput =
    Boolean(trimmedTagQuery) &&
    filteredTagSuggestions.length === 0 &&
    !tagAlreadyAppliedExact;

  const inlineFieldClass =
    "w-full h-8 px-2.5 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus:border-[var(--accent)] bg-[var(--bg-surface-subtle)] transition-colors focus:outline-none";

  const panelBody = !book ? (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 sm:px-6 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
        <span className="font-display text-base font-semibold text-[var(--text-primary)]">
          Book Details &amp; Metadata
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close book details"
          className="p-2 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
        <BookOpen className="w-7 h-7 text-[var(--text-muted)] mb-3" />
        <p className="font-sans text-sm font-medium text-[var(--text-primary)]">
          Select a book to inspect &amp; edit
        </p>
        <p className="mt-1.5 text-xs text-[var(--text-muted)] leading-relaxed max-w-[260px]">
          Open any book&rsquo;s details to read its synopsis, edit metadata
          inline, customize its cover, or jump into highlights.
        </p>
      </div>
    </div>
  ) : (
    <div className="flex flex-col h-full min-h-0">
      {/* Sticky Top Bar: Title + Reading Status Dropdown + Favorite + Close */}
      <div className="h-14 px-4 sm:px-6 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2.5 shrink-0 bg-[var(--bg-elevated)]">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-display text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
            Book Details
          </h2>
          {isDirty && (
            <span className="px-2 py-0.5 text-[10px] font-medium rounded-full bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
              Unsaved
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Instant Reading Status Dropdown */}
          <div className="relative inline-flex items-center">
            <select
              aria-label="Reading status"
              value={book.status}
              onChange={(e) =>
                handleStatusChange(e.target.value as ReadingStatus)
              }
              className="appearance-none h-8 pl-2.5 pr-7 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:border-[var(--border-strong)] focus:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] cursor-pointer focus:outline-none transition-colors"
            >
              <option value="unread">Unread</option>
              <option value="reading">Reading</option>
              <option value="finished">Finished</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-50 pointer-events-none absolute right-2" />
          </div>

          {/* Instant Favorite Toggle */}
          <button
            type="button"
            onClick={() =>
              onUpdateBook({ ...book, isFavorite: !book.isFavorite })
            }
            title={book.isFavorite ? "Remove favorite" : "Mark as favorite"}
            aria-label={
              book.isFavorite ? "Remove favorite" : "Mark as favorite"
            }
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Star
              className={`w-4 h-4 ${
                book.isFavorite
                  ? "fill-[var(--accent)] text-[var(--accent)]"
                  : ""
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close book details"
            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Unified Body */}
      <form
        id="unified-book-details-form"
        onSubmit={handleSaveSubmit}
        className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-6"
      >
        {/* 1. HEADER GROUP: Cover Left, Identity + File Name Right, Primary Actions Row Below */}
        <section className="space-y-4">
          <div className="flex items-start gap-4 sm:gap-5">
            {/* Cover + Inline URL Popover */}
            <div
              ref={coverUrlPopoverRef}
              className="relative w-24 sm:w-28 shrink-0 group"
            >
              <div className="shadow-sm rounded-md overflow-hidden">
                <BookCover
                  title={title || book.title}
                  author={author || book.author}
                  format={book.format}
                  coverDataUrl={coverDataUrl}
                  paletteIndex={coverPaletteIndex}
                  coverStyle={coverStyle}
                  size="md"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setCoverUrlError(null);
                  setCoverUrlStatus(null);
                  setShowCoverUrlPopover((v) => !v);
                }}
                aria-expanded={showCoverUrlPopover}
                aria-label="Set cover image from URL"
                title="Extract cover from image or webpage URL"
                className={`absolute bottom-1.5 right-1.5 h-7 w-7 rounded-full border shadow-sm inline-flex items-center justify-center transition-all cursor-pointer ${
                  showCoverUrlPopover
                    ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                    : "bg-[var(--bg-elevated)]/95 border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] sm:opacity-90 sm:group-hover:opacity-100"
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
              </button>

              {showCoverUrlPopover && (
                <div
                  role="dialog"
                  aria-label="Cover image URL extractor"
                  className="absolute left-0 top-full mt-2 z-30 w-72 sm:w-80 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      Cover from URL
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCoverUrlPopover(false)}
                      aria-label="Close cover URL popover"
                      className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      autoFocus
                      value={coverUrlInput}
                      onChange={(e) => {
                        setCoverUrlInput(e.target.value);
                        if (coverUrlError) setCoverUrlError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleExtractCoverFromUrl();
                        }
                      }}
                      placeholder="Paste image or webpage URL…"
                      aria-label="Cover image or webpage URL"
                      className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="button"
                      disabled={!coverUrlInput.trim() || isExtractingCoverUrl}
                      onClick={() => void handleExtractCoverFromUrl()}
                      className="h-8 px-3 rounded-md text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-55 transition-colors cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                    >
                      {isExtractingCoverUrl && (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      <span>
                        {isExtractingCoverUrl ? "Fetching" : "Extract"}
                      </span>
                    </button>
                  </div>

                  <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                    Accepts direct image links or book webpages (extracts
                    OpenGraph cover art automatically).
                  </p>

                  {coverUrlError && (
                    <p className="text-[11px] text-[var(--danger)]">
                      {coverUrlError}
                    </p>
                  )}
                  {coverUrlStatus && !coverUrlError && (
                    <p className="text-[11px] text-[var(--accent)]">
                      {coverUrlStatus}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Identity Fields + Editable Monospace File Name */}
            <div className="flex-1 min-w-0 space-y-1.5">
              <div>
                <input
                  type="text"
                  required
                  aria-label="Book title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Book title"
                  className="w-full rounded-lg border border-transparent hover:border-[var(--border-subtle)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface-subtle)] bg-transparent transition-colors focus:outline-none px-2 -mx-2 py-0.5 font-display text-lg sm:text-xl font-semibold leading-snug text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  aria-label="Book subtitle"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Add subtitle…"
                  className="w-full rounded-lg border border-transparent hover:border-[var(--border-subtle)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface-subtle)] bg-transparent transition-colors focus:outline-none px-2 -mx-2 py-0.5 text-xs sm:text-sm text-[var(--text-secondary)] placeholder:text-[var(--text-muted)]/60"
                />
                <input
                  type="text"
                  aria-label="Book author"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Author name"
                  className="w-full rounded-lg border border-transparent hover:border-[var(--border-subtle)] focus:border-[var(--accent)] focus:bg-[var(--bg-surface-subtle)] bg-transparent transition-colors focus:outline-none px-2 -mx-2 py-0.5 text-xs sm:text-sm font-medium text-[var(--text-secondary)] placeholder:text-[var(--text-muted)]/60"
                />
              </div>

              {/* Editable Monospace File Name Row */}
              <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus-within:border-[var(--accent)] bg-[var(--bg-surface-subtle)] h-8 px-2.5 transition-colors">
                <FileText className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <input
                  id="inspector-file-base-name"
                  type="text"
                  required
                  value={fileBaseName}
                  onChange={(e) => setFileBaseName(e.target.value)}
                  placeholder={initialFileParts.baseName}
                  aria-label="Book file base name"
                  className="flex-1 min-w-0 bg-transparent font-mono-tabular text-xs text-[var(--text-secondary)] focus:text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
                <span
                  title="File extension is locked to preserve format compatibility"
                  className="text-[11px] font-mono-tabular text-[var(--text-muted)] select-none shrink-0"
                >
                  {initialFileParts.extension}
                </span>
              </div>

              {/* Technical Strip */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)] font-mono-tabular pt-0.5">
                <span className="uppercase">{book.format}</span>
                <span>·</span>
                <span>{formatFileSize(book.fileSize)}</span>
                <span>·</span>
                <span>Added {formatShortDate(book.addedAt)}</span>
                {book.storageMode === "android-uri" && !isMissing && (
                  <>
                    <span>·</span>
                    <span className="text-[var(--accent)] font-sans">
                      Linked (0 B in app)
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Availability Banners */}
          {isMissing &&
            (isBrokenAndroidLink ? (
              <div className="w-full rounded-md border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-3 py-2 text-left text-[11px] text-[var(--warning)] flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  Linked Android file could not be read. Relink from device
                  storage or download from Cloud to keep reading.
                </span>
              </div>
            ) : (
              <div className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-[11px] text-[var(--text-secondary)] flex items-start gap-2">
                <Cloud className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                <span>
                  Cloud-only book. Your progress, cover, folders, and notes are
                  synced; download the file to read offline.
                </span>
              </div>
            ))}

          {/* Hidden File Replace Input */}
          <input
            ref={replaceFileInputRef}
            type="file"
            accept=".pdf,.epub,.mobi,.prc,.azw"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setIsReplacingFile(true);
              try {
                await onReplaceFile(book.id, file);
              } finally {
                setIsReplacingFile(false);
              }
            }}
            className="hidden"
          />

          {/* Primary Actions Row Below Cover & Identity */}
          <div className="flex flex-wrap items-center gap-2">
            {isMissing && canDownloadCloudBooks && onDownloadBook ? (
              <button
                type="button"
                disabled={isDownloading}
                onClick={() => onDownloadBook(book)}
                className="min-h-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isDownloading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudDownload className="w-3.5 h-3.5" />
                )}
                <span>
                  {isDownloading ? "Downloading…" : "Download from Cloud"}
                </span>
              </button>
            ) : isMissing && isBrokenAndroidLink && onRelinkBook ? (
              <button
                type="button"
                onClick={() => onRelinkBook(book)}
                className="min-h-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Relink File</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBook(book);
                }}
                className="min-h-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>
                  {book.progress > 0 && book.status !== "finished"
                    ? "Continue Reading"
                    : "Read Book"}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCoverEditor((v) => !v)}
              aria-expanded={showCoverEditor}
              className={`min-h-[38px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                showCoverEditor
                  ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Cover Style</span>
              {showCoverEditor ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>

            <button
              type="button"
              disabled={isReplacingFile}
              onClick={() => {
                if (isAndroidCapacitor() && onRelinkBook) {
                  onRelinkBook(book);
                  return;
                }
                replaceFileInputRef.current?.click();
              }}
              title="Relink or replace the underlying e-book file while preserving metadata, bookmarks, and highlights"
              className="min-h-[38px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-55 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isMissing ? (
                <Link2 className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              ) : (
                <FileUp className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              )}
              <span>
                {isReplacingFile
                  ? "Replacing…"
                  : isMissing
                    ? "Relink File"
                    : "Replace File"}
              </span>
            </button>
          </div>

          {/* Collapsible Cover Customizer */}
          {showCoverEditor && (
            <div className="pt-4 border-t border-[var(--border-subtle)]">
              <CoverCustomizer
                title={title || book.title}
                author={author || book.author}
                format={book.format}
                coverDataUrl={coverDataUrl}
                coverPaletteIndex={coverPaletteIndex}
                coverStyle={coverStyle}
                collapsibleGenerated
                onChange={handleCoverPatch}
                compact
              />
            </div>
          )}
        </section>

        {/* 2. COMPACT READING SNAPSHOT STRIP */}
        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium text-[var(--text-secondary)]">
              Reading progress
            </span>
            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
              {book.progress}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all"
              style={{ width: `${book.progress}%` }}
            />
          </div>
          {book.currentLocation?.label && (
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              Last location: {book.currentLocation.label}
              {book.lastReadAt
                ? ` · ${formatRelativeDate(book.lastReadAt)}`
                : ""}
            </p>
          )}
        </section>

        {/* 3. CATALOG DETAILS (Borderless 2x2 Grid) */}
        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
          <span className="block text-xs font-medium text-[var(--text-secondary)]">
            Catalog Details
          </span>

          <div className="grid grid-cols-2 gap-x-5 gap-y-3 text-xs">
            <div>
              <label
                htmlFor="inspector-series"
                className="block text-[11px] text-[var(--text-muted)] mb-0.5"
              >
                Series
              </label>
              <input
                id="inspector-series"
                type="text"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                placeholder="Add series…"
                className={`${inlineFieldClass} text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60`}
              />
            </div>

            <div>
              <label
                htmlFor="inspector-publisher"
                className="block text-[11px] text-[var(--text-muted)] mb-0.5"
              >
                Publisher
              </label>
              <input
                id="inspector-publisher"
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="Add publisher…"
                className={`${inlineFieldClass} text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60`}
              />
            </div>

            <div>
              <label
                htmlFor="inspector-year"
                className="block text-[11px] text-[var(--text-muted)] mb-0.5"
              >
                Year
              </label>
              <input
                id="inspector-year"
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2024"
                className={`${inlineFieldClass} max-w-[120px] text-xs font-mono-tabular text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60`}
              />
            </div>

            <div>
              <label
                htmlFor="inspector-language"
                className="block text-[11px] text-[var(--text-muted)] mb-0.5"
              >
                Language
              </label>
              <input
                id="inspector-language"
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="en"
                className={`${inlineFieldClass} max-w-[120px] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60`}
              />
            </div>
          </div>
        </section>

        {/* 4. FOLDERS & CATEGORIES (50/50 Side-by-Side Scrollable Containers on sm+, Stacked on Mobile) */}
        <section className="pt-4 border-t border-[var(--border-subtle)]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Left 50%: Scrollable Collections Checklist (Indented Tree) */}
            <div className="space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Collections
                  </span>
                  {folderIds.length > 0 && (
                    <span className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
                      · {folderIds.length}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  {folderIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setFolderIds([])}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowQuickFolder((v) => !v)}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    {showQuickFolder ? "Cancel" : "+ New"}
                  </button>
                </div>
              </div>

              {showQuickFolder && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={quickFolder}
                    onChange={(e) => setQuickFolder(e.target.value)}
                    onKeyDown={async (e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (!quickFolder.trim()) return;
                        const created = await onCreateFolder(
                          quickFolder.trim(),
                        );
                        setFolderIds((prev) =>
                          prev.includes(created.id)
                            ? prev
                            : [...prev, created.id],
                        );
                        setQuickFolder("");
                        setShowQuickFolder(false);
                      }
                    }}
                    placeholder="New collection name…"
                    className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] transition-colors focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!quickFolder.trim()) return;
                      const created = await onCreateFolder(quickFolder.trim());
                      setFolderIds((prev) =>
                        prev.includes(created.id)
                          ? prev
                          : [...prev, created.id],
                      );
                      setQuickFolder("");
                      setShowQuickFolder(false);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}

              <div
                role="group"
                aria-label="Assign collections"
                className="h-44 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] divide-y divide-[var(--border-subtle)]"
              >
                {flatFolders.length === 0 ? (
                  <div className="h-full flex items-center justify-center p-4 text-center text-xs text-[var(--text-muted)]">
                    No collections yet. Click + New to create one.
                  </div>
                ) : (
                  flatFolders.map(({ folder, depth, pathLabel }) => {
                    const checked = folderIds.includes(folder.id);
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() =>
                          setFolderIds((prev) =>
                            prev.includes(folder.id)
                              ? prev.filter((id) => id !== folder.id)
                              : [...prev, folder.id],
                          )
                        }
                        title={pathLabel}
                        className={`w-full pr-2.5 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                          checked
                            ? "bg-[var(--bg-accent-subtle)]/55"
                            : "hover:bg-[var(--bg-surface-hover)]"
                        }`}
                        style={{ paddingLeft: `${10 + depth * 12}px` }}
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <DynamicIcon
                            name={
                              folder.icon && folder.icon !== "Folder"
                                ? folder.icon
                                : "Landmark"
                            }
                            className="w-3.5 h-3.5 shrink-0"
                            style={{
                              color:
                                getFolderColorHex(folder.color) ??
                                "var(--text-muted)",
                            }}
                          />
                          <span
                            className={`truncate ${
                              checked
                                ? "font-medium text-[var(--text-primary)]"
                                : "text-[var(--text-secondary)]"
                            }`}
                          >
                            {folder.name}
                          </span>
                        </span>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                            checked
                              ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]"
                              : "border-[var(--border-strong)] text-transparent"
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right 50%: Scrollable Categories Radio List (Uncategorized at Top) */}
            <div className="space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Category
                </span>
                <button
                  type="button"
                  onClick={() => setShowQuickCategory((v) => !v)}
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer shrink-0"
                >
                  {showQuickCategory ? "Cancel" : "+ New"}
                </button>
              </div>

              {showQuickCategory && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    value={quickCategory}
                    onChange={(e) => setQuickCategory(e.target.value)}
                    onKeyDown={async (e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (!quickCategory.trim()) return;
                        const created = await onCreateCategory(
                          quickCategory.trim(),
                        );
                        setCategoryId(created.id);
                        setQuickCategory("");
                        setShowQuickCategory(false);
                      }
                    }}
                    placeholder="New category name…"
                    className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)] transition-colors focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!quickCategory.trim()) return;
                      const created = await onCreateCategory(
                        quickCategory.trim(),
                      );
                      setCategoryId(created.id);
                      setQuickCategory("");
                      setShowQuickCategory(false);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}

              <div
                role="radiogroup"
                aria-label="Select category"
                className="h-44 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] divide-y divide-[var(--border-subtle)]"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={categoryId === ""}
                  onClick={() => setCategoryId("")}
                  className={`w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                    categoryId === ""
                      ? "bg-[var(--bg-accent-subtle)]/55"
                      : "hover:bg-[var(--bg-surface-hover)]"
                  }`}
                >
                  <span
                    className={`truncate ${
                      categoryId === ""
                        ? "font-medium text-[var(--text-primary)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    Uncategorized
                  </span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                      categoryId === ""
                        ? "border-[var(--accent)]"
                        : "border-[var(--border-strong)]"
                    }`}
                  >
                    {categoryId === "" && (
                      <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                    )}
                  </span>
                </button>

                {categories.map((cat) => {
                  const selected = categoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setCategoryId(cat.id)}
                      className={`w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                        selected
                          ? "bg-[var(--bg-accent-subtle)]/55"
                          : "hover:bg-[var(--bg-surface-hover)]"
                      }`}
                    >
                      <span
                        className={`truncate ${
                          selected
                            ? "font-medium text-[var(--text-primary)]"
                            : "text-[var(--text-secondary)]"
                        }`}
                      >
                        {cat.name}
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                          selected
                            ? "border-[var(--accent)]"
                            : "border-[var(--border-strong)]"
                        }`}
                      >
                        {selected && (
                          <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 5. TAGS (Unified Tag Input Box with Soft Tinted Pills + Live-Filtered Always-Visible Chips) */}
        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Tag className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>Tags</span>
              {tags.length > 0 && (
                <span className="text-[11px] text-[var(--text-muted)] font-mono-tabular">
                  · {tags.length}
                </span>
              )}
            </span>
            {tags.length > 0 && (
              <button
                type="button"
                onClick={() => setTags([])}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Unified Tag Input Box */}
          <div
            onClick={() => tagInputRef.current?.focus()}
            className="rounded-lg border border-[var(--border-subtle)] hover:border-[var(--border-strong)] focus-within:border-[var(--accent)] bg-[var(--bg-surface-subtle)] px-2.5 py-2 flex flex-wrap items-center gap-1.5 min-h-[42px] transition-colors cursor-text"
          >
            {tags.map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 text-xs font-medium rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/20"
              >
                <span>{t}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeTag(t);
                  }}
                  aria-label={`Remove tag ${t}`}
                  className="p-0.5 rounded-full hover:bg-[var(--accent)]/15 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            <input
              ref={tagInputRef}
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === ",") {
                  e.preventDefault();
                  addTagsFromString(tagInput);
                } else if (
                  e.key === "Backspace" &&
                  tagInput === "" &&
                  tags.length > 0
                ) {
                  e.preventDefault();
                  setTags((prev) => prev.slice(0, -1));
                }
              }}
              placeholder={
                tags.length === 0
                  ? "Type to filter or create a tag…"
                  : "Add tag…"
              }
              aria-label="Add or filter tags"
              className="flex-1 min-w-[130px] bg-transparent py-0.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>

          {/* Always-Visible Compact Muted Chips (Filtered Live While Typing; Create Option When None Match) */}
          {(filteredTagSuggestions.length > 0 || canCreateNewTagFromInput) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {filteredTagSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => addTagsFromString(s)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3 opacity-70" />
                  <span>{s}</span>
                </button>
              ))}

              {canCreateNewTagFromInput && (
                <button
                  type="button"
                  onClick={() => addTagsFromString(trimmedTagQuery)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Create &ldquo;{trimmedTagQuery}&rdquo;</span>
                </button>
              )}
            </div>
          )}
        </section>

        {/* 6. SYNOPSIS & NOTES (Full Auto-Same-Sized Rich Preview -> Same-Sized Click-to-Edit) */}
        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Synopsis &amp; Notes
            </span>
            <button
              type="button"
              onClick={() => setEditingSynopsis((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              {editingSynopsis ? (
                <span>Done editing</span>
              ) : (
                <>
                  <Pencil className="w-3 h-3" />
                  <span>Edit</span>
                </>
              )}
            </button>
          </div>

          <div
            onClick={() => {
              if (!editingSynopsis) {
                setEditingSynopsis(true);
              }
            }}
            className={`kanso-synopsis-inline rounded-lg border px-3.5 py-3 transition-colors ${
              editingSynopsis
                ? "border-[var(--accent)] bg-[var(--bg-input)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/55 hover:border-[var(--border-strong)] cursor-text"
            }`}
          >
            {editingSynopsis ? (
              <TiptapEditor
                docId={`book-desc-${book.id}`}
                content={description}
                onChange={setDescription}
                variant="borderless"
                compact
                autoFocus
                placeholder="Write a synopsis, key takeaways, or link [[Notes]]…"
              />
            ) : !isEmptyRichHtml(description) ? (
              <RichContent
                html={description}
                className="text-[13px] leading-[1.65] text-[var(--text-secondary)]"
              />
            ) : (
              <p className="text-[13px] leading-[1.65] text-[var(--text-muted)] italic min-h-[3.3rem]">
                Click to add a synopsis, key takeaways, or link [[Notes]]…
              </p>
            )}
          </div>
        </section>

        {/* 7. HIGHLIGHTS & BOOKMARKS */}
        <section className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Highlights &amp; Bookmarks
            </span>
            <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
              {highlights.length + bookmarks.length}
            </span>
          </div>

          {highlights.length === 0 && bookmarks.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No highlights or bookmarks saved for this book yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {highlights.slice(0, 6).map((hl) => {
                const swatch =
                  HIGHLIGHT_COLORS.find((c) => c.id === hl.color)?.swatch ??
                  "#D99B2B";
                return (
                  <button
                    key={hl.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBook(book, hl.unitIndex);
                    }}
                    className="w-full text-left p-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Highlighter
                          className="w-3 h-3"
                          style={{ color: swatch }}
                        />
                        <span className="font-mono-tabular">
                          {book.format === "pdf"
                            ? `Page ${hl.unitIndex}`
                            : `Section ${hl.unitIndex + 1}`}
                        </span>
                      </span>
                      <span>{formatShortDate(hl.createdAt)}</span>
                    </div>
                    <p className="font-sans text-xs text-[var(--text-primary)] line-clamp-3 leading-relaxed">
                      &ldquo;{hl.selectedText}&rdquo;
                    </p>
                    {hl.note && !isEmptyRichHtml(hl.note) && (
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                        {stripHtmlToText(hl.note)}
                      </p>
                    )}
                  </button>
                );
              })}

              {bookmarks.slice(0, 4).map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBook(book, bm.unitIndex);
                  }}
                  className="w-full text-left p-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer flex items-start gap-2"
                >
                  <Bookmark className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {bm.label}
                    </div>
                    <div className="font-mono-tabular text-[10px] text-[var(--text-muted)] mt-0.5">
                      {book.format === "pdf"
                        ? `Page ${bm.unitIndex}`
                        : `Section ${bm.unitIndex + 1}`}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 8. BOTTOM STORAGE SUMMARY */}
        <section className="pt-4 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="text-[var(--text-muted)]">
            <span>Storage: </span>
            {isMissing ? (
              isBrokenAndroidLink ? (
                <span className="text-[var(--warning)] font-medium">
                  Missing on device
                </span>
              ) : (
                <span className="text-[var(--accent)] font-medium">
                  Cloud-only (0 B local)
                </span>
              )
            ) : book.storageMode === "android-uri" ? (
              <span className="text-[var(--accent)]">
                Linked on device · 0 B in app
              </span>
            ) : (
              <span className="text-[var(--text-secondary)]">
                App storage · {formatFileSize(book.fileSize)}
              </span>
            )}
          </div>

          {!isMissing &&
            !book.isBuiltInSample &&
            book.id !== "book-sample-pdf" &&
            book.id !== "book-sample-epub" &&
            onOffloadBook && (
              <button
                type="button"
                onClick={() => onOffloadBook(book)}
                className="inline-flex items-center gap-1 font-medium text-[var(--text-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
              >
                <CloudOff className="w-3 h-3" />
                <span>Offload local copy</span>
              </button>
            )}
        </section>
      </form>

      {/* Sticky Footer: Delete + Save / Cancel (or Close when clean) */}
      <div className="px-4 sm:px-6 py-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3 shrink-0">
        {confirmDelete ? (
          <div className="flex items-center gap-2 w-full justify-between">
            <button
              type="button"
              onClick={() => {
                setConfirmDelete(false);
                onDeleteBook(book.id);
              }}
              className="min-h-[38px] sm:min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md bg-[var(--danger)] text-white hover:bg-[var(--danger-hover)] cursor-pointer whitespace-nowrap"
            >
              Confirm Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[38px] sm:min-h-[34px] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete book"
              className="min-h-[38px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[var(--danger)] hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Book</span>
            </button>

            <div className="flex items-center gap-2">
              {isDirty ? (
                <>
                  <button
                    type="button"
                    onClick={handleCancelDraft}
                    className="min-h-[38px] sm:min-h-[34px] px-3.5 py-1.5 text-xs font-medium rounded-md border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    form="unified-book-details-form"
                    className="min-h-[38px] sm:min-h-[34px] px-4 py-1.5 text-xs font-medium rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
                  >
                    Save Changes
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[38px] sm:min-h-[34px] px-4 py-1.5 text-xs font-medium rounded-md border border-[var(--border-strong)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                >
                  Close
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-stretch justify-end bg-black/45 md:backdrop-blur-[1px] overscroll-none"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={
          book
            ? `Book details and metadata for ${book.title}`
            : "Book details and metadata"
        }
        onClick={(e) => e.stopPropagation()}
        className="w-full h-[100dvh] md:h-full md:max-w-2xl bg-[var(--bg-elevated)] md:border-l border-[var(--border-subtle)] flex flex-col shadow-2xl overflow-hidden overscroll-none pt-safe pb-safe md:pt-0 md:pb-0 animate-folio-sheet-up md:animate-none"
      >
        {panelBody}
      </aside>
    </div>
  );
};
