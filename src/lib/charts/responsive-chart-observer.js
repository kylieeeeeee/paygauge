// src/lib/charts/responsive-chart-observer.js
// Shared responsive viewport & container width observer for inline SVG charts.
// Ensures SVG charts immediately recalculate viewBox & redraw whenever the viewport
// crosses the mobile compact breakpoint (<= 639px) or container width changes, and
// cleanly disconnects on Astro ClientRouter `astro:before-swap`.

const COMPACT_MEDIA_QUERY = '(max-width: 639px)';

export function isCompactChartViewport() {
  return typeof window !== 'undefined' && window.matchMedia(COMPACT_MEDIA_QUERY).matches;
}

/**
 * Observe viewport breakpoint crossings and container width changes for SVG charts.
 * @param {Element | Array<Element | null | undefined>} targets - Container element(s) to observe
 * @param {() => void} onRedraw - Callback that re-renders the SVG chart(s) using current state
 * @param {{ debounceMs?: number }} [options]
 * @returns {() => void} cleanup function
 */
export function bindResponsiveChartRedraw(targets, onRedraw, { debounceMs = 120 } = {}) {
  if (typeof window === 'undefined' || typeof onRedraw !== 'function') {
    return () => {};
  }

  const elements = (Array.isArray(targets) ? targets : [targets]).filter(Boolean);
  const mq = window.matchMedia(COMPACT_MEDIA_QUERY);
  let lastCompact = mq.matches;
  const lastWidths = new Map();
  let timerId = null;
  let cleanedUp = false;

  const scheduleRedraw = (immediate = false) => {
    if (cleanedUp) return;
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    if (immediate) {
      onRedraw();
      return;
    }
    timerId = window.setTimeout(() => {
      timerId = null;
      if (!cleanedUp) onRedraw();
    }, debounceMs);
  };

  const handleMqChange = () => {
    if (mq.matches !== lastCompact) {
      lastCompact = mq.matches;
      scheduleRedraw(true);
    }
  };

  mq.addEventListener('change', handleMqChange);

  let ro = null;
  if (typeof ResizeObserver !== 'undefined' && elements.length > 0) {
    ro = new ResizeObserver((entries) => {
      let widthChanged = false;
      for (const entry of entries) {
        const w = Math.round(entry.contentRect?.width ?? 0);
        if (w <= 0) continue;
        const prev = lastWidths.get(entry.target);
        if (prev === undefined) {
          lastWidths.set(entry.target, w);
        } else if (Math.abs(w - prev) >= 8) {
          lastWidths.set(entry.target, w);
          widthChanged = true;
        }
      }
      if (widthChanged) {
        const nowCompact = mq.matches;
        const crossed = nowCompact !== lastCompact;
        lastCompact = nowCompact;
        scheduleRedraw(crossed);
      }
    });
    for (const el of elements) {
      const rectW = Math.round(el.getBoundingClientRect().width);
      if (rectW > 0) lastWidths.set(el, rectW);
      ro.observe(el);
    }
  }

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    mq.removeEventListener('change', handleMqChange);
    if (ro) {
      ro.disconnect();
      ro = null;
    }
    document.removeEventListener('astro:before-swap', cleanup);
  };

  document.addEventListener('astro:before-swap', cleanup, { once: true });
  return cleanup;
}
