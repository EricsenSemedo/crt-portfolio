import { useEffect, useRef, type RefObject } from "react";

interface UseModalAccessibilityOptions {
  isOpen: boolean;
  dialogRef: RefObject<HTMLElement | null>;
  backgroundRef?: RefObject<HTMLElement | null>;
  onClose?: () => void;
  initialFocus?: "first" | "dialog";
}

const activeModalStack: HTMLElement[] = [];

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selectors = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]',
    'video[controls]',
    'audio[controls]',
  ];

  return Array.from(container.querySelectorAll<HTMLElement>(selectors.join(","))).filter((element) => {
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      if (getComputedStyle(ancestor).display === "none") return false;
      if (ancestor === container) break;
    }
    const tabIndex = Number(element.getAttribute("tabindex"));
    return !(Number.isInteger(tabIndex) && tabIndex < 0) &&
      !element.hasAttribute("disabled") &&
      !element.inert &&
      element.closest("[inert]") === null &&
      element.closest('[hidden], [aria-hidden="true"]') === null &&
      getComputedStyle(element).display !== "none" &&
      getComputedStyle(element).visibility !== "hidden";
  });
}

function isTopmostModal(dialog: HTMLElement): boolean {
  return activeModalStack[activeModalStack.length - 1] === dialog;
}

/**
 * Adds modal keyboard behavior and temporarily removes background content from interaction.
 */
/** Controls outside the dialog that stay usable with it, like the prototype remote, join its Tab loop. */
function getLoopElements(dialog: HTMLElement) {
  const companions = [...document.querySelectorAll<HTMLElement>("[data-modal-companion]")];
  return [...getFocusableElements(dialog), ...companions.flatMap(getFocusableElements)];
}

function isInLoop(dialog: HTMLElement, element: HTMLElement) {
  return dialog.contains(element) || element.closest("[data-modal-companion]") !== null;
}

export function useModalAccessibility({
  isOpen,
  dialogRef,
  backgroundRef,
  onClose,
  initialFocus = "first",
}: UseModalAccessibilityOptions) {
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  // Keep a stable ref to onClose so the effect doesn't re-run when callers
  // pass inline arrow functions (which create a new reference every render).
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    // Capture a non-null reference for use inside closures below,
    // since TypeScript doesn't carry the narrowing into nested functions.
    const dialogEl: HTMLElement = dialog;

    const existingDialogIndex = activeModalStack.lastIndexOf(dialogEl);
    if (existingDialogIndex !== -1) {
      activeModalStack.splice(existingDialogIndex, 1);
    }
    activeModalStack.push(dialogEl);
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const background = backgroundRef?.current;
    const previousAriaHidden = background?.getAttribute("aria-hidden") ?? null;
    const previousInert = background?.inert ?? false;

    if (background) {
      background.inert = true;
      background.setAttribute("aria-hidden", "true");
    }

    const frame = window.requestAnimationFrame(() => {
      if (!isTopmostModal(dialogEl)) return;
      const [firstFocusable] = getFocusableElements(dialogEl);
      (initialFocus === "dialog" ? dialogEl : firstFocusable ?? dialogEl).focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (!isTopmostModal(dialogEl)) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }

      if (event.key !== "Tab") return;

      const focusableElements = getLoopElements(dialogEl);
      if (focusableElements.length === 0) {
        event.preventDefault();
        dialogEl.focus();
        return;
      }

      const firstFocusable = focusableElements[0];
      const lastFocusable = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const isOutsideDialog = !activeElement || !isInLoop(dialogEl, activeElement) || activeElement === dialogEl;

      if (event.shiftKey) {
        if (isOutsideDialog || activeElement === firstFocusable) {
          event.preventDefault();
          lastFocusable.focus();
        }
        return;
      }

      if (isOutsideDialog || activeElement === lastFocusable) {
        event.preventDefault();
        firstFocusable.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown, true);
      const dialogIndex = activeModalStack.lastIndexOf(dialogEl);
      if (dialogIndex !== -1) {
        activeModalStack.splice(dialogIndex, 1);
      }

      if (background) {
        background.inert = previousInert;

        if (previousAriaHidden === null) {
          background.removeAttribute("aria-hidden");
        } else {
          background.setAttribute("aria-hidden", previousAriaHidden);
        }
      }

      const elementToRestore = restoreFocusRef.current;
      if (elementToRestore && elementToRestore.isConnected) {
        elementToRestore.focus();
      }
    };
  }, [backgroundRef, dialogRef, initialFocus, isOpen]);
}
