import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Gift,
  Globe,
  Heart,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  Share2,
  Sparkles,
  Star,
  Tag,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  buildAddressMapsUrl,
  buildMailtoHref,
  buildSocialPlatformHref,
  buildTelHref,
  CHECKIN_CHANNEL_META,
  CLOSENESS_TIER_META,
  COMMON_TIME_ZONES,
  compressContactPhotoFile,
  CONTACT_SOCIAL_PLATFORM_META,
  formatContactAddressOneLine,
  formatLiveLocalTime,
  getContactDisplayName,
  getContactFreshness,
  getContactMessagingTargets,
  getEffectiveContactCadenceDays,
  getNextOccurrenceInfo,
  getPrimaryLabeledValue,
  inferInverseRelation,
  inferSocialPlatform,
} from "../../lib/contactUtils";
import {
  computeContactCrossViewBacklinks,
  type CrossViewBacklink,
} from "../../lib/crossViewBacklinks";
import { CONTACT_PHOTO_CHANGE_EVENT, contactPhotoDb } from "../../lib/db";
import type {
  ContactAddress,
  ContactCheckInChannel,
  ContactCheckInLog,
  ContactCircle,
  ContactClosenessTier,
  ContactCustomField,
  ContactLabeledValue,
  ContactRecord,
  ContactRelationshipLink,
  ContactSocialPlatform,
} from "../../types/contacts";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useBodyDraftSync } from "../../hooks/useBodyDraftSync";
import {
  useContactBodiesSearchCache,
  useContactContent,
  useListItemBodiesSearchCache,
  useNoteBodiesSearchCache,
} from "../../lib/bodyStore";
import { getTodayKey } from "../../utils/date";
import { TiptapEditor } from "../TiptapEditor";
import { ContactAvatar } from "./ContactAvatar";
import { InlineEditableText } from "./InlineEditableText";
import { MonthDayYearPicker } from "./MonthDayYearPicker";

export type ContactInspectorTab = "profile" | "activity" | "links";

type DetailSectionKey =
  | "phones"
  | "emails"
  | "social"
  | "addresses"
  | "birthday"
  | "anniversary"
  | "custom"
  | "timezone";

