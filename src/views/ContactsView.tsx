import React, { useEffect, useMemo, useRef, useState } from "react";
import { MobileNavDrawerTrigger } from "../components/MobileNavContext";
import {
  Archive,
  ArchiveRestore,
  ArrowUpDown,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  FileUp,
  Layers,
  Mail,
  Menu,
  MessageCircle,
  MoreHorizontal,
  MoreVertical,
  PanelLeftOpen,
  Phone,
  Plus,
  Search,
  Square,
  Star,
  Tag,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import { ContactAvatar } from "../components/contacts/ContactAvatar";
import { ContactCreateModal } from "../components/contacts/ContactCreateModal";
import { ContactImportExportModal } from "../components/contacts/ContactImportExportModal";
import { ContactInspector } from "../components/contacts/ContactInspector";
import {
  ContactsLeftSidebar,
  type ContactsScope,
} from "../components/contacts/ContactsLeftSidebar";
import { ContactUpcomingStrip } from "../components/contacts/ContactUpcomingStrip";
import { BottomSheet } from "../components/ui/BottomSheet";
import { useWorkspace } from "../context/WorkspaceContext";
import {
  buildMailtoHref,
  buildTelHref,
  CLOSENESS_TIER_META,
  exportContactsToVCard,
  getContactDisplayName,
  getContactFreshness,
  getContactMessagingTargets,
  getContactPrimaryCopyTarget,
  getNextOccurrenceInfo,
  getPrimaryLabeledValue,
} from "../lib/contactUtils";
import type {
  ContactCheckInLog,
  ContactClosenessTier,
  ContactRecord,
} from "../types/contacts";
import { useContactBodiesSearchCache } from "../lib/bodyStore";
import {
  consumePendingDomainJump,
  type CrossViewBacklink,
  DOMAIN_JUMP_EVENT,
  type DomainJumpPayload,
} from "../lib/crossViewBacklinks";
import { BACK_PRIORITY, useBackHandler } from "../utils/androidBackNav";
import { getTodayKey, stripHtmlToText } from "../utils/date";
import { VIEW_PREFERENCE_SYNC_EVENT } from "../utils/viewPreferences";

const CONTACTS_PREFS_KEY = "kanso_contacts_prefs_v1";

type ContactsSortKey =
  | "name"
  | "closeness"
  | "lastContacted"
  | "birthday"
  | "recent";

interface ContactsPrefs {
  sortBy: ContactsSortKey;
  sidebarCollapsed: boolean;
  milestonesCollapsed: boolean;
}

const CIRCLE_SWATCHES = [
  "#be185d",
  "#b45309",
  "#3b6998",
  "#047857",
  "#4f46e5",
  "#0f766e",
  "#7c3aed",
  "#475569",
];

const TIER_ORDER: ContactClosenessTier[] = [
  "inner",
  "close",
  "regular",
  "acquaintance",
];

const FRESHNESS_GROUP_ORDER = [
  "overdue",
  "due-soon",
  "fresh",
  "paused",
  "never",
] as const;

const FRESHNESS_GROUP_LABELS: Record<string, string> = {
  overdue: "Overdue",
  "due-soon": "Due Soon",
  fresh: "On Track",
  paused: "Paused",
  never: "No Check-In Logged",
};

function loadContactsPrefs(): ContactsPrefs {
  try {
    const raw = localStorage.getItem(CONTACTS_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ContactsPrefs>;
      return {
        sortBy: parsed.sortBy || "name",
        sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
        milestonesCollapsed:
          typeof parsed.milestonesCollapsed === "boolean"
            ? parsed.milestonesCollapsed
            : false,
      };
    }
  } catch {
    // Ignore
  }
  return {
    sortBy: "name",
    sidebarCollapsed: false,
    milestonesCollapsed: false,
  };
}

interface ContactsViewProps {
  onJumpToCrossViewBacklink?: (backlink: CrossViewBacklink) => void;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  onJumpToCrossViewBacklink,
}) => {
  const {
    workspace,
    addContact,
    updateContact,
    deleteContact,
    bulkUpdateContacts,
    bulkDeleteContacts,
    importContacts,
    addContactCircle,
    updateContactCircle,
    deleteContactCircle,
    pushToast,
  } = useWorkspace();

  const contacts = workspace.contacts ?? [];
  const circles = workspace.contactCircles ?? [];

  const [prefs, setPrefs] = useState<ContactsPrefs>(loadContactsPrefs);
  const [scope, setScope] = useState<ContactsScope>({ kind: "all" });
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    () => contacts.find((c) => !c.archived)?.id ?? contacts[0]?.id ?? null,
  );
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileHeaderMenuOpen, setMobileHeaderMenuOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [circlesModalOpen, setCirclesModalOpen] = useState(false);
  const [newCircleName, setNewCircleName] = useState("");
  const [newCircleColor, setNewCircleColor] = useState(CIRCLE_SWATCHES[0]);
  const [rowMessageMenuId, setRowMessageMenuId] = useState<string | null>(null);
  const [actionSheetContactId, setActionSheetContactId] = useState<
    string | null
  >(null);
  const [confirmDeleteSheetContactId, setConfirmDeleteSheetContactId] =
    useState<string | null>(null);

  // Bulk Multi-Select State (Q18)
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkPopover, setBulkPopover] = useState<
    "circles" | "tags" | "closeness" | "delete" | null
  >(null);
  const [bulkTagInput, setBulkTagInput] = useState("");

  const rowLongPressTimerRef = useRef<number | null>(null);
  const rowLongPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const rowLongPressTriggeredIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (rowLongPressTimerRef.current !== null) {
        window.clearTimeout(rowLongPressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!rowMessageMenuId) return;
    const onDown = () => setRowMessageMenuId(null);
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [rowMessageMenuId]);

  useBackHandler(mobileHeaderMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setMobileHeaderMenuOpen(false);
  });
  useBackHandler(createModalOpen, BACK_PRIORITY.MODAL, () => {
    setCreateModalOpen(false);
  });
  useBackHandler(importExportOpen, BACK_PRIORITY.MODAL, () => {
    setImportExportOpen(false);
  });
  useBackHandler(circlesModalOpen, BACK_PRIORITY.MODAL, () => {
    setCirclesModalOpen(false);
  });
  useBackHandler(bulkMode, BACK_PRIORITY.POPOVER, () => {
    setBulkMode(false);
    setSelectedIds(new Set());
    setBulkPopover(null);
  });
  useBackHandler(Boolean(actionSheetContactId), BACK_PRIORITY.SHEET, () => {
    setActionSheetContactId(null);
    setConfirmDeleteSheetContactId(null);
  });
  useBackHandler(mobileInspectorOpen, BACK_PRIORITY.SHEET, () => {
    setMobileInspectorOpen(false);
  });
  useBackHandler(mobileSidebarOpen, BACK_PRIORITY.SHEET, () => {
    setMobileSidebarOpen(false);
  });

  useEffect(() => {
    try {
      localStorage.setItem(CONTACTS_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore
    }
  }, [prefs]);

  useEffect(() => {
    const handleSynced = () => setPrefs(loadContactsPrefs());
    window.addEventListener(VIEW_PREFERENCE_SYNC_EVENT, handleSynced);
    return () =>
      window.removeEventListener(VIEW_PREFERENCE_SYNC_EVENT, handleSynced);
  }, []);

  useEffect(() => {
    const applyJump = (payload: DomainJumpPayload | null) => {
      if (!payload || payload.viewId !== "contacts") return;
      if (payload.sourceKind === "contact_circle") {
        setSearchQuery("");
        setScope({ kind: "circle", circleId: payload.sourceId });
        setMobileInspectorOpen(false);
        return;
      }
      const target = contacts.find((c) => c.id === payload.sourceId);
      if (target) {
        setSearchQuery("");
        if (target.archived) {
          setScope({ kind: "archived" });
        } else {
          setScope({ kind: "all" });
        }
        setSelectedContactId(target.id);
        setMobileInspectorOpen(true);
      }
    };
    applyJump(consumePendingDomainJump("contacts"));
    const onJump = (e: Event) => {
      const detail = (e as CustomEvent<DomainJumpPayload>).detail;
      if (detail?.viewId === "contacts") {
        consumePendingDomainJump("contacts");
        applyJump(detail);
      }
    };
    window.addEventListener(DOMAIN_JUMP_EVENT, onJump);
    return () => window.removeEventListener(DOMAIN_JUMP_EVENT, onJump);
  }, [contacts]);

  useEffect(() => {
    if (
      selectedContactId &&
      !contacts.some((c) => c.id === selectedContactId)
    ) {
      setSelectedContactId(
        contacts.find((c) => !c.archived)?.id ?? contacts[0]?.id ?? null,
      );
      setMobileInspectorOpen(false);
    }
  }, [contacts, selectedContactId]);

  const contactBodiesCache = useContactBodiesSearchCache(
    Boolean(searchQuery.trim()),
  );

  const todayKey = getTodayKey();

  const circleMap = useMemo(
    () => new Map(circles.map((c) => [c.id, c])),
    [circles],
  );

  // Sidebar live counts (Archived contacts excluded from active smart views)
  const sidebarMetrics = useMemo(() => {
    let activeCount = 0;
    let favoritesCount = 0;
    let catchUpCount = 0;
    let milestonesCount = 0;
    let archivedCount = 0;
    const tierCounts: Record<ContactClosenessTier, number> = {
      inner: 0,
      close: 0,
      regular: 0,
      acquaintance: 0,
    };
    const circleCounts = new Map<string, number>();
    const tagMap = new Map<string, number>();

    for (const c of contacts) {
      if (c.archived) {
        archivedCount++;
        continue;
      }
      activeCount++;
      if (c.favorite) favoritesCount++;
      const fresh = getContactFreshness(c, todayKey);
      if (fresh.status === "overdue" || fresh.status === "due-soon") {
        catchUpCount++;
      }
      const bday = getNextOccurrenceInfo(c.birthday, todayKey);
      const anniv = getNextOccurrenceInfo(c.anniversary, todayKey);
      if (
        (bday && bday.daysUntil <= 45) ||
        (anniv && anniv.daysUntil <= 45)
      ) {
        milestonesCount++;
      }
      tierCounts[c.closeness] = (tierCounts[c.closeness] ?? 0) + 1;
      for (const cid of c.circleIds) {
        circleCounts.set(cid, (circleCounts.get(cid) ?? 0) + 1);
      }
      for (const t of c.tags) {
        tagMap.set(t, (tagMap.get(t) ?? 0) + 1);
      }
    }

    const tags = Array.from(tagMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      activeCount,
      favoritesCount,
      catchUpCount,
      milestonesCount,
      archivedCount,
      tierCounts,
      circleCounts,
      tags,
    };
  }, [contacts, todayKey]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = contacts.filter((c) => {
      // Q6: Archived contacts live in Archived smart view only
      if (scope.kind === "archived") {
        if (!c.archived) return false;
      } else {
        if (c.archived) return false;
      }

      if (scope.kind === "favorites" && !c.favorite) return false;
      if (scope.kind === "catchup") {
        const fresh = getContactFreshness(c, todayKey);
        if (fresh.status !== "overdue" && fresh.status !== "due-soon") {
          return false;
        }
      }
      if (scope.kind === "milestones") {
        const bday = getNextOccurrenceInfo(c.birthday, todayKey);
        const anniv = getNextOccurrenceInfo(c.anniversary, todayKey);
        if (
          !(bday && bday.daysUntil <= 45) &&
          !(anniv && anniv.daysUntil <= 45)
        ) {
          return false;
        }
      }
      if (scope.kind === "circle" && !c.circleIds.includes(scope.circleId)) {
        return false;
      }
      if (scope.kind === "tier" && c.closeness !== scope.tier) {
        return false;
      }
      if (scope.kind === "tag" && !c.tags.includes(scope.tag)) {
        return false;
      }

      if (q) {
        const hay = [
          getContactDisplayName(c),
          c.nickname || "",
          c.company || "",
          c.jobTitle || "",
          ...c.phones.map((p) => p.value),
          ...c.emails.map((e) => e.value),
          ...c.socialHandles.map((s) => s.value),
          ...c.addresses.map(
            (a) => `${a.street} ${a.city || ""} ${a.country || ""}`,
          ),
          ...c.tags,
          ...c.customFields.map((f) => `${f.key} ${f.value}`),
          stripHtmlToText(contactBodiesCache.get(c.id)?.bioHtml ?? c.bioHtml),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (prefs.sortBy === "closeness") {
        const diff =
          CLOSENESS_TIER_META[b.closeness].rank -
          CLOSENESS_TIER_META[a.closeness].rank;
        if (diff !== 0) return diff;
      } else if (prefs.sortBy === "lastContacted") {
        const fa = getContactFreshness(a, todayKey);
        const fb = getContactFreshness(b, todayKey);
        const rankA = FRESHNESS_GROUP_ORDER.indexOf(fa.status);
        const rankB = FRESHNESS_GROUP_ORDER.indexOf(fb.status);
        if (rankA !== rankB) return rankA - rankB;
        const da = a.lastContactedAt || "";
        const db = b.lastContactedAt || "";
        if (da !== db) return db.localeCompare(da);
      } else if (prefs.sortBy === "birthday") {
        const ba =
          getNextOccurrenceInfo(a.birthday, todayKey)?.daysUntil ?? 9999;
        const bb =
          getNextOccurrenceInfo(b.birthday, todayKey)?.daysUntil ?? 9999;
        if (ba !== bb) return ba - bb;
      } else if (prefs.sortBy === "recent") {
        return b.createdAt.localeCompare(a.createdAt);
      }
      return getContactDisplayName(a).localeCompare(getContactDisplayName(b));
    });
    return sorted;
  }, [contacts, scope, searchQuery, prefs.sortBy, todayKey, contactBodiesCache]);

  // Directory Grouping by A-Z, Closeness, or Freshness (Q16)
  const groupedSections = useMemo(() => {
    const sections: { key: string; label: string; items: ContactRecord[] }[] =
      [];
    const sectionMap = new Map<
      string,
      { key: string; label: string; items: ContactRecord[] }
    >();

    const pushToGroup = (key: string, label: string, item: ContactRecord) => {
      let bucket = sectionMap.get(key);
      if (!bucket) {
        bucket = { key, label, items: [] };
        sectionMap.set(key, bucket);
        sections.push(bucket);
      }
      bucket.items.push(item);
    };

    for (const c of filteredContacts) {
      if (prefs.sortBy === "name") {
        const firstChar = getContactDisplayName(c).trim().charAt(0).toUpperCase();
        const letter = /^[A-Z]$/.test(firstChar) ? firstChar : "#";
        pushToGroup(letter, letter, c);
      } else if (prefs.sortBy === "closeness") {
        pushToGroup(c.closeness, CLOSENESS_TIER_META[c.closeness].label, c);
      } else if (prefs.sortBy === "lastContacted") {
        const fresh = getContactFreshness(c, todayKey);
        pushToGroup(
          fresh.status,
          FRESHNESS_GROUP_LABELS[fresh.status] || "Contacts",
          c,
        );
      } else if (prefs.sortBy === "birthday") {
        const info = getNextOccurrenceInfo(c.birthday, todayKey);
        if (!info) {
          pushToGroup("none", "No Birthday", c);
        } else if (info.daysUntil <= 7) {
          pushToGroup("week", "This Week", c);
        } else if (info.daysUntil <= 30) {
          pushToGroup("month", "Next 30 Days", c);
        } else {
          pushToGroup("later", "Later This Year", c);
        }
      } else {
        const ageDays = Math.floor(
          (Date.now() - new Date(c.createdAt).getTime()) / 86400000,
        );
        if (ageDays <= 1) {
          pushToGroup("today", "Added Recently", c);
        } else if (ageDays <= 7) {
          pushToGroup("week", "Past 7 Days", c);
        } else if (ageDays <= 30) {
          pushToGroup("month", "Past 30 Days", c);
        } else {
          pushToGroup("earlier", "Earlier", c);
        }
      }
    }

    return sections;
  }, [filteredContacts, prefs.sortBy, todayKey]);

  const activeScopeTitle = useMemo(() => {
    if (scope.kind === "all") return "All Contacts";
    if (scope.kind === "favorites") return "Favorites";
    if (scope.kind === "catchup") return "Needs Catch-Up";
    if (scope.kind === "milestones") return "Upcoming Milestones";
    if (scope.kind === "archived") return "Archived";
    if (scope.kind === "circle") {
      return circleMap.get(scope.circleId)?.name ?? "Circle";
    }
    if (scope.kind === "tier") {
      return CLOSENESS_TIER_META[scope.tier].label;
    }
    return `#${scope.tag}`;
  }, [scope, circleMap]);

  const activeFilterChipLabel = useMemo(() => {
    if (scope.kind === "circle") {
      return `Circle: ${circleMap.get(scope.circleId)?.name ?? "Circle"}`;
    }
    if (scope.kind === "tier") {
      return `Tier: ${CLOSENESS_TIER_META[scope.tier].label}`;
    }
    if (scope.kind === "tag") {
      return `#${scope.tag}`;
    }
    return null;
  }, [scope, circleMap]);

  const selectedContact: ContactRecord | null = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) ?? null,
    [contacts, selectedContactId],
  );

  const selectedList = useMemo(
    () => filteredContacts.filter((c) => selectedIds.has(c.id)),
    [filteredContacts, selectedIds],
  );

  const handleSelectContact = (id: string) => {
    setSelectedContactId(id);
    setMobileInspectorOpen(true);
  };

  const toggleBulkRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreateCircleInModal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCircleName.trim();
    if (!trimmed) return;
    addContactCircle(trimmed, newCircleColor);
    setNewCircleName("");
    pushToast(`Added "${trimmed}" circle`, "success");
  };

  const handleCopyPrimaryFromRow = async (
    e: React.MouseEvent,
    contact: ContactRecord,
  ) => {
    e.stopPropagation();
    const target = getContactPrimaryCopyTarget(contact);
    if (!target) {
      pushToast("No phone or email saved", "neutral");
      return;
    }
    try {
      await navigator.clipboard.writeText(target.value);
      pushToast(`Copied ${target.label}: ${target.value}`, "success");
    } catch {
      pushToast("Copy failed", "error");
    }
  };

  // Instant Call Check-In with NO prompt (Q15)
  const handleRowCheckIn = (e: React.MouseEvent, contact: ContactRecord) => {
    e.stopPropagation();
    const logEntry: ContactCheckInLog = {
      id: `chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      date: todayKey,
      channel: "call",
      note: "Quick check-in logged",
      createdAt: new Date().toISOString(),
    };
    const nextLast =
      !contact.lastContactedAt || todayKey >= contact.lastContactedAt
        ? todayKey
        : contact.lastContactedAt;
    updateContact(contact.id, {
      lastContactedAt: nextLast,
      checkInLogs: [logEntry, ...(contact.checkInLogs ?? [])],
    });
    pushToast(`Checked in with ${getContactDisplayName(contact)}`, "success");
  };

  const handleBulkExportVcf = () => {
    if (selectedList.length === 0) return;
    const vcf = exportContactsToVCard(selectedList);
    const blob = new Blob([vcf], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kanso-contacts-selected-${todayKey}.vcf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    pushToast(`Exported ${selectedList.length} selected contacts`, "success");
  };

  const handleBulkApplyCircle = (circleId: string, mode: "add" | "remove") => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    bulkUpdateContacts(ids, (c) => ({
      circleIds:
        mode === "add"
          ? Array.from(new Set([...c.circleIds, circleId]))
          : c.circleIds.filter((id) => id !== circleId),
    }));
    const cirName = circleMap.get(circleId)?.name ?? "Circle";
    pushToast(
      mode === "add"
        ? `Added ${ids.length} contacts to ${cirName}`
        : `Removed ${ids.length} contacts from ${cirName}`,
      "success",
    );
    setBulkPopover(null);
  };

  const handleBulkAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = bulkTagInput.trim().toLowerCase().replace(/^#/, "");
    const ids = Array.from(selectedIds);
    if (!clean || ids.length === 0) return;
    bulkUpdateContacts(ids, (c) => ({
      tags: Array.from(new Set([...c.tags, clean])),
    }));
    setBulkTagInput("");
    setBulkPopover(null);
    pushToast(`Added #${clean} to ${ids.length} contacts`, "success");
  };

  const handleBulkAssignCloseness = (tier: ContactClosenessTier) => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    bulkUpdateContacts(ids, { closeness: tier });
    setBulkPopover(null);
    pushToast(
      `Set ${ids.length} contacts to ${CLOSENESS_TIER_META[tier].label}`,
      "success",
    );
  };

  const scopePillItems: {
    id: "all" | "favorites" | "catchup" | "milestones" | "archived";
    label: string;
    count: number;
  }[] = [
    { id: "all", label: "All", count: sidebarMetrics.activeCount },
    { id: "favorites", label: "Favorites", count: sidebarMetrics.favoritesCount },
    { id: "catchup", label: "Catch-Up", count: sidebarMetrics.catchUpCount },
    {
      id: "milestones",
      label: "Milestones",
      count: sidebarMetrics.milestonesCount,
    },
    ...(sidebarMetrics.archivedCount > 0 || scope.kind === "archived"
      ? [
          {
            id: "archived" as const,
            label: "Archived",
            count: sidebarMetrics.archivedCount,
          },
        ]
      : []),
  ];

  const isArchivedScope = scope.kind === "archived";

  return (
    <div className="h-full flex-1 min-h-0 lg:h-dvh flex overflow-hidden overscroll-none">
      {/* Pane 1: Left Circles & Smart Views Rail */}
      <ContactsLeftSidebar
        scope={scope}
        onSelectScope={setScope}
        totalCount={sidebarMetrics.activeCount}
        favoritesCount={sidebarMetrics.favoritesCount}
        catchUpCount={sidebarMetrics.catchUpCount}
        milestonesCount={sidebarMetrics.milestonesCount}
        archivedCount={sidebarMetrics.archivedCount}
        tierCounts={sidebarMetrics.tierCounts}
        circles={circles}
        circleCounts={sidebarMetrics.circleCounts}
        tags={sidebarMetrics.tags}
        isCollapsedDesktop={prefs.sidebarCollapsed}
        onCollapseDesktop={() =>
          setPrefs((p) => ({ ...p, sidebarCollapsed: true }))
        }
        isOpenMobile={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onCreateCircle={(name, color) => addContactCircle(name, color)}
        onOpenManageCircles={() => setCirclesModalOpen(true)}
      />

      {/* Pane 2: Center Directory Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {/* Sticky Top Directory Header */}
        <div
          className="px-4 sm:px-5 pt-3.5 pb-3 border-b space-y-2.5 shrink-0"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {/* Mobile Sidebar Drawer Button */}
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden h-9 w-9 -ml-1 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                aria-label="Open circles and filters"
              >
                <Menu className="w-4 h-4" />
              </button>

              {/* Desktop Sidebar Expand Button */}
              {prefs.sidebarCollapsed && (
                <button
                  type="button"
                  onClick={() =>
                    setPrefs((p) => ({ ...p, sidebarCollapsed: false }))
                  }
                  className="hidden lg:flex h-9 w-9 rounded-xl border items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                  title="Expand circles sidebar"
                  aria-label="Expand circles sidebar"
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <MobileNavDrawerTrigger />
                  <h1 className="font-display text-lg sm:text-2xl font-bold tracking-tight truncate">
                    {activeScopeTitle}
                  </h1>
                  <span
                    className="text-xs font-mono tabular-nums shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {filteredContacts.length}
                  </span>
                </div>
              </div>
            </div>

            {/* Mobile Compact Header Actions */}
            <div className="flex sm:hidden items-center gap-1.5 relative shrink-0">
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileHeaderMenuOpen((v) => !v)}
                className="h-9 w-9 rounded-xl border flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                aria-label="More contact actions"
                aria-expanded={mobileHeaderMenuOpen}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {mobileHeaderMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setMobileHeaderMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    className="absolute right-0 top-11 z-40 w-48 rounded-xl border p-1.5 space-y-0.5"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-strong)",
                      boxShadow: "var(--shadow-popover)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMobileHeaderMenuOpen(false);
                        setBulkMode((v) => !v);
                        setSelectedIds(new Set());
                        setBulkPopover(null);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>{bulkMode ? "Exit Select Mode" : "Select Multiple"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileHeaderMenuOpen(false);
                        setCirclesModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Manage Circles</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileHeaderMenuOpen(false);
                        setImportExportOpen(true);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      <span>Import / Export</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Desktop Header Actions */}
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setBulkMode((v) => !v);
                  setSelectedIds(new Set());
                  setBulkPopover(null);
                }}
                className="h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: bulkMode
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                  borderColor: bulkMode
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: bulkMode ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>{bulkMode ? "Done" : "Select"}</span>
              </button>

              <button
                type="button"
                onClick={() => setImportExportOpen(true)}
                className="h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Import / Export</span>
              </button>

              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-4 h-4" />
                <span>New Contact</span>
              </button>
            </div>
          </div>

          {/* Search & Sort Row */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, role, company, phone, email, tag..."
                className="w-full h-9 pl-8 pr-8 rounded-xl border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl border shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <ArrowUpDown
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <select
                value={prefs.sortBy}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    sortBy: e.target.value as ContactsSortKey,
                  }))
                }
                className="bg-transparent text-xs outline-none cursor-pointer"
                aria-label="Sort contacts"
              >
                <option value="name">Name (A–Z)</option>
                <option value="closeness">Closeness</option>
                <option value="lastContacted">Freshness</option>
                <option value="birthday">Upcoming Birthday</option>
                <option value="recent">Recently Added</option>
              </select>
            </div>
          </div>

          {/* Compact Scope Bar + Active Filter Chip (Q17) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {scopePillItems.map((item) => {
              const active = scope.kind === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScope({ kind: item.id })}
                  className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <span>{item.label}</span>
                  <span className="text-[11px] font-mono tabular-nums opacity-75">
                    {item.count}
                  </span>
                </button>
              );
            })}

            {activeFilterChipLabel && (
              <button
                type="button"
                onClick={() => setScope({ kind: "all" })}
                className="h-7 pl-2.5 pr-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
                title="Clear filter"
              >
                <span>{activeFilterChipLabel}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Collapsible Subtle Upcoming Milestones Banner (hidden in Archived scope) */}
          {!isArchivedScope && (
            <ContactUpcomingStrip
              contacts={contacts}
              selectedId={selectedContactId}
              collapsed={prefs.milestonesCollapsed}
              onToggleCollapsed={() =>
                setPrefs((p) => ({
                  ...p,
                  milestonesCollapsed: !p.milestonesCollapsed,
                }))
              }
              onSelectContact={handleSelectContact}
            />
          )}
        </div>

        {/* Scrollable Grouped Directory List */}
        <div
          className={`flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3 ${
            bulkMode ? "pb-28" : "pb-10"
          }`}
        >
          {filteredContacts.length === 0 ? (
            <div
              className="mt-4 p-8 rounded-2xl border text-center space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Users
                className="w-8 h-8 mx-auto"
                style={{ color: "var(--text-muted)" }}
              />
              <div>
                <p className="font-display text-sm font-semibold">
                  {contacts.length === 0
                    ? "Your personal CRM is ready"
                    : scope.kind === "archived"
                      ? "No archived contacts"
                      : "No contacts match this view"}
                </p>
                <p
                  className="text-xs mt-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  {contacts.length === 0
                    ? "Add people manually or import a vCard (.vcf) / CSV file."
                    : scope.kind === "archived"
                      ? "Archived people appear here and stay out of active catch-up reminders."
                      : "Try clearing search or switching back to All Contacts."}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 pt-1">
                {contacts.length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setCreateModalOpen(true)}
                      className="h-9 px-4 rounded-xl text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Add First Contact
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportExportOpen(true)}
                      className="h-9 px-3.5 rounded-xl border text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      Import .vcf / .csv
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setScope({ kind: "all" });
                    }}
                    className="h-9 px-4 rounded-xl border text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    Show All Contacts
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {groupedSections.map((group) => (
                <section
                  key={group.key}
                  className="rounded-xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {/* Group Header */}
                  <div
                    className="px-3.5 py-1.5 border-b flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <span>{group.label}</span>
                    <span className="font-mono tabular-nums">
                      {group.items.length}
                    </span>
                  </div>

                  <div
                    className="divide-y"
                    style={{
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      ["--tw-divide-color" as any]: "var(--border-subtle)",
                    }}
                  >
                    {group.items.map((c) => {
                      const isSelected = c.id === selectedContactId;
                      const isChecked = selectedIds.has(c.id);
                      const displayName = getContactDisplayName(c);
                      const roleCompany = [c.jobTitle, c.company]
                        .filter(Boolean)
                        .join(" · ");
                      const primaryPhone = getPrimaryLabeledValue(c.phones);
                      const primaryEmail = getPrimaryLabeledValue(c.emails);
                      const messagingTargets = getContactMessagingTargets(c);
                      const freshness = getContactFreshness(c, todayKey);
                      const contactCircles = c.circleIds
                        .map((id) => circleMap.get(id))
                        .filter(Boolean);

                      return (
                        <div
                          key={c.id}
                          role="button"
                          tabIndex={0}
                          onTouchStart={(e) => {
                            if (bulkMode || e.touches.length !== 1) return;
                            const target = e.target as HTMLElement | null;
                            if (target?.closest("button, a")) return;
                            const t = e.touches[0];
                            rowLongPressStartRef.current = {
                              x: t.clientX,
                              y: t.clientY,
                            };
                            rowLongPressTriggeredIdRef.current = null;
                            if (rowLongPressTimerRef.current !== null) {
                              window.clearTimeout(rowLongPressTimerRef.current);
                            }
                            rowLongPressTimerRef.current = window.setTimeout(
                              () => {
                                rowLongPressTimerRef.current = null;
                                rowLongPressTriggeredIdRef.current = c.id;
                                setConfirmDeleteSheetContactId(null);
                                setActionSheetContactId(c.id);
                              },
                              480,
                            );
                          }}
                          onTouchMove={(e) => {
                            if (
                              !rowLongPressStartRef.current ||
                              rowLongPressTimerRef.current === null ||
                              e.touches.length !== 1
                            ) {
                              return;
                            }
                            const t = e.touches[0];
                            if (
                              Math.hypot(
                                t.clientX - rowLongPressStartRef.current.x,
                                t.clientY - rowLongPressStartRef.current.y,
                              ) > 10
                            ) {
                              window.clearTimeout(rowLongPressTimerRef.current);
                              rowLongPressTimerRef.current = null;
                            }
                          }}
                          onTouchEnd={() => {
                            if (rowLongPressTimerRef.current !== null) {
                              window.clearTimeout(rowLongPressTimerRef.current);
                              rowLongPressTimerRef.current = null;
                            }
                            rowLongPressStartRef.current = null;
                          }}
                          onTouchCancel={() => {
                            if (rowLongPressTimerRef.current !== null) {
                              window.clearTimeout(rowLongPressTimerRef.current);
                              rowLongPressTimerRef.current = null;
                            }
                            rowLongPressStartRef.current = null;
                          }}
                          onClick={() => {
                            if (rowLongPressTriggeredIdRef.current === c.id) {
                              rowLongPressTriggeredIdRef.current = null;
                              return;
                            }
                            if (bulkMode) {
                              toggleBulkRow(c.id);
                            } else {
                              handleSelectContact(c.id);
                            }
                          }}
                          onContextMenu={(e) => {
                            if (bulkMode) return;
                            e.preventDefault();
                            setConfirmDeleteSheetContactId(null);
                            setActionSheetContactId(c.id);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              if (bulkMode) toggleBulkRow(c.id);
                              else handleSelectContact(c.id);
                            }
                          }}
                          className="group relative min-h-[56px] px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors hover:bg-[var(--bg-surface-hover)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent)] cursor-pointer"
                          style={{
                            backgroundColor:
                              (bulkMode && isChecked) ||
                              (!bulkMode && isSelected)
                                ? "var(--accent-soft)"
                                : undefined,
                          }}
                        >
                          {/* Left: Bulk Checkbox + Avatar + Identity */}
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            {bulkMode && (
                              <span
                                className="shrink-0 flex items-center justify-center"
                                style={{
                                  color: isChecked
                                    ? "var(--accent)"
                                    : "var(--text-muted)",
                                }}
                              >
                                {isChecked ? (
                                  <CheckSquare className="w-4 h-4" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </span>
                            )}
                            <ContactAvatar contact={c} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-display font-semibold text-sm truncate">
                                  {displayName}
                                </span>
                                {c.favorite && (
                                  <Star
                                    className="w-3.5 h-3.5 shrink-0 fill-current"
                                    style={{ color: "var(--warning)" }}
                                  />
                                )}
                              </div>
                              <div
                                className="text-xs truncate mt-0.5 flex items-center gap-1.5"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {roleCompany ? (
                                  <span className="truncate">{roleCompany}</span>
                                ) : primaryPhone || primaryEmail ? (
                                  <span className="font-mono truncate">
                                    {primaryPhone?.value || primaryEmail?.value}
                                  </span>
                                ) : (
                                  <span style={{ color: "var(--text-muted)" }}>
                                    {CLOSENESS_TIER_META[c.closeness].label}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Middle: Reach & Circle Metadata (Desktop/Tablet) */}
                          <div className="hidden md:flex flex-col items-end justify-center min-w-0 max-w-[200px] text-right shrink-0">
                            {(primaryPhone || primaryEmail) && (
                              <span
                                className="text-xs font-mono truncate max-w-full"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {primaryPhone?.value || primaryEmail?.value}
                              </span>
                            )}
                            <div
                              className="text-[11px] truncate max-w-full flex items-center justify-end gap-1.5"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {contactCircles.slice(0, 2).map((cir, idx) => (
                                <React.Fragment key={cir!.id}>
                                  {idx > 0 && <span aria-hidden="true">·</span>}
                                  <span className="inline-flex items-center gap-1 truncate">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: cir!.color }}
                                    />
                                    <span className="truncate">{cir!.name}</span>
                                  </span>
                                </React.Fragment>
                              ))}
                              {contactCircles.length === 0 && (
                                <span>
                                  {CLOSENESS_TIER_META[c.closeness].label}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Right: Desktop Hover Quick Actions (Call, Email, SMS/WA/TG, Check-In) + Freshness */}
                          {!bulkMode && (
                            <div className="flex items-center gap-2 shrink-0">
                              <div
                                className={`hidden sm:flex items-center gap-1 transition-opacity ${
                                  rowMessageMenuId === c.id
                                    ? "opacity-100"
                                    : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                                }`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                {primaryPhone && (
                                  <a
                                    href={buildTelHref(primaryPhone.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="h-7 w-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface)]"
                                    style={{
                                      backgroundColor: "var(--bg-elevated)",
                                      borderColor: "var(--border-subtle)",
                                      color: "var(--accent)",
                                    }}
                                    title={`Call ${primaryPhone.value}`}
                                    aria-label={`Call ${displayName}`}
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                  </a>
                                )}

                                {messagingTargets.length === 1 && (
                                  <a
                                    href={messagingTargets[0].href}
                                    target={
                                      messagingTargets[0].channel === "sms"
                                        ? undefined
                                        : "_blank"
                                    }
                                    rel={
                                      messagingTargets[0].channel === "sms"
                                        ? undefined
                                        : "noopener noreferrer"
                                    }
                                    onClick={(e) => e.stopPropagation()}
                                    className="h-7 w-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface)]"
                                    style={{
                                      backgroundColor: "var(--bg-elevated)",
                                      borderColor: "var(--border-subtle)",
                                      color: "var(--accent)",
                                    }}
                                    title={`${messagingTargets[0].label}: ${messagingTargets[0].display}`}
                                    aria-label={`${messagingTargets[0].label} ${displayName}`}
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                  </a>
                                )}

                                {messagingTargets.length > 1 && (
                                  <div
                                    className="relative"
                                    onMouseDown={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setRowMessageMenuId((prev) =>
                                          prev === c.id ? null : c.id,
                                        );
                                      }}
                                      className="h-7 w-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                                      style={{
                                        backgroundColor: "var(--bg-elevated)",
                                        borderColor:
                                          rowMessageMenuId === c.id
                                            ? "var(--accent)"
                                            : "var(--border-subtle)",
                                        color: "var(--accent)",
                                      }}
                                      title="Message via SMS, WhatsApp, or Telegram"
                                      aria-label={`Message ${displayName}`}
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                    </button>
                                    {rowMessageMenuId === c.id && (
                                      <div
                                        className="absolute right-0 top-full mt-1 w-44 rounded-xl border p-1 shadow-xl z-30"
                                        style={{
                                          backgroundColor: "var(--bg-elevated)",
                                          borderColor: "var(--border-subtle)",
                                        }}
                                      >
                                        {messagingTargets.map((t) => (
                                          <a
                                            key={t.id}
                                            href={t.href}
                                            target={
                                              t.channel === "sms"
                                                ? undefined
                                                : "_blank"
                                            }
                                            rel={
                                              t.channel === "sms"
                                                ? undefined
                                                : "noopener noreferrer"
                                            }
                                            onClick={() =>
                                              setRowMessageMenuId(null)
                                            }
                                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-surface-subtle)]"
                                          >
                                            <span className="font-medium">
                                              {t.label}
                                            </span>
                                            <span
                                              className="text-[11px] truncate max-w-[76px]"
                                              style={{
                                                color: "var(--text-muted)",
                                              }}
                                            >
                                              {t.display}
                                            </span>
                                          </a>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}

                                {primaryEmail && (
                                  <a
                                    href={buildMailtoHref(primaryEmail.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="h-7 w-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface)]"
                                    style={{
                                      backgroundColor: "var(--bg-elevated)",
                                      borderColor: "var(--border-subtle)",
                                      color: "var(--accent)",
                                    }}
                                    title={`Email ${primaryEmail.value}`}
                                    aria-label={`Email ${displayName}`}
                                  >
                                    <Mail className="w-3.5 h-3.5" />
                                  </a>
                                )}

                                <button
                                  type="button"
                                  onClick={(e) => handleRowCheckIn(e, c)}
                                  className="h-7 w-7 rounded-lg border flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--bg-elevated)",
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-secondary)",
                                  }}
                                  title="Quick check-in today"
                                  aria-label={`Log check-in for ${displayName}`}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Mobile Consolidated Row Actions Button */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteSheetContactId(null);
                                  setActionSheetContactId(c.id);
                                }}
                                aria-label={`Actions for ${displayName}`}
                                className="sm:hidden h-9 w-9 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] shrink-0 cursor-pointer"
                                style={{ color: "var(--text-muted)" }}
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {/* Freshness Status */}
                              <div
                                className="inline-flex items-center gap-1.5 min-w-[54px] justify-end text-[11px] font-mono tabular-nums"
                                style={{ color: "var(--text-muted)" }}
                                title={freshness.label}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full shrink-0"
                                  style={{
                                    backgroundColor: freshness.dotColor,
                                  }}
                                />
                                <span>{freshness.shortLabel}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Sticky Bulk Selection Bar (Q18: circles, tags, closeness, export, archive, delete) */}
        {bulkMode && (
          <div
            className="absolute bottom-3 left-3 right-3 z-30 rounded-2xl border p-2.5 shadow-xl space-y-2"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
          >
            {/* Popovers above bulk bar */}
            {bulkPopover === "circles" && (
              <div
                className="p-2.5 rounded-xl border space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                  <span>Add or remove circle</span>
                  <button
                    type="button"
                    onClick={() => setBulkPopover(null)}
                    className="cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                  {circles.map((cir) => (
                    <div
                      key={cir.id}
                      className="inline-flex items-center rounded-lg border overflow-hidden text-xs"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <button
                        type="button"
                        onClick={() => handleBulkApplyCircle(cir.id, "add")}
                        className="px-2 py-1 inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: cir.color }}
                        />
                        <span>+ {cir.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBulkApplyCircle(cir.id, "remove")}
                        className="px-1.5 py-1 border-l hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                        title={`Remove from ${cir.name}`}
                      >
                        −
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {bulkPopover === "tags" && (
              <form
                onSubmit={handleBulkAddTag}
                className="p-2 rounded-xl border flex items-center gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Tag
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  type="text"
                  value={bulkTagInput}
                  onChange={(e) => setBulkTagInput(e.target.value)}
                  placeholder="Add tag to selected..."
                  autoFocus
                  className="flex-1 h-8 px-2 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <button
                  type="submit"
                  className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Apply
                </button>
              </form>
            )}

            {bulkPopover === "closeness" && (
              <div
                className="p-2 rounded-xl border flex flex-wrap items-center gap-1.5"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {TIER_ORDER.map((tier) => {
                  const meta = CLOSENESS_TIER_META[tier];
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => handleBulkAssignCloseness(tier)}
                      className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {bulkPopover === "delete" && (
              <div
                className="p-2.5 rounded-xl border flex items-center justify-between gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--danger)",
                }}
              >
                <span className="text-xs font-medium">
                  Delete {selectedIds.size} selected contacts?
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setBulkPopover(null)}
                    className="h-7 px-2.5 rounded-lg text-xs hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      bulkDeleteContacts(Array.from(selectedIds));
                      setSelectedIds(new Set());
                      setBulkPopover(null);
                      setBulkMode(false);
                    }}
                    className="h-7 px-3 rounded-lg text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: "var(--danger)" }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            )}

            {/* Main Bulk Toolbar */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold tabular-nums">
                  {selectedIds.size} selected
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedIds.size === filteredContacts.length) {
                      setSelectedIds(new Set());
                    } else {
                      setSelectedIds(new Set(filteredContacts.map((c) => c.id)));
                    }
                  }}
                  className="text-[11px] font-medium hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  {selectedIds.size === filteredContacts.length
                    ? "Clear all"
                    : "Select all"}
                </button>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() =>
                    setBulkPopover((p) => (p === "circles" ? null : "circles"))
                  }
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Circles</span>
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() =>
                    setBulkPopover((p) => (p === "tags" ? null : "tags"))
                  }
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>Tags</span>
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() =>
                    setBulkPopover((p) =>
                      p === "closeness" ? null : "closeness",
                    )
                  }
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Tier</span>
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={handleBulkExportVcf}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.vcf</span>
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() => {
                    const ids = Array.from(selectedIds);
                    bulkUpdateContacts(ids, { archived: !isArchivedScope });
                    pushToast(
                      isArchivedScope
                        ? `Restored ${ids.length} contacts`
                        : `Archived ${ids.length} contacts`,
                    );
                    setSelectedIds(new Set());
                    setBulkPopover(null);
                  }}
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {isArchivedScope ? (
                    <ArchiveRestore className="w-3.5 h-3.5" />
                  ) : (
                    <Archive className="w-3.5 h-3.5" />
                  )}
                  <span>{isArchivedScope ? "Restore" : "Archive"}</span>
                </button>
                <button
                  type="button"
                  disabled={selectedIds.size === 0}
                  onClick={() =>
                    setBulkPopover((p) => (p === "delete" ? null : "delete"))
                  }
                  className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 disabled:opacity-40 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--danger)",
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkMode(false);
                    setSelectedIds(new Set());
                    setBulkPopover(null);
                  }}
                  className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Exit select mode"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Pane 3 (Desktop): Docked Right Profile Inspector */}
      {selectedContact && (
        <aside
          className="hidden lg:block w-[440px] xl:w-[500px] shrink-0 border-l h-full min-h-0 overflow-hidden"
          style={{ borderColor: "var(--border-subtle)" }}
          aria-label="Contact profile inspector"
        >
          <ContactInspector
            contact={selectedContact}
            allContacts={contacts}
            circles={circles}
            onUpdate={updateContact}
            onDelete={deleteContact}
            onSelectContact={handleSelectContact}
            onAddCircle={(name, color) => addContactCircle(name, color)}
            onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
            onClose={() => setSelectedContactId(null)}
            onToast={pushToast}
          />
        </aside>
      )}

      {/* Pane 3 (Mobile): Full-Screen Push-Page Profile View */}
      {selectedContact && mobileInspectorOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 w-full h-dvh pt-safe flex flex-col overflow-hidden overscroll-none"
          style={{ backgroundColor: "var(--bg-canvas)" }}
          role="dialog"
          aria-modal="true"
          aria-label="Contact Profile"
        >
          <ContactInspector
            contact={selectedContact}
            allContacts={contacts}
            circles={circles}
            isMobileFullScreen
            onUpdate={updateContact}
            onDelete={deleteContact}
            onSelectContact={handleSelectContact}
            onAddCircle={(name, color) => addContactCircle(name, color)}
            onJumpToCrossViewBacklink={onJumpToCrossViewBacklink}
            onClose={() => setMobileInspectorOpen(false)}
            onToast={pushToast}
          />
        </div>
      )}

      {/* New Contact Quick Creation Modal / Sheet (Q14) */}
      <ContactCreateModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        circles={circles}
        defaultFavorite={scope.kind === "favorites"}
        defaultCircleIds={scope.kind === "circle" ? [scope.circleId] : []}
        defaultCloseness={scope.kind === "tier" ? scope.tier : "regular"}
        defaultTags={scope.kind === "tag" ? [scope.tag] : []}
        onCreate={addContact}
        onCreated={(created) => {
          if (scope.kind === "archived") {
            setScope({ kind: "all" });
          }
          setSelectedContactId(created.id);
          setMobileInspectorOpen(true);
          pushToast(
            `Created ${getContactDisplayName(created)}`,
            "success",
          );
        }}
      />

      {/* Import / Export Modal */}
      <ContactImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        contacts={contacts}
        circles={circles}
        onImport={importContacts}
        onToast={pushToast}
      />

      {/* Circles Manager Modal */}
      {circlesModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 overscroll-none"
          role="dialog"
          aria-modal="true"
          aria-label="Manage relationship circles"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setCirclesModalOpen(false)}
            aria-hidden="true"
          />
          <div
            className="relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border overflow-hidden pb-safe sm:pb-0"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-popover)",
            }}
          >
            <div
              className="flex items-center justify-between px-4 py-3.5 border-b"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <h2 className="font-display text-base font-bold">
                Relationship Circles
              </h2>
              <button
                type="button"
                onClick={() => setCirclesModalOpen(false)}
                className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[70dvh] overflow-y-auto">
              <form
                onSubmit={handleCreateCircleInModal}
                className="space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCircleName}
                    onChange={(e) => setNewCircleName(e.target.value)}
                    placeholder="New circle name (e.g. Mentors, Clients)..."
                    className="flex-1 h-9 px-3 rounded-xl border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <button
                    type="submit"
                    className="h-9 px-3.5 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Add
                  </button>
                </div>
                <div className="flex items-center flex-wrap gap-2">
                  {CIRCLE_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewCircleColor(hex)}
                      className={`w-8 h-8 sm:w-6 sm:h-6 rounded-full border-2 cursor-pointer ${
                        newCircleColor === hex ? "scale-110" : "opacity-75"
                      }`}
                      style={{
                        backgroundColor: hex,
                        borderColor:
                          newCircleColor === hex
                            ? "var(--text-primary)"
                            : "transparent",
                      }}
                      aria-label={`Color ${hex}`}
                    />
                  ))}
                </div>
              </form>

              <div className="space-y-2">
                {circles.map((cir) => {
                  const memberCount = contacts.filter(
                    (c) => !c.archived && c.circleIds.includes(cir.id),
                  ).length;
                  return (
                    <div
                      key={cir.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <input
                          type="color"
                          value={cir.color}
                          onChange={(e) =>
                            updateContactCircle(cir.id, {
                              color: e.target.value,
                            })
                          }
                          className="w-8 h-8 sm:w-6 sm:h-6 rounded cursor-pointer border-0 bg-transparent shrink-0"
                          aria-label={`Color for ${cir.name}`}
                        />
                        <input
                          type="text"
                          value={cir.name}
                          onChange={(e) =>
                            updateContactCircle(cir.id, {
                              name: e.target.value,
                            })
                          }
                          className="flex-1 min-w-0 h-9 sm:h-7 px-2 rounded-lg border text-xs font-medium outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                      </div>
                      <span
                        className="text-[11px] font-mono tabular-nums shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {memberCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteContactCircle(cir.id)}
                        className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title="Delete circle"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Consolidated Contact Quick Action Bottom Sheet (Mobile Long-Press / ... Button) */}
      {(() => {
        const sheetContact = actionSheetContactId
          ? contacts.find((c) => c.id === actionSheetContactId) ?? null
          : null;
        const sheetName = sheetContact
          ? getContactDisplayName(sheetContact)
          : "";
        const sheetRoleCompany = sheetContact
          ? [sheetContact.jobTitle, sheetContact.company]
              .filter(Boolean)
              .join(" · ")
          : "";
        const sheetPhone = sheetContact
          ? getPrimaryLabeledValue(sheetContact.phones)
          : undefined;
        const sheetEmail = sheetContact
          ? getPrimaryLabeledValue(sheetContact.emails)
          : undefined;
        const sheetCopy = sheetContact
          ? getContactPrimaryCopyTarget(sheetContact)
          : null;
        const sheetMessaging = sheetContact
          ? getContactMessagingTargets(sheetContact)
          : [];
        const closeSheet = () => {
          setActionSheetContactId(null);
          setConfirmDeleteSheetContactId(null);
        };

        return (
          <BottomSheet
            isOpen={Boolean(sheetContact)}
            onClose={closeSheet}
            ariaLabel={sheetName ? `Actions for ${sheetName}` : "Contact actions"}
            title={sheetName}
            subtitle={
              sheetContact
                ? sheetRoleCompany ||
                  CLOSENESS_TIER_META[sheetContact.closeness].label
                : undefined
            }
            maxHeightClass="max-h-[80dvh]"
          >
            {sheetContact && (
              <div className="p-3 space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const id = sheetContact.id;
                    closeSheet();
                    handleSelectContact(id);
                  }}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <User
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>Open Profile</span>
                </button>

                {sheetPhone && (
                  <a
                    href={buildTelHref(sheetPhone.value)}
                    onClick={closeSheet}
                    className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span className="inline-flex items-center gap-3 min-w-0">
                      <Phone
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Call</span>
                    </span>
                    <span
                      className="text-xs font-mono truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {sheetPhone.value}
                    </span>
                  </a>
                )}

                {sheetMessaging.map((target) => (
                  <a
                    key={target.id}
                    href={target.href}
                    target={target.channel === "sms" ? undefined : "_blank"}
                    rel={
                      target.channel === "sms"
                        ? undefined
                        : "noopener noreferrer"
                    }
                    onClick={closeSheet}
                    className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span className="inline-flex items-center gap-3 min-w-0">
                      <MessageCircle
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>{target.label}</span>
                    </span>
                    <span
                      className="text-xs font-mono truncate max-w-[160px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {target.display}
                    </span>
                  </a>
                ))}

                {sheetEmail && (
                  <a
                    href={buildMailtoHref(sheetEmail.value)}
                    onClick={closeSheet}
                    className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span className="inline-flex items-center gap-3 min-w-0">
                      <Mail
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Email</span>
                    </span>
                    <span
                      className="text-xs font-mono truncate max-w-[180px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {sheetEmail.value}
                    </span>
                  </a>
                )}

                {sheetCopy && (
                  <button
                    type="button"
                    onClick={(e) => {
                      void handleCopyPrimaryFromRow(e, sheetContact);
                      closeSheet();
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span className="inline-flex items-center gap-3 min-w-0">
                      <Copy
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--text-secondary)" }}
                      />
                      <span>Copy {sheetCopy.label}</span>
                    </span>
                    <span
                      className="text-xs font-mono truncate max-w-[160px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {sheetCopy.value}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    handleRowCheckIn(e, sheetContact);
                    closeSheet();
                  }}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <CheckCircle2
                    className="w-4 h-4 shrink-0"
                    style={{ color: "var(--success)" }}
                  />
                  <span>Log Check-in Today</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    updateContact(sheetContact.id, {
                      favorite: !sheetContact.favorite,
                    });
                    pushToast(
                      sheetContact.favorite
                        ? `Removed ${sheetName} from favorites`
                        : `Added ${sheetName} to favorites`,
                      "success",
                    );
                    closeSheet();
                  }}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Star
                    className={`w-4 h-4 shrink-0 ${
                      sheetContact.favorite ? "fill-current" : ""
                    }`}
                    style={{
                      color: sheetContact.favorite
                        ? "var(--warning)"
                        : "var(--text-secondary)",
                    }}
                  />
                  <span>
                    {sheetContact.favorite
                      ? "Remove from Favorites"
                      : "Add to Favorites"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextArchived = !sheetContact.archived;
                    updateContact(sheetContact.id, { archived: nextArchived });
                    pushToast(
                      nextArchived
                        ? `Archived ${sheetName}`
                        : `Restored ${sheetName}`,
                    );
                    closeSheet();
                  }}
                  className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {sheetContact.archived ? (
                    <ArchiveRestore className="w-4 h-4 shrink-0" />
                  ) : (
                    <Archive className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {sheetContact.archived
                      ? "Restore from Archived"
                      : "Archive Contact"}
                  </span>
                </button>

                {confirmDeleteSheetContactId === sheetContact.id ? (
                  <div
                    className="rounded-xl border p-3 space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--danger)",
                    }}
                  >
                    <p
                      className="text-xs font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Delete {sheetName}? This cannot be undone.
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSheetContactId(null)}
                        className="flex-1 h-9 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteContact(sheetContact.id);
                          pushToast(`Deleted ${sheetName}`, "neutral");
                          closeSheet();
                        }}
                        className="flex-1 h-9 rounded-lg text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: "var(--danger)" }}
                      >
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteSheetContactId(sheetContact.id)
                    }
                    className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center gap-3 text-left text-sm font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--danger)",
                    }}
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    <span>Delete Contact</span>
                  </button>
                )}
              </div>
            )}
          </BottomSheet>
        );
      })()}
    </div>
  );
};
