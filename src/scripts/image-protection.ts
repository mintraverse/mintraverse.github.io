/**
 * Lightweight image protection for published photos.
 *
 * Mark a container with `data-protect-images` (or a single <img> with `data-protect`) and every
 * image inside it, including ones added later by script, gets:
 *   - no right-click menu (desktop) and no long-press menu (Android Chrome fires `contextmenu`)
 *   - no native image dragging
 *   - no iOS long-press "save image" callout (CSS `-webkit-touch-callout`, in base.css)
 *
 * It only reduces casual saving. Screenshots, direct URLs, dev tools and the public repo still work,
 * by design. Only images are affected: text stays selectable, buttons, swipes, holds, zoom and
 * scrolling keep working because nothing here touches pointer or touch events.
 */

export const PROTECTED_IMAGE = '[data-protect-images] img, img[data-protect]';

/** a photo frame whose image ignores the pointer (little wonders): the click lands on the frame */
const PROTECTED_FRAME = '[data-protect-images] :has(> img)';

const isProtected = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  (target instanceof HTMLImageElement ? target.matches(PROTECTED_IMAGE) : target.matches(PROTECTED_FRAME));

let installed = false;

export function installImageProtection(): void {
  if (installed) return;
  installed = true;

  document.addEventListener('contextmenu', (e) => {
    if (isProtected(e.target)) e.preventDefault();
  });

  document.addEventListener('dragstart', (e) => {
    if (isProtected(e.target)) e.preventDefault();
  });
}