interface ContactInspectorProps {
  contact: ContactRecord;
  allContacts: ContactRecord[];
  circles: ContactCircle[];
  isMobileFullScreen?: boolean;
  onUpdate: (id: string, patch: Partial<ContactRecord>) => void;
  onDelete: (id: string) => void;
  onSelectContact: (id: string) => void;
  onAddCircle: (name: string, color: string) => ContactCircle;
  onJumpToCrossViewBacklink?: (backlink: CrossViewBacklink) => void;
  onClose: () => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

const QUICK_CIRCLE_COLORS = [
  "#be185d",
  "#b45309",
  "#3b6998",
  "#047857",
  "#4f46e5",
  "#0f766e",
];

const CHECKIN_CHANNELS: ContactCheckInChannel[] = [
  "call",
  "message",
  "email",
  "in-person",
  "video",
  "other",
];

const CADENCE_PRESETS = [7, 14, 30, 60, 90] as const;

const RELATION_PRESETS = [
  "Partner",
  "Spouse",
  "Sibling",
  "Parent",
  "Child",
  "Friend",
  "Coworker",
  "Mentor",
  "Mentee",
  "Client",
];

const SOCIAL_PLATFORMS: ContactSocialPlatform[] = [
  "instagram",
  "x",
  "linkedin",
  "telegram",
  "whatsapp",
  "discord",
  "github",
  "youtube",
  "website",
  "other",
];

function makeItemId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const ContactInspector: React.FC<ContactInspectorProps> = ({
  contact,
  allContacts,
  circles,
  isMobileFullScreen = false,
  onUpdate,
  onDelete,
  onSelectContact,
  onAddCircle,
  onJumpToCrossViewBacklink,
  onClose,
  onToast,
}) => {
  const { workspace } = useWorkspace();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const identityPopoverRef = useRef<HTMLDivElement>(null);
  const addDetailRef = useRef<HTMLDivElement>(null);
  const messageMenuRef = useRef<HTMLDivElement>(null);

  const [activeTab, setActiveTab] = useState<ContactInspectorTab>("profile");
  const [hasPhoto, setHasPhoto] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState("");
  const [newCircleName, setNewCircleName] = useState("");
  const [addingCircle, setAddingCircle] = useState(false);

  // Live clock tick for hero local time
  const [clockNow, setClockNow] = useState(() => new Date());
  useEffect(() => {
    if (!contact.timeZone) return;
    setClockNow(new Date());
    const timer = window.setInterval(() => setClockNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, [contact.timeZone]);

  // Inline Identity Edit Popover
  const [identityOpen, setIdentityOpen] = useState(false);
  const [idFirstName, setIdFirstName] = useState(contact.firstName);
  const [idLastName, setIdLastName] = useState(contact.lastName);
  const [idNickname, setIdNickname] = useState(contact.nickname || "");
  const [idJobTitle, setIdJobTitle] = useState(contact.jobTitle || "");
  const [idCompany, setIdCompany] = useState(contact.company || "");
  const [idTimeZone, setIdTimeZone] = useState(contact.timeZone || "");

  // Revealed empty detail sections (progressive disclosure)
  const [revealedDetails, setRevealedDetails] = useState<Set<DetailSectionKey>>(
    () => new Set(),
  );
  const [addDetailMenuOpen, setAddDetailMenuOpen] = useState(false);
  const [customCadenceDraft, setCustomCadenceDraft] = useState("");

  // Hero Message picker popover
  const [messageMenuOpen, setMessageMenuOpen] = useState(false);

  // Check-In log composer state
  const todayKey = getTodayKey();
  const [checkInDate, setCheckInDate] = useState(todayKey);
  const [checkInChannel, setCheckInChannel] =
    useState<ContactCheckInChannel>("call");
  const [checkInNote, setCheckInNote] = useState("");

  // Collapsible Referenced In state
  const [backlinksExpanded, setBacklinksExpanded] = useState(true);

  // Relationship quick-add form
  const [addingRel, setAddingRel] = useState(false);
  const [relTargetId, setRelTargetId] = useState("");
  const [relCustomName, setRelCustomName] = useState("");
  const [relRole, setRelRole] = useState("");
  const [relInverseRole, setRelInverseRole] = useState("");

  const { content: hydratedBioHtml, isLoading: bioLoading } =
    useContactContent(contact);

  const {
    draft: bioDraft,
    setDraft: setBioDraft,
    flushNow: flushBioDraft,
  } = useBodyDraftSync({
    entityId: contact.id,
    persistedContent: hydratedBioHtml,
    isLoading: bioLoading,
    onCommit: (id, nextHtml) => {
      onUpdate(id, { bioHtml: nextHtml });
    },
  });

  // Lazily index cross-view backlinks when Activity tab is active
  const entryBodyMap = useNoteBodiesSearchCache(activeTab === "activity");
  const listItemBodyMap = useListItemBodiesSearchCache(activeTab === "activity");
  const contactBodyMap = useContactBodiesSearchCache(activeTab === "activity");

  const crossViewBacklinks = useMemo(() => {
    if (activeTab !== "activity") return [];
    return computeContactCrossViewBacklinks({
      contact,
      workspace,
      entryBodyMap,
      listItemBodyMap,
      contactBodyMap,
    });
  }, [activeTab, contact, workspace, entryBodyMap, listItemBodyMap, contactBodyMap]);

  // Reset transient UI state on contact switch
  useEffect(() => {
    setConfirmDelete(false);
    setAddingRel(false);
    setRelTargetId("");
    setRelCustomName("");
    setRelRole("");
    setRelInverseRole("");
    setTagDraft("");
    setCheckInDate(getTodayKey());
    setCheckInNote("");
    setIdentityOpen(false);
    setAddDetailMenuOpen(false);
    setMessageMenuOpen(false);
    setRevealedDetails(new Set());
    setCustomCadenceDraft(
      contact.customCadenceDays ? String(contact.customCadenceDays) : "",
    );
  }, [contact.id, contact.customCadenceDays]);

  useEffect(() => {
    setIdFirstName(contact.firstName);
    setIdLastName(contact.lastName);
    setIdNickname(contact.nickname || "");
    setIdJobTitle(contact.jobTitle || "");
    setIdCompany(contact.company || "");
    setIdTimeZone(contact.timeZone || "");
  }, [
    contact.id,
    contact.firstName,
    contact.lastName,
    contact.nickname,
    contact.jobTitle,
    contact.company,
    contact.timeZone,
  ]);

  // Outside click handlers for popovers
  useEffect(() => {
    if (!identityOpen && !addDetailMenuOpen && !messageMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        identityOpen &&
        identityPopoverRef.current &&
        !identityPopoverRef.current.contains(target)
      ) {
        setIdentityOpen(false);
      }
      if (
        addDetailMenuOpen &&
        addDetailRef.current &&
        !addDetailRef.current.contains(target)
      ) {
        setAddDetailMenuOpen(false);
      }
      if (
        messageMenuOpen &&
        messageMenuRef.current &&
        !messageMenuRef.current.contains(target)
      ) {
        setMessageMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [identityOpen, addDetailMenuOpen, messageMenuOpen]);

  useEffect(() => {
    let active = true;
    const check = () => {
      void contactPhotoDb.getPhoto(contact.id).then((url) => {
        if (active) setHasPhoto(Boolean(url));
      });
    };
    check();
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ contactId?: string }>).detail;
      if (!detail?.contactId || detail.contactId === contact.id) {
        check();
      }
    };
    window.addEventListener(CONTACT_PHOTO_CHANGE_EVENT, handler);
    return () => {
      active = false;
      window.removeEventListener(CONTACT_PHOTO_CHANGE_EVENT, handler);
    };
  }, [contact.id]);

  const displayName = getContactDisplayName(contact);
  const freshness = useMemo(
    () => getContactFreshness(contact, todayKey),
    [contact, todayKey],
  );
  const effectiveCadenceDays = getEffectiveContactCadenceDays(contact);
  const tierDefaultDays = CLOSENESS_TIER_META[contact.closeness].cadenceDays;
  const liveLocalTime = useMemo(
    () => formatLiveLocalTime(contact.timeZone, clockNow),
    [contact.timeZone, clockNow],
  );

  const nextBday = useMemo(
    () => getNextOccurrenceInfo(contact.birthday, todayKey),
    [contact.birthday, todayKey],
  );
  const nextAnniv = useMemo(
    () => getNextOccurrenceInfo(contact.anniversary, todayKey),
    [contact.anniversary, todayKey],
  );

  const primaryPhone = useMemo(
    () => getPrimaryLabeledValue(contact.phones),
    [contact.phones],
  );
  const primaryEmail = useMemo(
    () => getPrimaryLabeledValue(contact.emails),
    [contact.emails],
  );
  const messagingTargets = useMemo(
    () => getContactMessagingTargets(contact),
    [contact],
  );

  const checkInLogs = useMemo(() => {
    const logs = contact.checkInLogs ?? [];
    return [...logs].sort((a, b) => {
      const d = b.date.localeCompare(a.date);
      if (d !== 0) return d;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [contact.checkInLogs]);

  const contactsById = useMemo(
    () => new Map(allContacts.map((c) => [c.id, c])),
    [allContacts],
  );

  const otherContacts = useMemo(
    () =>
      allContacts
        .filter((c) => c.id !== contact.id && !c.archived)
        .sort((a, b) =>
          getContactDisplayName(a).localeCompare(getContactDisplayName(b)),
        ),
    [allContacts, contact.id],
  );

  const handleCopy = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      onToast(`Copied ${label}`, "success");
      window.setTimeout(
        () => setCopiedId((prev) => (prev === key ? null : prev)),
        1600,
      );
    } catch {
      onToast("Copy failed", "error");
    }
  };

  const handleSaveIdentityPopover = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdate(contact.id, {
      firstName: idFirstName.trim(),
      lastName: idLastName.trim(),
      nickname: idNickname.trim() || undefined,
      jobTitle: idJobTitle.trim() || undefined,
      company: idCompany.trim() || undefined,
      timeZone: idTimeZone.trim() || undefined,
    });
    setIdentityOpen(false);
    onToast("Profile updated", "success");
  };

  // Instant Quick Check-In (Q15: keep instant call log with no prompt)
  const handleQuickCheckIn = () => {
    const entry: ContactCheckInLog = {
      id: makeItemId("chk"),
      date: todayKey,
      channel: "call",
      note: "Quick check-in logged",
      createdAt: new Date().toISOString(),
    };
    const nextLast =
      !contact.lastContactedAt || todayKey >= contact.lastContactedAt
        ? todayKey
        : contact.lastContactedAt;
    onUpdate(contact.id, {
      lastContactedAt: nextLast,
      checkInLogs: [entry, ...(contact.checkInLogs ?? [])],
    });
    onToast(`Logged check-in for ${displayName}`, "success");
  };

  const handleSubmitCheckInLog = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = checkInNote.trim();
    const dateVal = checkInDate || todayKey;
    const entry: ContactCheckInLog = {
      id: makeItemId("chk"),
      date: dateVal,
      channel: checkInChannel,
      note: trimmed || `${CHECKIN_CHANNEL_META[checkInChannel].label} check-in`,
      createdAt: new Date().toISOString(),
    };
    const nextLast =
      !contact.lastContactedAt || dateVal >= contact.lastContactedAt
        ? dateVal
        : contact.lastContactedAt;
    onUpdate(contact.id, {
      lastContactedAt: nextLast,
      checkInLogs: [entry, ...(contact.checkInLogs ?? [])],
    });
    setCheckInNote("");
    onToast("Check-in saved", "success");
  };

  // Q7: When deleting a check-in log entry, recalculate lastContactedAt from latest remaining log (or null)
  const handleDeleteCheckInLog = (logId: string) => {
    const nextLogs = (contact.checkInLogs ?? []).filter((l) => l.id !== logId);
    const latestRemaining =
      nextLogs.length > 0
        ? nextLogs.reduce<string>(
            (max, l) => (l.date > max ? l.date : max),
            nextLogs[0].date,
          )
        : null;
    onUpdate(contact.id, {
      checkInLogs: nextLogs,
      lastContactedAt: latestRemaining,
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressContactPhotoFile(file);
      await contactPhotoDb.savePhoto(contact.id, compressed);
      onUpdate(contact.id, { hasLocalPhoto: true });
      onToast("Photo saved (syncs across devices)", "success");
    } catch {
      onToast("Could not process image file", "error");
    } finally {
      e.target.value = "";
    }
  };

  const handleRemovePhoto = async () => {
    await contactPhotoDb.deletePhoto(contact.id);
    onUpdate(contact.id, { hasLocalPhoto: false });
    onToast("Removed photo");
  };

  const toggleCircle = (circleId: string) => {
    const exists = contact.circleIds.includes(circleId);
    onUpdate(contact.id, {
      circleIds: exists
        ? contact.circleIds.filter((id) => id !== circleId)
        : [...contact.circleIds, circleId],
    });
  };

  const handleCreateQuickCircle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCircleName.trim();
    if (!trimmed) return;
    const color =
      QUICK_CIRCLE_COLORS[circles.length % QUICK_CIRCLE_COLORS.length];
    const created = onAddCircle(trimmed, color);
    onUpdate(contact.id, { circleIds: [...contact.circleIds, created.id] });
    setNewCircleName("");
    setAddingCircle(false);
    onToast(`Added to circle "${created.name}"`, "success");
  };

  const handleAddTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tagDraft.trim().toLowerCase().replace(/^#/, "");
    if (!clean) return;
    if (!contact.tags.includes(clean)) {
      onUpdate(contact.id, { tags: [...contact.tags, clean] });
    }
    setTagDraft("");
  };

  const updateLabeledList = (
    key: "phones" | "emails" | "socialHandles",
    nextList: ContactLabeledValue[],
  ) => {
    onUpdate(contact.id, { [key]: nextList });
  };

  const handleAddPhone = () => {
    setRevealedDetails((prev) => new Set(prev).add("phones"));
    const item: ContactLabeledValue = {
      id: makeItemId("tel"),
      label: contact.phones.length === 0 ? "Mobile" : "Work",
      value: "",
      isPrimary: contact.phones.length === 0,
    };
    updateLabeledList("phones", [...contact.phones, item]);
  };

  const handleAddEmail = () => {
    setRevealedDetails((prev) => new Set(prev).add("emails"));
    const item: ContactLabeledValue = {
      id: makeItemId("mail"),
      label: contact.emails.length === 0 ? "Personal" : "Work",
      value: "",
      isPrimary: contact.emails.length === 0,
    };
    updateLabeledList("emails", [...contact.emails, item]);
  };

  const handleAddSocial = () => {
    setRevealedDetails((prev) => new Set(prev).add("social"));
    const item: ContactLabeledValue = {
      id: makeItemId("soc"),
      label: "Instagram",
      platform: "instagram",
      value: "",
    };
    updateLabeledList("socialHandles", [...contact.socialHandles, item]);
  };

  const handleAddAddress = () => {
    setRevealedDetails((prev) => new Set(prev).add("addresses"));
    const next: ContactAddress = {
      id: makeItemId("adr"),
      label: contact.addresses.length === 0 ? "Home" : "Work",
      street: "",
      city: "",
      region: "",
      postalCode: "",
      country: "",
      isPrimary: contact.addresses.length === 0,
    };
    onUpdate(contact.id, { addresses: [...contact.addresses, next] });
  };

  const handleAddCustomField = () => {
    setRevealedDetails((prev) => new Set(prev).add("custom"));
    const next: ContactCustomField = {
      id: makeItemId("cf"),
      key: "Note",
      value: "",
    };
    onUpdate(contact.id, { customFields: [...contact.customFields, next] });
  };

  const handleRevealDetail = (kind: DetailSectionKey) => {
    setAddDetailMenuOpen(false);
    if (kind === "phones") {
      handleAddPhone();
      return;
    }
    if (kind === "emails") {
      handleAddEmail();
      return;
    }
    if (kind === "social") {
      handleAddSocial();
      return;
    }
    if (kind === "addresses") {
      handleAddAddress();
      return;
    }
    if (kind === "custom") {
      handleAddCustomField();
      return;
    }
    setRevealedDetails((prev) => new Set(prev).add(kind));
  };

  const handleAddRelationship = (e: React.FormEvent) => {
    e.preventDefault();
    const role = relRole.trim() || "Connected";
    const target = relTargetId ? contactsById.get(relTargetId) : undefined;
    const name = target ? getContactDisplayName(target) : relCustomName.trim();
    if (!name) return;
    const inverse = relInverseRole.trim() || inferInverseRelation(role);
    const link: ContactRelationshipLink = {
      id: makeItemId("rel"),
      targetContactId: target?.id,
      targetName: name,
      relation: role,
      inverseRelation: inverse,
    };
    // WorkspaceContext.updateContact automatically creates the reciprocal inverse link on `target`
    onUpdate(contact.id, {
      relationships: [...contact.relationships, link],
    });
    setRelTargetId("");
    setRelCustomName("");
    setRelRole("");
    setRelInverseRole("");
    setAddingRel(false);
    onToast(
      target
        ? `Linked ${name} (reciprocal link created)`
        : `Linked ${name}`,
      "success",
    );
  };

  const freshnessColor =
    freshness.status === "overdue"
      ? "var(--danger)"
      : freshness.status === "due-soon"
        ? "var(--warning)"
        : freshness.status === "fresh"
          ? "var(--success)"
          : "var(--text-muted)";

  const showPhones =
    contact.phones.length > 0 || revealedDetails.has("phones");
  const showEmails =
    contact.emails.length > 0 || revealedDetails.has("emails");
  const showSocial =
    contact.socialHandles.length > 0 || revealedDetails.has("social");
  const showAddresses =
    contact.addresses.length > 0 || revealedDetails.has("addresses");
  const showBirthday =
    Boolean(contact.birthday) || revealedDetails.has("birthday");
  const showAnniversary =
    Boolean(contact.anniversary) || revealedDetails.has("anniversary");
  const showTimezone =
    Boolean(contact.timeZone) || revealedDetails.has("timezone");
  const showCustom =
    contact.customFields.length > 0 || revealedDetails.has("custom");

  const hasAnyVisibleDetails =
    showPhones ||
    showEmails ||
    showSocial ||
    showAddresses ||
    showBirthday ||
    showAnniversary ||
    showTimezone ||
    showCustom;

  const roleCompanyLine = [contact.jobTitle, contact.company]
    .filter((s) => Boolean(s && s.trim()))
    .join(" · ");

  return (
    <div
      className="h-full flex flex-col min-h-0"
      style={{
        backgroundColor: "var(--bg-elevated)",
        color: "var(--text-primary)",
      }}
    >
      {/* Top Bar */}
      <div
        className="px-4 h-12 flex items-center justify-between gap-2 border-b shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {isMobileFullScreen ? (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] -ml-1.5 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Contacts</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: freshnessColor }}
              />
              <span
                className="truncate font-medium tabular-nums"
                style={{ color: freshnessColor }}
              >
                {freshness.label}
              </span>
              {contact.archived && (
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  · Archived
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              const nextArchived = !contact.archived;
              onUpdate(contact.id, { archived: nextArchived });
              onToast(
                nextArchived
                  ? `Archived ${displayName}`
                  : `Restored ${displayName}`,
              );
            }}
            className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
            style={{
              color: contact.archived ? "var(--accent)" : "var(--text-muted)",
            }}
            title={contact.archived ? "Restore from Archived" : "Archive contact"}
            aria-label={
              contact.archived ? "Restore from Archived" : "Archive contact"
            }
          >
            {contact.archived ? (
              <ArchiveRestore className="w-4 h-4" />
            ) : (
              <Archive className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdate(contact.id, { favorite: !contact.favorite })
            }
            className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
            style={{
              color: contact.favorite ? "#eab308" : "var(--text-muted)",
            }}
            title={
              contact.favorite ? "Remove from Favorites" : "Add to Favorites"
            }
            aria-label={
              contact.favorite ? "Remove from Favorites" : "Add to Favorites"
            }
          >
            <Star
              className="w-4 h-4"
              fill={contact.favorite ? "currentColor" : "none"}
            />
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1 ml-0.5">
              <button
                type="button"
                onClick={() => onDelete(contact.id)}
                className="h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--danger)",
                  color: "#ffffff",
                }}
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-7 px-2 rounded-lg text-[11px] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              title="Delete contact"
              aria-label="Delete contact"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {!isMobileFullScreen && (
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
              style={{ color: "var(--text-muted)" }}
              title="Close inspector"
              aria-label="Close inspector"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {/* Left-Aligned Editorial Hero */}
        <div
          className="px-5 pt-5 pb-4 border-b relative"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-start gap-4">
            {/* Avatar + Upload */}
            <div className="relative group shrink-0">
              <ContactAvatar contact={contact} size="xl" />
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full border flex items-center justify-center shadow-sm cursor-pointer transition-transform hover:scale-105"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                title="Upload compressed photo"
                aria-label="Upload contact photo"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              {hasPhoto && (
                <button
                  type="button"
                  onClick={() => void handleRemovePhoto()}
                  className="absolute -top-1 -right-1 w-5 h-5 rounded-full border flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--danger)",
                  }}
                  title="Remove photo"
                  aria-label="Remove photo"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Identity Typography & Popover Trigger */}
            <div className="flex-1 min-w-0" ref={identityPopoverRef}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-bold tracking-tight leading-snug truncate">
                    {displayName}
                  </h2>
                  {roleCompanyLine ? (
                    <p
                      className="text-[13px] truncate mt-0.5"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {roleCompanyLine}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIdentityOpen(true)}
                      className="text-xs mt-0.5 hover:underline cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Add role or company…
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIdentityOpen((v) => !v)}
                  className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                  style={{
                    borderColor: identityOpen
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: identityOpen
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                  aria-expanded={identityOpen}
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
              </div>

              {/* Quiet Unboxed Typographic Metadata Line (Q13 Live Local Time included) */}
              <div
                className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: "var(--text-secondary)" }}>
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        CLOSENESS_TIER_META[contact.closeness].color,
                    }}
                  />
                  {CLOSENESS_TIER_META[contact.closeness].label}
                </span>
                <span aria-hidden="true">·</span>
                <span style={{ color: freshnessColor }}>{freshness.label}</span>
                {liveLocalTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span
                      className="inline-flex items-center gap-1 font-medium"
                      style={{ color: "var(--text-secondary)" }}
                      title={`Local time (${contact.timeZone})`}
                    >
                      <Clock className="w-3 h-3 opacity-75" />
                      <span>
                        {liveLocalTime.timeText} {liveLocalTime.zoneAbbr}
                      </span>
                    </span>
                  </>
                )}
                {contact.nickname && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>“{contact.nickname}”</span>
                  </>
                )}
              </div>

              {/* Inline Identity Edit Popover (Q9) */}
              {identityOpen && (
                <form
                  onSubmit={handleSaveIdentityPopover}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setIdentityOpen(false);
                    }
                  }}
                  className="mt-3 p-3.5 rounded-xl border space-y-2.5 shadow-lg"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Edit Identity
                    </span>
                    <button
                      type="button"
                      onClick={() => setIdentityOpen(false)}
                      className="p-1 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                      aria-label="Close edit popover"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        className="block text-[10px] font-medium mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        First Name
                      </label>
                      <input
                        type="text"
                        value={idFirstName}
                        onChange={(e) => setIdFirstName(e.target.value)}
                        autoFocus
                        placeholder="First"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </div>
                    <div>
                      <label
                        className="block text-[10px] font-medium mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Last Name
                      </label>
                      <input
                        type="text"
                        value={idLastName}
                        onChange={(e) => setIdLastName(e.target.value)}
                        placeholder="Last"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        className="block text-[10px] font-medium mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Role / Title
                      </label>
                      <input
                        type="text"
                        value={idJobTitle}
                        onChange={(e) => setIdJobTitle(e.target.value)}
                        placeholder="e.g. Designer"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </div>
                    <div>
                      <label
                        className="block text-[10px] font-medium mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Company
                      </label>
                      <input
                        type="text"
                        value={idCompany}
                        onChange={(e) => setIdCompany(e.target.value)}
                        placeholder="e.g. Studio"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        className="block text-[10px] font-medium mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Nickname
                      </label>
                      <input
                        type="text"
                        value={idNickname}
                        onChange={(e) => setIdNickname(e.target.value)}
                        placeholder="Optional"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </div>
                    <div>
                      <label
                        className="block text-[10px] font-medium mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Time Zone
                      </label>
                      <select
                        value={idTimeZone}
                        onChange={(e) => setIdTimeZone(e.target.value)}
                        className="w-full h-8 px-2 rounded-lg border text-xs outline-none focus:border-[var(--accent)] cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <option value="">None</option>
                        {COMMON_TIME_ZONES.map((tz) => (
                          <option key={tz.value} value={tz.value}>
                            {tz.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIdentityOpen(false)}
                      className="h-7 px-2.5 rounded-lg text-xs hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="h-7 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Save
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Desktop Quick Communication Bar (Q19: Call, Message, Email, Quick Check-In) */}
          {!isMobileFullScreen && (
            <div className="mt-4 grid grid-cols-4 gap-2">
              {primaryPhone ? (
                <a
                  href={buildTelHref(primaryPhone.value)}
                  className="h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] transition-colors"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  title={`Call ${primaryPhone.value}`}
                >
                  <Phone
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>Call</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 opacity-40"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>Call</span>
                </button>
              )}

              {/* Message (SMS / WhatsApp / Telegram) */}
              <div className="relative" ref={messageMenuRef}>
                {messagingTargets.length === 0 ? (
                  <button
                    type="button"
                    disabled
                    className="w-full h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 opacity-40"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Message</span>
                  </button>
                ) : messagingTargets.length === 1 ? (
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
                    className="w-full h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] transition-colors"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                    title={`${messagingTargets[0].label}: ${messagingTargets[0].display}`}
                  >
                    <MessageCircle
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span>{messagingTargets[0].label}</span>
                  </a>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setMessageMenuOpen((v) => !v)}
                      className="w-full h-9 px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1 hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                      style={{
                        borderColor: messageMenuOpen
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <MessageCircle
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span>Message</span>
                    </button>
                    {messageMenuOpen && (
                      <div
                        className="absolute left-0 top-full mt-1.5 w-48 rounded-xl border p-1 shadow-xl z-30"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {messagingTargets.map((t) => (
                          <a
                            key={t.id}
                            href={t.href}
                            target={t.channel === "sms" ? undefined : "_blank"}
                            rel={
                              t.channel === "sms"
                                ? undefined
                                : "noopener noreferrer"
                            }
                            onClick={() => setMessageMenuOpen(false)}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs hover:bg-[var(--bg-surface-subtle)]"
                          >
                            <span className="font-medium">{t.label}</span>
                            <span
                              className="text-[11px] truncate max-w-[96px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {t.display}
                            </span>
                          </a>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              {primaryEmail ? (
                <a
                  href={buildMailtoHref(primaryEmail.value)}
                  className="h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] transition-colors"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  title={`Email ${primaryEmail.value}`}
                >
                  <Mail
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>Email</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 opacity-40"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  <span>Email</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleQuickCheckIn}
                className="h-9 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
                title="Log an instant check-in today"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Check-In</span>
              </button>
            </div>
          )}
        </div>

        {/* Clean 3-Tab Underline Switcher */}
        <div
          className="px-5 flex items-center gap-5 border-b sticky top-0 z-10"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {(
            [
              { id: "profile", label: "Profile" },
              {
                id: "activity",
                label: "Activity",
                count: checkInLogs.length,
              },
              {
                id: "links",
                label: "Links",
                count: contact.relationships.length,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-2.5 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active ? "" : "hover:text-[var(--text-primary)]"
                }`}
                style={{
                  color: active ? "var(--text-primary)" : "var(--text-muted)",
                }}
              >
                <span>{tab.label}</span>
                {"count" in tab && tab.count > 0 && (
                  <span
                    className="text-[11px] tabular-nums"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {tab.count}
                  </span>
                )}
                {active && (
                  <span
                    className="absolute bottom-0 inset-x-0 h-[2px] rounded-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="p-5 space-y-6 pb-8">
          {/* ============================================================== */}
          {/* TAB 1: PROFILE                                                 */}
          {/* ============================================================== */}
          {activeTab === "profile" && (
            <>
              {/* Relationship Cadence & Last Contacted */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Closeness &amp; Cadence
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate(contact.id, {
                        cadencePaused: !contact.cadencePaused,
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                    style={{
                      color: contact.cadencePaused
                        ? "var(--accent)"
                        : "var(--text-muted)",
                    }}
                    title="Pause or resume Catch-Up reminders for this contact"
                  >
                    {contact.cadencePaused ? (
                      <>
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Resume reminders</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-3.5 h-3.5" />
                        <span>Pause reminders</span>
                      </>
                    )}
                  </button>
                </div>

                {/* 4-tier selector */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      "inner",
                      "close",
                      "regular",
                      "acquaintance",
                    ] as ContactClosenessTier[]
                  ).map((tier) => {
                    const meta = CLOSENESS_TIER_META[tier];
                    const active = contact.closeness === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() =>
                          onUpdate(contact.id, { closeness: tier })
                        }
                        className="px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-surface-subtle)"
                            : "var(--bg-surface)",
                          borderColor: active
                            ? meta.color
                            : "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: meta.color }}
                          />
                          <span className="text-xs font-semibold truncate">
                            {meta.label}
                          </span>
                        </div>
                        <div
                          className="text-[11px] tabular-nums mt-0.5 pl-3.5"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {meta.cadenceDays}d
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Per-contact cadence override & Last contacted row */}
                <div
                  className="p-3.5 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span style={{ color: "var(--text-secondary)" }}>
                        Check-in interval
                      </span>
                      <span
                        className="font-medium tabular-nums"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {contact.cadencePaused
                          ? "Paused"
                          : contact.customCadenceDays
                            ? `Every ${effectiveCadenceDays} days (custom)`
                            : `Every ${tierDefaultDays} days (tier default)`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCustomCadenceDraft("");
                          onUpdate(contact.id, { customCadenceDays: null });
                        }}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-medium tabular-nums transition-colors cursor-pointer"
                        style={{
                          backgroundColor: !contact.customCadenceDays
                            ? "var(--accent-soft)"
                            : "transparent",
                          borderColor: !contact.customCadenceDays
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: !contact.customCadenceDays
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        Default ({tierDefaultDays}d)
                      </button>
                      {CADENCE_PRESETS.map((days) => {
                        const selected = contact.customCadenceDays === days;
                        return (
                          <button
                            key={days}
                            type="button"
                            onClick={() => {
                              setCustomCadenceDraft(String(days));
                              onUpdate(contact.id, { customCadenceDays: days });
                            }}
                            className="h-7 px-2 rounded-lg border text-[11px] font-medium tabular-nums transition-colors cursor-pointer"
                            style={{
                              backgroundColor: selected
                                ? "var(--accent-soft)"
                                : "transparent",
                              borderColor: selected
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: selected
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {days}d
                          </button>
                        );
                      })}
                      <input
                        type="number"
                        min={1}
                        max={730}
                        value={customCadenceDraft}
                        onChange={(e) => setCustomCadenceDraft(e.target.value)}
                        onBlur={() => {
                          const num = Number(customCadenceDraft.trim());
                          if (
                            customCadenceDraft.trim() &&
                            Number.isFinite(num) &&
                            num >= 1
                          ) {
                            onUpdate(contact.id, {
                              customCadenceDays: Math.min(730, Math.round(num)),
                            });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            (e.target as HTMLInputElement).blur();
                          }
                        }}
                        placeholder="Custom d"
                        aria-label="Custom cadence days"
                        className="h-7 w-20 px-2 rounded-lg border text-[11px] tabular-nums outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </div>
                  </div>

                  <div
                    className="pt-2.5 border-t flex items-center justify-between gap-2 flex-wrap"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex items-center gap-1.5 text-xs">
                      <Calendar
                        className="w-3.5 h-3.5"
                        style={{ color: "var(--text-muted)" }}
                      />
                      <span style={{ color: "var(--text-secondary)" }}>
                        Last contacted
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        value={contact.lastContactedAt || ""}
                        max={todayKey}
                        onChange={(e) =>
                          onUpdate(contact.id, {
                            lastContactedAt: e.target.value || null,
                          })
                        }
                        className="h-8 px-2 rounded-lg border text-xs tabular-nums outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate(contact.id, { lastContactedAt: todayKey })
                        }
                        className="h-8 px-2.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        Today
                      </button>
                      {contact.lastContactedAt && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdate(contact.id, { lastContactedAt: null })
                          }
                          className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          title="Clear last contacted"
                          aria-label="Clear last contacted"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </section>

              {/* Contact Details — Only Populated / Requested Fields + "+ Add detail" Menu (Q10) */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Contact Details
                  </h3>
                  <div className="relative" ref={addDetailRef}>
                    <button
                      type="button"
                      onClick={() => setAddDetailMenuOpen((v) => !v)}
                      className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                      style={{
                        borderColor: addDetailMenuOpen
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: "var(--accent)",
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add detail</span>
                    </button>

                    {addDetailMenuOpen && (
                      <div
                        className="absolute right-0 top-full mt-1.5 w-48 rounded-xl border p-1 shadow-xl z-30"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {(
                          [
                            {
                              id: "phones",
                              label: "Phone number",
                              icon: Phone,
                            },
                            {
                              id: "emails",
                              label: "Email address",
                              icon: Mail,
                            },
                            {
                              id: "social",
                              label: "Social / Messaging",
                              icon: Share2,
                            },
                            {
                              id: "addresses",
                              label: "Street address",
                              icon: MapPin,
                            },
                            {
                              id: "birthday",
                              label: "Birthday",
                              icon: Gift,
                              hide: showBirthday,
                            },
                            {
                              id: "anniversary",
                              label: "Anniversary",
                              icon: Heart,
                              hide: showAnniversary,
                            },
                            {
                              id: "timezone",
                              label: "Time zone",
                              icon: Globe,
                              hide: showTimezone,
                            },
                            {
                              id: "custom",
                              label: "Custom field",
                              icon: Sparkles,
                            },
                          ] as const
                        )
                          .filter((item) => !("hide" in item && item.hide))
                          .map((item) => {
                            const Icon = item.icon;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => handleRevealDetail(item.id)}
                                className="w-full px-2.5 py-2 rounded-lg text-xs text-left flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              >
                                <Icon
                                  className="w-3.5 h-3.5 shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                />
                                <span>{item.label}</span>
                              </button>
                            );
                          })}
                      </div>
                    )}
                  </div>
                </div>

                {!hasAnyVisibleDetails ? (
                  <div
                    className="p-4 rounded-xl border text-center space-y-2"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <p
                      className="text-xs"
                      style={{ color: "var(--text-muted)" }}
                    >
                      No phones, emails, social handles, or milestones added yet.
                    </p>
                    <div className="flex items-center justify-center flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={handleAddPhone}
                        className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <Phone className="w-3 h-3" />
                        <span>Phone</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddEmail}
                        className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <Mail className="w-3 h-3" />
                        <span>Email</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddSocial}
                        className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Social</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRevealDetail("birthday")}
                        className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <Gift className="w-3 h-3" />
                        <span>Birthday</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    className="rounded-xl border divide-y"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      ["--tw-divide-color" as any]: "var(--border-subtle)",
                    }}
                  >
                    {/* Phones */}
                    {showPhones && (
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Phone className="w-3 h-3" />
                            <span>Phone</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleAddPhone}
                            className="text-[11px] font-medium hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            + Add
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {contact.phones.map((row) => (
                            <div
                              key={row.id}
                              className="flex items-center gap-1.5 rounded-lg px-2 py-1"
                              style={{
                                backgroundColor: "var(--bg-surface-subtle)",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  updateLabeledList(
                                    "phones",
                                    contact.phones.map((r) => ({
                                      ...r,
                                      isPrimary: r.id === row.id,
                                    })),
                                  )
                                }
                                title={
                                  row.isPrimary
                                    ? "Primary phone"
                                    : "Set as primary"
                                }
                                className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                style={{
                                  color: row.isPrimary
                                    ? "#eab308"
                                    : "var(--text-muted)",
                                }}
                              >
                                <Star
                                  className="w-3 h-3"
                                  fill={row.isPrimary ? "currentColor" : "none"}
                                />
                              </button>
                              <div className="w-20 shrink-0">
                                <InlineEditableText
                                  value={row.label}
                                  onCommit={(next) =>
                                    updateLabeledList(
                                      "phones",
                                      contact.phones.map((r) =>
                                        r.id === row.id
                                          ? { ...r, label: next }
                                          : r,
                                      ),
                                    )
                                  }
                                  placeholder="Label"
                                  className="text-[11px] font-medium"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <InlineEditableText
                                  value={row.value}
                                  onCommit={(next) =>
                                    updateLabeledList(
                                      "phones",
                                      contact.phones.map((r) =>
                                        r.id === row.id
                                          ? { ...r, value: next }
                                          : r,
                                      ),
                                    )
                                  }
                                  placeholder="+1 (555) 012-3456"
                                  mono
                                  className="text-xs"
                                />
                              </div>
                              {row.value.trim() && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopy(
                                        row.id,
                                        row.value,
                                        row.label || "Phone",
                                      )
                                    }
                                    className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                    style={{ color: "var(--text-muted)" }}
                                    title="Copy"
                                  >
                                    {copiedId === row.id ? (
                                      <Check
                                        className="w-3.5 h-3.5"
                                        style={{ color: "var(--success)" }}
                                      />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <a
                                    href={buildTelHref(row.value)}
                                    className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)]"
                                    style={{ color: "var(--accent)" }}
                                    title={`Call ${row.value}`}
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  updateLabeledList(
                                    "phones",
                                    contact.phones.filter(
                                      (r) => r.id !== row.id,
                                    ),
                                  )
                                }
                                className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                style={{ color: "var(--text-muted)" }}
                                aria-label="Remove phone"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Emails */}
                    {showEmails && (
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Mail className="w-3 h-3" />
                            <span>Email</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleAddEmail}
                            className="text-[11px] font-medium hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            + Add
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {contact.emails.map((row) => (
                            <div
                              key={row.id}
                              className="flex items-center gap-1.5 rounded-lg px-2 py-1"
                              style={{
                                backgroundColor: "var(--bg-surface-subtle)",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  updateLabeledList(
                                    "emails",
                                    contact.emails.map((r) => ({
                                      ...r,
                                      isPrimary: r.id === row.id,
                                    })),
                                  )
                                }
                                title={
                                  row.isPrimary
                                    ? "Primary email"
                                    : "Set as primary"
                                }
                                className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                style={{
                                  color: row.isPrimary
                                    ? "#eab308"
                                    : "var(--text-muted)",
                                }}
                              >
                                <Star
                                  className="w-3 h-3"
                                  fill={row.isPrimary ? "currentColor" : "none"}
                                />
                              </button>
                              <div className="w-20 shrink-0">
                                <InlineEditableText
                                  value={row.label}
                                  onCommit={(next) =>
                                    updateLabeledList(
                                      "emails",
                                      contact.emails.map((r) =>
                                        r.id === row.id
                                          ? { ...r, label: next }
                                          : r,
                                      ),
                                    )
                                  }
                                  placeholder="Label"
                                  className="text-[11px] font-medium"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <InlineEditableText
                                  value={row.value}
                                  onCommit={(next) =>
                                    updateLabeledList(
                                      "emails",
                                      contact.emails.map((r) =>
                                        r.id === row.id
                                          ? { ...r, value: next }
                                          : r,
                                      ),
                                    )
                                  }
                                  placeholder="name@example.com"
                                  className="text-xs"
                                />
                              </div>
                              {row.value.trim() && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopy(
                                        row.id,
                                        row.value,
                                        row.label || "Email",
                                      )
                                    }
                                    className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                    style={{ color: "var(--text-muted)" }}
                                    title="Copy"
                                  >
                                    {copiedId === row.id ? (
                                      <Check
                                        className="w-3.5 h-3.5"
                                        style={{ color: "var(--success)" }}
                                      />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <a
                                    href={buildMailtoHref(row.value)}
                                    className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)]"
                                    style={{ color: "var(--accent)" }}
                                    title={`Email ${row.value}`}
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  updateLabeledList(
                                    "emails",
                                    contact.emails.filter(
                                      (r) => r.id !== row.id,
                                    ),
                                  )
                                }
                                className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                style={{ color: "var(--text-muted)" }}
                                aria-label="Remove email"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Social & Messaging Handles with Platform Picker + Auto Clickable URLs (Q11) */}
                    {showSocial && (
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Share2 className="w-3 h-3" />
                            <span>Social &amp; Messaging</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleAddSocial}
                            className="text-[11px] font-medium hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            + Add
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {contact.socialHandles.map((row) => {
                            const platform = inferSocialPlatform(row);
                            const meta = CONTACT_SOCIAL_PLATFORM_META[platform];
                            const launchHref = buildSocialPlatformHref({
                              ...row,
                              platform,
                            });

                            return (
                              <div
                                key={row.id}
                                className="flex items-center gap-1.5 rounded-lg px-2 py-1"
                                style={{
                                  backgroundColor: "var(--bg-surface-subtle)",
                                }}
                              >
                                <select
                                  value={platform}
                                  onChange={(e) => {
                                    const nextPlatform = e.target
                                      .value as ContactSocialPlatform;
                                    const nextMeta =
                                      CONTACT_SOCIAL_PLATFORM_META[
                                        nextPlatform
                                      ];
                                    updateLabeledList(
                                      "socialHandles",
                                      contact.socialHandles.map((r) =>
                                        r.id === row.id
                                          ? {
                                              ...r,
                                              platform: nextPlatform,
                                              label: nextMeta.label,
                                            }
                                          : r,
                                      ),
                                    );
                                  }}
                                  aria-label="Social platform"
                                  className="h-7 w-28 shrink-0 px-1.5 rounded-md border text-[11px] font-medium outline-none focus:border-[var(--accent)] cursor-pointer"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  {SOCIAL_PLATFORMS.map((p) => (
                                    <option key={p} value={p}>
                                      {CONTACT_SOCIAL_PLATFORM_META[p].label}
                                    </option>
                                  ))}
                                </select>

                                <div className="flex-1 min-w-0">
                                  <InlineEditableText
                                    value={row.value}
                                    onCommit={(next) =>
                                      updateLabeledList(
                                        "socialHandles",
                                        contact.socialHandles.map((r) =>
                                          r.id === row.id
                                            ? {
                                                ...r,
                                                platform,
                                                label: meta.label,
                                                value: next,
                                              }
                                            : r,
                                        ),
                                      )
                                    }
                                    placeholder={meta.placeholder}
                                    className="text-xs"
                                  />
                                </div>

                                {row.value.trim() && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopy(
                                          row.id,
                                          launchHref || row.value,
                                          meta.label,
                                        )
                                      }
                                      className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                      style={{ color: "var(--text-muted)" }}
                                      title="Copy"
                                    >
                                      {copiedId === row.id ? (
                                        <Check
                                          className="w-3.5 h-3.5"
                                          style={{ color: "var(--success)" }}
                                        />
                                      ) : (
                                        <Copy className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    {launchHref && (
                                      <a
                                        href={launchHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)]"
                                        style={{ color: "var(--accent)" }}
                                        title={`Open ${launchHref}`}
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                    )}
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateLabeledList(
                                      "socialHandles",
                                      contact.socialHandles.filter(
                                        (r) => r.id !== row.id,
                                      ),
                                    )
                                  }
                                  className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                  style={{ color: "var(--text-muted)" }}
                                  aria-label="Remove social handle"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Addresses */}
                    {showAddresses && (
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <MapPin className="w-3 h-3" />
                            <span>Address</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleAddAddress}
                            className="text-[11px] font-medium hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            + Add
                          </button>
                        </div>
                        <div className="space-y-2">
                          {contact.addresses.map((addr) => {
                            const oneLine = formatContactAddressOneLine(addr);
                            const updateAddr = (patch: Partial<ContactAddress>) =>
                              onUpdate(contact.id, {
                                addresses: contact.addresses.map((a) =>
                                  a.id === addr.id ? { ...a, ...patch } : a,
                                ),
                              });

                            return (
                              <div
                                key={addr.id}
                                className="p-2.5 rounded-lg space-y-1.5"
                                style={{
                                  backgroundColor: "var(--bg-surface-subtle)",
                                }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="w-24">
                                    <InlineEditableText
                                      value={addr.label}
                                      onCommit={(next) =>
                                        updateAddr({ label: next })
                                      }
                                      placeholder="Home"
                                      className="text-[11px] font-semibold"
                                    />
                                  </div>
                                  <div className="flex items-center gap-1">
                                    {oneLine && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleCopy(
                                              addr.id,
                                              oneLine,
                                              "Address",
                                            )
                                          }
                                          className="h-7 w-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                          style={{
                                            color: "var(--text-muted)",
                                          }}
                                          title="Copy address"
                                        >
                                          {copiedId === addr.id ? (
                                            <Check
                                              className="w-3.5 h-3.5"
                                              style={{
                                                color: "var(--success)",
                                              }}
                                            />
                                          ) : (
                                            <Copy className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                        <a
                                          href={buildAddressMapsUrl(addr)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="h-7 w-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)]"
                                          style={{ color: "var(--accent)" }}
                                          title="Open in Maps"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdate(contact.id, {
                                          addresses: contact.addresses.filter(
                                            (a) => a.id !== addr.id,
                                          ),
                                        })
                                      }
                                      className="h-7 w-7 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                      style={{ color: "var(--text-muted)" }}
                                      aria-label="Remove address"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs">
                                  <InlineEditableText
                                    value={addr.street || ""}
                                    onCommit={(next) =>
                                      updateAddr({ street: next })
                                    }
                                    placeholder="Street address"
                                    className="text-xs sm:col-span-2"
                                  />
                                  <InlineEditableText
                                    value={addr.city || ""}
                                    onCommit={(next) =>
                                      updateAddr({ city: next })
                                    }
                                    placeholder="City"
                                    className="text-xs"
                                  />
                                  <InlineEditableText
                                    value={addr.region || ""}
                                    onCommit={(next) =>
                                      updateAddr({ region: next })
                                    }
                                    placeholder="State / Region"
                                    className="text-xs"
                                  />
                                  <InlineEditableText
                                    value={addr.postalCode || ""}
                                    onCommit={(next) =>
                                      updateAddr({ postalCode: next })
                                    }
                                    placeholder="Postal code"
                                    className="text-xs"
                                  />
                                  <InlineEditableText
                                    value={addr.country || ""}
                                    onCommit={(next) =>
                                      updateAddr({ country: next })
                                    }
                                    placeholder="Country"
                                    className="text-xs"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Birthday (Q3 Month + Day dropdowns + optional Year) */}
                    {showBirthday && (
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Gift className="w-3 h-3 text-rose-500" />
                            <span>Birthday</span>
                          </span>
                          {nextBday && (
                            <span
                              className="text-[11px] font-medium tabular-nums"
                              style={{ color: "var(--accent)" }}
                            >
                              {nextBday.daysUntil === 0
                                ? nextBday.turningAge !== null
                                  ? `Today · Turns ${nextBday.turningAge}`
                                  : "Today"
                                : nextBday.turningAge !== null
                                  ? `In ${nextBday.daysUntil}d · Turns ${nextBday.turningAge}`
                                  : `In ${nextBday.daysUntil}d`}
                            </span>
                          )}
                        </div>
                        <MonthDayYearPicker
                          value={contact.birthday}
                          onChange={(next) =>
                            onUpdate(contact.id, {
                              birthday: next,
                              syncBirthdayToTimeline: next
                                ? contact.syncBirthdayToTimeline
                                : false,
                            })
                          }
                          ariaLabel="Birthday"
                        />
                        {contact.birthday && !contact.archived && (
                          <label className="inline-flex items-center gap-2 text-xs pt-0.5 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={Boolean(contact.syncBirthdayToTimeline)}
                              onChange={(e) =>
                                onUpdate(contact.id, {
                                  syncBirthdayToTimeline: e.target.checked,
                                })
                              }
                              className="rounded accent-[var(--accent)]"
                            />
                            <span style={{ color: "var(--text-secondary)" }}>
                              Sync birthday reminder to Timeline
                            </span>
                          </label>
                        )}
                      </div>
                    )}

                    {/* Anniversary (Q3 Month + Day dropdowns + optional Year) */}
                    {showAnniversary && (
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Heart className="w-3 h-3 text-amber-500" />
                            <span>Anniversary</span>
                          </span>
                          {nextAnniv && (
                            <span
                              className="text-[11px] font-medium tabular-nums"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {nextAnniv.daysUntil === 0
                                ? "Today"
                                : `In ${nextAnniv.daysUntil}d`}
                            </span>
                          )}
                        </div>
                        <MonthDayYearPicker
                          value={contact.anniversary}
                          onChange={(next) =>
                            onUpdate(contact.id, { anniversary: next })
                          }
                          ariaLabel="Anniversary"
                        />
                      </div>
                    )}

                    {/* Time Zone */}
                    {showTimezone && (
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Globe className="w-3 h-3" />
                            <span>Time Zone</span>
                          </span>
                          {liveLocalTime && (
                            <span
                              className="text-xs font-medium tabular-nums"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {liveLocalTime.timeText} {liveLocalTime.zoneAbbr}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            value={contact.timeZone || ""}
                            onChange={(e) =>
                              onUpdate(contact.id, {
                                timeZone: e.target.value || undefined,
                              })
                            }
                            aria-label="Time zone"
                            className="flex-1 h-8 px-2 rounded-lg border text-xs outline-none focus:border-[var(--accent)] cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <option value="">Select time zone…</option>
                            {COMMON_TIME_ZONES.map((tz) => (
                              <option key={tz.value} value={tz.value}>
                                {tz.label}
                              </option>
                            ))}
                          </select>
                          {contact.timeZone && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdate(contact.id, { timeZone: undefined })
                              }
                              className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                              title="Clear time zone"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Custom Fields */}
                    {showCustom && (
                      <div className="p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Custom Fields</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleAddCustomField}
                            className="text-[11px] font-medium hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            + Add
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {contact.customFields.map((cf) => (
                            <div
                              key={cf.id}
                              className="flex items-center gap-1.5 rounded-lg px-2 py-1"
                              style={{
                                backgroundColor: "var(--bg-surface-subtle)",
                              }}
                            >
                              <div className="w-24 shrink-0">
                                <InlineEditableText
                                  value={cf.key}
                                  onCommit={(next) =>
                                    onUpdate(contact.id, {
                                      customFields: contact.customFields.map(
                                        (f) =>
                                          f.id === cf.id
                                            ? { ...f, key: next }
                                            : f,
                                      ),
                                    })
                                  }
                                  placeholder="Label"
                                  className="text-[11px] font-semibold"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <InlineEditableText
                                  value={cf.value}
                                  onCommit={(next) =>
                                    onUpdate(contact.id, {
                                      customFields: contact.customFields.map(
                                        (f) =>
                                          f.id === cf.id
                                            ? { ...f, value: next }
                                            : f,
                                      ),
                                    })
                                  }
                                  placeholder="Value"
                                  className="text-xs"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdate(contact.id, {
                                    customFields: contact.customFields.filter(
                                      (f) => f.id !== cf.id,
                                    ),
                                  })
                                }
                                className="h-7 w-7 shrink-0 flex items-center justify-center rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                style={{ color: "var(--text-muted)" }}
                                aria-label="Remove custom field"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Circles & Tags */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Circles &amp; Tags
                  </h3>
                  <button
                    type="button"
                    onClick={() => setAddingCircle((v) => !v)}
                    className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <Plus className="w-3 h-3" />
                    <span>New circle</span>
                  </button>
                </div>

                <div
                  className="p-3.5 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {addingCircle && (
                    <form
                      onSubmit={handleCreateQuickCircle}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={newCircleName}
                        onChange={(e) => setNewCircleName(e.target.value)}
                        placeholder="Circle name..."
                        autoFocus
                        className="flex-1 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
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
                        Add
                      </button>
                    </form>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {circles.map((circle) => {
                      const active = contact.circleIds.includes(circle.id);
                      return (
                        <button
                          key={circle.id}
                          type="button"
                          onClick={() => toggleCircle(circle.id)}
                          className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? `${circle.color}18`
                              : "transparent",
                            borderColor: active
                              ? circle.color
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--text-primary)"
                              : "var(--text-secondary)",
                          }}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: circle.color }}
                          />
                          <span>{circle.name}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="pt-2.5 border-t space-y-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {contact.tags.map((t) => (
                        <span
                          key={t}
                          className="h-6 pl-2 pr-1 rounded-md border text-[11px] font-medium inline-flex items-center gap-1"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <span>#{t}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdate(contact.id, {
                                tags: contact.tags.filter((x) => x !== t),
                              })
                            }
                            className="p-0.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                            aria-label={`Remove tag ${t}`}
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                      <form
                        onSubmit={handleAddTag}
                        className="inline-flex items-center gap-1"
                      >
                        <Tag
                          className="w-3 h-3"
                          style={{ color: "var(--text-muted)" }}
                        />
                        <input
                          type="text"
                          value={tagDraft}
                          onChange={(e) => setTagDraft(e.target.value)}
                          placeholder="+ tag"
                          className="h-6 w-24 px-1.5 rounded bg-transparent text-xs outline-none focus:bg-[var(--bg-surface-subtle)]"
                        />
                      </form>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 2: ACTIVITY (Check-Ins + Bio + Collapsible Referenced In) */}
          {/* ============================================================== */}
          {activeTab === "activity" && (
            <>
              {/* Check-In Log Composer + History */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3
                    className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>Check-In Log</span>
                  </h3>
                  <span
                    className="text-[11px] tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {checkInLogs.length} logged
                  </span>
                </div>

                <form
                  onSubmit={handleSubmitCheckInLog}
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={checkInDate}
                      max={todayKey}
                      onChange={(e) => setCheckInDate(e.target.value)}
                      className="h-8 px-2 rounded-lg border text-xs tabular-nums outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                    <select
                      value={checkInChannel}
                      onChange={(e) =>
                        setCheckInChannel(
                          e.target.value as ContactCheckInChannel,
                        )
                      }
                      className="h-8 px-2 rounded-lg border text-xs outline-none focus:border-[var(--accent)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {CHECKIN_CHANNELS.map((ch) => (
                        <option key={ch} value={ch}>
                          {CHECKIN_CHANNEL_META[ch].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={checkInNote}
                      onChange={(e) => setCheckInNote(e.target.value)}
                      placeholder="What did you catch up on?"
                      className="flex-1 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                    <button
                      type="submit"
                      className="h-8 px-3.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Log
                    </button>
                  </div>
                </form>

                {checkInLogs.length > 0 && (
                  <div
                    className="rounded-xl border divide-y"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      ["--tw-divide-color" as any]: "var(--border-subtle)",
                    }}
                  >
                    {checkInLogs.map((log) => (
                      <div
                        key={log.id}
                        className="px-3.5 py-2.5 flex items-start justify-between gap-2 group"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] tabular-nums">
                            <span className="font-semibold">
                              {CHECKIN_CHANNEL_META[log.channel].label}
                            </span>
                            <span style={{ color: "var(--text-muted)" }}>
                              {log.date}
                            </span>
                          </div>
                          <p
                            className="text-xs mt-0.5 whitespace-pre-wrap"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {log.note}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCheckInLog(log.id)}
                          className="h-7 w-7 shrink-0 flex items-center justify-center rounded-lg opacity-60 group-hover:opacity-100 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          title="Delete check-in (updates Last Contacted)"
                          aria-label="Delete check-in entry"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Bio & Memories Editor */}
              <section className="space-y-2.5">
                <h3
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Bio, Context &amp; Memories
                </h3>
                <div
                  className="p-3.5 rounded-xl border"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {bioLoading ? (
                    <div
                      className="h-[220px] rounded-xl border animate-pulse"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  ) : (
                    <TiptapEditor
                      docId={`contact-bio-${contact.id}`}
                      content={bioDraft}
                      onChange={setBioDraft}
                      onBlur={() => void flushBioDraft()}
                      placeholder="Write how you met, shared interests, context, memories, or [[WikiLink]] a Note..."
                      minHeight={220}
                    />
                  )}
                </div>
              </section>

              {/* Collapsible Referenced In Section (Cross-View Backlinks, Q12) */}
              <section
                className="rounded-xl border overflow-hidden"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setBacklinksExpanded((v) => !v)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
                >
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {backlinksExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>Referenced In</span>
                  </span>
                  <span
                    className="text-[11px] font-medium tabular-nums"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {crossViewBacklinks.length}
                  </span>
                </button>

                {backlinksExpanded && (
                  <div
                    className="border-t divide-y"
                    style={{
                      borderColor: "var(--border-subtle)",
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      ["--tw-divide-color" as any]: "var(--border-subtle)",
                    }}
                  >
                    {crossViewBacklinks.length === 0 ? (
                      <p
                        className="px-3.5 py-3 text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        No mentions found across Notes, Tasks, Lists, Books, or
                        Finance yet.
                      </p>
                    ) : (
                      crossViewBacklinks.map((link) => (
                        <button
                          key={link.id}
                          type="button"
                          onClick={() => {
                            if (link.sourceKind === "contact") {
                              onSelectContact(link.sourceId);
                            } else if (onJumpToCrossViewBacklink) {
                              onJumpToCrossViewBacklink(link);
                            }
                          }}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-[var(--bg-surface-subtle)] transition-colors flex items-start justify-between gap-2 group cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-xs font-medium truncate">
                              <span
                                className="text-[10px] font-semibold uppercase tracking-wider shrink-0"
                                style={{ color: "var(--accent)" }}
                              >
                                {link.sourceKindLabel}
                              </span>
                              <span className="truncate">{link.title}</span>
                            </div>
                            {link.subtitle && (
                              <div
                                className="text-[11px] truncate mt-0.5"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {link.subtitle}
                              </div>
                            )}
                            {link.snippet && (
                              <p
                                className="text-xs line-clamp-2 mt-1"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {link.snippet}
                              </p>
                            )}
                          </div>
                          <ArrowUpRight
                            className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-40 group-hover:opacity-100"
                            style={{ color: "var(--accent)" }}
                          />
                        </button>
                      ))
                    )}
                  </div>
                )}
              </section>
            </>
          )}

          {/* ============================================================== */}
          {/* TAB 3: LINKS (Reciprocal Relationships, Q2)                    */}
          {/* ============================================================== */}
          {activeTab === "links" && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3
                  className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Connected People</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setAddingRel((v) => !v)}
                  className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--accent)",
                  }}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Link person</span>
                </button>
              </div>

              {addingRel && (
                <form
                  onSubmit={handleAddRelationship}
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={relTargetId}
                      onChange={(e) => {
                        setRelTargetId(e.target.value);
                        if (e.target.value) setRelCustomName("");
                      }}
                      className="h-8 px-2 rounded-lg border text-xs outline-none focus:border-[var(--accent)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <option value="">Choose existing contact…</option>
                      {otherContacts.map((oc) => (
                        <option key={oc.id} value={oc.id}>
                          {getContactDisplayName(oc)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={relCustomName}
                      disabled={Boolean(relTargetId)}
                      onChange={(e) => setRelCustomName(e.target.value)}
                      placeholder="Or external name…"
                      className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)] disabled:opacity-50"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  </div>

                  {/* Quick relation presets */}
                  <div className="flex flex-wrap gap-1">
                    {RELATION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setRelRole(preset);
                          setRelInverseRole(inferInverseRelation(preset));
                        }}
                        className="h-6 px-2 rounded-md border text-[11px] hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{
                          borderColor:
                            relRole.toLowerCase() === preset.toLowerCase()
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          color:
                            relRole.toLowerCase() === preset.toLowerCase()
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label
                        className="block text-[10px] font-medium mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Their role to {displayName}
                      </label>
                      <input
                        type="text"
                        value={relRole}
                        onChange={(e) => {
                          const v = e.target.value;
                          setRelRole(v);
                          setRelInverseRole(inferInverseRelation(v));
                        }}
                        placeholder="e.g. Mentor, Sibling, Client"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </div>
                    {relTargetId && (
                      <div>
                        <label
                          className="block text-[10px] font-medium mb-1"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Reciprocal label on their card
                        </label>
                        <input
                          type="text"
                          value={relInverseRole}
                          onChange={(e) => setRelInverseRole(e.target.value)}
                          placeholder="Auto inverse"
                          className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingRel(false)}
                      className="h-7 px-2.5 rounded-lg text-xs hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="h-7 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-fg)",
                      }}
                    >
                      Save Link
                    </button>
                  </div>
                </form>
              )}

              {contact.relationships.length === 0 ? (
                <div
                  className="p-5 rounded-xl border text-center"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Link partners, family, mentors, or coworkers. Adding a
                    contact here automatically creates a reciprocal link on
                    their profile.
                  </p>
                </div>
              ) : (
                <div
                  className="rounded-xl border divide-y"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ["--tw-divide-color" as any]: "var(--border-subtle)",
                  }}
                >
                  {contact.relationships.map((rel) => {
                    const target = rel.targetContactId
                      ? contactsById.get(rel.targetContactId)
                      : undefined;
                    const subtitle = target
                      ? [target.jobTitle, target.company]
                          .filter(Boolean)
                          .join(" · ")
                      : "";
                    const inverseLabel =
                      rel.inverseRelation || inferInverseRelation(rel.relation);

                    return (
                      <div
                        key={rel.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        {target ? (
                          <button
                            type="button"
                            onClick={() => onSelectContact(target.id)}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
                          >
                            <ContactAvatar contact={target} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 text-xs font-semibold truncate group-hover:text-[var(--accent)]">
                                <span className="truncate">
                                  {getContactDisplayName(target)}
                                </span>
                                <ArrowUpRight
                                  className="w-3.5 h-3.5 shrink-0 opacity-50 group-hover:opacity-100"
                                  style={{ color: "var(--accent)" }}
                                />
                              </div>
                              <div
                                className="text-[11px] truncate"
                                style={{ color: "var(--text-muted)" }}
                              >
                                <span
                                  className="font-medium"
                                  style={{ color: "var(--text-secondary)" }}
                                >
                                  {rel.relation}
                                </span>
                                <span> · ↔ {inverseLabel}</span>
                                {subtitle ? ` · ${subtitle}` : ""}
                              </div>
                            </div>
                          </button>
                        ) : (
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              className="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-display font-bold shrink-0"
                              style={{
                                backgroundColor: "var(--bg-surface-subtle)",
                                color: "var(--text-secondary)",
                              }}
                            >
                              {rel.targetName.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold truncate">
                                {rel.targetName}
                              </div>
                              <div
                                className="text-[11px] truncate"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {rel.relation} · External
                              </div>
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onUpdate(contact.id, {
                              relationships: contact.relationships.filter(
                                (r) => r.id !== rel.id,
                              ),
                            })
                          }
                          className="h-8 w-8 shrink-0 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          title="Remove link (also removes reciprocal link)"
                          aria-label="Remove relationship link"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Mobile Sticky Bottom Quick-Action Bar (44px Touch Targets) */}
      {isMobileFullScreen && (
        <div
          className="px-3 py-2 border-t pb-safe grid grid-cols-4 gap-2 shrink-0 relative"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {primaryPhone ? (
            <a
              href={buildTelHref(primaryPhone.value)}
              className="min-h-[44px] px-2 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-transform"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Phone
                className="w-4 h-4"
                style={{ color: "var(--accent)" }}
              />
              <span className="text-[10px]">Call</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="min-h-[44px] px-2 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-0.5 opacity-40"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <Phone className="w-4 h-4" />
              <span className="text-[10px]">Call</span>
            </button>
          )}

          {/* Mobile Message button */}
          <div className="relative" ref={messageMenuRef}>
            {messagingTargets.length === 0 ? (
              <button
                type="button"
                disabled
                className="w-full min-h-[44px] px-2 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-0.5 opacity-40"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <MessageCircle className="w-4 h-4" />
                <span className="text-[10px]">Message</span>
              </button>
            ) : messagingTargets.length === 1 ? (
              <a
                href={messagingTargets[0].href}
                target={
                  messagingTargets[0].channel === "sms" ? undefined : "_blank"
                }
                rel={
                  messagingTargets[0].channel === "sms"
                    ? undefined
                    : "noopener noreferrer"
                }
                className="w-full min-h-[44px] px-2 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-transform"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <MessageCircle
                  className="w-4 h-4"
                  style={{ color: "var(--accent)" }}
                />
                <span className="text-[10px]">
                  {messagingTargets[0].label}
                </span>
              </a>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMessageMenuOpen((v) => !v)}
                  className="w-full min-h-[44px] px-2 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-transform cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: messageMenuOpen
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <MessageCircle
                    className="w-4 h-4"
                    style={{ color: "var(--accent)" }}
                  />
                  <span className="text-[10px]">Message</span>
                </button>
                {messageMenuOpen && (
                  <div
                    className="absolute bottom-full left-0 mb-2 w-48 rounded-xl border p-1 shadow-xl z-40"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {messagingTargets.map((t) => (
                      <a
                        key={t.id}
                        href={t.href}
                        target={t.channel === "sms" ? undefined : "_blank"}
                        rel={
                          t.channel === "sms"
                            ? undefined
                            : "noopener noreferrer"
                        }
                        onClick={() => setMessageMenuOpen(false)}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs hover:bg-[var(--bg-surface-subtle)]"
                      >
                        <span className="font-medium">{t.label}</span>
                        <span
                          className="text-[11px] truncate max-w-[90px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {t.display}
                        </span>
                      </a>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {primaryEmail ? (
            <a
              href={buildMailtoHref(primaryEmail.value)}
              className="min-h-[44px] px-2 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-transform"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Mail
                className="w-4 h-4"
                style={{ color: "var(--accent)" }}
              />
              <span className="text-[10px]">Email</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="min-h-[44px] px-2 rounded-xl border text-xs font-medium flex flex-col items-center justify-center gap-0.5 opacity-40"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <Mail className="w-4 h-4" />
              <span className="text-[10px]">Email</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleQuickCheckIn}
            className="min-h-[44px] px-2 rounded-xl text-xs font-semibold flex flex-col items-center justify-center gap-0.5 active:scale-[0.98] transition-transform cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span className="text-[10px]">Check-In</span>
          </button>
        </div>
      )}
    </div>
  );
};
