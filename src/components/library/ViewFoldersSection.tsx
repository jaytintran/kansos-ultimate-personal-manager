import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Folder,
  FolderPlus,
  GalleryHorizontalEnd,
  Layers,
  LayoutGrid,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { LibraryPointerDropTarget } from "../../hooks/useLibraryBookDrag";
import { useResolvedBookCover } from "../../lib/coverStore";
import { COVER_PALETTES } from "../../lib/formatters";
import type {
  BookRecord,
  CoverSize,
  ViewFolderCardLayout,
  ViewFolderColumnsDesktop,
  ViewFolderColumnsMobile,
  ViewFolderDisplayMode,
  ViewFolderRecord,
} from "../../types/library";
import { BottomSheet } from "../ui/BottomSheet";
import { BookCover } from "./BookCover";

const VIEW_FOLDER_BATCH_SIZE = 24;
const CAROUSEL_BOOK_BATCH_SIZE = 24;
const MINI_COVER_BATCH_SIZE = 24;

interface ViewFoldersSectionProps {
  viewLabel: string;
  viewFolders: ViewFolderRecord[];
  viewBooks: BookRecord[];
  isExpanded: boolean;
  onToggleExpanded: () => void;
  displayMode: ViewFolderDisplayMode;
  cardLayout: ViewFolderCardLayout;
  mobileColumns: ViewFolderColumnsMobile;
  desktopColumns: ViewFolderColumnsDesktop;
  openBookOnCoverClick: boolean;
  hideFiledBooks: boolean;
  filedBooksCount: number;
  coverSize: CoverSize;
  inspectorOpen: boolean;
  inspectedBookId: string | null;
  isDraggingBooks?: boolean;
  mainScrollRef?: React.RefObject<HTMLDivElement | null>;
  activePointerDropTarget?: LibraryPointerDropTarget | null;
  onBookPointerDown?: (bookId: string, e: React.PointerEvent) => void;
  shouldSuppressClick?: () => boolean;
  onDisplayModeChange: (mode: ViewFolderDisplayMode) => void;
  onCardLayoutChange: (layout: ViewFolderCardLayout) => void;
  onMobileColumnsChange: (cols: ViewFolderColumnsMobile) => void;
  onDesktopColumnsChange: (cols: ViewFolderColumnsDesktop) => void;
  onToggleOpenBookOnCoverClick: () => void;
  onToggleHideFiled: () => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (folderId: string, name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onOpenFolder: (folderId: string) => void;
  onRequestAddBooks: (folder: ViewFolderRecord) => void;
  onDropBooksToViewFolder: (bookIds: string[], folderId: string) => void;
  onRemoveBookFromViewFolder: (bookId: string, folderId: string) => void;
  onOpenBook: (book: BookRecord) => void;
  onInspectBook: (book: BookRecord) => void;
}

const MOBILE_CARD_GRID_AUTO_BY_SIZE: Record<CoverSize, string> = {
  compact: "grid-cols-3 gap-x-4 gap-y-7",
  standard: "grid-cols-2 gap-x-6 gap-y-9",
  large: "grid-cols-1 gap-x-7 gap-y-10",
};

const DESKTOP_CARD_GRID_AUTO_BY_SIZE: Record<CoverSize, string> = {
  compact:
    "sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 sm:gap-x-4 sm:gap-y-7",
  standard:
    "sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 sm:gap-x-6 sm:gap-y-9",
  large:
    "sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 sm:gap-x-7 sm:gap-y-10",
};

const MOBILE_CARD_GRID_BY_COUNT: Record<
  Exclude<ViewFolderColumnsMobile, "auto">,
  string
> = {
  1: "grid-cols-1 gap-x-5 gap-y-8",
  2: "grid-cols-2 gap-x-4 gap-y-7",
  3: "grid-cols-3 gap-x-3 gap-y-6",
  4: "grid-cols-4 gap-x-2.5 gap-y-5",
};

const DESKTOP_CARD_GRID_BY_COUNT: Record<
  Exclude<ViewFolderColumnsDesktop, "auto">,
  string
> = {
  2: "sm:grid-cols-2 sm:gap-x-7 sm:gap-y-10",
  3: "sm:grid-cols-3 sm:gap-x-6 sm:gap-y-9",
  4: "sm:grid-cols-4 sm:gap-x-5 sm:gap-y-8",
  5: "sm:grid-cols-5 sm:gap-x-5 sm:gap-y-7",
  6: "sm:grid-cols-6 sm:gap-x-4 sm:gap-y-7",
};

function getFolderCardGridClass(
  coverSize: CoverSize,
  mobileColumns: ViewFolderColumnsMobile,
  desktopColumns: ViewFolderColumnsDesktop,
): string {
  const mobileClass =
    mobileColumns === "auto"
      ? MOBILE_CARD_GRID_AUTO_BY_SIZE[coverSize]
      : MOBILE_CARD_GRID_BY_COUNT[mobileColumns];
  const desktopClass =
    desktopColumns === "auto"
      ? DESKTOP_CARD_GRID_AUTO_BY_SIZE[coverSize]
      : DESKTOP_CARD_GRID_BY_COUNT[desktopColumns];
  return `grid ${mobileClass} ${desktopClass}`;
}

const MOBILE_FOLDER_COLUMN_OPTIONS: ViewFolderColumnsMobile[] = [
  "auto",
  1,
  2,
  3,
  4,
];

const DESKTOP_FOLDER_COLUMN_OPTIONS: ViewFolderColumnsDesktop[] = [
  "auto",
  2,
  3,
  4,
  5,
  6,
];

const CAROUSEL_BOOK_WIDTH_BY_SIZE: Record<CoverSize, string> = {
  compact: "w-[104px] sm:w-[112px]",
  standard: "w-[126px] sm:w-[138px]",
  large: "w-[154px] sm:w-[168px]",
};

const MINI_GRID_LAYOUT_OPTIONS: Array<{
  id: Exclude<ViewFolderCardLayout, "stacked" | "auto">;
  label: string;
  title: string;
  cells: number;
}> = [
  { id: "2x2", label: "2×2", title: "2×2 cover grid inside folder card", cells: 2 },
  { id: "3x3", label: "3×3", title: "3×3 cover grid inside folder card", cells: 3 },
  { id: "4x4", label: "4×4", title: "4×4 cover grid inside folder card", cells: 4 },
];

const CARD_LAYOUT_LABELS: Record<ViewFolderCardLayout, string> = {
  stacked: "Stacked",
  auto: "Auto",
  "2x2": "2×2",
  "3x3": "3×3",
  "4x4": "4×4",
};

const MiniGridGlyph: React.FC<{ cells: number }> = ({ cells }) => (
  <span
    aria-hidden="true"
    className="grid gap-[1.5px] shrink-0"
    style={{
      gridTemplateColumns: `repeat(${cells}, minmax(0, 1fr))`,
      width: "12px",
      height: "12px",
    }}
  >
    {Array.from({ length: cells * cells }).map((_, idx) => (
      <span
        key={idx}
        className="rounded-[0.5px] bg-current opacity-80"
      />
    ))}
  </span>
);

interface FolderDisplayControlsProps {
  displayMode: ViewFolderDisplayMode;
  cardLayout: ViewFolderCardLayout;
  mobileColumns: ViewFolderColumnsMobile;
  desktopColumns: ViewFolderColumnsDesktop;
  openBookOnCoverClick: boolean;
  hideFiledBooks: boolean;
  filedBooksCount: number;
  isMobileSheet?: boolean;
  onDisplayModeChange: (mode: ViewFolderDisplayMode) => void;
  onCardLayoutChange: (layout: ViewFolderCardLayout) => void;
  onMobileColumnsChange: (cols: ViewFolderColumnsMobile) => void;
  onDesktopColumnsChange: (cols: ViewFolderColumnsDesktop) => void;
  onToggleOpenBookOnCoverClick: () => void;
  onToggleHideFiled: () => void;
}

const FolderDisplayControls: React.FC<FolderDisplayControlsProps> = ({
  displayMode,
  cardLayout,
  mobileColumns,
  desktopColumns,
  openBookOnCoverClick,
  hideFiledBooks,
  filedBooksCount,
  isMobileSheet = false,
  onDisplayModeChange,
  onCardLayoutChange,
  onMobileColumnsChange,
  onDesktopColumnsChange,
  onToggleOpenBookOnCoverClick,
  onToggleHideFiled,
}) => {
  const [columnScope, setColumnScope] = useState<"mobile" | "desktop">(() =>
    isMobileSheet ? "mobile" : "desktop",
  );

  useEffect(() => {
    setColumnScope(isMobileSheet ? "mobile" : "desktop");
  }, [isMobileSheet]);

  return (
    <div className={isMobileSheet ? "p-4 space-y-5 text-xs" : "space-y-3.5 text-xs"}>
      {/* Display Mode: Cards | Carousel */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Folder View
        </span>
        <div
          role="group"
          aria-label="Folder display style"
          className={`grid grid-cols-2 gap-1 p-0.5 rounded-lg border border-[var(--border-subtle)] ${
            isMobileSheet ? "bg-[var(--bg-sidebar)]" : "bg-[var(--bg-surface)]"
          }`}
        >
          <button
            type="button"
            onClick={() => onDisplayModeChange("card")}
            className={`${
              isMobileSheet ? "min-h-[40px]" : "h-8"
            } rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              displayMode === "card"
                ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span>Cards</span>
          </button>
          <button
            type="button"
            onClick={() => onDisplayModeChange("carousel")}
            className={`${
              isMobileSheet ? "min-h-[40px]" : "h-8"
            } rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              displayMode === "carousel"
                ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <GalleryHorizontalEnd className="w-3.5 h-3.5 shrink-0" />
            <span>Carousel</span>
          </button>
        </div>
      </div>

      {/* Card Cover Preview Layout */}
      <div
        className={`pt-3 border-t border-[var(--border-subtle)] space-y-2 ${
          displayMode === "carousel" ? "opacity-55" : ""
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Cover Preview
          </span>
          <span className="text-[11px] text-[var(--text-secondary)]">
            {displayMode === "carousel"
              ? "Cards mode only"
              : CARD_LAYOUT_LABELS[cardLayout]}
          </span>
        </div>

        <div
          role="group"
          aria-label="Folder card cover layout"
          className={`space-y-1.5 ${
            displayMode === "carousel" ? "pointer-events-none" : ""
          }`}
        >
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={displayMode === "carousel"}
              title="Fanned stacked cover preview"
              onClick={() => onCardLayoutChange("stacked")}
              className={`${
                isMobileSheet ? "min-h-[40px]" : "h-8"
              } px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                cardLayout === "stacked"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Stacked</span>
            </button>
            <button
              type="button"
              disabled={displayMode === "carousel"}
              title="Auto grid density based on book count"
              onClick={() => onCardLayoutChange("auto")}
              className={`${
                isMobileSheet ? "min-h-[40px]" : "h-8"
              } px-2.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                cardLayout === "auto"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span>Auto Grid</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {MINI_GRID_LAYOUT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={displayMode === "carousel"}
                title={opt.title}
                onClick={() => onCardLayoutChange(opt.id)}
                className={`${
                  isMobileSheet ? "min-h-[38px]" : "h-7"
                } px-2 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  cardLayout === opt.id
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <MiniGridGlyph cells={opt.cells} />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Folders Per Row (Cards mode only) */}
      {displayMode === "card" && (
        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Folders Per Row
            </span>
            <div
              role="group"
              aria-label="Folders per row viewport"
              className={`inline-grid grid-cols-2 p-0.5 rounded-md border border-[var(--border-subtle)] ${
                isMobileSheet ? "bg-[var(--bg-sidebar)]" : "bg-[var(--bg-surface)]"
              }`}
            >
              <button
                type="button"
                onClick={() => setColumnScope("mobile")}
                className={`px-2 py-0.5 rounded-[4px] text-[10px] font-medium transition-colors cursor-pointer ${
                  columnScope === "mobile"
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Mobile
              </button>
              <button
                type="button"
                onClick={() => setColumnScope("desktop")}
                className={`px-2 py-0.5 rounded-[4px] text-[10px] font-medium transition-colors cursor-pointer ${
                  columnScope === "desktop"
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Desktop
              </button>
            </div>
          </div>

          {columnScope === "mobile" ? (
            <div
              role="group"
              aria-label="Mobile folders per row"
              className="grid grid-cols-5 gap-1.5"
            >
              {MOBILE_FOLDER_COLUMN_OPTIONS.map((opt) => {
                const isActive = mobileColumns === opt;
                return (
                  <button
                    key={String(opt)}
                    type="button"
                    title={
                      opt === "auto"
                        ? "Automatic mobile folder columns based on cover size"
                        : `${opt} folder ${opt === 1 ? "frame" : "frames"} per row on mobile`
                    }
                    onClick={() => onMobileColumnsChange(opt)}
                    className={`${
                      isMobileSheet ? "min-h-[38px]" : "h-7"
                    } px-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt === "auto" ? "Auto" : opt}
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              role="group"
              aria-label="Desktop folders per row"
              className="grid grid-cols-6 gap-1"
            >
              {DESKTOP_FOLDER_COLUMN_OPTIONS.map((opt) => {
                const isActive = desktopColumns === opt;
                return (
                  <button
                    key={String(opt)}
                    type="button"
                    title={
                      opt === "auto"
                        ? "Automatic desktop folder columns based on cover size"
                        : `${opt} folder frames per row on desktop`
                    }
                    onClick={() => onDesktopColumnsChange(opt)}
                    className={`${
                      isMobileSheet ? "min-h-[38px]" : "h-7"
                    } px-1 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt === "auto" ? "Auto" : opt}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Open Book in Reader Tab on Mini Cover Click (Desktop + Cards mode only) */}
      {!isMobileSheet && displayMode === "card" && (
        <div className="pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            role="switch"
            aria-checked={openBookOnCoverClick}
            disabled={cardLayout === "stacked"}
            onClick={onToggleOpenBookOnCoverClick}
            className={`w-full py-1 flex items-center justify-between gap-3 text-left transition-opacity ${
              cardLayout === "stacked"
                ? "opacity-55 cursor-not-allowed"
                : "cursor-pointer"
            }`}
          >
            <div className="min-w-0">
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                Open cover in reader tab
              </span>
              <span className="block text-[11px] text-[var(--text-muted)]">
                {cardLayout === "stacked"
                  ? "Grid cover previews only"
                  : openBookOnCoverClick
                    ? "Clicking a cover opens its book tab"
                    : "Clicking anywhere opens the folder"}
              </span>
            </div>
            <span
              className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                openBookOnCoverClick && cardLayout !== "stacked"
                  ? "bg-[var(--accent)] justify-end"
                  : "bg-[var(--border-strong)] justify-start"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-[var(--bg-elevated)] shadow-xs" />
            </span>
          </button>
        </div>
      )}

      {/* Book List Visibility Toggle */}
      <div className="pt-3 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          role="switch"
          aria-checked={hideFiledBooks}
          disabled={filedBooksCount === 0}
          onClick={onToggleHideFiled}
          className={`w-full ${
            isMobileSheet ? "min-h-[44px]" : "py-1"
          } flex items-center justify-between gap-3 text-left transition-opacity ${
            filedBooksCount === 0
              ? "opacity-55 cursor-not-allowed"
              : "cursor-pointer"
          }`}
        >
          <div className="min-w-0">
            <span className="block text-xs font-medium text-[var(--text-primary)]">
              Hide filed books
            </span>
            <span className="block text-[11px] text-[var(--text-muted)]">
              {filedBooksCount > 0
                ? `${filedBooksCount} ${
                    filedBooksCount === 1 ? "book" : "books"
                  } in folders hidden below`
                : "No filed books in this view"}
            </span>
          </div>
          <span
            className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
              hideFiledBooks && filedBooksCount > 0
                ? "bg-[var(--accent)] justify-end"
                : "bg-[var(--border-strong)] justify-start"
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-[var(--bg-elevated)] shadow-xs" />
          </span>
        </button>
      </div>
    </div>
  );
};

function resolveGridColumns(
  layout: ViewFolderCardLayout,
  count: number,
): 1 | 2 | 3 | 4 {
  if (layout === "2x2") return 2;
  if (layout === "3x3") return 3;
  if (layout === "4x4") return 4;
  // Auto adapts cleanly to folder size
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  if (count <= 9) return 3;
  return 4;
}

const FolderMiniCover: React.FC<{
  book: BookRecord;
  cols: 1 | 2 | 3 | 4;
  onCoverClick?: (book: BookRecord, e: React.MouseEvent) => void;
}> = React.memo(({ book, cols, onCoverClick }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedCover = useResolvedBookCover(book.coverDataUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedCover]);

  const palette =
    COVER_PALETTES[Math.abs(book.coverPaletteIndex) % COVER_PALETTES.length];
  const showImage = Boolean(resolvedCover && !imgFailed);

  const containerStyle: React.CSSProperties = showImage
    ? { contentVisibility: "auto", containIntrinsicSize: "auto 60px" }
    : { backgroundColor: palette.bg, color: palette.ink };

  const baseClassName = showImage
    ? "relative block aspect-[3/4] w-full overflow-hidden rounded-[3px] border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] shadow-2xs text-left"
    : "relative flex flex-col aspect-[3/4] w-full overflow-hidden rounded-[3px] border border-[var(--border-subtle)] select-none shadow-2xs text-left";

  const interactiveClassName = onCoverClick
    ? " cursor-pointer transition-all duration-150 hover:border-[var(--accent)] hover:ring-1 hover:ring-[var(--accent)] hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
    : "";

  const innerContent =
    showImage && resolvedCover ? (
      <>
        <img
          src={resolvedCover}
          alt={book.title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/22 via-white/8 to-transparent"
        />
      </>
    ) : (
      <>
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[10%]"
          style={{ backgroundColor: palette.spine }}
        />
        <div
          className={`relative z-10 flex flex-col justify-between h-full pl-[18%] pr-[10%] ${
            cols === 1 ? "py-3" : cols === 2 ? "py-1.5" : "py-1"
          }`}
        >
          {cols <= 2 ? (
            <>
              <p
                className={`font-sans font-medium leading-tight overflow-hidden ${
                  cols === 1 ? "text-xs line-clamp-4" : "text-[8px] line-clamp-3"
                }`}
              >
                {book.title}
              </p>
              <div
                className="mt-auto h-[1.5px] w-2/3 opacity-75"
                style={{ backgroundColor: palette.accent }}
              />
            </>
          ) : (
            <>
              <div
                className="h-[2px] w-3/4 rounded-xs opacity-85 mt-0.5"
                style={{ backgroundColor: palette.accent }}
              />
              <div
                className="mt-auto h-[1.5px] w-1/2 rounded-xs opacity-45"
                style={{ backgroundColor: palette.ink }}
              />
            </>
          )}
        </div>
      </>
    );

  if (onCoverClick) {
    return (
      <button
        type="button"
        onClick={(e) => onCoverClick(book, e)}
        className={`${baseClassName}${interactiveClassName}`}
        style={containerStyle}
        title={`Open "${book.title}" in reader tab`}
      >
        {innerContent}
      </button>
    );
  }

  return (
    <div
      className={baseClassName}
      style={containerStyle}
      title={book.title}
    >
      {innerContent}
    </div>
  );
});

function hasBookDragPayload(dt: DataTransfer): boolean {
  return (
    dt.types.includes("application/x-folio-book-ids") ||
    dt.types.includes("application/x-folio-book-id")
  );
}

function getDraggedBookIds(dt: DataTransfer): string[] {
  const multi = dt.getData("application/x-folio-book-ids");
  if (multi) {
    try {
      const parsed = JSON.parse(multi);
      if (Array.isArray(parsed)) {
        const ids = parsed.filter((id): id is string => typeof id === "string");
        if (ids.length > 0) return ids;
      }
    } catch {
      // ignore
    }
  }
  const single = dt.getData("application/x-folio-book-id");
  return single ? [single] : [];
}

interface CarouselRowProps {
  folder: ViewFolderRecord;
  booksInFolder: BookRecord[];
  coverSize: CoverSize;
  inspectorOpen: boolean;
  inspectedBookId: string | null;
  isDraggingBooks: boolean;
  isEditing: boolean;
  editingName: string;
  isDragOver: boolean;
  onEditingNameChange: (val: string) => void;
  onStartRename: () => void;
  onCommitRename: (e: React.FormEvent) => void;
  onCancelRename: () => void;
  onOpenFolder: () => void;
  onAddBooks: () => void;
  onDelete: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
  onOpenBook: (book: BookRecord) => void;
  onInspectBook: (book: BookRecord) => void;
  onRemoveBook: (bookId: string) => void;
  onBookPointerDown?: (bookId: string, e: React.PointerEvent) => void;
  shouldSuppressClick?: () => boolean;
}

const FolderCarouselRow: React.FC<CarouselRowProps> = React.memo(({
  folder,
  booksInFolder,
  coverSize,
  inspectorOpen,
  inspectedBookId,
  isDraggingBooks,
  isEditing,
  editingName,
  isDragOver,
  onEditingNameChange,
  onStartRename,
  onCommitRename,
  onCancelRename,
  onOpenFolder,
  onAddBooks,
  onDelete,
  onDragOver,
  onDragLeave,
  onDrop,
  onOpenBook,
  onInspectBook,
  onRemoveBook,
  onBookPointerDown,
  shouldSuppressClick,
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const shelfLoadMoreRef = useRef<HTMLDivElement>(null);
  const [visibleShelfLimit, setVisibleShelfLimit] = useState(
    CAROUSEL_BOOK_BATCH_SIZE,
  );

  useEffect(() => {
    setVisibleShelfLimit(CAROUSEL_BOOK_BATCH_SIZE);
  }, [folder.id]);

  const hasMoreInShelf = booksInFolder.length > visibleShelfLimit;
  const visibleShelfBooks = useMemo(
    () =>
      hasMoreInShelf
        ? booksInFolder.slice(0, visibleShelfLimit)
        : booksInFolder,
    [booksInFolder, visibleShelfLimit, hasMoreInShelf],
  );

  useEffect(() => {
    if (!hasMoreInShelf) return;
    const sentinel = shelfLoadMoreRef.current;
    const rootEl = scrollerRef.current;
    if (!sentinel || !rootEl || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleShelfLimit((prev) =>
            Math.min(booksInFolder.length, prev + CAROUSEL_BOOK_BATCH_SIZE),
          );
        }
      },
      { root: rootEl, rootMargin: "0px 320px 0px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreInShelf, visibleShelfLimit, booksInFolder.length]);

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const delta = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * delta, behavior: "smooth" });
  };

  return (
    <div
      data-library-drop-kind="view-folder"
      data-library-drop-id={folder.id}
      data-library-drop-label={folder.name}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 240px",
      }}
      className={`w-full rounded-lg border ${
        isDraggingBooks ? "" : "transition-colors"
      } ${
        isDragOver
          ? "border-[var(--accent)] bg-[var(--bg-accent-subtle)]"
          : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      }`}
    >
      {/* Carousel Shelf Header */}
      <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Folder className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          {isEditing ? (
            <form
              onSubmit={onCommitRename}
              className="flex items-center gap-1.5 flex-1 max-w-xs"
            >
              <input
                type="text"
                autoFocus
                value={editingName}
                onChange={(e) => onEditingNameChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") onCancelRename();
                }}
                className="flex-1 min-w-0 px-2 py-1 text-xs rounded border border-[var(--accent)] bg-[var(--bg-input)] text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="px-2 py-1 text-[11px] font-medium rounded bg-[var(--accent)] text-[var(--accent-contrast)] cursor-pointer shrink-0"
              >
                Save
              </button>
              <button
                type="button"
                onClick={onCancelRename}
                className="px-1.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={onOpenFolder}
              className="flex items-baseline gap-2 min-w-0 text-left group cursor-pointer"
            >
              <span className="font-sans text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] truncate transition-colors">
                {folder.name}
              </span>
              <span className="font-mono-tabular text-[11px] text-[var(--text-muted)] shrink-0">
                {booksInFolder.length}{" "}
                {booksInFolder.length === 1 ? "book" : "books"}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onAddBooks}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            <span className="hidden sm:inline">Add Books</span>
          </button>

          <button
            type="button"
            onClick={onStartRename}
            title="Rename folder"
            aria-label={`Rename ${folder.name}`}
            className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            title="Delete folder"
            aria-label={`Delete ${folder.name}`}
            className="p-1.5 rounded text-[var(--text-secondary)] hover:text-[var(--danger)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {booksInFolder.length > 0 && (
            <>
              <div className="h-3.5 w-px bg-[var(--border-subtle)] mx-0.5 hidden sm:block" />
              <button
                type="button"
                onClick={() => scrollByAmount(-1)}
                aria-label={`Scroll ${folder.name} left`}
                className="hidden sm:inline-flex p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollByAmount(1)}
                aria-label={`Scroll ${folder.name} right`}
                className="hidden sm:inline-flex p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Full-Width Horizontal Book Strip */}
      {booksInFolder.length === 0 ? (
        <div className="px-4 py-6 flex items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <span>
            Drag books onto this shelf or click Add Books to group them here.
          </span>
          <button
            type="button"
            onClick={onAddBooks}
            className="text-[var(--accent)] hover:underline font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            + Add Books
          </button>
        </div>
      ) : (
        <div
          ref={scrollerRef}
          data-folio-carousel="true"
          onScroll={(e) => {
            if (!hasMoreInShelf) return;
            const el = e.currentTarget;
            if (el.scrollWidth - el.scrollLeft - el.clientWidth < 320) {
              setVisibleShelfLimit((prev) =>
                Math.min(booksInFolder.length, prev + CAROUSEL_BOOK_BATCH_SIZE),
              );
            }
          }}
          className="flex items-start gap-4 overflow-x-auto px-4 py-4 scroll-smooth"
        >
          {visibleShelfBooks.map((book) => {
            const isInspected = inspectorOpen && inspectedBookId === book.id;
            return (
              <div
                key={book.id}
                onPointerDown={(e) => onBookPointerDown?.(book.id, e)}
                style={{
                  contentVisibility: "auto",
                  containIntrinsicSize: "auto 210px",
                }}
                className={`group shrink-0 flex flex-col ${CAROUSEL_BOOK_WIDTH_BY_SIZE[coverSize]}`}
              >
                <div
                  onClick={() => {
                    if (shouldSuppressClick?.()) return;
                    onOpenBook(book);
                  }}
                  onDoubleClick={() => {
                    if (!shouldSuppressClick?.()) onOpenBook(book);
                  }}
                  className={`relative cursor-pointer rounded-[5px] ${
                    isDraggingBooks
                      ? ""
                      : "transition-transform duration-150 group-hover:-translate-y-0.5"
                  } ${
                    isInspected
                      ? "ring-2 ring-[var(--text-primary)]/45 ring-offset-2 ring-offset-[var(--bg-surface)]"
                      : ""
                  }`}
                >
                  <BookCover
                    title={book.title}
                    author={book.author}
                    format={book.format}
                    coverDataUrl={book.coverDataUrl}
                    paletteIndex={book.coverPaletteIndex}
                    coverStyle={book.coverStyle}
                    size={coverSize === "large" ? "lg" : "md"}
                  />

                  {book.progress > 0 && (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-black/30 overflow-hidden rounded-b-[4px]">
                      <div
                        className="h-full bg-[var(--accent)]"
                        style={{
                          width: `${Math.min(100, Math.max(2, book.progress))}%`,
                        }}
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    data-no-book-drag="true"
                    title={`Remove from "${folder.name}"`}
                    aria-label={`Remove ${book.title} from ${folder.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveBook(book.id);
                    }}
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (shouldSuppressClick?.()) return;
                    onOpenBook(book);
                  }}
                  onDoubleClick={() => {
                    if (!shouldSuppressClick?.()) onOpenBook(book);
                  }}
                  className="mt-2 text-left font-sans text-xs font-medium leading-snug text-[var(--text-primary)] hover:text-[var(--accent)] line-clamp-2 cursor-pointer"
                  title={book.title}
                >
                  {book.title}
                </button>
                {book.subtitle?.trim() && (
                  <p
                    className="mt-0.5 text-[11px] text-[var(--text-secondary)] truncate"
                    title={book.subtitle}
                  >
                    {book.subtitle}
                  </p>
                )}
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)] truncate">
                  {book.author}
                </p>
              </div>
            );
          })}
          {hasMoreInShelf && (
            <div
              ref={shelfLoadMoreRef}
              className="shrink-0 self-center pr-2 flex items-center"
            >
              <button
                type="button"
                onClick={() =>
                  setVisibleShelfLimit((prev) =>
                    Math.min(
                      booksInFolder.length,
                      prev + CAROUSEL_BOOK_BATCH_SIZE,
                    ),
                  )
                }
                className="h-8 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] whitespace-nowrap cursor-pointer"
              >
                +{booksInFolder.length - visibleShelfLimit} more
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
});

interface FolderGridCardProps {
  folder: ViewFolderRecord;
  booksInFolder: BookRecord[];
  cardLayout: ViewFolderCardLayout;
  coverSize: CoverSize;
  canOpenCoverInReader: boolean;
  isDraggingBooks: boolean;
  isDragOver: boolean;
  isEditing: boolean;
  editingName: string;
  onEditingNameChange: (val: string) => void;
  onStartRename: () => void;
  onCommitRename: (e: React.FormEvent) => void;
  onBlurRename: () => void;
  onCancelRename: () => void;
  onOpenFolder: () => void;
  onOpenBook: (book: BookRecord) => void;
  onRequestAddBooks: () => void;
  onDeleteFolder: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}

const FOLDER_SCROLL_DWELL_MS = 500;

const FolderGridCard: React.FC<FolderGridCardProps> = React.memo(({
  folder,
  booksInFolder,
  cardLayout,
  coverSize,
  canOpenCoverInReader,
  isDraggingBooks,
  isDragOver,
  isEditing,
  editingName,
  onEditingNameChange,
  onStartRename,
  onCommitRename,
  onBlurRename,
  onCancelRename,
  onOpenFolder,
  onOpenBook,
  onRequestAddBooks,
  onDeleteFolder,
  onDragOver,
  onDragLeave,
  onDrop,
}) => {
  const [dwellPhase, setDwellPhase] = useState<
    "locked" | "arming" | "unlocked"
  >("locked");
  const [pulseKey, setPulseKey] = useState(0);

  const isHoveringRef = useRef(false);
  const dwellTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const lastGridScrollAtRef = useRef<number>(0);

  const handleMiniCoverClick = React.useCallback(
    (book: BookRecord, e: React.MouseEvent) => {
      e.stopPropagation();
      if (isEditing) return;
      if (Date.now() - lastGridScrollAtRef.current < 240) return;
      onOpenBook(book);
    },
    [isEditing, onOpenBook],
  );

  const previewBooks = useMemo(
    () => booksInFolder.slice(0, 3),
    [booksInFolder],
  );
  const cols = resolveGridColumns(cardLayout, booksInFolder.length);
  const initialMiniLimit = Math.max(cols * cols * 2, 16);
  const [miniCoverLimit, setMiniCoverLimit] = useState(initialMiniLimit);
  const hasOverflow =
    cardLayout !== "stacked" && booksInFolder.length > cols * cols;

  useEffect(() => {
    setMiniCoverLimit(initialMiniLimit);
  }, [folder.id, initialMiniLimit]);

  const visibleMiniBooks = useMemo(
    () =>
      booksInFolder.length > miniCoverLimit
        ? booksInFolder.slice(0, miniCoverLimit)
        : booksInFolder,
    [booksInFolder, miniCoverLimit],
  );

  const clearTimers = () => {
    if (dwellTimerRef.current !== null) {
      window.clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  const startArming = () => {
    clearTimers();
    if (!hasOverflow) {
      setDwellPhase("locked");
      return;
    }
    // Never arm inner hover-scroll on touch/coarse pointer devices
    if (
      typeof window !== "undefined" &&
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches
    ) {
      return;
    }
    setPulseKey((k) => k + 1);
    setDwellPhase("arming");
    dwellTimerRef.current = window.setTimeout(() => {
      dwellTimerRef.current = null;
      if (isHoveringRef.current) {
        setDwellPhase("unlocked");
      }
    }, FOLDER_SCROLL_DWELL_MS);
  };

  // Reset to locked if layout changes or overflow disappears; clean up timers on unmount
  useEffect(() => {
    if (!hasOverflow) {
      clearTimers();
      setDwellPhase("locked");
    }
    return () => clearTimers();
  }, [hasOverflow, cardLayout]);

  // If the user scrolls the main canvas while hovering a locked/arming card, reset the 0.5s dwell timer
  useEffect(() => {
    if (!hasOverflow || dwellPhase === "unlocked") return;

    const handleCanvasScrollInterrupt = () => {
      if (!isHoveringRef.current) return;
      clearTimers();
      setDwellPhase("locked");
      // Once scrolling settles, if the pointer is still resting inside the card, start a fresh 0.5s dwell
      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        if (isHoveringRef.current) {
          startArming();
        }
      }, 170);
    };

    window.addEventListener("wheel", handleCanvasScrollInterrupt, {
      passive: true,
    });
    window.addEventListener("scroll", handleCanvasScrollInterrupt, {
      passive: true,
      capture: true,
    });
    return () => {
      window.removeEventListener("wheel", handleCanvasScrollInterrupt);
      window.removeEventListener("scroll", handleCanvasScrollInterrupt, {
        capture: true,
      });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasOverflow, dwellPhase]);

  const gridColsClass =
    cols === 1
      ? "grid-cols-1 gap-2 p-4 pt-5"
      : cols === 2
        ? "grid-cols-2 gap-2 p-2.5 pt-3.5"
        : cols === 3
          ? "grid-cols-3 gap-1.5 p-2 pt-3"
          : "grid-cols-4 gap-1 p-1.5 pt-2.5";

  return (
    <article
      data-library-drop-kind="view-folder"
      data-library-drop-id={folder.id}
      data-library-drop-label={folder.name}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 300px",
      }}
      className="group flex flex-col min-w-0"
    >
      {/* 3:4 Archival Folder Card with Stacked or Hover-Dwell Scrollable Mini Cover Grid */}
      <div
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          isHoveringRef.current = true;
          if (hasOverflow && dwellPhase === "locked") {
            startArming();
          }
        }}
        onPointerLeave={() => {
          isHoveringRef.current = false;
          clearTimers();
          setDwellPhase("locked");
        }}
        onClick={() => {
          if (isEditing) return;
          if (Date.now() - lastGridScrollAtRef.current < 240) return;
          onOpenFolder();
        }}
        className={`relative aspect-[3/4] rounded-[5px] border cursor-pointer flex items-center justify-center overflow-hidden ${
          isDraggingBooks
            ? ""
            : "transition-all duration-150 group-hover:-translate-y-0.5"
        } ${
          isDragOver
            ? "border-[var(--accent)] ring-2 ring-[var(--accent)] bg-[var(--bg-accent-subtle)]"
            : dwellPhase === "unlocked"
              ? "border-[var(--accent)]/60 bg-[var(--bg-surface)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)] group-hover:border-[var(--border-strong)]"
        }`}
      >
        {/* Subtle archival folder tab accent across top */}
        <div
          aria-hidden="true"
          className="absolute top-0 left-0 right-0 h-1.5 bg-[var(--bg-sidebar)] border-b border-[var(--border-subtle)] z-20"
        />

        {booksInFolder.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 text-center">
            <Folder className="w-5 h-5 sm:w-7 sm:h-7 text-[var(--text-muted)] opacity-60 shrink-0" />
            <span className="text-[10px] sm:text-[11px] leading-tight text-[var(--text-muted)]">
              Drop books here
            </span>
          </div>
        ) : cardLayout === "stacked" ? (
          <div className="relative w-[78%] h-[72%] mt-2 flex items-center justify-center">
            {previewBooks.map((book, idx) => {
              const total = previewBooks.length;
              const offsetMap: Record<
                number,
                Array<{
                  rotate: string;
                  translate: string;
                  z: string;
                  scale: string;
                }>
              > = {
                1: [
                  {
                    rotate: "0deg",
                    translate: "0px, 0px",
                    z: "z-20",
                    scale: "0.94",
                  },
                ],
                2: [
                  {
                    rotate: "-7deg",
                    translate: "-14%, 4%",
                    z: "z-10",
                    scale: "0.86",
                  },
                  {
                    rotate: "5deg",
                    translate: "12%, -2%",
                    z: "z-20",
                    scale: "0.9",
                  },
                ],
                3: [
                  {
                    rotate: "-10deg",
                    translate: "-22%, 7%",
                    z: "z-10",
                    scale: "0.82",
                  },
                  {
                    rotate: "9deg",
                    translate: "22%, 5%",
                    z: "z-20",
                    scale: "0.82",
                  },
                  {
                    rotate: "0deg",
                    translate: "0px, -3%",
                    z: "z-30",
                    scale: "0.88",
                  },
                ],
              };
              const layout = offsetMap[total]?.[idx] ?? offsetMap[1][0];
              return (
                <div
                  key={book.id}
                  className={`absolute w-[64%] shadow-md rounded-[4px] transition-transform duration-200 ${layout.z}`}
                  style={{
                    transform: `translate(${layout.translate}) rotate(${layout.rotate}) scale(${layout.scale})`,
                  }}
                >
                  <BookCover
                    title={book.title}
                    author={book.author}
                    format={book.format}
                    coverDataUrl={book.coverDataUrl}
                    paletteIndex={book.coverPaletteIndex}
                    coverStyle={book.coverStyle}
                    size="sm"
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <>
            {/* Inner Mini-Cover Grid: locked (overflow-y-hidden) until 0.5s dwell unlocks, preserving scrollTop */}
            <div
              onScroll={(e) => {
                if (dwellPhase === "unlocked") {
                  lastGridScrollAtRef.current = Date.now();
                  if (booksInFolder.length > miniCoverLimit) {
                    const el = e.currentTarget;
                    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
                      setMiniCoverLimit((prev) =>
                        Math.min(
                          booksInFolder.length,
                          prev + MINI_COVER_BATCH_SIZE,
                        ),
                      );
                    }
                  }
                }
              }}
              className={`w-full h-full no-scrollbar ${
                dwellPhase === "unlocked"
                  ? "overflow-y-auto overscroll-contain"
                  : "overflow-y-hidden"
              }`}
            >
              <div className={`grid content-start ${gridColsClass}`}>
                {visibleMiniBooks.map((book) => (
                  <FolderMiniCover
                    key={book.id}
                    book={book}
                    cols={cols}
                    onCoverClick={
                      canOpenCoverInReader ? handleMiniCoverClick : undefined
                    }
                  />
                ))}
              </div>
            </div>

            {hasOverflow && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[var(--bg-surface)] via-[var(--bg-surface)]/70 to-transparent z-10"
              />
            )}

            {/* Center-Expanding Faded Radial Circular Wave during 0.5s Hover Dwell */}
            {dwellPhase === "arming" && (
              <div
                key={pulseKey}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden"
              >
                <div className="w-[165%] aspect-square rounded-full folio-folder-radial-wave" />
              </div>
            )}
          </>
        )}

        {/* Quick Hover Actions (top-right) */}
        <div className="absolute top-2 right-1.5 sm:top-3 sm:right-2 flex items-center gap-0.5 sm:gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-40">
          <button
            type="button"
            title="Add books to folder"
            aria-label={`Add books to ${folder.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onRequestAddBooks();
            }}
            className="w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent)] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Rename folder"
            aria-label={`Rename ${folder.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onStartRename();
            }}
            className="w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Delete folder"
            aria-label={`Delete ${folder.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onDeleteFolder();
            }}
            className="w-6 h-6 rounded flex items-center justify-center bg-[var(--bg-elevated)]/95 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--danger)] cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Folder Title & Book Count */}
      <div className="mt-2.5 min-w-0">
        {isEditing ? (
          <form onSubmit={onCommitRename} className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={editingName}
              onChange={(e) => onEditingNameChange(e.target.value)}
              onBlur={onBlurRename}
              onKeyDown={(e) => {
                if (e.key === "Escape") onCancelRename();
              }}
              className="w-full px-1.5 py-0.5 text-xs rounded border border-[var(--accent)] bg-[var(--bg-input)] text-[var(--text-primary)]"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={onOpenFolder}
            className="text-left w-full font-sans text-sm font-medium leading-snug text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors line-clamp-2 cursor-pointer"
          >
            {folder.name}
          </button>
        )}

        <p className="mt-0.5 font-mono-tabular text-[11px] text-[var(--text-muted)]">
          {booksInFolder.length} {booksInFolder.length === 1 ? "book" : "books"}
        </p>
      </div>
    </article>
  );
});

export const ViewFoldersSection: React.FC<ViewFoldersSectionProps> = React.memo(({
  viewLabel,
  viewFolders,
  viewBooks,
  isExpanded,
  onToggleExpanded,
  displayMode,
  cardLayout,
  mobileColumns,
  desktopColumns,
  openBookOnCoverClick,
  hideFiledBooks,
  filedBooksCount,
  coverSize,
  inspectorOpen,
  inspectedBookId,
  isDraggingBooks = false,
  mainScrollRef,
  activePointerDropTarget,
  onBookPointerDown,
  shouldSuppressClick,
  onDisplayModeChange,
  onCardLayoutChange,
  onMobileColumnsChange,
  onDesktopColumnsChange,
  onToggleOpenBookOnCoverClick,
  onToggleHideFiled,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onOpenFolder,
  onRequestAddBooks,
  onDropBooksToViewFolder,
  onRemoveBookFromViewFolder,
  onOpenBook,
  onInspectBook,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 639px)").matches
      : false,
  );
  const [visibleFolderLimit, setVisibleFolderLimit] = useState(
    VIEW_FOLDER_BATCH_SIZE,
  );
  const folderLoadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(max-width: 639px)");
    const onChange = () => setIsMobileViewport(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    setVisibleFolderLimit(VIEW_FOLDER_BATCH_SIZE);
  }, [viewLabel, displayMode]);

  useEffect(() => {
    if (!isExpanded) {
      setCreating(false);
      setNewName("");
      setEditingFolderId(null);
      setEditingName("");
      setDisplayMenuOpen(false);
    }
  }, [isExpanded]);

  useEffect(() => {
    if (!displayMenuOpen || isMobileViewport) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDisplayMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [displayMenuOpen, isMobileViewport]);

  const hasMoreFolders =
    isExpanded && viewFolders.length > visibleFolderLimit;
  const visibleFolders = useMemo(
    () =>
      viewFolders.length > visibleFolderLimit
        ? viewFolders.slice(0, visibleFolderLimit)
        : viewFolders,
    [viewFolders, visibleFolderLimit],
  );

  useEffect(() => {
    if (!hasMoreFolders) return;
    const sentinel = folderLoadMoreRef.current;
    const rootEl = mainScrollRef?.current ?? null;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleFolderLimit((prev) => prev + VIEW_FOLDER_BATCH_SIZE);
        }
      },
      { root: rootEl, rootMargin: "400px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreFolders, visibleFolderLimit, mainScrollRef]);

  const bookById = useMemo(
    () => new Map(viewBooks.map((b) => [b.id, b])),
    [viewBooks],
  );

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreateFolder(trimmed);
    setNewName("");
    setCreating(false);
  };

  const handleRenameSubmit = (folderId: string) => (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editingName.trim();
    if (trimmed) {
      onRenameFolder(folderId, trimmed);
    }
    setEditingFolderId(null);
    setEditingName("");
  };

  if (!isExpanded) {
    return (
      <section aria-label={`Folders in ${viewLabel}`} className="mb-4">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={false}
          className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-2 px-2 py-1 -ml-2 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer group max-w-full"
        >
          <ChevronRight className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0" />
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
            Folders in {viewLabel}
          </h2>
          {viewFolders.length > 0 && (
            <span className="font-mono tabular-nums text-xs text-[var(--text-muted)] shrink-0">
              {viewFolders.length}
            </span>
          )}
        </button>
      </section>
    );
  }

  const hideFiledActive = hideFiledBooks && filedBooksCount > 0;

  return (
    <section aria-label={`Folders in ${viewLabel}`} className="mb-8 space-y-4">
      {/* Cohesive Section Header Bar */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={onToggleExpanded}
          aria-expanded={true}
          className="min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 sm:gap-2 px-2 py-1 -ml-2 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer group min-w-0 flex-1"
        >
          <ChevronDown className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors shrink-0" />
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
            Folders in {viewLabel}
          </h2>
          {viewFolders.length > 0 && (
            <span className="font-mono tabular-nums text-xs text-[var(--text-muted)] shrink-0">
              {viewFolders.length}
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Quick Hide Filed Toggle (Desktop, when filed books exist) */}
          {viewFolders.length > 0 && filedBooksCount > 0 && (
            <button
              type="button"
              onClick={onToggleHideFiled}
              title={
                hideFiledBooks
                  ? `Show ${filedBooksCount} filed books in the book list below`
                  : `Hide ${filedBooksCount} books already in folders from the book list below`
              }
              className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                hideFiledBooks
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {hideFiledBooks ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Filed hidden</span>
                  <span className="font-mono tabular-nums text-[10px] px-1 rounded bg-[var(--accent)] text-[var(--accent-contrast)]">
                    {filedBooksCount}
                  </span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>Hide filed</span>
                </>
              )}
            </button>
          )}

          {/* Folder Display Options Popover (Desktop) / BottomSheet (Mobile) */}
          {viewFolders.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setDisplayMenuOpen((v) => !v)}
                aria-expanded={displayMenuOpen}
                aria-haspopup="dialog"
                title="Folder display mode, cover preview, folders per row & filed book visibility"
                className={`inline-flex items-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  displayMenuOpen || (isMobileViewport && hideFiledActive)
                    ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Display</span>
                {isMobileViewport && hideFiledActive && (
                  <span className="font-mono tabular-nums text-[10px] px-1 rounded bg-[var(--accent)] text-[var(--accent-contrast)]">
                    1
                  </span>
                )}
                <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
              </button>

              {displayMenuOpen && !isMobileViewport && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setDisplayMenuOpen(false)}
                  />
                  <div
                    role="dialog"
                    aria-label="Folder display options"
                    className="absolute right-0 top-10 z-40 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-xl p-3.5"
                    style={{ boxShadow: "var(--shadow-popover)" }}
                  >
                    <FolderDisplayControls
                      displayMode={displayMode}
                      cardLayout={cardLayout}
                      mobileColumns={mobileColumns}
                      desktopColumns={desktopColumns}
                      openBookOnCoverClick={openBookOnCoverClick}
                      hideFiledBooks={hideFiledBooks}
                      filedBooksCount={filedBooksCount}
                      onDisplayModeChange={onDisplayModeChange}
                      onCardLayoutChange={onCardLayoutChange}
                      onMobileColumnsChange={onMobileColumnsChange}
                      onDesktopColumnsChange={onDesktopColumnsChange}
                      onToggleOpenBookOnCoverClick={
                        onToggleOpenBookOnCoverClick
                      }
                      onToggleHideFiled={onToggleHideFiled}
                    />
                  </div>
                </>
              )}

              {displayMenuOpen && isMobileViewport && (
                <BottomSheet
                  isOpen={true}
                  onClose={() => setDisplayMenuOpen(false)}
                  title="Folder Display"
                  subtitle={`Folders in ${viewLabel}`}
                  ariaLabel="Folder display options"
                  footer={
                    <div className="p-3">
                      <button
                        type="button"
                        onClick={() => setDisplayMenuOpen(false)}
                        className="w-full h-11 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-medium text-sm active:opacity-90 cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  }
                >
                  <FolderDisplayControls
                    displayMode={displayMode}
                    cardLayout={cardLayout}
                    mobileColumns={mobileColumns}
                    desktopColumns={desktopColumns}
                    openBookOnCoverClick={openBookOnCoverClick}
                    hideFiledBooks={hideFiledBooks}
                    filedBooksCount={filedBooksCount}
                    isMobileSheet={true}
                    onDisplayModeChange={onDisplayModeChange}
                    onCardLayoutChange={onCardLayoutChange}
                    onMobileColumnsChange={onMobileColumnsChange}
                    onDesktopColumnsChange={onDesktopColumnsChange}
                    onToggleOpenBookOnCoverClick={onToggleOpenBookOnCoverClick}
                    onToggleHideFiled={onToggleHideFiled}
                  />
                </BottomSheet>
              )}
            </div>
          )}

          {/* New Folder Button */}
          {!creating && (
            <button
              type="button"
              onClick={() => setCreating(true)}
              aria-label="Create new folder"
              className="inline-flex items-center gap-1.5 h-9 sm:h-8 px-2.5 text-xs font-medium rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
              <span className="sm:hidden">New</span>
              <span className="hidden sm:inline">New Folder</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Folder Creation Bar */}
      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className="flex items-center gap-2 w-full sm:max-w-md rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5"
        >
          <FolderPlus className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setCreating(false);
                setNewName("");
              }
            }}
            placeholder={`Create folder in ${viewLabel}...`}
            className="flex-1 min-w-0 h-8 sm:h-7 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="submit"
            className="h-8 sm:h-7 px-3 text-xs font-medium rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer shrink-0 whitespace-nowrap"
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => {
              setCreating(false);
              setNewName("");
            }}
            className="min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            aria-label="Cancel folder creation"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {/* Empty State when manually expanded with zero folders */}
      {viewFolders.length === 0 && !creating && (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <span>No folders in {viewLabel} yet.</span>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="min-h-[32px] text-[var(--accent)] hover:underline font-medium cursor-pointer whitespace-nowrap shrink-0"
          >
            + Create Folder
          </button>
        </div>
      )}

      {/* Folder Cards Grid OR Full-Width Carousels */}
      {viewFolders.length > 0 &&
        (displayMode === "card" ? (
          <div
            className={getFolderCardGridClass(
              coverSize,
              mobileColumns,
              desktopColumns,
            )}
          >
            {visibleFolders.map((folder) => {
              const booksInFolder = folder.bookIds
                .map((id) => bookById.get(id))
                .filter((b): b is BookRecord => Boolean(b));

              return (
                <FolderGridCard
                  key={folder.id}
                  folder={folder}
                  booksInFolder={booksInFolder}
                  cardLayout={cardLayout}
                  coverSize={coverSize}
                  canOpenCoverInReader={
                    openBookOnCoverClick &&
                    !isMobileViewport &&
                    cardLayout !== "stacked"
                  }
                  isDraggingBooks={isDraggingBooks}
                  isDragOver={
                    dragOverFolderId === folder.id ||
                    (activePointerDropTarget?.kind === "view-folder" &&
                      activePointerDropTarget.id === folder.id)
                  }
                  isEditing={editingFolderId === folder.id}
                  editingName={editingName}
                  onEditingNameChange={setEditingName}
                  onStartRename={() => {
                    setEditingFolderId(folder.id);
                    setEditingName(folder.name);
                  }}
                  onCommitRename={handleRenameSubmit(folder.id)}
                  onBlurRename={() => {
                    if (editingName.trim()) {
                      onRenameFolder(folder.id, editingName.trim());
                    }
                    setEditingFolderId(null);
                  }}
                  onCancelRename={() => setEditingFolderId(null)}
                  onOpenFolder={() => onOpenFolder(folder.id)}
                  onOpenBook={onOpenBook}
                  onRequestAddBooks={() => onRequestAddBooks(folder)}
                  onDeleteFolder={() => onDeleteFolder(folder.id)}
                  onDragOver={(e) => {
                    if (hasBookDragPayload(e.dataTransfer)) {
                      e.preventDefault();
                      setDragOverFolderId(folder.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverFolderId === folder.id)
                      setDragOverFolderId(null);
                  }}
                  onDrop={(e) => {
                    const ids = getDraggedBookIds(e.dataTransfer);
                    if (ids.length > 0) {
                      e.preventDefault();
                      onDropBooksToViewFolder(ids, folder.id);
                    }
                    setDragOverFolderId(null);
                  }}
                />
              );
            })}
          </div>
        ) : (
          /* Carousel Mode: Each folder takes the FULL WIDTH of the canvas */
          <div className="space-y-4">
            {visibleFolders.map((folder) => {
              const booksInFolder = folder.bookIds
                .map((id) => bookById.get(id))
                .filter((b): b is BookRecord => Boolean(b));

              return (
                <FolderCarouselRow
                  key={folder.id}
                  folder={folder}
                  booksInFolder={booksInFolder}
                  coverSize={coverSize}
                  inspectorOpen={inspectorOpen}
                  inspectedBookId={inspectedBookId}
                  isDraggingBooks={isDraggingBooks}
                  isEditing={editingFolderId === folder.id}
                  editingName={editingName}
                  isDragOver={
                    dragOverFolderId === folder.id ||
                    (activePointerDropTarget?.kind === "view-folder" &&
                      activePointerDropTarget.id === folder.id)
                  }
                  onEditingNameChange={setEditingName}
                  onStartRename={() => {
                    setEditingFolderId(folder.id);
                    setEditingName(folder.name);
                  }}
                  onCommitRename={handleRenameSubmit(folder.id)}
                  onCancelRename={() => setEditingFolderId(null)}
                  onOpenFolder={() => onOpenFolder(folder.id)}
                  onAddBooks={() => onRequestAddBooks(folder)}
                  onDelete={() => onDeleteFolder(folder.id)}
                  onDragOver={(e) => {
                    if (hasBookDragPayload(e.dataTransfer)) {
                      e.preventDefault();
                      setDragOverFolderId(folder.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverFolderId === folder.id)
                      setDragOverFolderId(null);
                  }}
                  onDrop={(e) => {
                    const ids = getDraggedBookIds(e.dataTransfer);
                    if (ids.length > 0) {
                      e.preventDefault();
                      onDropBooksToViewFolder(ids, folder.id);
                    }
                    setDragOverFolderId(null);
                  }}
                  onOpenBook={onOpenBook}
                  onInspectBook={onInspectBook}
                  onRemoveBook={(bookId) =>
                    onRemoveBookFromViewFolder(bookId, folder.id)
                  }
                  onBookPointerDown={onBookPointerDown}
                  shouldSuppressClick={shouldSuppressClick}
                />
              );
            })}
          </div>
        ))}
      {hasMoreFolders && (
        <div ref={folderLoadMoreRef} className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={() =>
              setVisibleFolderLimit((prev) => prev + VIEW_FOLDER_BATCH_SIZE)
            }
            className="h-7 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            Load more folders ({viewFolders.length - visibleFolderLimit}{" "}
            remaining)
          </button>
        </div>
      )}
    </section>
  );
});
