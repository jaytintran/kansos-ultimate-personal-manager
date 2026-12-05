import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface InlineTitleEditProps {
  value: string;
  onCommit: (nextTitle: string) => void;
  onContinueToBody?: () => void;
  allowMobileEdit?: boolean;
  disabled?: boolean;
  seamless?: boolean;
  singleLine?: boolean;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
}

export const InlineTitleEdit: React.FC<InlineTitleEditProps> = ({
  value,
  onCommit,
  onContinueToBody,
  allowMobileEdit = false,
  disabled = false,
  seamless = false,
  singleLine = false,
  className = '',
  style,
  placeholder = 'Untitled',
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const committedRef = useRef(false);

  useEffect(() => {
    if (!editing) {
      setDraft(value);
    }
  }, [value, editing]);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!editing || !el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [editing, draft]);

  const startEditing = (e: React.MouseEvent) => {
    if (disabled) return;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
    if (isMobile && !allowMobileEdit) {
      return; // Let row click open DetailSheet on mobile
    }
    e.stopPropagation();
    committedRef.current = false;
    setDraft(value);
    setEditing(true);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  };

  const commit = () => {
    if (committedRef.current) return;
    committedRef.current = true;
    const trimmed = draft.trim();
    setEditing(false);
    if (trimmed && trimmed !== value) {
      onCommit(trimmed);
    } else {
      setDraft(value);
    }
  };

  const cancel = () => {
    committedRef.current = true;
    setDraft(value);
    setEditing(false);
  };

  if (editing) {
    return (
      <textarea
        ref={textareaRef}
        rows={1}
        value={draft}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={() => cancel()}
        onChange={(e) => setDraft(e.target.value.replace(/\r?\n/g, ' '))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            commit();
            onContinueToBody?.();
          } else if (e.key === 'Tab' && !e.shiftKey && onContinueToBody) {
            e.preventDefault();
            e.stopPropagation();
            commit();
            onContinueToBody();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
        placeholder={placeholder}
        className={
          seamless
            ? `w-full resize-none overflow-hidden bg-transparent border-0 outline-none ring-0 focus:ring-0 focus:outline-none rounded-none px-0 py-0.5 m-0 leading-snug ${className}`
            : `w-full resize-none overflow-hidden bg-[var(--bg-surface-subtle)] border-0 outline-none rounded-md px-1.5 -mx-1.5 py-0.5 m-0 leading-snug ring-1 ring-[var(--accent)]/40 transition-colors ${className}`
        }
        style={{
          color: 'var(--text-primary)',
          ...style,
        }}
      />
    );
  }

  return (
    <span
      onClick={startEditing}
      className={`block ${singleLine ? 'truncate' : 'break-words'} leading-snug ${
        seamless
          ? 'px-0 py-0.5'
          : 'rounded-md px-1.5 -mx-1.5 py-0.5 transition-colors'
      } ${
        !disabled
          ? seamless
            ? 'sm:cursor-text'
            : 'sm:cursor-text sm:hover:bg-[var(--bg-surface-hover)]/75'
          : ''
      } ${
        allowMobileEdit && !disabled
          ? seamless
            ? 'cursor-text'
            : 'cursor-text hover:bg-[var(--bg-surface-hover)]/75'
          : ''
      } ${className}`}
      style={style}
      title={disabled ? undefined : 'Click to edit title · Double-click for details'}
    >
      {value || placeholder}
    </span>
  );
};
