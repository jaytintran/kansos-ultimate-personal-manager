import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  CircleSlash,
  Compass,
  HelpCircle,
  Layers,
  MousePointerClick,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  AUTOFOCUS_TYPE_META,
  AUTOFOCUS_TYPE_ORDER,
} from "../../lib/autofocusUtils";
import type { AutofocusEntryType } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { AutofocusTypeIcon } from "./AutofocusTypeIcon";

type GuideTabId = "flow" | "types" | "rules" | "tips";

interface FocusAutofocusGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GUIDE_TABS: Array<{ id: GuideTabId; label: string }> = [
  { id: "flow", label: "Flow" },
  { id: "types", label: "Types" },
  { id: "rules", label: "Rules" },
  { id: "tips", label: "Tips" },
];

const TYPE_GUIDE_DETAILS: Record<
  AutofocusEntryType,
  {
    whenToUse: string;
    promotionTarget: string;
    example: string;
    crossOutOutcome: string;
    reenterExample?: string;
  }
> = {
  t: {
    whenToUse:
      "Actionable to-dos and errands. Supports smart date/time parsing and scheduling.",
    promotionTarget: "Schedule to Timeline (or NLP date like Friday 5pm)",
    example: "t Pay electricity bill Friday 5pm",
    crossOutOutcome: "Marks done & logs to Timeline",
    reenterExample:
      "Quarterly tax prep → log 'Gathered W-2 & 1099s' → moves to end of list",
  },
  m: {
    whenToUse:
      "Books, movies, series, videos, games, or articles you want to consume.",
    promotionTarget: "To List (e.g. Watchlist, Reading List)",
    example: "m Severance Season 2",
    crossOutOutcome: "Marks done & logs to Timeline",
    reenterExample:
      "Thinking in Systems — Donella Meadows → log 'Read Ch. 1–3' → moves to end",
  },
  i: {
    whenToUse:
      "Facts, curiosities, places, or topics you want to look up or research.",
    promotionTarget: "To Note or To List",
    example: "i How to wire solar panels in parallel",
    crossOutOutcome: "Marks done & logs to Timeline",
    reenterExample:
      "Compare heat-pump water heaters → log 'Shortlisted 2 models' → moves to end",
  },
  w: {
    whenToUse:
      "Your own thoughts, rough ideas, or quick writing sparks to develop later.",
    promotionTarget: "To Note",
    example: "w Idea for mobile bottom sheet",
    crossOutOutcome: "Crosses out quietly (stays off Timeline)",
  },
  c: {
    whenToUse:
      "Others' quotes, book passages, or insights worth keeping in a commonplace book.",
    promotionTarget: "To Note or To Commonplacing",
    example:
      "c 'Simplicity is about subtracting the obvious...' — John Maeda",
    crossOutOutcome: "Crosses out quietly (stays off Timeline)",
  },
};

export const FocusAutofocusGuideModal: React.FC<
  FocusAutofocusGuideModalProps
> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<GuideTabId>("flow");

  useBackHandler(isOpen, BACK_PRIORITY.MODAL, onClose);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Autofocus Quick Guide"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 w-full sm:max-w-2xl max-h-[88dvh] sm:max-h-[84vh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: "var(--border-strong)" }}
          />
        </div>

        {/* Modal header */}
        <div
          className="px-4 sm:px-5 pt-2 sm:pt-4 pb-3 border-b shrink-0 space-y-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <HelpCircle
                className="w-4 h-4 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold leading-tight">
                  Autofocus Quick Guide
                </h2>
                <p
                  className="text-xs mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  Scan calmly, act on what stands out, keep your Timeline clean.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
              style={{ color: "var(--text-muted)" }}
              aria-label="Close guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 4-Tab Segmented Switcher */}
          <div
            className="grid grid-cols-4 gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
            role="tablist"
            aria-label="Guide sections"
          >
            {GUIDE_TABS.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className="h-8 px-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? "var(--bg-surface)"
                      : "transparent",
                    color: selected
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                    fontWeight: selected ? 600 : 500,
                    boxShadow: selected
                      ? "0 1px 2px rgba(0,0,0,0.06)"
                      : "none",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable tab body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 space-y-5">
          {activeTab === "flow" && (
            <div className="space-y-5">
              <div
                className="rounded-xl border p-3.5 text-xs leading-relaxed"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Autofocus is a single running notebook divided into virtual
                pages. Everything you capture stays out of your{" "}
                <span
                  className="font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Timeline
                </span>{" "}
                until you finish, log progress, or schedule it—keeping daily
                planning calm and noise-free.
              </div>

              {/* 4-step workflow */}
              <div className="space-y-2.5">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  The 4-Step Rhythm
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      step: "01",
                      title: "Capture Freely",
                      body: "Prefix with t, m, i, w, or c at the bottom bar to drop tasks, media, info, notes, and quotes onto the current page.",
                    },
                    {
                      step: "02",
                      title: "Scan Slowly",
                      body: "Read down one page without forcing priorities. Notice which row stands out as ready to work on right now.",
                    },
                    {
                      step: "03",
                      title: "Act & Process",
                      body: "Right-click (or long-press) to Cross Out, Re-enter with a session log, Schedule, or Promote to Notes / Lists.",
                    },
                    {
                      step: "04",
                      title: "Turn Pages Cleanly",
                      body: "Use Dismiss Page to retire stale open items without sending them to Timeline, and sweep resolved items into Crossed or Dismissed tabs via Page Actions.",
                    },
                  ].map((item) => (
                    <div
                      key={item.step}
                      className="rounded-xl border p-3 space-y-1"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono tabular-nums text-[11px] font-bold"
                          style={{ color: "var(--accent)" }}
                        >
                          {item.step}
                        </span>
                        <span className="text-xs font-semibold">
                          {item.title}
                        </span>
                      </div>
                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {item.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Concrete walkthrough example */}
              <div className="space-y-2.5">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Example Morning Pass (Page 1)
                </h3>
                <div
                  className="rounded-xl border divide-y"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {[
                    {
                      code: "t" as AutofocusEntryType,
                      title: "Pay electricity bill",
                      action: "Paid in 3 mins → Context Menu → Cross Out",
                      result: "Crossed out · synced to Timeline",
                    },
                    {
                      code: "m" as AutofocusEntryType,
                      title: "Severance Season 2",
                      action: "Watched Ep 1 → Re-enter or To List (Watchlist)",
                      result: "Logged session or saved to Lists",
                    },
                    {
                      code: "i" as AutofocusEntryType,
                      title: "How to wire solar panels in parallel",
                      action: "Looked up specs → To Note (or To List)",
                      result: "Promoted to Notes/Lists + crossed out",
                    },
                    {
                      code: "w" as AutofocusEntryType,
                      title: "Idea for mobile bottom sheet",
                      action: "Ready to flesh out → To Note",
                      result: "Moved to Notes · stays off Timeline",
                    },
                    {
                      code: "c" as AutofocusEntryType,
                      title:
                        "'Simplicity is about subtracting the obvious...' — John Maeda",
                      action: "Saved → To Commonplacing (or Cross Out)",
                      result: "Archived in Commonplacing · stays off Timeline",
                    },
                  ].map((row) => {
                    const meta = AUTOFOCUS_TYPE_META[row.code];
                    return (
                      <div
                        key={row.code}
                        className="p-3 flex items-start gap-2.5"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <span
                          className="font-mono text-xs font-bold shrink-0 pt-0.5"
                          style={{ color: meta.accentCss }}
                        >
                          [{row.code}]
                        </span>
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="text-xs font-semibold">
                            {row.title}
                          </div>
                          <div
                            className="text-[11px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            <span>{row.action}</span>
                            <ArrowRight className="w-3 h-3 shrink-0 opacity-60" />
                            <span style={{ color: "var(--accent)" }}>
                              {row.result}
                            </span>
                          </div>
                        </div>
                        <AutofocusTypeIcon
                          type={row.code}
                          className="w-4 h-4 shrink-0 mt-0.5"
                          style={{ color: meta.accentCss }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === "types" && (
            <div className="space-y-3">
              <p
                className="text-xs leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                Every row keeps its prefix marker on the left and a type icon on
                the right so you can scan intent at a glance.
              </p>

              <div
                className="rounded-xl border divide-y"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {AUTOFOCUS_TYPE_ORDER.map((code) => {
                  const meta = AUTOFOCUS_TYPE_META[code];
                  const details = TYPE_GUIDE_DETAILS[code];
                  return (
                    <div
                      key={code}
                      className="p-3.5 space-y-2"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="font-mono text-xs font-bold"
                            style={{ color: meta.accentCss }}
                          >
                            [{code}]
                          </span>
                          <span className="text-sm font-semibold">
                            {meta.plural}
                          </span>
                        </div>
                        <span
                          className="inline-flex items-center gap-1.5 text-[11px] font-medium shrink-0"
                          style={{ color: meta.accentCss }}
                        >
                          <AutofocusTypeIcon
                            type={code}
                            className="w-4 h-4 shrink-0"
                          />
                        </span>
                      </div>

                      <p
                        className="text-xs leading-relaxed"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {details.whenToUse}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5 text-[11px]">
                        <div
                          className="rounded-lg px-2.5 py-2 border"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div
                            className="font-semibold mb-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Example Capture
                          </div>
                          <div
                            className="font-mono break-words"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {details.example}
                          </div>
                        </div>

                        <div
                          className="rounded-lg px-2.5 py-2 border"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div
                            className="font-semibold mb-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Promotion / Action
                          </div>
                          <div style={{ color: "var(--text-primary)" }}>
                            {details.promotionTarget}
                          </div>
                          <div
                            className="mt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {details.crossOutOutcome}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === "rules" && (
            <div className="space-y-4">
              {/* Cross-Out section */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--success)" }}
                    />
                    <h3 className="font-display text-sm font-bold">
                      Cross Out (All 5 Types: t, m, i, w, c)
                    </h3>
                  </div>
                  <span
                    className="text-[11px] font-mono shrink-0"
                    style={{ color: "var(--success)" }}
                  >
                    All types
                  </span>
                </div>

                <p
                  className="text-xs leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Crossing out means{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    “I am done reviewing or processing this item in my Focus
                    queue”
                  </span>
                  —so static notes and quotes never clog future page scans.
                  Actionable types (<span className="font-mono">t, m, i</span>)
                  sync to your Timeline when crossed out, while static types (
                  <span className="font-mono">w, c</span>) cross out quietly off
                  the Timeline. Need a crossed-out item back? Use{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Restore
                  </span>{" "}
                  in the Context Menu or Quick Edit.
                </p>

                <div className="space-y-1.5 pt-1">
                  {[
                    {
                      code: "t" as AutofocusEntryType,
                      text: "Paid electricity bill → Cross Out (done & logged to Timeline)",
                    },
                    {
                      code: "m" as AutofocusEntryType,
                      text: "Finished Severance S2 or moved to Watchlist → Cross Out (logged to Timeline)",
                    },
                    {
                      code: "i" as AutofocusEntryType,
                      text: "Looked up solar parallel wiring → Cross Out (logged to Timeline)",
                    },
                    {
                      code: "w" as AutofocusEntryType,
                      text: "Drafted mobile bottom sheet idea or sent To Note → Cross Out (off Timeline)",
                    },
                    {
                      code: "c" as AutofocusEntryType,
                      text: "Saved John Maeda quote or finished reflecting → Cross Out (off Timeline)",
                    },
                  ].map((ex) => (
                    <div
                      key={ex.code}
                      className="flex items-start gap-2 text-xs"
                    >
                      <span
                        className="font-mono font-bold shrink-0"
                        style={{ color: AUTOFOCUS_TYPE_META[ex.code].accentCss }}
                      >
                        [{ex.code}]
                      </span>
                      <span style={{ color: "var(--text-secondary)" }}>
                        {ex.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Re-enter section */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <RotateCcw
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <h3 className="font-display text-sm font-bold">
                      Re-enter (t, m, i Only)
                    </h3>
                  </div>
                  <span
                    className="text-[11px] font-mono shrink-0"
                    style={{ color: "var(--accent)" }}
                  >
                    Excluded for w &amp; c
                  </span>
                </div>

                <p
                  className="text-xs leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Use{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Re-enter
                  </span>{" "}
                  when you put real effort into an active item without finishing
                  it 100%. It crosses out the current slot with an optional
                  timestamped progress log (synced to Timeline) and appends a
                  fresh open copy at the very end of your list. Notes (
                  <span className="font-mono">w</span>) and Commonplacing (
                  <span className="font-mono">c</span>) are excluded because
                  they are reference material—promote or cross them out instead.
                </p>

                <div className="space-y-1.5 pt-1">
                  {(["t", "m", "i"] as AutofocusEntryType[]).map((code) => (
                    <div key={code} className="flex items-start gap-2 text-xs">
                      <span
                        className="font-mono font-bold shrink-0"
                        style={{ color: AUTOFOCUS_TYPE_META[code].accentCss }}
                      >
                        [{code}]
                      </span>
                      <span style={{ color: "var(--text-secondary)" }}>
                        {TYPE_GUIDE_DETAILS[code].reenterExample}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dismiss section */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CircleSlash
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <h3 className="font-display text-sm font-bold">
                      Dismiss (Drop Quietly — All Types)
                    </h3>
                  </div>
                  <span
                    className="text-[11px] font-mono shrink-0"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Stays off Timeline
                  </span>
                </div>

                <p
                  className="text-xs leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Use{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Dismiss
                  </span>{" "}
                  when you consciously decide{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    not
                  </span>{" "}
                  to do an item—without logging a false completion to your
                  Timeline or permanently deleting it. Dismissed items stay
                  clean in their slot (showing{" "}
                  <span className="font-mono">Dismissed</span> + timestamp inside
                  Quick Edit), keep any scheduled date cleared, can be swept into
                  the{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Dismissed
                  </span>{" "}
                  tab via{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Page Actions
                  </span>
                  , and support{" "}
                  <span
                    className="font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Restore
                  </span>{" "}
                  anytime.
                </p>
              </div>
            </div>
          )}

          {activeTab === "tips" && (
            <div className="space-y-3">
              {[
                {
                  icon: MousePointerClick,
                  title: "Row Actions Without Clutter",
                  items: [
                    "Tap any row to open Quick Edit (switch type, run Actions like Cross Out, Dismiss, Re-enter, or Schedule, drill down to full detail, or Delete).",
                    "Right-click on desktop or long-press on mobile to open the Context Menu.",
                    "Open items show Cross Out, Dismiss, Schedule (t) with date & time picker, Re-enter (t/m/i), To List (m/i), To Note (i/w/c), To Commonplacing (c), Send to Top/Bottom, and Delete.",
                    "Crossed-out and dismissed items show their status timestamp in Quick Edit and Restore anytime—even from Crossed or Dismissed archive tabs.",
                  ],
                },
                {
                  icon: Layers,
                  title: "Drag Reordering & Cross-Page Moves",
                  items: [
                    "Grab the slot number (01, 02, …) on the left to drag a row up or down within your active filtered list.",
                    "When multiple pages exist, drag a slot number onto the top Page Pills or tap Page 1/X to toggle All Pages.",
                  ],
                },
                {
                  icon: Sparkles,
                  title: "Smart Capture Syntax",
                  items: [
                    "Start typing with t, m, i, w, or c followed by a space or colon to switch types inline.",
                    "Capital 'I ' without a colon stays ignored so sentences like 'I need to call Sam' keep your current type.",
                    "Add #tags (with autocomplete) or natural dates like 'tomorrow 3pm' on tasks—or configure/toggle parsers in Page Actions → Rules while keeping #tags and prefixes.",
                    "Use ' — Author' or ' -- Source' on Media [m] or Commonplace [c] entries to auto-split attribution.",
                  ],
                },
                {
                  icon: CheckCircle2,
                  title: "Log Already-Done Items",
                  items: [
                    "Add 'done at <time>', 'completed at <time>', or 'finished at <time>' (e.g. 't Call dentist done at 3pm') to capture an item already crossed out on the current page. Dates work before, inside, or after ('yesterday done at 3pm', 'done yesterday at 3pm', 'done at 3pm yesterday').",
                    "Use a leading colon ('done: Buy milk') or trailing marker ('Buy milk done', '— done', '(done)') to stamp it done right now without false triggers inside titles like 'Review completed drafts'.",
                    "Start with capitalized 'Done', 'Completed', or 'Finished' (with a space or colon, e.g. 'Finished reading Dune at 3pm' or 'Done: Buy milk') to keep that wording in the title while applying the same completion rules—a single clock time sets Done time, and any explicit 'done at <time>' suffix is stripped.",
                    "On duration-eligible types (t, m, i), pairing 'done at 5pm' with '2h' back-calculates a 3:00–5:00 PM block; untimed 'done' + '2h' saves duration only without inventing a start time.",
                    "Combine with a start time or range ('at 2pm done at 2:30pm', 'from 2pm to 4pm done at 4:30pm') to keep both timestamps as typed with no auto-derived duration. Works across all 5 types, blocks empty titles, and respects every toggle under Page Actions → Rules (synced via Gist).",
                  ],
                },
                {
                  icon: Compass,
                  title: "Promotion & Page Hygiene",
                  items: [
                    "Promote Media [m] and Info [i] via To List, or send Info [i], Notes [w], and Quotes [c] via To Note (plus To Commonplacing for [c]).",
                    "Use the All | Crossed | Dismissed filter and type filter together, then use Dismiss Page when retiring open items on the current page.",
                    "Open Page Actions to toggle Hide Crossed Out, Hide Dismissed, customize Display fields (all 3 timestamps show on crossed/dismissed rows too), or tweak Parser & Done Rules in the Rules tab.",
                  ],
                },
              ].map((section) => {
                const Icon = section.icon;
                return (
                  <div
                    key={section.title}
                    className="rounded-xl border p-3.5 space-y-2"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        className="w-4 h-4 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <h3 className="font-display text-xs font-bold">
                        {section.title}
                      </h3>
                    </div>
                    <ul className="space-y-1.5">
                      {section.items.map((tip) => (
                        <li
                          key={tip}
                          className="text-xs leading-relaxed flex items-start gap-2"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <span
                            aria-hidden="true"
                            className="mt-1.5 w-1 h-1 rounded-full shrink-0"
                            style={{ backgroundColor: "var(--text-muted)" }}
                          />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
