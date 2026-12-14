import type { PlaydropSDK } from "playdrop-sdk-types";
type Box = { left: number; top: number; right: number; bottom: number };
/** Fit real UI boxes around host corners; keep the original CSS for unknown/clear hosts.
 * Each template carries this small helper so a copied template has no runtime dependency. */
export function observeCorners(sdk: PlaydropSDK, selectors: string): () => void {
  const host = sdk.host;
  let corners = host.reservedCorners ?? null;
  if (typeof document === "undefined") return host.onReservedCornersChange(() => {});
  let frame = 0;
  const properties = ["translate", "max-width", "max-height", "min-width", "min-height", "overflow-x", "overflow-y", "box-sizing", "touch-action", "overscroll-behavior"];
  const saved = new Map<HTMLElement, { value: string; priority: string }[]>();
  const restore = () => {
    for (const [element, values] of saved)
      properties.forEach((p, i) => values[i].value ? element.style.setProperty(p, values[i].value, values[i].priority) : element.style.removeProperty(p));
    saved.clear();
  };
  // Read CSS env() insets in CSS pixels, independently of the template's variable names.
  const safe = document.createElement("div");
  safe.dataset.hostSafeArea = "";
  safe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.body.append(safe);
  const intersects = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const observe = () => mutations.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class", "style", "open", "data-page", "data-kind", "data-screen", "data-input-mode", "data-touch", "data-context"] });
  const layout = () => {
    frame = 0;
    mutations.disconnect(); // Our own temporary measurements must not schedule another mutation pass.
    restore();
    const reserved: Box[] = corners ? [
      { left: 0, top: 0, right: corners.topLeft.width, bottom: corners.topLeft.height },
      { left: innerWidth - corners.topRight.width, top: 0, right: innerWidth, bottom: corners.topRight.height },
    ].filter(r => r.right > r.left && r.bottom > 0) : [];
    if (reserved.length) {
      const css = getComputedStyle(safe), inset = (p: string) => parseFloat(css.getPropertyValue(p)) || 0;
      const bounds = { left: 8 + inset("padding-left"), top: 8 + inset("padding-top"), right: innerWidth - 8 - inset("padding-right"), bottom: innerHeight - 8 - inset("padding-bottom") };
      const elements = [...document.querySelectorAll<HTMLElement>(selectors)];
      const placed: Box[] = [];
      for (const element of elements) {
        observer.observe(element); // Includes newly created and initially hidden targets.
        if (!element.getClientRects().length || element.closest("[hidden]") || getComputedStyle(element).visibility !== "visible") continue;
        // Select either a panel or its contents, never both.
        if (elements.some(parent => parent !== element && parent.contains(element))) continue;
        const original = element.getBoundingClientRect();
        if (!original.width || !original.height) continue;
        const obstacles = [...reserved, ...placed];
        // Maximal free rectangles are bounded by viewport/corner/previous HUD edges.
        const xs = [bounds.left, ...obstacles.map(r => r.right + 8)].filter(x => x >= bounds.left && x < bounds.right);
        const rights = [bounds.right, ...obstacles.map(r => r.left - 8)].filter(x => x <= bounds.right && x > bounds.left);
        const tops = [bounds.top, ...obstacles.map(r => r.bottom + 8)].filter(y => y >= bounds.top && y < bounds.bottom);
        const bottoms = [bounds.bottom, ...obstacles.map(r => r.top - 8)].filter(y => y <= bounds.bottom && y > bounds.top);
        let best: (Box & { score: number }) | undefined;
        for (const left of xs) for (const right of rights) for (const top of tops) for (const bottom of bottoms) {
          const area = { left, right, top, bottom }, w = right - left, h = bottom - top;
          if (w <= 0 || h <= 0 || obstacles.some(r => intersects(area, r))) continue;
          const width = Math.min(original.width, w), height = Math.min(original.height, h);
          const x = Math.max(left, Math.min(original.left, right - width)), y = Math.max(top, Math.min(original.top, bottom - height));
          // Prefer full-sized panels, then the least shrinkage and shortest movement.
          const score = (1 - width * height / (original.width * original.height)) * 100000 + Math.hypot(x - original.left, y - original.top);
          if (!best || score < best.score) best = { ...area, score };
        }
        if (!best) continue; // No usable space exists; do not invent space outside the viewport.
        const nativeWidth = element.offsetWidth, nativeHeight = element.offsetHeight;
        saved.set(element, properties.map(p => ({ value: element.style.getPropertyValue(p), priority: element.style.getPropertyPriority(p) })));
        element.style.boxSizing = "border-box";
        element.style.minWidth = "0"; element.style.minHeight = "0";
        element.style.maxWidth = `${Math.min(nativeWidth, best.right - best.left)}px`;
        // Narrow text can wrap after fitting around a reserved corner. Its old
        // one-line height must not clip the final word in a non-interactive HUD.
        const wraps = element.matches("#section-hint, #drive-hint");
        element.style.maxHeight = `${wraps ? best.bottom - best.top : Math.min(nativeHeight, best.bottom - best.top)}px`;
        element.style.overflow = "auto";
        if (element.matches(".panel, #menu, .menu-shell, .menu-content, .editor-content, .investigation-sheet, #panel")) element.style.touchAction = "pan-x pan-y";
        element.style.overscrollBehavior = "contain";
        // Width changes wrap content and centering transforms change its origin: measure again.
        let box = element.getBoundingClientRect();
        // A rotated document's visual bounds exceed its CSS width/height. Bound
        // those measured pixels too, without removing centering or presentation transforms.
        for (let attempt = 0; attempt < 3; attempt++) {
          const excessX = Math.max(0, box.width - (best.right - best.left));
          const excessY = Math.max(0, box.height - (best.bottom - best.top));
          if (excessX < 0.1 && excessY < 0.1) break;
          if (excessX) element.style.maxWidth = `${Math.max(1, element.offsetWidth - excessX - 1)}px`;
          if (excessY) element.style.maxHeight = `${Math.max(1, element.offsetHeight - excessY - 1)}px`;
          box = element.getBoundingClientRect();
        }
        const x = Math.max(best.left, Math.min(box.left, best.right - box.width));
        const y = Math.max(best.top, Math.min(box.top, best.bottom - box.height));
        const base = getComputedStyle(element).translate;
        const [tx = "0px", ty = "0px", tz] = base === "none" ? [] : base.split(" ");
        element.style.translate = `calc(${tx} + ${x - box.left}px) calc(${ty} + ${y - box.top}px)${tz ? ` ${tz}` : ""}`;
        placed.push({ left: x, top: y, right: x + box.width, bottom: y + box.height });
      }
    }
    observe();
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(layout); };
  const observer = new ResizeObserver(schedule);
  const mutations = new MutationObserver(records => {
    const targets = [...document.querySelectorAll(selectors)];
    // Renderer/world transforms do not affect these UI boxes. ResizeObserver handles
    // content rewrapping; mutations cover visibility and newly inserted UI targets.
    if (records.some(record => {
      if (record.type === "childList") return [...record.addedNodes].some(node => node instanceof Element && (node.matches(selectors) || node.querySelector(selectors)));
      return record.target instanceof Element && targets.some(target => record.target === target || (record.target as Element).contains(target));
    })) schedule();
  });
  for (const element of document.querySelectorAll(selectors)) observer.observe(element);
  const off = host.onReservedCornersChange(value => { corners = value ?? null; schedule(); });
  addEventListener("resize", schedule); addEventListener("orientationchange", schedule);
  layout();
  return () => {
    off(); observer.disconnect(); mutations.disconnect();
    removeEventListener("resize", schedule); removeEventListener("orientationchange", schedule);
    cancelAnimationFrame(frame); restore(); safe.remove();
  };
}
