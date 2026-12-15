import React, { useEffect, useState } from "react";
import { UserPlus, X } from "lucide-react";
import { CLOSENESS_TIER_META } from "../../lib/contactUtils";
import type {
  ContactCircle,
  ContactClosenessTier,
  ContactRecord,
} from "../../types/contacts";
import { MonthDayYearPicker } from "./MonthDayYearPicker";

interface ContactCreateModalProps {
  open: boolean;
  onClose: () => void;
  circles: ContactCircle[];
  defaultFavorite?: boolean;
  defaultCircleIds?: string[];
  defaultCloseness?: ContactClosenessTier;
  defaultTags?: string[];
  onCreate: (draft: Partial<ContactRecord>) => ContactRecord;
  onCreated?: (created: ContactRecord) => void;
}

const TIER_ORDER: ContactClosenessTier[] = [
  "inner",
  "close",
  "regular",
  "acquaintance",
];

function makeTmpId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const ContactCreateModal: React.FC<ContactCreateModalProps> = ({
  open,
  onClose,
  circles,
  defaultFavorite = false,
  defaultCircleIds = [],
  defaultCloseness = "regular",
  defaultTags = [],
  onCreate,
  onCreated,
}) => {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [closeness, setCloseness] =
    useState<ContactClosenessTier>(defaultCloseness);
  const [selectedCircles, setSelectedCircles] =
    useState<string[]>(defaultCircleIds);
  const [birthday, setBirthday] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setFirstName("");
    setLastName("");
    setJobTitle("");
    setCompany("");
    setPhone("");
    setEmail("");
    setCloseness(defaultCloseness);
    setSelectedCircles(defaultCircleIds);
    setBirthday(null);
    setNotes("");
  }, [open, defaultCloseness, defaultCircleIds]);

  if (!open) return null;

  const canSave = Boolean(
    firstName.trim() ||
      lastName.trim() ||
      company.trim() ||
      phone.trim() ||
      email.trim(),
  );

  const toggleCircle = (id: string) => {
    setSelectedCircles((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;

    const cleanNote = notes.trim();
    const escapedNote = cleanNote
      ? `<p>${cleanNote
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/\n/g, "<br/>")}</p>`
      : "";

    const created = onCreate({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      jobTitle: jobTitle.trim() || undefined,
      company: company.trim() || undefined,
      favorite: defaultFavorite,
      closeness,
      circleIds: selectedCircles,
      tags: defaultTags,
      birthday,
      phones: phone.trim()
        ? [
            {
              id: makeTmpId("tel"),
              label: "Mobile",
              value: phone.trim(),
              isPrimary: true,
            },
          ]
        : [],
      emails: email.trim()
        ? [
            {
              id: makeTmpId("mail"),
              label: "Personal",
              value: email.trim(),
              isPrimary: true,
            },
          ]
        : [],
      bioHtml: escapedNote,
    });

    onCreated?.(created);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-label="New contact"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border overflow-hidden flex flex-col pb-safe sm:pb-0"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          boxShadow: "var(--shadow-popover)",
        }}
      >
        <div
          className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2">
            <UserPlus
              className="w-4 h-4"
              style={{ color: "var(--accent)" }}
            />
            <h2 className="font-display text-base font-bold">New Contact</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                className="block text-[11px] font-medium mb-1"
                style={{ color: "var(--text-secondary)" }}
              >
                First Name
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                autoFocus
                placeholder="Jane"
                className="w-full h-9 px-3 rounded-xl border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
            <div>
              <label
                className="block text-[11px] font-medium mb-1"
                style={{ color: "var(--text-secondary)" }}
              >
                Last Name
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="Doe"
                className="w-full h-9 px-3 rounded-xl border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          </div>

          {/* Role & Company */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                className="block text-[11px] font-medium mb-1"
                style={{ color: "var(--text-secondary)" }}
              >
                Role / Title
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Product Designer"
                className="w-full h-9 px-3 rounded-xl border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
            <div>
              <label
                className="block text-[11px] font-medium mb-1"
                style={{ color: "var(--text-secondary)" }}
              >
                Company
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Studio / Org"
                className="w-full h-9 px-3 rounded-xl border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          </div>

          {/* Phone & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                className="block text-[11px] font-medium mb-1"
                style={{ color: "var(--text-secondary)" }}
              >
                Phone
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 012-3456"
                className="w-full h-9 px-3 rounded-xl border text-xs font-mono outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
            <div>
              <label
                className="block text-[11px] font-medium mb-1"
                style={{ color: "var(--text-secondary)" }}
              >
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jane@example.com"
                className="w-full h-9 px-3 rounded-xl border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>
          </div>

          {/* Closeness */}
          <div className="space-y-1.5">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Closeness
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {TIER_ORDER.map((tier) => {
                const meta = CLOSENESS_TIER_META[tier];
                const active = closeness === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setCloseness(tier)}
                    className="h-9 px-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--bg-surface-subtle)"
                        : "var(--bg-surface)",
                      borderColor: active
                        ? meta.color
                        : "var(--border-subtle)",
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span className="truncate">{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Circles */}
          {circles.length > 0 && (
            <div className="space-y-1.5">
              <label
                className="block text-[11px] font-medium"
                style={{ color: "var(--text-secondary)" }}
              >
                Circles
              </label>
              <div className="flex flex-wrap gap-1.5">
                {circles.map((cir) => {
                  const active = selectedCircles.includes(cir.id);
                  return (
                    <button
                      key={cir.id}
                      type="button"
                      onClick={() => toggleCircle(cir.id)}
                      className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      style={{
                        backgroundColor: active
                          ? `${cir.color}18`
                          : "var(--bg-surface)",
                        borderColor: active
                          ? cir.color
                          : "var(--border-subtle)",
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: cir.color }}
                      />
                      <span>{cir.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Birthday */}
          <div className="space-y-1.5">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Birthday (optional)
            </label>
            <MonthDayYearPicker
              value={birthday}
              onChange={setBirthday}
              ariaLabel="Birthday"
            />
          </div>

          {/* Initial Context Note */}
          <div className="space-y-1.5">
            <label
              className="block text-[11px] font-medium"
              style={{ color: "var(--text-secondary)" }}
            >
              Note (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Context, how you met, shared interests..."
              className="w-full rounded-xl border p-2.5 text-xs resize-none outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        </div>

        <div
          className="px-4 sm:px-5 py-3 border-t flex items-center justify-end gap-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-xl text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{ color: "var(--text-secondary)" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="h-9 px-4 rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Create Contact
          </button>
        </div>
      </form>
    </div>
  );
};
