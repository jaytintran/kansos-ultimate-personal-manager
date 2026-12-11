import React, { useEffect, useLayoutEffect, useRef, useState } from "react";

interface AutoWrapTitleFieldProps {
  entityKey: string;
  value: string;
  onChange: (nextValue: string) => void;
  onBlur?: () => void;
  onEnter?: () => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  style?: React.CSSProperties;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

/**
 * Multi-line auto-wrapping title field built with CSS Grid ghost-mirror sizing
 * and unfocused-only DOM synchronization so mobile IME / Android Gboard never
 * resets the selection cursor to index 0 while composing or typing.
 */
export const AutoWrapTitleField: React.FC<AutoWrapTitleFieldProps> = ({
  entityKey,
  value,
  onChange,
  onBlur,
  onEnter,
  placeholder = "Untitled",
  ariaLabel,
  className = "",
  style,
  inputRef,
}) => {
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const lastEntityKeyRef = useRef<string>(entityKey);
  const [mirrorText, setMirrorText] = useState<string>(value);

  const assignRef = (el: HTMLTextAreaElement | null) => {
    internalRef.current = el;
    if (inputRef) {
      (inputRef as React.MutableRefObject<HTMLTextAreaElement | null>).current =
        el;
    }
  };

  // Sync incoming value onto the DOM textarea only when switching documents or
  // when the field is NOT focused — never overwrite an active IME buffer.
  useLayoutEffect(() => {
    const el = internalRef.current;
    const entityChanged = lastEntityKeyRef.current !== entityKey;
    if (entityChanged) {
      lastEntityKeyRef.current = entityKey;
    }

    if (!el) {
      setMirrorText(value);
      return;
    }

    const isFocused = document.activeElement === el;
    if (entityChanged || (!isFocused && el.value !== value)) {
      el.value = value;
      setMirrorText(value);
    }
  }, [entityKey, value]);

  // Keep mirrorText synced if external updates arrive while unfocused
  useEffect(() => {
    const el = internalRef.current;
    if (!el || document.activeElement !== el) {
      setMirrorText(value);
    }
  }, [value]);

  return (
    <div className="grid w-full min-w-0">
      <div
        aria-hidden="true"
        className={`col-start-1 row-start-1 invisible pointer-events-none select-none whitespace-pre-wrap break-words min-h-[1.35em] ${className}`}
        style={style}
      >
        {mirrorText ? `${mirrorText}\u200b` : `${placeholder}\u200b`}
      </div>
      <textarea
        ref={assignRef}
        rows={1}
        dir="auto"
        defaultValue={value}
        onChange={(e) => {
          const raw = e.currentTarget.value;
          const sanitized = /[\r\n]/.test(raw)
            ? raw.replace(/[\r\n]+/g, " ")
            : raw;
          if (sanitized !== raw) {
            const caret = e.currentTarget.selectionStart ?? sanitized.length;
            e.currentTarget.value = sanitized;
            try {
              const clamped = Math.min(caret, sanitized.length);
              e.currentTarget.setSelectionRange(clamped, clamped);
            } catch {
              // Ignore on non-selectable states
            }
          }
          setMirrorText(sanitized);
          onChange(sanitized);
        }}
        onBlur={() => {
          onBlur?.();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onEnter?.();
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className={`col-start-1 row-start-1 w-full min-w-0 resize-none overflow-hidden bg-transparent outline-none whitespace-pre-wrap break-words ${className}`}
        style={style}
      />
    </div>
  );
};
