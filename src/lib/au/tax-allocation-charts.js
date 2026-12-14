// src/lib/au/tax-allocation-charts.js
// Pure inline SVG geometry builders for:
// 1. Full /au/tax-allocation horizontal bar chart (top 7 functions + grouped tail)
// 2. Compact homepage Bento TaxAllocationPreviewCard (top 4 functions + other)
// Zero external dependencies; matches PayGauge Inter 10-11px typography.

import { formatAudWhole, getCategoryShortName } from './tax-allocation-i18n.js';
import { useTranslations } from '../../i18n/index.js';

/**
 * Conservative SVG label pixel-width estimator across Latin, CJK, Hangul, Kana, and Thai
 * so horizontal bars never collide with category labels in any registered locale.
 */
function estimateSvgLabelWidth(text, fontSize) {
  let w = 0;
  for (const ch of String(text || '')) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x2e80 && cp <= 0x9fff) w += fontSize * 1.05; // CJK ideographs
    else if (cp >= 0xac00 && cp <= 0xd7af) w += fontSize * 0.98; // Hangul
    else if (cp >= 0x3040 && cp <= 0x30ff) w += fontSize * 1.0; // Kana
    else if (cp >= 0x0e00 && cp <= 0x0e7f) {
      // Thai above/below vowel & tone marks have 0 advance width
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

const BAR_TONES = Object.freeze([
  'var(--accent)',
  'var(--chart-super)',
  'var(--warn)',
  'var(--chart-super-sac)',
  'var(--danger)',
  '#14b8a6',
  '#ec4899',
  'var(--text-3)',
]);

/**
 * Build horizontal bar chart geometry for the full /au/tax-allocation page.
 * Shows the top 7 official functions individually plus the remaining 7 grouped
 * as a clean summary bar (all 14 individual rows appear in the table below).
 */
export function buildTaxAllocationBarChartGeometry(allocation, lang = 'en') {
  const cats = allocation.categories;
  const TOP_N = 7;
  const topCats = cats.slice(0, TOP_N);
  const tailCats = cats.slice(TOP_N);

  const items = topCats.map((cat, idx) => ({
    id: cat.id,
    label: getCategoryShortName(cat, lang),
    sharePct: cat.displayPercentage,
    annual: cat.annual,
    annualLabel: formatAudWhole(cat.annualRounded),
    pctLabel: `${cat.displayPercentage.toFixed(1)}%`,
    color: BAR_TONES[idx % BAR_TONES.length],
  }));

  const { t } = useTranslations(lang);

  if (tailCats.length > 0) {
    const tailShare = Number(
      tailCats.reduce((s, c) => s + c.displayPercentage, 0).toFixed(2)
    );
    const tailAnnual = tailCats.reduce((s, c) => s + c.annual, 0);
    const tailRounded = tailCats.reduce((s, c) => s + c.annualRounded, 0);
    items.push({
      id: 'all-other-functions',
      label: t('taxAllocation.remainingChartLabel', { count: tailCats.length }),
      sharePct: tailShare,
      annual: tailAnnual,
      annualLabel: formatAudWhole(tailRounded),
      pctLabel: `${tailShare.toFixed(1)}%`,
      color: BAR_TONES[7],
    });
  }

  const maxShare = Math.max(...items.map((x) => x.sharePct), 1);

  const vbW = 680;
  const rowH = 30;
  const padT = 10;
  const padB = 10;
  const labelX = 0;
  const barStartX = computeBarStartX(items, { fontSize: 11.5, gap: 16, minX: 160, maxX: 214 });
  const rightValuePad = 112;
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
 * Build compact horizontal proportion bar geometry for the homepage Bento
 * TaxAllocationPreviewCard (Top 4 functions + All other functions).
 */
export function buildTaxAllocationPreviewGeometry(allocation, lang = 'en') {
  const cats = allocation.categories;
  const top4 = cats.slice(0, 4);
  const rest = cats.slice(4);

  const items = top4.map((cat, idx) => ({
    id: cat.id,
    label: getCategoryShortName(cat, lang),
    sharePct: cat.displayPercentage,
    annualRounded: cat.annualRounded,
    annualLabel: formatAudWhole(cat.annualRounded),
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
      annualLabel: formatAudWhole(restRounded),
      pctLabel: `${restShare.toFixed(1)}%`,
      color: BAR_TONES[7],
    });
  }

  const maxShare = Math.max(...items.map((x) => x.sharePct), 1);

  const vbW = 360;
  const rowH = 26;
  const padT = 6;
  const padB = 4;
  const barStartX = computeBarStartX(items, { fontSize: 10, gap: 12, minX: 118, maxX: 152 });
  const rightPad = 68;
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
