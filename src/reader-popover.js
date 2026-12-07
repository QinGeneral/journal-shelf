// EPUB text lives in a chapter iframe. PDF text and both marker layers use
// the reader document's coordinates.
export function selectedLine(selection) {
  const range = selection.getRangeAt(0).cloneRange();
  const doc = range.startContainer.ownerDocument;
  const frame = doc.defaultView.frameElement;
  const backward = selection.focusNode === range.startContainer && selection.focusOffset === range.startOffset;
  return (bounds) => {
    if (!range.commonAncestorContainer.isConnected || (frame && !frame.isConnected)) return;
    const offset = frame?.getBoundingClientRect();
    const rects = Array.from(range.getClientRects());
    if (!backward) rects.reverse();
    for (const rect of rects) {
      if (!rect.width || !rect.height) continue;
      const left = Math.max(bounds.left, rect.left + (offset?.left || 0));
      const right = Math.min(bounds.right, rect.right + (offset?.left || 0));
      const top = rect.top + (offset?.top || 0), bottom = rect.bottom + (offset?.top || 0);
      if (right > left && top < bounds.bottom && bottom > bounds.top)
        return { x: (left + right) / 2, top, bottom };
    }
  };
}

export function tappedLine(stroke, x) {
  const rect = stroke.getBoundingClientRect();
  const fraction = Math.max(0, Math.min(1, (x - rect.left) / (rect.width || 1)));
  return () => {
    if (!stroke.isConnected) return;
    const { left, width, top, bottom } = stroke.getBoundingClientRect();
    if (width && bottom > top) return { x: left + width * fraction, top, bottom };
  };
}

export function trackReaderPopover(signal) {
  const stage = document.querySelector(".reading-stage");
  const viewport = window.visualViewport;
  let popup, anchor, frame;

  function place() {
    if (!popup || popup.hidden || !popup.hasAttribute("data-anchored")) return;
    const stageRect = stage.getBoundingClientRect();
    const vx = viewport?.offsetLeft || 0, vy = viewport?.offsetTop || 0;
    const bounds = {
      left: Math.max(stageRect.left, vx), top: Math.max(stageRect.top, vy),
      right: Math.min(stageRect.right, vx + (viewport?.width ?? innerWidth)),
      bottom: Math.min(stageRect.bottom, vy + (viewport?.height ?? innerHeight)),
    };
    const point = anchor(bounds);
    if (!point || point.x < bounds.left || point.x > bounds.right || point.top >= bounds.bottom || point.bottom <= bounds.top) {
      popup.hidden = true;
      return;
    }
    const gap = 8;
    const left = bounds.left + gap, right = bounds.right - gap;
    const above = point.top - gap - (bounds.top + gap);
    const below = bounds.bottom - gap - (point.bottom + gap);
    popup.style.setProperty("--popup-width", Math.max(0, right - left) + "px");
    popup.style.setProperty("--popup-height", Math.max(0, above, below) + "px");
    const { width, height } = popup.getBoundingClientRect();
    const x = Math.max(left, Math.min(point.x - width / 2, right - width));
    const y = above >= height || above >= below ? point.top - gap - height : point.bottom + gap;
    popup.style.setProperty("--popup-left", (x - stageRect.left) + "px");
    popup.style.setProperty("--popup-top", (y - stageRect.top) + "px");
  }

  function schedule() {
    if (frame || !popup || popup.hidden) return;
    frame = requestAnimationFrame(() => { frame = 0; place(); });
  }
  document.getElementById("reader-view").addEventListener("scroll", schedule, { capture: true, passive: true, signal });
  window.addEventListener("resize", schedule, { signal });
  viewport?.addEventListener("resize", schedule, { signal });
  viewport?.addEventListener("scroll", schedule, { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });
  return (element, getAnchor) => {
    popup = element;
    anchor = getAnchor;
    popup.toggleAttribute("data-anchored", !!anchor);
    popup.hidden = false;
    place();
  };
}
