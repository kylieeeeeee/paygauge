// src/lib/tw-ui/tw-tax-allocation-charts.js
// Pure inline SVG geometry builders for:
// 1. Full /tw/tax-allocation horizontal bar chart (all 9 official DGBAS functions)
// 2. Compact /tw homepage Bento TwTaxAllocationPreviewCard (top 4 functions + remaining 5)

import {
  formatTwdWhole,
  getTwBudgetCategoryShortName,
} from './tw-tax-allocation-i18n.js';
import { useTranslations } from '../../i18n/index.js';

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

function computeBarStartX(items, { fontSize, gap = 12, minX, maxX }) {
  const widest = Math.max(...items.map((item) => estimateSvgLabelWidth(item.label, fontSize)), 0);
  return Math.max(minX, Math.min(maxX, Math.ceil(widest + gap)));
}

export const TW_TAX_ALLOCATION_BAR_TONES = Object.freeze([
  'var(--accent)',
  'var(--chart-super)',
  'var(--warn)',
  'var(--chart-super-sac)',
  'var(--danger)',
  '#14b8a6',
  '#ec4899',
  '#8b5cf6',
  'var(--text-3)',
]);
const BAR_TONES = TW_TAX_ALLOCATION_BAR_TONES;

/**
 * Full /tw/tax-allocation horizontal bar chart showing all 9 official functions.
 */
export function buildTwTaxAllocationBarChartGeometry(allocation, lang = 'en') {
  const cats = allocation.categories;

  const items = cats.map((cat, idx) => ({
    id: cat.id,
    label: getTwBudgetCategoryShortName(cat, lang),
    sharePct: cat.displayPercentage,
    annual: cat.annual,
    annualLabel: formatTwdWhole(cat.annualRounded),
    pctLabel: `${cat.displayPercentage.toFixed(1)}%`,
    color: BAR_TONES[idx % BAR_TONES.length],
  }));

  const maxShare = Math.max(...items.map((x) => x.sharePct), 1);

  const vbW = 680;
  const rowH = 30;
  const padT = 10;
  const padB = 10;
  const labelX = 0;
  const barStartX = computeBarStartX(items, { fontSize: 11.5, gap: 16, minX: 150, maxX: 214 });
  const rightValuePad = 132;
  const barMaxW = vbW - barStartX - rightValuePad;
  const barH = 12;
  const vbH = padT + items.length * rowH + padB;

  const rows = items.map((item, idx) => {
    const yCenter = padT + idx * rowH + rowH / 2;
    const barY = yCenter - barH / 2;
    const width = Math.max(4, Number(((item.sharePct / maxShare) * barMaxW).toFixed(2)));
    return {
      ...item,
      index: idx,
      yCenter,
      barY,
      barH,
      barX: barStartX,
      barW: width,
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

/**
 * Compact horizontal bar chart for /tw homepage Bento TwTaxAllocationPreviewCard.
 * Shows top 4 functions + remaining 5 combined.
 */
export function buildTwTaxAllocationPreviewGeometry(allocation, lang = 'en') {
  const cats = allocation.categories;
  const top4 = cats.slice(0, 4);
  const rest = cats.slice(4);

  const items = top4.map((cat, idx) => ({
    id: cat.id,
    label: getTwBudgetCategoryShortName(cat, lang),
    sharePct: cat.displayPercentage,
    annualRounded: cat.annualRounded,
    annualLabel: formatTwdWhole(cat.annualRounded),
    pctLabel: `${cat.displayPercentage.toFixed(1)}%`,
    color: BAR_TONES[idx],
  }));

  const { t } = useTranslations(lang);

  if (rest.length > 0) {
    const restShare = Number(rest.reduce((s, c) => s + c.displayPercentage, 0).toFixed(2));
    const restRounded = rest.reduce((s, c) => s + c.annualRounded, 0);
    items.push({
      id: 'all-other',
      label: t('taxAllocation.previewOtherLabel', { count: rest.length }),
      sharePct: restShare,
      annualRounded: restRounded,
      annualLabel: formatTwdWhole(restRounded),
      pctLabel: `${restShare.toFixed(1)}%`,
      color: BAR_TONES[8],
    });
  }

  const maxShare = Math.max(...items.map((x) => x.sharePct), 1);

  const vbW = 360;
  const rowH = 26;
  const padT = 6;
  const padB = 4;
  const barStartX = computeBarStartX(items, { fontSize: 10, gap: 12, minX: 112, maxX: 148 });
  const rightPad = 78;
  const barMaxW = vbW - barStartX - rightPad;
  const barH = 9;
  const vbH = padT + items.length * rowH + padB;

  const rows = items.map((item, idx) => {
    const yCenter = padT + idx * rowH + rowH / 2;
    const barY = yCenter - barH / 2;
    const barW = Math.max(4, Number(((item.sharePct / maxShare) * barMaxW).toFixed(2)));
    return {
      ...item,
      index: idx,
      yCenter,
      barX: barStartX,
      barY,
      barH,
      barW,
      barMaxW,
      valueX: vbW - 2,
    };
  });

  return {
    vbW,
    vbH,
    rows,
  };
}
