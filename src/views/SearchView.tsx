import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Brain,
  Compass,
  CornerDownLeft,
  FileText,
  Filter,
  Link2,
  ListTodo,
  Pin,
  Quote,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import {
  useAiChatBodiesSearchCache,
  useContactBodiesSearchCache,
  useListItemBodiesSearchCache,
  useNoteBodiesSearchCache,
} from "../lib/bodyStore";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  BUILT_IN_SEARCH_SPACES,
  buildAllResolvedSearchCards,
  buildAnchorSuggestions,
  buildSuggestedSpaceLabel,
  countActiveSearchFilters,
  EMPTY_SEARCH_FILTERS,
  filtersMatchSpace,
  type ResolvedSearchCard,
  type SearchAnchorTier,
  type SearchScopeMode,
} from "../lib/searchSpaces";
import {
  loadRecentGlobalSearches,
  saveRecentGlobalSearch,
  type GlobalSearchAction,
} from "../lib/globalSearchIndex";
import { SearchMasonryCard } from "../components/search/SearchMasonryCard";
import { SearchPeekEditor } from "../components/search/SearchPeekEditor";
import type {
  SavedSearchSpace,
  SearchSpaceFilters,
  ViewId,
} from "../types";

export interface SearchViewProps {
  hiddenViewsSet: Set<ViewId>;
  onCloseView: () => void;
  onExecuteAction: (
    action: GlobalSearchAction,
    options?: { newTab?: boolean },
  ) => void;
}

interface SearchItemTab {
  key: string; // `${entityKind}:${entityId}`
  entityKind: ResolvedSearchCard["entityKind"];
  entityId: string;
  label: string;
}

const INITIAL_BATCH_SIZE = 60;
const BATCH_STEP = 60;

function renderSpaceIcon(iconName: string, className = "w-3.5 h-3.5 shrink-0") {
  switch (iconName) {
    case "FileText":
      return <FileText className={className} />;
    case "ListTodo":
      return <ListTodo className={className} />;
    case "Link2":
      return <Link2 className={className} />;
    case "Quote":
      return <Quote className={className} />;
    case "Pin":
      return <Pin className={className} />;
    case "Brain":
      return <Brain className={className} />;
    case "Bookmark":
      return <Bookmark className={className} />;
    case "Sparkles":
      return <Sparkles className={className} />;
    default:
      return <Compass className={className} />;
  }
}

