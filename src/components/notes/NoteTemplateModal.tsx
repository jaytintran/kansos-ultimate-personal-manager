import React, { useEffect } from 'react';
import { LayoutTemplate, X } from 'lucide-react';
import { NOTE_TEMPLATES, NoteTemplateDef, resolveCoverStyle } from '../../utils/noteTemplates';
import { NotePageIcon } from '../IconLibrary';

interface NoteTemplateModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTemplate: (template: NoteTemplateDef) => void;
  contextLabel?: string | null;
}

export const NoteTemplateModal: React.FC<NoteTemplateModalProps> = ({
  open,
  onClose,
  onSelectTemplate,
  contextLabel,
}) => {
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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="note-template-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className="relative z-10 w-full max-w-2xl max-h-[90dvh] sm:max-h-[85vh] flex flex-col rounded-t-2xl sm:rounded-2xl border overflow-hidden animate-in slide-in-from-bottom-4 sm:fade-in sm:zoom-in-95 duration-200"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-popover)',
        }}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <div
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>
        <div
          className="px-5 py-3.5 sm:py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent)',
              }}
            >
              <LayoutTemplate className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="note-template-modal-title"
                className="font-display text-base font-semibold truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                New Note from Template
              </h2>
              <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                {contextLabel
                  ? `Creates a ready-to-write page in ${contextLabel}`
                  : 'Start with structured sections, callouts, checklists, or toggles'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates dialog"
            className="h-9 w-9 sm:h-8 sm:w-8 flex items-center justify-center rounded-lg transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:pb-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
          {NOTE_TEMPLATES.map((tpl) => {
            const coverStyle = resolveCoverStyle(tpl.coverPreset);
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelectTemplate(tpl)}
                className="group text-left rounded-xl border overflow-hidden transition-all hover:border-[var(--accent)] flex flex-col cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div
                  className="h-12 w-full border-b relative flex items-end px-3.5 pb-2"
                  style={{
                    ...(coverStyle || { backgroundColor: 'var(--bg-surface-subtle)' }),
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span
                    className="inline-flex items-center justify-center w-7 h-7 rounded-lg border shadow-xs"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--accent)',
                    }}
                  >
                    <NotePageIcon icon={tpl.icon} className="w-3.5 h-3.5" />
                  </span>
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                  <div className="space-y-1">
                    <div
                      className="font-display text-sm font-semibold group-hover:text-[var(--accent)] transition-colors"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {tpl.name}
                    </div>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {tpl.description}
                    </p>
                  </div>

                  <div
                    className="text-[11px] font-mono truncate"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {tpl.noteStatus}
                    {tpl.tags.length > 0 && ` · ${tpl.tags.map((t) => `#${t}`).join(' · ')}`}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
