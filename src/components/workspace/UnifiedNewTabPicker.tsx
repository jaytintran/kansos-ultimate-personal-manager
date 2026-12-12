import React, { useMemo, useState } from "react";
import {
  Archive,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileQuestion,
  Folder,
  Inbox,
  Layers,
  Leaf,
  ListChecks,
  Notebook,
  PauseCircle,
  Plus,
  Search,
  Sparkles,
  Star,
  XCircle,
} from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useWorkspaceTabs } from "../../contexts/WorkspaceTabsContext";
import type {
  WorkspaceTab,
  WorkspaceTabIcon,
  WorkspaceTabView,
} from "../../types/workspaceTabs";
import { WorkspaceTabIconView } from "./WorkspaceTabIconView";

interface UnifiedNewTabPickerProps {
  tab: WorkspaceTab;
  onOpenDestination: (payload: {
    view: WorkspaceTabView;
    entityId: string | null;
    scopeKey: string;
    title: string;
    icon: WorkspaceTabIcon;
    newTab: boolean;
  }) => void;
}

interface QuickScopeCard {
  key: string;
  title: string;
  subtitle: string;
  scopeKey: string;
  icon: React.ReactNode;
}

interface QuickEntityCandidate {
  key: string;
  entityId: string;
  scopeKey: string;
  tabTitle: string;
  title: string;
  subtitle: string;
  icon: WorkspaceTabIcon;
  updatedAt: string;
}

function formatShortDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

const VIEW_PICKER_HEADER: Record<
  WorkspaceTabView,
  { heading: string; subheading: string; placeholder: string; recentLabel: string }
> = {
  notes: {
    heading: "New Notes Tab",
    subheading:
      "Open a smart view, space, notebook, or jump directly to a note.",
    placeholder: "Search notebooks, spaces, or notes...",
    recentLabel: "Recent Notes",
  },
  lists: {
    heading: "New Lists Tab",
    subheading:
      "Open a smart view, list collection, or jump directly to an item.",
    placeholder: "Search lists, smart views, or items...",
    recentLabel: "Recent List Items",
  },
  "ai-vault": {
    heading: "New AI Vault Tab",
    subheading:
      "Open a smart view, folder, or jump directly to a saved conversation.",
    placeholder: "Search folders or AI conversations...",
    recentLabel: "Recent AI Chats",
  },
};

