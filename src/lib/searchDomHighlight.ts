const ACTIVE_TIMERS = new Map<HTMLElement, number>();
let activeCancelPoll: (() => void) | null = null;

function escapeAttrValue(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, "\\$&");
}

function pulseElement(el: HTMLElement, durationMs: number): void {
  const prevTimer = ACTIVE_TIMERS.get(el);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
  }
  el.classList.remove("kanso-search-target-pulse");
  // Force reflow so repeating a jump to the same element re-triggers animation
  void el.offsetWidth;
  el.classList.add("kanso-search-target-pulse");

  try {
    el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  } catch {
    el.scrollIntoView();
  }

  const timer = window.setTimeout(() => {
    el.classList.remove("kanso-search-target-pulse");
    ACTIVE_TIMERS.delete(el);
  }, durationMs);
  ACTIVE_TIMERS.set(el, timer);
}

/**
 * Finds `[data-search-target-id="<id>"]` (retried across several frames after
 * React view/tab/date transitions), scrolls it smoothly into view, and applies
 * `.kanso-search-target-pulse` for `durationMs`.
 */
export function focusAndPulseSearchTarget(
  targetId: string,
  attributeName = "data-search-target-id",
  durationMs = 4500,
): void {
  if (typeof document === "undefined" || !targetId) return;

  if (activeCancelPoll) {
    activeCancelPoll();
    activeCancelPoll = null;
  }

  const selector = `[${attributeName}="${escapeAttrValue(targetId)}"]`;
  let cancelled = false;
  let rafId = 0;
  let attempts = 0;
  const maxAttempts = 36; // ~600ms across 60Hz frames

  activeCancelPoll = () => {
    cancelled = true;
    if (rafId) window.cancelAnimationFrame(rafId);
  };

  const tryFind = () => {
    if (cancelled) return;
    const matches = Array.from(document.querySelectorAll<HTMLElement>(selector));
    const visibleMatch =
      matches.find((el) => el.getClientRects().length > 0) ?? matches[0] ?? null;
    if (visibleMatch) {
      activeCancelPoll = null;
      pulseElement(visibleMatch, durationMs);
      return;
    }
    attempts += 1;
    if (attempts < maxAttempts) {
      rafId = window.requestAnimationFrame(tryFind);
    } else {
      activeCancelPoll = null;
    }
  };

  rafId = window.requestAnimationFrame(tryFind);
}
