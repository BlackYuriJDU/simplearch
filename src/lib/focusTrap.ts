/**
 * Keyboard focus cycling for the script modal.
 *
 * Kept out of the component so the wrap decisions can be unit tested; the
 * component only maps the result back onto real DOM nodes.
 */

/**
 * Where Tab (or Shift+Tab) should move focus inside a dialog.
 *
 * `activeIndex` is the position of `document.activeElement` in the dialog's
 * focusable list. Three special values:
 *
 * - `-1` — focus is on the dialog container itself, or outside the dialog.
 *   Both ends of the trap wrap to the other end.
 * - `null` — focus is on something inside the dialog that the trap does not
 *   list, such as a scroll container the browser made sequentially focusable.
 *   Returns `null` so the browser keeps moving forward in DOM order instead of
 *   jumping back to an edge.
 *
 * A `count` of `0` also returns `null`; the caller must block the key press
 * itself when there is nothing focusable to land on.
 */
export function nextFocusIndex(
  count: number,
  activeIndex: number | null,
  shift: boolean,
): number | null {
  if (count <= 0 || activeIndex === null) return null;
  if (activeIndex < 0) return shift ? count - 1 : 0;
  if (shift) return activeIndex === 0 ? count - 1 : null;
  return activeIndex === count - 1 ? 0 : null;
}

/** Selector for the elements a hand-rolled trap should cycle through. */
export const FOCUSABLE_SELECTOR =
  'a[href]:not([disabled]), button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])';

/**
 * Whether an element matched by {@link FOCUSABLE_SELECTOR} can actually take
 * focus right now. Disabled controls and anything without a client rect
 * (`display: none`, a hidden ancestor, zero size) are skipped, as is anything
 * whose computed `visibility` keeps it out of the tab order.
 *
 * `visibility` is injectable so the decision can be tested without a DOM.
 */
export function isTrapFocusable(el: HTMLElement, visibility?: string): boolean {
  if (el.hasAttribute("disabled")) {
    return false;
  }
  if (el.getClientRects().length === 0) return false;
  const resolved = visibility ?? getComputedStyle(el).visibility;
  return resolved !== "hidden" && resolved !== "collapse";
}
