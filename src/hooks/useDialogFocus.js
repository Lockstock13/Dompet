import { useEffect } from "react";

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabIndex]:not([tabIndex="-1"])';

/**
 * Minimal dialog focus management: move focus into the card on open,
 * keep Tab cycling inside it, close on Escape, restore focus on unmount.
 */
export function useDialogFocus(cardRef, open, onEscape) {
  useEffect(() => {
    if (!open) return undefined;
    const card = cardRef.current;
    const previouslyFocused = document.activeElement;

    const focusables = () =>
      card ? [...card.querySelectorAll(FOCUSABLE)] : [];
    const initial = focusables()[0] || card;
    initial?.focus?.({ preventScroll: true });

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onEscape?.();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      if (previouslyFocused && typeof previouslyFocused.focus === "function") {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [cardRef, open, onEscape]);
}
