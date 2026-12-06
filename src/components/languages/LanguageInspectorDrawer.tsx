import React, { useEffect, useState } from "react";
import {
  Check,
  Edit3,
  Layers,
  Plus,
  Star,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import {
  LANGUAGE_CEFR_LEVELS,
  LANGUAGE_ITEM_TYPE_META,
  LANGUAGE_MASTERY_META,
  LANGUAGE_REGISTER_META,
  LANGUAGE_TOPIC_PACKS,
  speakLanguageText,
} from "../../lib/languageUtils";
import type {
  LanguageCefrLevel,
  LanguageDeck,
  LanguageExample,
  LanguageItem,
  LanguageItemType,
  LanguageProfile,
  LanguageRegister,
} from "../../types/languages";

interface LanguageInspectorDrawerProps {
  item: LanguageItem;
  language: LanguageProfile;
  decks: LanguageDeck[];
  initialEditMode?: boolean;
  onClose: () => void;
  onUpdate: (id: string, patch: Partial<LanguageItem>) => void;
  onDelete: (id: string) => void;
  onOpenInStudio: (id: string) => void;
  onNotify: (msg: string, tone?: "neutral" | "success" | "error") => void;
}

export const LanguageInspectorDrawer: React.FC<LanguageInspectorDrawerProps> = ({
  item,
  language,
  decks,
  initialEditMode = false,
  onClose,
  onUpdate,
  onDelete,
  onOpenInStudio,
  onNotify,
}) => {
  const [editing, setEditing] = useState(initialEditMode);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [term, setTerm] = useState(item.term);
  const [reading, setReading] = useState(item.reading || "");
  const [meaning, setMeaning] = useState(item.meaning);
  const [type, setType] = useState<LanguageItemType>(item.type);
  const [register, setRegister] = useState<LanguageRegister>(item.register);
  const [partOfSpeech, setPartOfSpeech] = useState(item.partOfSpeech || "");
  const [patternFormula, setPatternFormula] = useState(
    item.patternFormula || "",
  );
  const [slotHints, setSlotHints] = useState(item.slotHints || "");
  const [rootsAndEtymology, setRootsAndEtymology] = useState(
    item.rootsAndEtymology || "",
  );
  const [nuanceNotes, setNuanceNotes] = useState(item.nuanceNotes || "");
  const [topic, setTopic] = useState(item.topic || "");
  const [cefrLevel, setCefrLevel] = useState<LanguageCefrLevel>(item.cefrLevel);
  const [tagsInput, setTagsInput] = useState(item.tags.join(", "));
  const [deckIds, setDeckIds] = useState<string[]>(item.deckIds);
  const [examples, setExamples] = useState<LanguageExample[]>(item.examples);

  useEffect(() => {
    setEditing(initialEditMode);
    setConfirmDelete(false);
    setTerm(item.term);
    setReading(item.reading || "");
    setMeaning(item.meaning);
    setType(item.type);
    setRegister(item.register);
    setPartOfSpeech(item.partOfSpeech || "");
    setPatternFormula(item.patternFormula || "");
    setSlotHints(item.slotHints || "");
    setRootsAndEtymology(item.rootsAndEtymology || "");
    setNuanceNotes(item.nuanceNotes || "");
    setTopic(item.topic || "");
    setCefrLevel(item.cefrLevel);
    setTagsInput(item.tags.join(", "));
    setDeckIds(item.deckIds);
    setExamples(item.examples);
  }, [item, initialEditMode]);

  const handleSpeak = (text: string) => {
    if (!text.trim()) return;
    const ok = speakLanguageText(text, language.ttsLocale, 1);
    if (!ok) {
      onNotify("Speech synthesis is unavailable in this browser.", "error");
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTerm = term.trim();
    if (!cleanTerm) {
      onNotify("Term cannot be empty.", "error");
      return;
    }
    const cleanTags = tagsInput
      .split(",")
      .map((t) => t.trim().replace(/^#/, ""))
      .filter(Boolean);

    const cleanExamples = examples
      .map((ex) => ({
        ...ex,
        sentence: ex.sentence.trim(),
        translation: ex.translation.trim(),
        reading: ex.reading?.trim() || undefined,
        interlinearGloss: ex.interlinearGloss?.trim() || undefined,
      }))
      .filter((ex) => ex.sentence.length > 0);

    onUpdate(item.id, {
      term: cleanTerm,
      reading: reading.trim() || undefined,
      meaning: meaning.trim() || "—",
      type,
      register,
      partOfSpeech: partOfSpeech.trim() || undefined,
      patternFormula: patternFormula.trim() || undefined,
      slotHints: slotHints.trim() || undefined,
      rootsAndEtymology: rootsAndEtymology.trim() || undefined,
      nuanceNotes: nuanceNotes.trim() || undefined,
      topic: topic.trim() || "Daily Life",
      cefrLevel,
      deckIds,
      tags: cleanTags,
      examples: cleanExamples,
    });
    setEditing(false);
    onNotify(`Updated "${cleanTerm}"`, "success");
  };

  const toggleDeck = (deckId: string) => {
    setDeckIds((prev) =>
      prev.includes(deckId)
        ? prev.filter((id) => id !== deckId)
        : [...prev, deckId],
    );
  };

  const addEmptyExample = () => {
    setExamples((prev) => [
      ...prev,
      {
        id: `lex-${Date.now().toString(36)}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,
        sentence: "",
        translation: "",
      },
    ]);
  };

  const masteryMeta = LANGUAGE_MASTERY_META[item.srs.stage];
  const typeMeta = LANGUAGE_ITEM_TYPE_META[item.type];

  return (
    <div
      className="flex flex-col h-full w-full overflow-hidden"
      style={{
        backgroundColor: "var(--bg-surface)",
        color: "var(--text-primary)",
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-3 border-b shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            {typeMeta.short}
          </span>
          <span
            className="text-[11px] font-medium px-2 py-0.5 rounded-md border"
            style={{
              borderColor: "var(--border-subtle)",
              color: masteryMeta.toneColor,
            }}
          >
            {masteryMeta.label}
          </span>
          {item.cefrLevel && (
            <span
              className="text-[11px] font-mono px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                color: "var(--text-muted)",
              }}
            >
              {item.cefrLevel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onUpdate(item.id, { favorite: !item.favorite })}
            className="p-1.5 rounded-lg transition-colors"
            style={{
              color: item.favorite ? "var(--warning)" : "var(--text-muted)",
            }}
            aria-label={item.favorite ? "Unfavorite" : "Favorite"}
            title={item.favorite ? "Unfavorite" : "Favorite"}
          >
            <Star
              className="w-4 h-4"
              fill={item.favorite ? "currentColor" : "none"}
            />
          </button>

          <button
            type="button"
            onClick={() => handleSpeak(item.term)}
            className="p-1.5 rounded-lg transition-colors"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Speak term"
            title="Speak term"
          >
            <Volume2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="p-1.5 rounded-lg transition-colors"
            style={{
              backgroundColor: editing ? "var(--accent-soft)" : "transparent",
              color: editing ? "var(--accent)" : "var(--text-secondary)",
            }}
            aria-label={editing ? "Cancel edit" : "Edit item"}
            title={editing ? "Cancel edit" : "Edit item"}
          >
            <Edit3 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg transition-colors"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {editing ? (
          <form id="language-inspector-form" onSubmit={handleSave} className="space-y-3.5">
            <div>
              <label
                className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                Term / Expression
              </label>
              <input
                type="text"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Reading / Phonetic
                </label>
                <input
                  type="text"
                  value={reading}
                  onChange={(e) => setReading(e.target.value)}
                  placeholder="Furigana, Pinyin, IPA..."
                  className="w-full px-3 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Part of Speech
                </label>
                <input
                  type="text"
                  value={partOfSpeech}
                  onChange={(e) => setPartOfSpeech(e.target.value)}
                  placeholder="Verb, Noun, Particle..."
                  className="w-full px-3 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>

            <div>
              <label
                className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                Meaning
              </label>
              <textarea
                rows={2}
                value={meaning}
                onChange={(e) => setMeaning(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-sm resize-y"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Type
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as LanguageItemType)}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {(Object.keys(LANGUAGE_ITEM_TYPE_META) as LanguageItemType[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {LANGUAGE_ITEM_TYPE_META[k].short}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Register
                </label>
                <select
                  value={register}
                  onChange={(e) => setRegister(e.target.value as LanguageRegister)}
                  className="w-full px-2 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  {(Object.keys(LANGUAGE_REGISTER_META) as LanguageRegister[]).map(
                    (k) => (
                      <option key={k} value={k}>
                        {LANGUAGE_REGISTER_META[k].short}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  CEFR
                </label>
                <select
                  value={cefrLevel}
                  onChange={(e) =>
                    setCefrLevel(e.target.value as LanguageCefrLevel)
                  }
                  className="w-full px-2 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="">—</option>
                  {LANGUAGE_CEFR_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Topic
                </label>
                <input
                  list="language-inspector-topics"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
                <datalist id="language-inspector-topics">
                  {LANGUAGE_TOPIC_PACKS.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                  style={{ color: "var(--text-muted)" }}
                >
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="travel, formal"
                  className="w-full px-3 py-1.5 rounded-lg border text-xs"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              </div>
            </div>

            <div>
              <label
                className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                Pattern Formula (optional)
              </label>
              <input
                type="text"
                value={patternFormula}
                onChange={(e) => setPatternFormula(e.target.value)}
                placeholder="[Time] に [Place] へ [Verb]"
                className="w-full px-3 py-1.5 rounded-lg border text-xs font-mono"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label
                className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                Slot Hints (optional)
              </label>
              <input
                type="text"
                value={slotHints}
                onChange={(e) => setSlotHints(e.target.value)}
                placeholder="Time:きょう,あした | Verb:行く,食べる"
                className="w-full px-3 py-1.5 rounded-lg border text-xs"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label
                className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                Roots &amp; Etymology
              </label>
              <textarea
                rows={2}
                value={rootsAndEtymology}
                onChange={(e) => setRootsAndEtymology(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border text-xs resize-y"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            <div>
              <label
                className="block text-[11px] font-semibold uppercase tracking-wider mb-1"
                style={{ color: "var(--text-muted)" }}
              >
                Nuance &amp; Usage Notes
              </label>
              <textarea
                rows={3}
                value={nuanceNotes}
                onChange={(e) => setNuanceNotes(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border text-xs resize-y"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

            {decks.length > 0 && (
              <div>
                <label
                  className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  Decks
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {decks.map((d) => {
                    const active = deckIds.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => toggleDeck(d.id)}
                        className="px-2.5 py-1 rounded-md text-xs border transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-canvas)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {d.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Examples ({examples.length})
                </label>
                <button
                  type="button"
                  onClick={addEmptyExample}
                  className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    color: "var(--text-primary)",
                  }}
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
              <div className="space-y-2">
                {examples.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="p-2.5 rounded-lg border space-y-1.5"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={ex.sentence}
                        onChange={(e) =>
                          setExamples((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, sentence: e.target.value }
                                : row,
                            ),
                          )
                        }
                        placeholder="Target sentence (supports {{cloze}})"
                        className="flex-1 px-2.5 py-1 rounded border text-xs"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setExamples((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="p-1 rounded"
                        style={{ color: "var(--text-muted)" }}
                        aria-label="Remove example"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={ex.translation}
                      onChange={(e) =>
                        setExamples((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, translation: e.target.value }
                              : row,
                          ),
                        )
                      }
                      placeholder="Translation"
                      className="w-full px-2.5 py-1 rounded border text-xs"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </form>
        ) : (
          <>
            {/* Headword */}
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-2xl font-semibold tracking-tight break-words">
                  {item.term}
                </h2>
              </div>
              {item.reading && (
                <p
                  className="text-sm mt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  {item.reading}
                </p>
              )}
              <p
                className="text-base mt-2 leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                {item.meaning}
              </p>
            </div>

            {/* Metadata chips */}
            <div className="flex flex-wrap gap-1.5 text-xs">
              {item.partOfSpeech && (
                <span
                  className="px-2 py-0.5 rounded-md border"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {item.partOfSpeech}
                </span>
              )}
              <span
                className="px-2 py-0.5 rounded-md border"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {LANGUAGE_REGISTER_META[item.register].label}
              </span>
              {item.topic && (
                <span
                  className="px-2 py-0.5 rounded-md"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {item.topic}
                </span>
              )}
            </div>

            {/* Pattern Formula */}
            {item.patternFormula && (
              <div
                className="p-3 rounded-xl border space-y-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Pattern Formula
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenInStudio(item.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-md"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Layers className="w-3 h-3" /> Open in Studio
                  </button>
                </div>
                <p className="font-mono text-sm break-words">
                  {item.patternFormula}
                </p>
              </div>
            )}

            {/* Roots & Nuance */}
            {item.rootsAndEtymology && (
              <div className="space-y-1">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Roots &amp; Breakdown
                </div>
                <p
                  className="text-sm leading-relaxed whitespace-pre-wrap"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {item.rootsAndEtymology}
                </p>
              </div>
            )}

            {item.nuanceNotes && (
              <div className="space-y-1">
                <div
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  Nuance &amp; Usage
                </div>
                <p
                  className="text-sm leading-relaxed whitespace-pre-wrap"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {item.nuanceNotes}
                </p>
              </div>
            )}

            {/* Examples */}
            <div className="space-y-2">
              <div
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                Examples ({item.examples.length})
              </div>
              {item.examples.length === 0 ? (
                <p
                  className="text-xs italic"
                  style={{ color: "var(--text-muted)" }}
                >
                  No examples yet. Click edit to add context sentences.
                </p>
              ) : (
                <div className="space-y-2">
                  {item.examples.map((ex) => (
                    <div
                      key={ex.id}
                      className="p-3 rounded-xl border space-y-1"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-relaxed">
                          {ex.sentence.replace(/\{\{|\}\}/g, "")}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleSpeak(ex.sentence.replace(/\{\{|\}\}/g, ""))
                          }
                          className="p-1 rounded shrink-0"
                          style={{ color: "var(--text-muted)" }}
                          aria-label="Speak example"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {ex.reading && (
                        <p
                          className="text-xs"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {ex.reading}
                        </p>
                      )}
                      {ex.translation && (
                        <p
                          className="text-xs"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {ex.translation}
                        </p>
                      )}
                      {ex.interlinearGloss && (
                        <p
                          className="text-[11px] font-mono pt-1 border-t"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }}
                        >
                          {ex.interlinearGloss}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Tags & SRS summary */}
            {item.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {item.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs px-2 py-0.5 rounded-md"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div
              className="p-3 rounded-xl border text-xs grid grid-cols-3 gap-2"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <div>
                <div style={{ color: "var(--text-muted)" }}>Next Due</div>
                <div className="font-mono font-medium mt-0.5">
                  {item.srs.dueDate}
                </div>
              </div>
              <div>
                <div style={{ color: "var(--text-muted)" }}>Interval</div>
                <div className="font-mono font-medium mt-0.5">
                  {item.srs.intervalDays}d
                </div>
              </div>
              <div>
                <div style={{ color: "var(--text-muted)" }}>Reps / Ease</div>
                <div className="font-mono font-medium mt-0.5">
                  {item.srs.repetitions} · {item.srs.easeFactor.toFixed(2)}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Footer */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-3 border-t shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {editing ? (
          <>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="language-inspector-form"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Check className="w-3.5 h-3.5" /> Save Changes
            </button>
          </>
        ) : (
          <>
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(item.id);
                    onClose();
                    onNotify(`Deleted "${item.term}"`, "success");
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-white"
                  style={{ backgroundColor: "var(--danger)" }}
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1.5 rounded-lg text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            )}

            {(item.type === "grammar" ||
              item.type === "block" ||
              Boolean(item.patternFormula?.trim())) && (
              <button
                type="button"
                onClick={() => onOpenInStudio(item.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Layers className="w-3.5 h-3.5" /> Practice in Studio
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