export const UnifiedNewTabPicker: React.FC<UnifiedNewTabPickerProps> = ({
  tab,
  onOpenDestination,
}) => {
  const { workspace } = useWorkspace();
  const { getActiveTabForView } = useWorkspaceTabs();
  const [query, setQuery] = useState("");
  const view = tab.activeView;
  const activeForView = getActiveTabForView(view);
  const isActive = tab.id === activeForView.id;
  const header = VIEW_PICKER_HEADER[view];

  const smartCards = useMemo<QuickScopeCard[]>(() => {
    if (view === "notes") {
      return [
        {
          key: "notes-all",
          title: "All Notes",
          subtitle: "Every active note across notebooks",
          scopeKey: "smart:all",
          icon: <Notebook className="w-4 h-4" />,
        },
        {
          key: "notes-notebooks",
          title: "Notebooks",
          subtitle: "Browse spaces & notebook hierarchy",
          scopeKey: "smart:notebooks",
          icon: <Layers className="w-4 h-4" />,
        },
        {
          key: "notes-unfiled",
          title: "Unfiled Notes",
          subtitle: "Notes not assigned to a notebook",
          scopeKey: "smart:unfiled",
          icon: <FileQuestion className="w-4 h-4" />,
        },
        {
          key: "notes-timeline",
          title: "Timeline Notes",
          subtitle: "Daily & scheduled timeline notes",
          scopeKey: "smart:timeline",
          icon: <Calendar className="w-4 h-4" />,
        },
        {
          key: "notes-books",
          title: "Book Notes",
          subtitle: "Highlights & reading notes",
          scopeKey: "smart:book_notes",
          icon: <BookOpen className="w-4 h-4" />,
        },
        {
          key: "notes-lists",
          title: "From Lists",
          subtitle: "Notes linked from list items",
          scopeKey: "smart:list_notes",
          icon: <ListChecks className="w-4 h-4" />,
        },
        {
          key: "notes-archive",
          title: "Archived Notes",
          subtitle: "Archived pages & reference docs",
          scopeKey: "smart:archive",
          icon: <Archive className="w-4 h-4" />,
        },
      ];
    }

    if (view === "lists") {
      return [
        {
          key: "lists-inbox",
          title: "Inbox",
          subtitle: "Newly captured items awaiting triage",
          scopeKey: "smart:inbox",
          icon: <Inbox className="w-4 h-4" />,
        },
        {
          key: "lists-processing",
          title: "In Progress",
          subtitle: "Active items you are working on",
          scopeKey: "smart:processing",
          icon: <Clock className="w-4 h-4" />,
        },
        {
          key: "lists-evergreen",
          title: "Evergreen",
          subtitle: "Ongoing references & living lists",
          scopeKey: "smart:evergreen",
          icon: <Leaf className="w-4 h-4" />,
        },
        {
          key: "lists-done",
          title: "Completed",
          subtitle: "Finished tasks and items",
          scopeKey: "smart:done",
          icon: <CheckCircle2 className="w-4 h-4" />,
        },
        {
          key: "lists-later",
          title: "Maybe Later",
          subtitle: "Someday / parked backlog items",
          scopeKey: "smart:maybe-later",
          icon: <PauseCircle className="w-4 h-4" />,
        },
        {
          key: "lists-dropped",
          title: "Dropped",
          subtitle: "Discarded or canceled items",
          scopeKey: "smart:dropped",
          icon: <XCircle className="w-4 h-4" />,
        },
      ];
    }

    return [
      {
        key: "ai-all",
        title: "All AI Chats",
        subtitle: "Full archive across models & folders",
        scopeKey: "ai:all",
        icon: <Sparkles className="w-4 h-4" />,
      },
      {
        key: "ai-favorites",
        title: "Favorites",
        subtitle: "Starred prompts and key threads",
        scopeKey: "ai:favorites",
        icon: <Star className="w-4 h-4" />,
      },
      {
        key: "ai-unfiled",
        title: "Unfiled",
        subtitle: "Conversations outside folders",
        scopeKey: "ai:unfiled",
        icon: <FileQuestion className="w-4 h-4" />,
      },
    ];
  }, [view]);

  const containerCards = useMemo<QuickScopeCard[]>(() => {
    const q = query.trim().toLowerCase();
    if (view === "notes") {
      const spaces = (workspace.noteSpaces ?? []).map<QuickScopeCard>((sp) => ({
        key: `space-${sp.id}`,
        title: sp.name?.trim() || "Untitled Space",
        subtitle: "Space",
        scopeKey: `space:${sp.id}`,
        icon: <Layers className="w-4 h-4" />,
      }));
      const notebookMap = new Map(
        (workspace.noteNotebooks ?? []).map((nb) => [nb.id, nb]),
      );
      const notebooks = (workspace.noteNotebooks ?? []).map<QuickScopeCard>(
        (nb) => {
          const parentName = nb.parentId
            ? notebookMap.get(nb.parentId)?.name
            : null;
          return {
            key: `nb-${nb.id}`,
            title: nb.name?.trim() || "Untitled Notebook",
            subtitle: parentName ? `Notebook · in ${parentName}` : "Notebook",
            scopeKey: `notebook:${nb.id}`,
            icon: <Notebook className="w-4 h-4" />,
          };
        },
      );
      const all = [...spaces, ...notebooks];
      if (!q) return all;
      return all.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.subtitle.toLowerCase().includes(q),
      );
    }

    if (view === "lists") {
      const listMap = new Map(workspace.lists.map((l) => [l.id, l]));
      const items = workspace.lists.map<QuickScopeCard>((l) => {
        const parentName = l.parentId ? listMap.get(l.parentId)?.title : null;
        return {
          key: `list-col-${l.id}`,
          title: l.title?.trim() || "Untitled List",
          subtitle: parentName ? `List · in ${parentName}` : "List",
          scopeKey: `list:${l.id}`,
          icon: <ListChecks className="w-4 h-4" />,
        };
      });
      if (!q) return items;
      return items.filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.subtitle.toLowerCase().includes(q),
      );
    }

    const folderMap = new Map(
      (workspace.aiChatFolders ?? []).map((f) => [f.id, f]),
    );
    const folders = (workspace.aiChatFolders ?? []).map<QuickScopeCard>((f) => {
      const parentName = f.parentId ? folderMap.get(f.parentId)?.name : null;
      return {
        key: `ai-folder-${f.id}`,
        title: f.name?.trim() || "Untitled Folder",
        subtitle: parentName ? `Folder · in ${parentName}` : "Folder",
        scopeKey: `ai:folder:${f.id}`,
        icon: <Folder className="w-4 h-4" />,
      };
    });
    if (!q) return folders;
    return folders.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q),
    );
  }, [
    view,
    query,
    workspace.noteSpaces,
    workspace.noteNotebooks,
    workspace.lists,
    workspace.aiChatFolders,
  ]);

  const filteredSmartCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return smartCards;
    return smartCards.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q),
    );
  }, [smartCards, query]);

  const candidates = useMemo<QuickEntityCandidate[]>(() => {
    if (view === "notes") {
      const notebookMap = new Map(
        (workspace.noteNotebooks ?? []).map((nb) => [nb.id, nb.name]),
      );
      return workspace.entries
        .filter((e) => e.type === "note")
        .map<QuickEntityCandidate>((n) => {
          const nbTitle = n.notebookId ? notebookMap.get(n.notebookId) : null;
          const scopeKey = n.notebookId
            ? `notebook:${n.notebookId}`
            : n.archived
              ? "smart:archive"
              : "smart:all";
          const tabTitle = nbTitle || (n.archived ? "Archived Notes" : "All Notes");
          return {
            key: `note-${n.id}`,
            entityId: n.id,
            scopeKey,
            tabTitle,
            title: n.title?.trim() || "Untitled Note",
            subtitle: nbTitle || (n.archived ? "Archived" : "All Notes"),
            icon: n.icon
              ? { kind: "emoji", emoji: n.icon }
              : { kind: "view", view: "notes" },
            updatedAt: n.updatedAt || n.createdAt || "",
          };
        })
        .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    }

    if (view === "lists") {
      const listMap = new Map(workspace.lists.map((l) => [l.id, l.title]));
      return workspace.listItems
        .map<QuickEntityCandidate>((it) => {
          const listTitle = it.listId ? listMap.get(it.listId) : null;
          const scopeKey = it.listId
            ? `list:${it.listId}`
            : `smart:${it.status || "inbox"}`;
          const tabTitle = listTitle || "Inbox";
          return {
            key: `list-${it.id}`,
            entityId: it.id,
            scopeKey,
            tabTitle,
            title: it.title?.trim() || "Untitled Item",
            subtitle: listTitle || "Inbox",
            icon: { kind: "view", view: "lists" },
            updatedAt: it.updatedAt || it.createdAt || "",
          };
        })
        .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    }

    const folderMap = new Map(
      (workspace.aiChatFolders ?? []).map((f) => [f.id, f.name]),
    );
    return (workspace.aiChats ?? [])
      .map<QuickEntityCandidate>((chat) => {
        const folderName = chat.folderId
          ? folderMap.get(chat.folderId)
          : null;
        const scopeKey = chat.folderId ? `ai:folder:${chat.folderId}` : "ai:all";
        const tabTitle = folderName || "All AI Chats";
        return {
          key: `ai-${chat.id}`,
          entityId: chat.id,
          scopeKey,
          tabTitle,
          title: chat.title?.trim() || "Untitled Chat",
          subtitle: [folderName || "All AI Chats", chat.platform]
            .filter(Boolean)
            .join(" · "),
          icon: { kind: "view", view: "ai-vault" },
          updatedAt: chat.updatedAt || chat.createdAt || "",
        };
      })
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
  }, [
    view,
    workspace.entries,
    workspace.noteNotebooks,
    workspace.lists,
    workspace.listItems,
    workspace.aiChats,
    workspace.aiChatFolders,
  ]);

  const filteredCandidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return candidates
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q)
        );
      })
      .slice(0, 32);
  }, [candidates, query]);

  return (
    <div
      className="flex-1 min-h-0 overflow-y-auto px-4 py-6 sm:px-8 sm:py-9"
      style={{ backgroundColor: "var(--bg-canvas)" }}
    >
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1
            className="text-xl font-semibold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            {header.heading}
          </h1>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            {header.subheading} Cmd/Ctrl+Click opens in a background tab.
          </p>
        </div>

        {/* Live Search */}
        <div
          className="flex items-center gap-2.5 h-10 px-3 rounded-xl border"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Search
            className="w-4 h-4 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            autoFocus={isActive}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={header.placeholder}
            className="flex-1 min-w-0 bg-transparent text-sm outline-none"
            style={{ color: "var(--text-primary)" }}
          />
        </div>

        {/* Smart Views */}
        {filteredSmartCards.length > 0 && (
          <div className="space-y-2">
            <h2
              className="text-xs font-semibold tracking-wide"
              style={{ color: "var(--text-muted)" }}
            >
              Smart Views
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredSmartCards.map((card) => (
                <button
                  key={card.key}
                  type="button"
                  onClick={(e) =>
                    onOpenDestination({
                      view,
                      entityId: null,
                      scopeKey: card.scopeKey,
                      title: card.title,
                      icon: { kind: "view", view },
                      newTab: e.metaKey || e.ctrlKey,
                    })
                  }
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onOpenDestination({
                        view,
                        entityId: null,
                        scopeKey: card.scopeKey,
                        title: card.title,
                        icon: { kind: "view", view },
                        newTab: true,
                      });
                    }
                  }}
                  className="p-3 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-start gap-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="mt-0.5 shrink-0" style={{ color: "var(--accent)" }}>
                    {card.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {card.title}
                    </div>
                    <p
                      className="text-xs truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {card.subtitle}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* View Containers (Notebooks/Spaces, Lists, or AI Folders) */}
        {containerCards.length > 0 && (
          <div className="space-y-2">
            <h2
              className="text-xs font-semibold tracking-wide"
              style={{ color: "var(--text-muted)" }}
            >
              {view === "notes"
                ? "Spaces & Notebooks"
                : view === "lists"
                  ? "Collections"
                  : "Folders"}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {containerCards.map((card) => (
                <button
                  key={card.key}
                  type="button"
                  onClick={(e) =>
                    onOpenDestination({
                      view,
                      entityId: null,
                      scopeKey: card.scopeKey,
                      title: card.title,
                      icon: { kind: "view", view },
                      newTab: e.metaKey || e.ctrlKey,
                    })
                  }
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onOpenDestination({
                        view,
                        entityId: null,
                        scopeKey: card.scopeKey,
                        title: card.title,
                        icon: { kind: "view", view },
                        newTab: true,
                      });
                    }
                  }}
                  className="p-3 rounded-xl border text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center gap-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <span className="shrink-0" style={{ color: "var(--text-secondary)" }}>
                    {card.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {card.title}
                    </div>
                    <div
                      className="text-xs truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {card.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recent Items inside this View */}
        <div className="space-y-2">
          <h2
            className="text-xs font-semibold tracking-wide"
            style={{ color: "var(--text-muted)" }}
          >
            {header.recentLabel}
          </h2>

          {filteredCandidates.length === 0 ? (
            <div
              className="p-6 rounded-xl border text-center text-xs"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              No matching items found.
            </div>
          ) : (
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {filteredCandidates.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={(e) =>
                    onOpenDestination({
                      view,
                      entityId: item.entityId,
                      scopeKey: item.scopeKey,
                      title: item.tabTitle,
                      icon: { kind: "view", view },
                      newTab: e.metaKey || e.ctrlKey,
                    })
                  }
                  onAuxClick={(e) => {
                    if (e.button === 1) {
                      e.preventDefault();
                      onOpenDestination({
                        view,
                        entityId: item.entityId,
                        scopeKey: item.scopeKey,
                        title: item.tabTitle,
                        icon: { kind: "view", view },
                        newTab: true,
                      });
                    }
                  }}
                  className="group w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div
                    className="w-7 h-7 rounded-md flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <WorkspaceTabIconView
                      icon={item.icon}
                      fallbackView={view}
                      className="w-3.5 h-3.5"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-sm font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {item.title}
                    </div>
                    <div
                      className="text-xs truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                  {item.updatedAt && (
                    <span
                      className="text-xs tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {formatShortDate(item.updatedAt)}
                    </span>
                  )}
                  <Plus
                    className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
