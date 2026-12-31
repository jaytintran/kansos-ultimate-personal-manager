import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Folder,
  Play,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { StreamFolder, StreamItem } from '../../types';
import {
  type StreamAutoRule,
  type StreamRuleMatchField,
  computeRulePatchesForExisting,
  loadStreamAutoRules,
  saveStreamAutoRules,
} from '../../utils/streamAutoRules';

interface StreamVaultRulesModalProps {
  open: boolean;
  onClose: () => void;
  streams: StreamItem[];
  folders: StreamFolder[];
  existingTopics: string[];
  existingTags: string[];
  onUpdateStream: (id: string, patch: Partial<StreamItem>) => void;
  onNotify?: (message: string, tone?: 'success' | 'error') => void;
}

const MATCH_FIELD_LABELS: Record<StreamRuleMatchField, string> = {
  any: 'Any field',
  title: 'Title',
  channel: 'Channel',
  url: 'URL / Domain',
};

export const StreamVaultRulesModal: React.FC<StreamVaultRulesModalProps> = ({
  open,
  onClose,
  streams,
  folders,
  existingTopics,
  existingTags,
  onUpdateStream,
  onNotify,
}) => {
  const [rules, setRules] = useState<StreamAutoRule[]>(loadStreamAutoRules);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [matchField, setMatchField] = useState<StreamRuleMatchField>('any');
  const [matchValue, setMatchValue] = useState('');
  const [assignTopic, setAssignTopic] = useState('');
  const [assignFolderIds, setAssignFolderIds] = useState<string[]>([]);
  const [assignTagsRaw, setAssignTagsRaw] = useState('');

  useEffect(() => {
    if (!open) return;
    setRules(loadStreamAutoRules());
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const validFolderIds = useMemo(() => new Set(folders.map((f) => f.id)), [folders]);
  const folderNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of folders) map.set(f.id, f.name);
    return map;
  }, [folders]);

  const persistRules = (next: StreamAutoRule[]) => {
    setRules(next);
    saveStreamAutoRules(next);
  };

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setMatchField('any');
    setMatchValue('');
    setAssignTopic('');
    setAssignFolderIds([]);
    setAssignTagsRaw('');
    setShowForm(false);
  };

  const openNewForm = () => {
    setEditingId(null);
    setName('');
    setMatchField('channel');
    setMatchValue('');
    setAssignTopic('');
    setAssignFolderIds([]);
    setAssignTagsRaw('');
    setShowForm(true);
  };

  const openEditRule = (rule: StreamAutoRule) => {
    setEditingId(rule.id);
    setName(rule.name);
    setMatchField(rule.matchField);
    setMatchValue(rule.matchValue);
    setAssignTopic(rule.assignTopic ?? '');
    setAssignFolderIds(rule.assignFolderIds ?? []);
    setAssignTagsRaw((rule.assignTags ?? []).join(', '));
    setShowForm(true);
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedMatch = matchValue.trim();
    if (!cleanedMatch) return;

    const tags = Array.from(
      new Set(
        assignTagsRaw
          .split(',')
          .map((t) => t.trim().toLowerCase().replace(/^#+/, ''))
          .filter(Boolean),
      ),
    );
    const topic = assignTopic.trim() || undefined;
    if (!topic && assignFolderIds.length === 0 && tags.length === 0) {
      onNotify?.('Choose at least one topic, folder, or tag to assign.', 'error');
      return;
    }

    const nextRule: StreamAutoRule = {
      id: editingId || `rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim() || cleanedMatch,
      enabled: editingId ? rules.find((r) => r.id === editingId)?.enabled ?? true : true,
      matchField,
      matchValue: cleanedMatch,
      assignTopic: topic,
      assignFolderIds: assignFolderIds.filter((id) => validFolderIds.has(id)),
      assignTags: tags,
      createdAt: editingId
        ? rules.find((r) => r.id === editingId)?.createdAt ?? new Date().toISOString()
        : new Date().toISOString(),
    };

    const next = editingId
      ? rules.map((r) => (r.id === editingId ? nextRule : r))
      : [nextRule, ...rules];
    persistRules(next);
    onNotify?.(editingId ? 'Updated auto-categorization rule' : 'Created auto-categorization rule', 'success');
    resetForm();
  };

  const handleToggleRule = (ruleId: string) => {
    persistRules(rules.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)));
  };

  const handleDeleteRule = (ruleId: string) => {
    persistRules(rules.filter((r) => r.id !== ruleId));
    if (editingId === ruleId) resetForm();
  };

  const handleRunExisting = () => {
    const patches = computeRulePatchesForExisting(streams, rules, validFolderIds);
    if (patches.length === 0) {
      onNotify?.('All matching streams are already categorized.', 'success');
      return;
    }
    for (const p of patches) {
      onUpdateStream(p.id, p.patch);
    }
    onNotify?.(
      `Applied rules to ${patches.length} ${patches.length === 1 ? 'stream' : 'streams'}.`,
      'success',
    );
  };

  const pendingPatchCount = useMemo(
    () => (open ? computeRulePatchesForExisting(streams, rules, validFolderIds).length : 0),
    [open, streams, rules, validFolderIds],
  );

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Auto-Categorization Rules"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border overflow-hidden shadow-2xl flex flex-col"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <div className="w-9 h-1 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
        </div>

        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold truncate">
                Auto-Categorization Rules
              </h2>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                Automatically assign topic, folders, or tags when saving new streams.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close auto-categorization rules"
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!showForm ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={openNewForm}
                className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Rule</span>
              </button>

              {rules.length > 0 && (
                <button
                  type="button"
                  onClick={handleRunExisting}
                  disabled={pendingPatchCount === 0}
                  className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Play className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                  <span>
                    Apply to Existing{pendingPatchCount > 0 ? ` (${pendingPatchCount})` : ''}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleSaveRule}
              className="rounded-xl border p-3.5 space-y-3"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold">
                  {editingId ? 'Edit Rule' : 'Create Rule'}
                </h3>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] hover:underline cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Rule Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Sleep rain sounds"
                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Match Field
                  </label>
                  <select
                    value={matchField}
                    onChange={(e) => setMatchField(e.target.value as StreamRuleMatchField)}
                    className="w-full h-8 px-2 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <option value="any">Title, Channel, or URL</option>
                    <option value="title">Title contains</option>
                    <option value="channel">Channel contains</option>
                    <option value="url">URL / domain contains</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Keywords (comma-separated for OR match)
                </label>
                <input
                  type="text"
                  required
                  value={matchValue}
                  onChange={(e) => setMatchValue(e.target.value)}
                  placeholder="e.g., rain, thunder, sleep"
                  className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Assign Topic (if empty)
                  </label>
                  <input
                    type="text"
                    value={assignTopic}
                    onChange={(e) => setAssignTopic(e.target.value)}
                    list="vault-rule-topics"
                    placeholder="e.g., Ambient"
                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <datalist id="vault-rule-topics">
                    {existingTopics.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Add Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={assignTagsRaw}
                    onChange={(e) => setAssignTagsRaw(e.target.value)}
                    list="vault-rule-tags"
                    placeholder="e.g., night, calming"
                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <datalist id="vault-rule-tags">
                    {existingTags.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
              </div>

              {folders.length > 0 && (
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Add to Folders
                  </span>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {folders.map((folder) => {
                      const active = assignFolderIds.includes(folder.id);
                      return (
                        <button
                          key={folder.id}
                          type="button"
                          onClick={() =>
                            setAssignFolderIds((prev) =>
                              active ? prev.filter((id) => id !== folder.id) : [...prev, folder.id],
                            )
                          }
                          className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                            borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                            color: active ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          <Folder className="w-3 h-3" />
                          <span className="truncate max-w-[140px]">{folder.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetForm}
                  className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingId ? 'Save Rule' : 'Add Rule'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Rules List */}
          {rules.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-6 text-center space-y-1.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <p className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                No rules yet
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Create a rule like &ldquo;if Channel contains Lofi &rarr; assign topic Focus &amp; tag #study&rdquo;.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className={`rounded-xl border px-3 py-2.5 flex items-start justify-between gap-3 ${
                    rule.enabled ? '' : 'opacity-55'
                  }`}
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={rule.enabled}
                        onClick={() => handleToggleRule(rule.id)}
                        className="w-7 h-4 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer flex items-center"
                        style={{
                          backgroundColor: rule.enabled ? 'var(--accent)' : 'var(--border-strong)',
                          justifyContent: rule.enabled ? 'flex-end' : 'flex-start',
                        }}
                        aria-label={rule.enabled ? `Disable ${rule.name}` : `Enable ${rule.name}`}
                      >
                        <span className="w-3 h-3 rounded-full bg-white shadow-sm" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditRule(rule)}
                        className="text-xs font-semibold truncate hover:underline text-left cursor-pointer"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {rule.name}
                      </button>
                    </div>
                    <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      If <span className="font-medium">{MATCH_FIELD_LABELS[rule.matchField]}</span> contains{' '}
                      <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                        &ldquo;{rule.matchValue}&rdquo;
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      {rule.assignTopic && (
                        <span
                          className="px-1.5 py-0.5 rounded font-medium"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          Topic: {rule.assignTopic}
                        </span>
                      )}
                      {(rule.assignFolderIds ?? []).map((fid) => {
                        const fName = folderNameById.get(fid);
                        if (!fName) return null;
                        return (
                          <span
                            key={fid}
                            className="px-1.5 py-0.5 rounded border inline-flex items-center gap-1"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <Folder className="w-2.5 h-2.5" />
                            <span>{fName}</span>
                          </span>
                        );
                      })}
                      {(rule.assignTags ?? []).map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded border inline-flex items-center gap-0.5 font-mono"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <Tag className="w-2.5 h-2.5" />
                          <span>#{tag}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule.id)}
                    aria-label={`Delete rule ${rule.name}`}
                    className="h-7 w-7 rounded-lg inline-flex items-center justify-center hover:bg-[var(--bg-surface-hover)] shrink-0 cursor-pointer"
                    style={{ color: 'var(--danger)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
