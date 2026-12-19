// src/lib/calculator-ui/donut-scale.js
// Shared dynamic auto-scale helper for the center total figure in AU and TW
// Total Package donut charts. Keeps a fixed base font-size with tabular-nums
// and smoothly scales down via CSS transform when the formatted string exceeds
// the inner circle's safe width (no layout jitter on slider drag).

const MIN_SCALE = 0.55;
const FALLBACK_SAFE_WIDTH_PX = 86;

export function updateDonutCenterScale(el) {
  if (!el || typeof window === 'undefined') return;
  const text = (el.textContent || '').trim();
  if (!text) {
    el.style.transform = '';
    return;
  }

  const wrap = el.closest('.donut-svg-wrap');
  // SVG geometry: viewBox 184, r = 72, stroke-width = 18 -> inner hole diameter = (72 - 9) * 2 = 126
  // Safe chord width inside inner circle with generous visual breathing room ≈ 126/184 * 0.84 ≈ 0.575
  const wrapW = wrap ? wrap.clientWidth : 0;
  const safeWidth = wrapW > 0 ? Math.max(60, wrapW * 0.58) : FALLBACK_SAFE_WIDTH_PX;

  // scrollWidth is unaffected by CSS transform: scale(...)
  const naturalWidth = el.scrollWidth || 0;
  if (naturalWidth <= 0) return;

  const scale = naturalWidth > safeWidth ? Math.max(MIN_SCALE, safeWidth / naturalWidth) : 1;
  el.style.transform = scale < 0.999 ? `scale(${scale.toFixed(3)})` : '';
}
