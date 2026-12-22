// src/lib/hk-ui/hk-tax-allocation-charts.js
// Pure inline SVG horizontal bar chart geometry builder for /hk/tax-allocation (all 10 Policy Area Groups).

import {
  formatHkdWhole,
  getHkPolicyAreaName,
} from './hk-tax-allocation-i18n.js';

export const HK_ALLOC_BAR_TONES = Object.freeze([
  'var(--accent)',
  'var(--chart-super)',
  'var(--warn)',
  'var(--chart-super-sac)',
  'var(--danger)',
  '#14b8a6',
  '#ec4899',
  '#f59e0b',
  '#06b6d4',
  'var(--text-3)',
]);

function estimateSvgLabelWidth(text, fontSize) {
  let w = 0;
  for (const ch of String(text || '')) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x2e80 && cp <= 0x9fff) w += fontSize * 1.05;
    else if (cp >= 0xac00 && cp <= 0xd7af) w += fontSize * 0.98;
    else if (cp >= 0x3040 && cp <= 0x30ff) w += fontSize * 1.0;
    else if (cp >= 0x0e00 && cp <= 0x0e7f) {
      const isZeroWidth =
        (cp >= 0x0e31 && cp <= 0x0e3a && cp !== 0x0e32 && cp !== 0x0e33) ||
        (cp >= 0x0e47 && cp <= 0x0e4e);
      w += isZeroWidth ? 0 : fontSize * 0.58;
    } else if (ch === ' ') w += fontSize * 0.28;
    else if ("ilI1|.,:;'!".includes(ch)) w += fontSize * 0.3;
    else if ('mwMW@%&'.includes(ch)) w += fontSize * 0.86;
    else w += fontSize * 0.58;
  }
  return w;
}

export function buildHkTaxAllocationBarChartGeometry(allocation, lang = 'en') {
  const ranked = allocation.rankedItems || [];
  const items = ranked.map((item, idx) => ({
    id: item.id,
    label: getHkPolicyAreaName(item.id, lang),
    sharePct: item.sharePercent,
    annual: item.annualAmount,
    annualLabel: formatHkdWhole(item.annualAmount),
    pctLabel: `${item.sharePercent.toFixed(1)}%`,
    color: HK_ALLOC_BAR_TONES[idx % HK_ALLOC_BAR_TONES.length],
  }));

  const maxShare = Math.max(...items.map((x) => x.sharePct), 1);
  const vbW = 680;
  const rowH = 30;
  const padT = 10;
  const padB = 10;
  const labelX = 0;
  const widest = Math.max(...items.map((i) => estimateSvgLabelWidth(i.label, 11.5)), 0);
  const barStartX = Math.max(152, Math.min(220, Math.ceil(widest + 16)));
  const rightValuePad = 116;
  const barMaxW = vbW - barStartX - rightValuePad;
  const barH = 12;
  const vbH = padT + items.length * rowH + padB;

  const rows = items.map((item, idx) => {
    const yCenter = padT + idx * rowH + rowH / 2;
    const barY = yCenter - barH / 2;
    const barW = Math.max(4, Number(((item.sharePct / maxShare) * barMaxW).toFixed(2)));
    return {
      ...item,
      index: idx,
      yCenter,
      barY,
      barH,
      barX: barStartX,
      barW,
      barMaxW,
      labelX,
      valueX: vbW - 2,
    };
  });

  return {
    vbW,
    vbH,
    barStartX,
    barMaxW,
    rows,
  };
}