export const SearchView: React.FC<SearchViewProps> = ({
  hiddenViewsSet,
  onCloseView,
  onExecuteAction,
}) => {
  const {
    workspace,
    updateSettings,
    updateEntry,
    toggleEntryCompleted,
    updateListItem,
    updateHabit,
    updateContact,
  } = useWorkspace();

  const noteBodiesMap = useNoteBodiesSearchCache(true);
  const listItemBodiesMap = useListItemBodiesSearchCache(true);
  const contactBodiesMap = useContactBodiesSearchCache(true);
  const aiChatBodiesMap = useAiChatBodiesSearchCache(true);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchBoxWrapRef = useRef<HTMLDivElement | null>(null);

  const [rawQuery, setRawQuery] = useState("");
  const [anchors, setAnchors] = useState<SearchAnchorTier[]>([]);
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);

  const [scopeMode, setScopeMode] = useState<SearchScopeMode>("notes_lists");
  const [filters, setFilters] = useState<SearchSpaceFilters>({
    ...EMPTY_SEARCH_FILTERS,
  });
  const [filterOpen, setFilterOpen] = useState(false);
  const [saveSpaceOpen, setSaveSpaceOpen] = useState(false);
  const [saveSpaceLabel, setSaveSpaceLabel] = useState("");
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    loadRecentGlobalSearches(),
  );
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_BATCH_SIZE);
  const [selectedIndex, setSelectedIndex] = useState(-1);

  // Peek drawer navigation stack (supports Same Vibe drill-down with Back button)
  const [peekStack, setPeekStack] = useState<string[]>([]);

  // Internal tabs opened INSIDE Search View (pinned "home" + item tabs)
  const [openTabs, setOpenTabs] = useState<SearchItemTab[]>([]);
  const [activeTabKey, setActiveTabKey] = useState<"home" | string>("home");

  const customSpaces = useMemo(
    () => workspace.settings.savedSearchSpaces || [],
    [workspace.settings.savedSearchSpaces],
  );
  const allSpaces = useMemo(
    () => [...BUILT_IN_SEARCH_SPACES, ...customSpaces],
    [customSpaces],
  );

  // Focus search input when entering Search View
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (activeTabKey === "home") {
        inputRef.current?.focus();
      }
    }, 30);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close autocomplete on outside pointer down
  useEffect(() => {
    if (!autocompleteOpen) return;
    const onDown = (e: PointerEvent) => {
      if (
        searchBoxWrapRef.current &&
        !searchBoxWrapRef.current.contains(e.target as Node)
      ) {
        setAutocompleteOpen(false);
      }
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [autocompleteOpen]);

  // Build full unfiltered pool for Same Vibe & live lookup by key
  const fullPoolData = useMemo(
    () =>
      buildAllResolvedSearchCards({
        workspace,
        rawQuery: "",
        scopeMode: "all",
        filters: EMPTY_SEARCH_FILTERS,
        hiddenViewsSet,
      }),
    [workspace, hiddenViewsSet],
  );

  const cardByKeyMap = useMemo(() => {
    const map = new Map<string, ResolvedSearchCard>();
    for (const c of fullPoolData.cards) {
      map.set(`${c.entityKind}:${c.entityId}`, c);
    }
    return map;
  }, [fullPoolData.cards]);

  // Filtered cards for the masonry grid (including chained Tab-anchored tiers)
  const searchResult = useMemo(
    () =>
      buildAllResolvedSearchCards({
        workspace,
        rawQuery,
        scopeMode,
        filters,
        anchors,
        hiddenViewsSet,
        noteBodiesMap,
        listItemBodiesMap,
        contactBodiesMap,
        aiChatBodiesMap,
      }),
    [
      workspace,
      rawQuery,
      scopeMode,
      filters,
      anchors,
      hiddenViewsSet,
      noteBodiesMap,
      listItemBodiesMap,
      contactBodiesMap,
      aiChatBodiesMap,
    ],
  );

  // Smart autocomplete suggestions for Tab-to-anchor progressive drill-down
  const anchorSuggestions = useMemo(
    () =>
      buildAnchorSuggestions({
        input: rawQuery,
        workspace,
        scopeMode,
        existingAnchors: anchors,
        availableTags: searchResult.availableTags,
        availableSources: searchResult.availableSources,
        availableTypes: searchResult.availableTypes,
        availableStatuses: searchResult.availableStatuses,
      }),
    [
      rawQuery,
      workspace,
      scopeMode,
      anchors,
      searchResult.availableTags,
      searchResult.availableSources,
      searchResult.availableTypes,
      searchResult.availableStatuses,
    ],
  );

  useEffect(() => {
    setActiveSuggestionIdx(0);
  }, [rawQuery, anchors.length, autocompleteOpen]);

  // Keep visible pagination reset when query/scope/filters/anchors shift
  useEffect(() => {
    setVisibleLimit(INITIAL_BATCH_SIZE);
    setSelectedIndex(-1);
  }, [rawQuery, scopeMode, filters, anchors]);

  const activePeekKey =
    peekStack.length > 0 ? peekStack[peekStack.length - 1] : null;
  const activePeekCard = activePeekKey
    ? cardByKeyMap.get(activePeekKey) ?? null
    : null;

  const activeItemTab =
    activeTabKey !== "home"
      ? openTabs.find((t) => t.key === activeTabKey) ?? null
      : null;
  const activeItemTabCard = activeItemTab
    ? cardByKeyMap.get(activeItemTab.key) ?? null
    : null;

  // Save recent query cleanly when user pauses typing
  useEffect(() => {
    const trimmed = rawQuery.trim();
    if (trimmed.length < 2) return;
    const t = window.setTimeout(() => {
      setRecentSearches(saveRecentGlobalSearch(trimmed));
    }, 900);
    return () => window.clearTimeout(t);
  }, [rawQuery]);

  const activeFilterCount = countActiveSearchFilters(filters);
  const hasAnyActiveFilterOrQuery =
    rawQuery.trim().length > 0 || anchors.length > 0 || activeFilterCount > 0;

  const commitAnchorTier = useCallback((tier: SearchAnchorTier) => {
    setAnchors((prev) => {
      if (
        prev.some(
          (a) =>
            a.kind === tier.kind &&
            a.value.toLowerCase() === tier.value.toLowerCase(),
        )
      ) {
        return prev;
      }
      return [...prev, tier];
    });
    setRawQuery("");
    setActiveSuggestionIdx(0);
    setAutocompleteOpen(false);
    inputRef.current?.focus();
  }, []);

  const removeAnchorTier = useCallback((id: string) => {
    setAnchors((prev) => prev.filter((a) => a.id !== id));
    inputRef.current?.focus();
  }, []);

  const toggleFacetValue = (
    field: "types" | "tags" | "statuses" | "sources",
    value: string,
  ) => {
    setFilters((prev) => {
      const exists = prev[field].includes(value);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((v) => v !== value)
          : [...prev[field], value],
      };
    });
  };

  const clearAllFilters = () => {
    setRawQuery("");
    setAnchors([]);
    setFilters({ ...EMPTY_SEARCH_FILTERS });
  };

  const applySpace = (space: SavedSearchSpace) => {
    setScopeMode(space.scopeMode);
    setRawQuery(space.query);
    setAnchors([]);
    setFilters({
      types: [...space.filters.types],
      tags: [...space.filters.tags],
      statuses: [...space.filters.statuses],
      sources: [...space.filters.sources],
      pinnedOnly: Boolean(space.filters.pinnedOnly),
      linksOnly: Boolean(space.filters.linksOnly),
      quotesOnly: Boolean(space.filters.quotesOnly),
    });
    setActiveTabKey("home");
    setFilterOpen(false);
    setAutocompleteOpen(false);
  };

  const handleSaveCurrentSpace = (e: React.FormEvent) => {
    e.preventDefault();
    const combinedQuery = [
      ...anchors.map((a) => (a.kind === "tag" ? `#${a.value}` : a.label)),
      rawQuery.trim(),
    ]
      .filter(Boolean)
      .join(" ");
    const label =
      saveSpaceLabel.trim() ||
      buildSuggestedSpaceLabel(combinedQuery, filters);
    const nextFilters: SearchSpaceFilters = {
      types: [...filters.types],
      tags: [...filters.tags],
      statuses: [...filters.statuses],
      sources: [...filters.sources],
      pinnedOnly: Boolean(filters.pinnedOnly),
      linksOnly: Boolean(filters.linksOnly),
      quotesOnly: Boolean(filters.quotesOnly),
    };
    for (const a of anchors) {
      if (a.kind === "tag" && !nextFilters.tags.includes(a.value)) {
        nextFilters.tags.push(a.value);
      } else if (a.kind === "type" && !nextFilters.types.includes(a.value)) {
        nextFilters.types.push(a.value);
      } else if (a.kind === "status" && !nextFilters.statuses.includes(a.value)) {
        nextFilters.statuses.push(a.value);
      } else if (a.kind === "source" && !nextFilters.sources.includes(a.value)) {
        nextFilters.sources.push(a.value);
      } else if (a.kind === "notebook" || a.kind === "list") {
        const key = a.label.toLowerCase();
        if (!nextFilters.sources.includes(key)) nextFilters.sources.push(key);
      } else if (a.kind === "flag") {
        if (a.value === "pinned") nextFilters.pinnedOnly = true;
        if (a.value === "links") nextFilters.linksOnly = true;
        if (a.value === "quotes") nextFilters.quotesOnly = true;
      }
    }
    const newSpace: SavedSearchSpace = {
      id: `space:${Date.now()}`,
      label,
      icon: "Bookmark",
      query: anchors
        .filter((a) => a.kind === "text")
        .map((a) => a.value)
        .concat(rawQuery.trim() ? [rawQuery.trim()] : [])
        .join(" "),
      scopeMode,
      filters: nextFilters,
      createdAt: new Date().toISOString(),
    };
    updateSettings({
      savedSearchSpaces: [...customSpaces, newSpace],
    });
    setSaveSpaceOpen(false);
    setSaveSpaceLabel("");
  };

  const handleDeleteSpace = (spaceId: string) => {
    updateSettings({
      savedSearchSpaces: customSpaces.filter((s) => s.id !== spaceId),
    });
  };

  const handlePeekCard = useCallback((card: ResolvedSearchCard) => {
    const key = `${card.entityKind}:${card.entityId}`;
    setPeekStack([key]);
  }, []);

  const handleSelectRelatedInDrawer = useCallback((card: ResolvedSearchCard) => {
    const key = `${card.entityKind}:${card.entityId}`;
    setPeekStack((prev) =>
      prev[prev.length - 1] === key ? prev : [...prev, key],
    );
  }, []);

  const handleOpenInTab = useCallback((card: ResolvedSearchCard) => {
    const key = `${card.entityKind}:${card.entityId}`;
    setOpenTabs((prev) => {
      if (prev.some((t) => t.key === key)) return prev;
      return [
        ...prev,
        {
          key,
          entityKind: card.entityKind,
          entityId: card.entityId,
          label: card.title,
        },
      ];
    });
    setActiveTabKey(key);
    setPeekStack([]);
  }, []);

  const handleCloseTab = useCallback(
    (key: string) => {
      setOpenTabs((prev) => {
        const idx = prev.findIndex((t) => t.key === key);
        const next = prev.filter((t) => t.key !== key);
        if (activeTabKey === key) {
          if (next.length === 0) {
            setActiveTabKey("home");
          } else {
            const fallback = next[Math.min(idx, next.length - 1)];
            setActiveTabKey(fallback.key);
          }
        }
        return next;
      });
    },
    [activeTabKey],
  );

  const handleJumpToView = useCallback(
    (card: ResolvedSearchCard) => {
      onExecuteAction(card.item.action);
    },
    [onExecuteAction],
  );

  const handleToggleComplete = useCallback(
    (card: ResolvedSearchCard) => {
      if (card.entityKind === "list_item" && card.listItem) {
        const nextStatus = card.completed ? "inbox" : "done";
        updateListItem(card.listItem.id, {
          status: nextStatus,
          completedAt: nextStatus === "done" ? new Date().toISOString() : null,
        });
      } else if (card.entityKind === "entry" && card.entry) {
        toggleEntryCompleted(card.entry.id);
      }
    },
    [updateListItem, toggleEntryCompleted],
  );

  const visibleCards = useMemo(
    () => searchResult.cards.slice(0, visibleLimit),
    [searchResult.cards, visibleLimit],
  );

  // Global keyboard handling inside SearchView
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        e.preventDefault();
        if (autocompleteOpen) {
          setAutocompleteOpen(false);
          return;
        }
        if (saveSpaceOpen) {
          setSaveSpaceOpen(false);
          return;
        }
        if (filterOpen) {
          setFilterOpen(false);
          return;
        }
        if (activeTabKey === "home" && peekStack.length > 0) {
          setPeekStack([]);
          return;
        }
        if (activeTabKey !== "home") {
          setActiveTabKey("home");
          return;
        }
        onCloseView();
        return;
      }

      if (isEditingText || activeTabKey !== "home") return;

      if (e.key === "j" || e.key === "ArrowDown") {
        if (visibleCards.length === 0) return;
        e.preventDefault();
        setSelectedIndex((prev) =>
          Math.min(visibleCards.length - 1, Math.max(0, prev + 1)),
        );
      } else if (e.key === "k" || e.key === "ArrowUp") {
        if (visibleCards.length === 0) return;
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === "Enter" && selectedIndex >= 0) {
        const card = visibleCards[selectedIndex];
        if (!card) return;
        e.preventDefault();
        if (e.shiftKey) {
          handleOpenInTab(card);
        } else {
          handlePeekCard(card);
        }
      } else if (e.key === "/") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    autocompleteOpen,
    saveSpaceOpen,
    filterOpen,
    activeTabKey,
    peekStack.length,
    onCloseView,
    visibleCards,
    selectedIndex,
    handleOpenInTab,
    handlePeekCard,
  ]);

  const handleSearchInputKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Tab") {
      const hasInput = rawQuery.trim().length > 0;
      if (hasInput || (autocompleteOpen && anchorSuggestions.length > 0)) {
        e.preventDefault();
        const chosen =
          anchorSuggestions[activeSuggestionIdx] ??
          anchorSuggestions[0] ??
          (hasInput
            ? {
                id: `text:${rawQuery.trim().toLowerCase()}`,
                kind: "text" as const,
                value: rawQuery.trim(),
                label: rawQuery.trim(),
                subtitle: "Keep as text filter",
              }
            : null);
        if (chosen) commitAnchorTier(chosen);
      }
      return;
    }

    if (e.key === "ArrowDown" && autocompleteOpen && anchorSuggestions.length > 0) {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        (prev + 1) % anchorSuggestions.length,
      );
      return;
    }

    if (e.key === "ArrowUp" && autocompleteOpen && anchorSuggestions.length > 0) {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        (prev - 1 + anchorSuggestions.length) % anchorSuggestions.length,
      );
      return;
    }

    if (e.key === "Backspace" && rawQuery.length === 0 && anchors.length > 0) {
      e.preventDefault();
      setAnchors((prev) => prev.slice(0, -1));
      return;
    }

    if (
      e.key === "Enter" &&
      autocompleteOpen &&
      rawQuery.trim().length > 0 &&
      anchorSuggestions[activeSuggestionIdx] &&
      anchorSuggestions[activeSuggestionIdx].kind !== "text"
    ) {
      e.preventDefault();
      commitAnchorTier(anchorSuggestions[activeSuggestionIdx]);
    }
  };

  return (
    <div
      className="w-full flex-1 min-h-0 overflow-y-auto lg:flex-none lg:min-h-dvh lg:overflow-visible flex flex-col"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      {/* Full-Bleed Seamless Sticky Header Band */}
      <div
        data-view-header-band="true"
        className={`sticky top-0 z-20 w-full border-b shrink-0 transition-[padding] duration-150 ${
          activePeekCard && activeTabKey === "home"
            ? "lg:pr-[430px] xl:pr-[470px]"
            : ""
        }`}
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Internal Tab Strip (appears once user opens any item in a tab inside Search View) */}
        {openTabs.length > 0 && (
          <div
            className="w-full border-b px-4 lg:px-6 overflow-x-auto"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="max-w-7xl mx-auto flex items-center gap-1 py-1.5 min-w-max">
              <button
                type="button"
                onClick={() => setActiveTabKey("home")}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    activeTabKey === "home"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    activeTabKey === "home"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span>Search</span>
              </button>

              {openTabs.map((tab) => {
                const liveCard = cardByKeyMap.get(tab.key);
                const label = liveCard?.title || tab.label;
                const active = activeTabKey === tab.key;
                return (
                  <div
                    key={tab.key}
                    className="inline-flex items-center gap-1 h-8 pl-3 pr-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-surface)"
                        : "transparent",
                      color: active
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                      border: active
                        ? "1px solid var(--border-subtle)"
                        : "1px solid transparent",
                    }}
                    onAuxClick={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        handleCloseTab(tab.key);
                      }
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveTabKey(tab.key)}
                      className="max-w-[160px] truncate cursor-pointer text-left"
                    >
                      {label}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCloseTab(tab.key)}
                      aria-label={`Close ${label} tab`}
                      className="w-5 h-5 rounded flex items-center justify-center cursor-pointer opacity-60 hover:opacity-100"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Search Controls Row (only when on Search home tab) */}
        {activeTabKey === "home" && (
          <header className="max-w-7xl mx-auto px-4 lg:px-6 py-3 flex flex-col gap-3">
            <div className="flex flex-wrap md:flex-nowrap items-start gap-2.5">
              {/* Back button to previous workspace view */}
              <button
                type="button"
                onClick={onCloseView}
                title="Back to workspace (Esc)"
                aria-label="Back to workspace"
                className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-secondary)",
                }}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              {/* Calm Hero Multi-Tier Search Input with Tab-to-Anchor Dropdown */}
              <div ref={searchBoxWrapRef} className="relative flex-1 min-w-[220px]">
                <div
                  className="min-h-10 px-2.5 py-1 rounded-xl border flex flex-wrap items-center gap-1.5 focus-within:border-[var(--accent)] transition-colors"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  onClick={() => inputRef.current?.focus()}
                >
                  <Search
                    className="w-4 h-4 shrink-0 ml-0.5"
                    style={{ color: "var(--text-muted)" }}
                  />

                  {/* Anchored multi-tier drill-down chips */}
                  {anchors.map((tier) => (
                    <span
                      key={tier.id}
                      className="inline-flex items-center gap-1 h-7 pl-2 pr-1 rounded-lg border text-xs font-medium shrink-0"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        borderColor: "var(--accent)",
                        color: "var(--accent)",
                      }}
                    >
                      {tier.subtitle && tier.kind !== "tag" && tier.kind !== "text" && (
                        <span className="opacity-70 text-[10px]">
                          {tier.kind}:
                        </span>
                      )}
                      <span className="max-w-[140px] truncate">{tier.label}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeAnchorTier(tier.id);
                        }}
                        aria-label={`Remove ${tier.label} filter`}
                        className="w-4 h-4 rounded flex items-center justify-center hover:opacity-100 opacity-75 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}

                  <input
                    ref={inputRef}
                    type="text"
                    value={rawQuery}
                    onFocus={() => setAutocompleteOpen(true)}
                    onChange={(e) => {
                      setRawQuery(e.target.value);
                      setAutocompleteOpen(true);
                    }}
                    onKeyDown={handleSearchInputKeyDown}
                    placeholder={
                      anchors.length > 0
                        ? "Keep typing to drill deeper… (Tab to lock)"
                        : "Search your mind… (type notebook/tag, press Tab to lock)"
                    }
                    className="flex-1 min-w-[140px] h-7 bg-transparent text-sm focus:outline-none"
                    style={{ color: "var(--text-primary)" }}
                    aria-label="Search your workspace"
                  />

                  {(rawQuery || anchors.length > 0) && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRawQuery("");
                        setAnchors([]);
                        inputRef.current?.focus();
                      }}
                      aria-label="Clear search text and anchors"
                      className="w-6 h-6 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Autocomplete Dropdown for Tab-to-Anchor Discovery */}
                {autocompleteOpen && anchorSuggestions.length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Anchor filter suggestions"
                    className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border overflow-hidden p-1.5 flex flex-col gap-0.5"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                      boxShadow: "var(--shadow-popover, 0 12px 32px rgba(0,0,0,0.22))",
                    }}
                  >
                    <div
                      className="px-2.5 py-1 flex items-center justify-between text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>Press Tab or click to lock tier</span>
                      {anchors.length > 0 && (
                        <span>Backspace pops last</span>
                      )}
                    </div>
                    {anchorSuggestions.map((sug, idx) => {
                      const active = idx === activeSuggestionIdx;
                      return (
                        <button
                          key={sug.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onMouseEnter={() => setActiveSuggestionIdx(idx)}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            commitAnchorTier(sug);
                          }}
                          className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-left text-xs cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-primary)",
                          }}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium truncate">
                              {sug.label}
                            </span>
                            {sug.subtitle && (
                              <span
                                className="text-[11px] opacity-70 truncate"
                                style={{
                                  color: active
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                                }}
                              >
                                {sug.subtitle}
                              </span>
                            )}
                          </div>
                          {active && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono opacity-80 shrink-0">
                              <CornerDownLeft className="w-3 h-3" />
                              Tab
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Dual Scope Toggle: Notes & Lists | Everything */}
              <div
                role="tablist"
                aria-label="Search scope"
                className="inline-flex items-center p-1 rounded-xl border shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(
                  [
                    { id: "notes_lists", label: "Notes & Lists" },
                    { id: "all", label: "Everything" },
                  ] as const
                ).map((opt) => {
                  const active = scopeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setScopeMode(opt.id)}
                      className="h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active
                          ? "var(--bg-elevated)"
                          : "transparent",
                        color: active
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Filter Button */}
              <button
                type="button"
                onClick={() => setFilterOpen((prev) => !prev)}
                aria-expanded={filterOpen}
                className="h-10 px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor:
                    filterOpen || activeFilterCount > 0
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  backgroundColor:
                    filterOpen || activeFilterCount > 0
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                  color:
                    filterOpen || activeFilterCount > 0
                      ? "var(--accent)"
                      : "var(--text-primary)",
                }}
              >
                <Filter className="w-3.5 h-3.5 shrink-0" />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="tabular-nums font-semibold">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Save Space Button (only when query, anchor, or filter is active) */}
              {hasAnyActiveFilterOrQuery && (
                <button
                  type="button"
                  onClick={() => {
                    const combined = [
                      ...anchors.map((a) => a.label),
                      rawQuery.trim(),
                    ]
                      .filter(Boolean)
                      .join(" ");
                    setSaveSpaceLabel(
                      buildSuggestedSpaceLabel(combined, filters),
                    );
                    setSaveSpaceOpen((prev) => !prev);
                  }}
                  className="h-10 px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Bookmark className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Save Space</span>
                </button>
              )}
            </div>

            {/* Inline Save Smart Space Form */}
            {saveSpaceOpen && (
              <form
                onSubmit={handleSaveCurrentSpace}
                className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl border"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span
                  className="text-xs font-medium"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Pin Smart Space:
                </span>
                <input
                  type="text"
                  autoFocus
                  value={saveSpaceLabel}
                  onChange={(e) => setSaveSpaceLabel(e.target.value)}
                  placeholder="Space name..."
                  className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus-visible:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="submit"
                  className="h-8 px-3 rounded-lg text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-contrast, #ffffff)",
                  }}
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setSaveSpaceOpen(false)}
                  className="h-8 px-2.5 rounded-lg border text-xs cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Cancel
                </button>
              </form>
            )}

            {/* Smart Spaces Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {allSpaces.map((space) => {
                const isActive =
                  anchors.length === 0 &&
                  filtersMatchSpace(space, rawQuery, scopeMode, filters);
                return (
                  <div
                    key={space.id}
                    className="group inline-flex items-center shrink-0 rounded-lg border transition-colors"
                    style={{
                      backgroundColor: isActive
                        ? "var(--accent-soft)"
                        : "transparent",
                      borderColor: isActive
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                      color: isActive
                        ? "var(--accent)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => applySpace(space)}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer"
                    >
                      {renderSpaceIcon(space.icon)}
                      <span>{space.label}</span>
                    </button>
                    {!space.builtIn && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSpace(space.id)}
                        title={`Delete ${space.label}`}
                        aria-label={`Delete ${space.label} space`}
                        className="pr-1.5 h-8 flex items-center opacity-50 hover:opacity-100 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}

              <div className="flex-1" />
              <span
                className="text-xs tabular-nums whitespace-nowrap shrink-0 pl-2"
                style={{ color: "var(--text-muted)" }}
              >
                {searchResult.cards.length}{" "}
                {searchResult.cards.length === 1 ? "item" : "items"}
              </span>
            </div>

            {/* Expandable Composable Filter Panel */}
            {filterOpen && (
              <div
                className="p-4 rounded-xl border flex flex-col gap-3.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="text-[11px] font-medium mr-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Quick
                  </span>
                  {(
                    [
                      { key: "pinnedOnly", label: "Pinned" },
                      { key: "linksOnly", label: "Has link" },
                      { key: "quotesOnly", label: "Quotes" },
                    ] as const
                  ).map((q) => {
                    const active = Boolean(filters[q.key]);
                    return (
                      <button
                        key={q.key}
                        type="button"
                        onClick={() =>
                          setFilters((prev) => ({
                            ...prev,
                            [q.key]: !prev[q.key],
                          }))
                        }
                        className="h-7 px-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors"
                        style={{
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "transparent",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {q.label}
                      </button>
                    );
                  })}
                  {hasAnyActiveFilterOrQuery && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="ml-auto text-xs font-medium cursor-pointer hover:underline"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {searchResult.availableTypes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[11px] font-medium w-14 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Type
                    </span>
                    {searchResult.availableTypes.map((opt) => {
                      const active = filters.types.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleFacetValue("types", opt.key)}
                          className="h-7 px-2.5 rounded-lg border text-xs cursor-pointer transition-colors tabular-nums"
                          style={{
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {opt.label} ({opt.count})
                        </button>
                      );
                    })}
                  </div>
                )}

                {searchResult.availableStatuses.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[11px] font-medium w-14 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Status
                    </span>
                    {searchResult.availableStatuses.slice(0, 12).map((opt) => {
                      const active = filters.statuses.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleFacetValue("statuses", opt.key)}
                          className="h-7 px-2.5 rounded-lg border text-xs capitalize cursor-pointer transition-colors"
                          style={{
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {opt.label.replace("-", " ")}
                        </button>
                      );
                    })}
                  </div>
                )}

                {searchResult.availableTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[11px] font-medium w-14 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Tags
                    </span>
                    {searchResult.availableTags.slice(0, 18).map((opt) => {
                      const active = filters.tags.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleFacetValue("tags", opt.key)}
                          className="h-7 px-2.5 rounded-lg border text-xs cursor-pointer transition-colors"
                          style={{
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          #{opt.key}
                        </button>
                      );
                    })}
                  </div>
                )}

                {searchResult.availableSources.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="text-[11px] font-medium w-14 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Source
                    </span>
                    {searchResult.availableSources.slice(0, 14).map((opt) => {
                      const active = filters.sources.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleFacetValue("sources", opt.key)}
                          className="h-7 px-2.5 rounded-lg border text-xs cursor-pointer transition-colors"
                          style={{
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Recent Searches */}
            {!hasAnyActiveFilterOrQuery &&
              !filterOpen &&
              recentSearches.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto text-xs">
                  <span
                    className="shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Recent:
                  </span>
                  {recentSearches.slice(0, 6).map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => setRawQuery(term)}
                      className="whitespace-nowrap shrink-0 hover:underline cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {term}
                    </button>
                  ))}
                </div>
              )}
          </header>
        )}
      </div>

      {/* Main Content Area — Natural Whole-Page Scrolling on Desktop */}
      {activeTabKey !== "home" ? (
        <div className="flex-1 w-full">
          {activeItemTabCard ? (
            <SearchPeekEditor
              card={activeItemTabCard}
              allCardsPool={fullPoolData.cards}
              workspace={workspace}
              variant="tab"
              onJumpToView={handleJumpToView}
              onSelectRelated={handleOpenInTab}
              onOpenInTab={handleOpenInTab}
              onUpdateEntry={updateEntry}
              onToggleEntryCompleted={toggleEntryCompleted}
              onUpdateListItem={updateListItem}
              onUpdateHabit={updateHabit}
              onUpdateContact={updateContact}
            />
          ) : (
            <div className="py-20 flex flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                This item is no longer available.
              </p>
              <button
                type="button"
                onClick={() => handleCloseTab(activeTabKey)}
                className="h-9 px-4 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                Close tab
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`w-full px-4 lg:px-6 py-6 transition-[padding] duration-150 ${
            activePeekCard ? "lg:pr-[450px] xl:pr-[490px]" : ""
          }`}
        >
          <div className="max-w-7xl mx-auto">
            {visibleCards.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center text-center gap-4">
                <div
                  className="text-base font-semibold"
                  style={{ color: "var(--text-primary)" }}
                >
                  Nothing matches this search yet
                </div>
                <p
                  className="text-sm max-w-md"
                  style={{ color: "var(--text-muted)" }}
                >
                  Try removing a locked filter tier, searching another phrase,
                  or broadening your scope across the whole workspace.
                </p>
                <div className="flex items-center gap-2.5">
                  {hasAnyActiveFilterOrQuery && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="h-9 px-4 rounded-lg border text-xs font-medium cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Clear filters
                    </button>
                  )}
                  {scopeMode === "notes_lists" && (
                    <button
                      type="button"
                      onClick={() => setScopeMode("all")}
                      className="h-9 px-4 rounded-lg text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-contrast, #ffffff)",
                      }}
                    >
                      Search Everything
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div
                  className={
                    activePeekCard
                      ? "columns-1 sm:columns-2 xl:columns-3 gap-4"
                      : "columns-1 sm:columns-2 lg:columns-3 xl:columns-4 gap-4"
                  }
                >
                  {visibleCards.map((card, idx) => {
                    const key = `${card.entityKind}:${card.entityId}`;
                    return (
                      <SearchMasonryCard
                        key={key}
                        card={card}
                        isSelected={idx === selectedIndex}
                        isActivePeek={activePeekKey === key}
                        onPeek={handlePeekCard}
                        onOpenInTab={handleOpenInTab}
                        onJumpToView={handleJumpToView}
                        onToggleComplete={handleToggleComplete}
                      />
                    );
                  })}
                </div>

                {searchResult.cards.length > visibleLimit && (
                  <div className="pt-4 pb-8 flex justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleLimit((prev) => prev + BATCH_STEP)
                      }
                      className="h-10 px-5 rounded-xl border text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] tabular-nums"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Show more ({searchResult.cards.length - visibleLimit}{" "}
                      remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Editable Peek Drawer (fixed full-height right panel on desktop so page scrolls naturally) */}
      {activeTabKey === "home" && activePeekCard && (
        <>
          <div
            className="lg:hidden fixed inset-0 z-30 bg-black/40"
            onClick={() => setPeekStack([])}
            aria-hidden="true"
          />
          <aside
            aria-label="Item details"
            className="fixed inset-x-0 bottom-0 top-[8vh] lg:inset-x-auto lg:inset-y-0 lg:right-0 lg:top-0 z-40 w-full lg:w-[430px] xl:w-[470px] border-t lg:border-t-0 lg:border-l rounded-t-2xl lg:rounded-none flex flex-col min-h-0 overflow-hidden shadow-xl"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <SearchPeekEditor
              card={activePeekCard}
              allCardsPool={fullPoolData.cards}
              workspace={workspace}
              variant="drawer"
              canGoBack={peekStack.length > 1}
              onGoBack={() =>
                setPeekStack((prev) =>
                  prev.length > 1 ? prev.slice(0, -1) : prev,
                )
              }
              onClose={() => setPeekStack([])}
              onOpenInTab={handleOpenInTab}
              onJumpToView={handleJumpToView}
              onSelectRelated={handleSelectRelatedInDrawer}
              onUpdateEntry={updateEntry}
              onToggleEntryCompleted={toggleEntryCompleted}
              onUpdateListItem={updateListItem}
              onUpdateHabit={updateHabit}
              onUpdateContact={updateContact}
            />
          </aside>
        </>
      )}
    </div>
  );
};
