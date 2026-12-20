// src/lib/au/inflation-i18n.js
// Bilingual (EN / zh-TW) UI copy and plain-language formatters for
// PayGauge's Australian Inflation Bento Card and /au/inflation tool.

import { AU_CPI_METADATA } from './cpi-data.js';
import { CURRENCY_LOCALE, useTranslations } from '../../i18n/index.js';
import { formatToolPageTitle } from '../site-nav.js';

export function formatAudExact(n, { decimals = 2, showCode = false, prefix } = {}) {
  const sym = prefix ?? (showCode ? 'AU$' : '$');
  const safe = Number.isFinite(n) ? n : 0;
  const sign = safe < 0 ? '-' : '';
  return (
    sign +
    sym +
    Math.abs(safe).toLocaleString(CURRENCY_LOCALE, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  );
}

export function formatAudWhole(n, opts = {}) {
  return formatAudExact(Math.round(Number.isFinite(n) ? n : 0), { ...opts, decimals: 0 });
}

export function formatSignedPct(pct, decimals = 2) {
  const safe = Number.isFinite(pct) ? pct : 0;
  const sign = safe > 0 ? '+' : '';
  return `${sign}${safe.toFixed(decimals)}%`;
}

export function formatQuarterOptionLabel(lang, quarter) {
  const { dict } = useTranslations(lang);
  if (quarter === 'annual') return dict.inflation.quarterAnnual;
  const map = {
    1: dict.inflation.quarterQ1,
    2: dict.inflation.quarterQ2,
    3: dict.inflation.quarterQ3,
    4: dict.inflation.quarterQ4,
  };
  return map[quarter] || `Q${quarter}`;
}

export function formatPeriodDisplay(lang, periodDesc) {
  if (!periodDesc) return '';
  const { lang: code, t } = useTranslations(lang);
  if (periodDesc.type === 'year') {
    return t('inflation.periodYearAvg', { year: periodDesc.year });
  }
  if (periodDesc.type === 'fy') {
    return t('inflation.periodFy', { key: periodDesc.key });
  }
  return code === 'en' ? periodDesc.label : `${periodDesc.year} Q${periodDesc.quarter}`;
}

export function formatYearsSpan(lang, yearsElapsed) {
  const { t } = useTranslations(lang);
  const abs = Math.abs(yearsElapsed);
  const formatted = Number.isInteger(abs) ? String(abs) : String(Number(abs.toFixed(2)));
  return abs === 1 ? t('inflation.yearsUnitOne') : t('inflation.yearsUnit', { count: formatted });
}

/**
 * Copy for the Layer 3 Bento Preview Card on the Salary Calculator page.
 */
export function formatInflationPreviewCopy(lang, trend) {
  const { dict, t } = useTranslations(lang);
  const cumPct = formatSignedPct(trend.cumulativeInflationPct, 1);
  const badge = t('inflation.previewBadge', { cumPct });
  return {
    title: dict.calculator.inflationCardTitle,
    badge,
    summary: '',
    cta: dict.calculator.inflationCardCta,
  };
}

/**
 * Full static & dynamic UI labels for the standalone /au/inflation page.
 */
export function getInflationPageLabels(lang) {
  const { lang: code, dict } = useTranslations(lang);
  const isZh = code === 'zh-TW';
  const latestLabel = isZh
    ? '2026 Q3（2026 年 9 月季）'
    : `${AU_CPI_METADATA.latestQuarterLabel} (${AU_CPI_METADATA.latestQuarter})`;

  return {
    ...dict.inflation,
    pageTitle: formatToolPageTitle('au', dict.inflation.heading, code),
    sourceLead: isZh
      ? `澳洲統計局（Australian Bureau of Statistics, ABS）6401.0 Consumer Price Index, Australia — All Groups CPI（八大首府加權平均，數列代碼 ${AU_CPI_METADATA.seriesId}）。`
      : `Australian Bureau of Statistics (ABS) 6401.0 Consumer Price Index, Australia — All Groups CPI, Weighted average of eight capital cities (Series ID ${AU_CPI_METADATA.seriesId}).`,
    sourceCoverage: isZh
      ? `季度數列涵蓋 1948 Q3 至 ${latestLabel}（共 ${AU_CPI_METADATA.quarterCount} 季，指數基期 September 2025 = 100.0；最新月度 CPI 公布至 2026 年 10 月，本工具採用連續季度數列以確保跨年代與 RBA 通膨計算器口徑一致）。`
      : `Quarterly series covers Sep 1948 to ${latestLabel} (${AU_CPI_METADATA.quarterCount} quarters; reference period September 2025 = 100.0). While ABS also publishes monthly CPI through Oct 2026, this calculator uses the continuous quarterly series for multi-decade consistency with the RBA Inflation Calculator.`,
  };
}

export function formatPurchasingPowerNarrative(lang, res) {
  const fromLabel = formatPeriodDisplay(lang, res.from);
  const toLabel = formatPeriodDisplay(lang, res.to);
  const origFmt = formatAudExact(res.amount, { decimals: res.amount >= 1000 ? 0 : 2 });
  const eqFmt = formatAudExact(res.equivalentAmount, { decimals: res.amount >= 1000 ? 0 : 2 });

  if (lang === 'zh-TW') {
    if (res.direction === 'same') {
      return `起始與目標皆為 ${fromLabel}，購買力維持 ${origFmt}（累計通膨 0.00%）。`;
    }
    if (res.direction === 'backward') {
      return `${fromLabel} 的 ${origFmt}，回推到 ${toLabel} 相當於當時的 ${eqFmt} 購買力。`;
    }
    return `${fromLabel} 的 ${origFmt}，在 ${toLabel} 需要 ${eqFmt} 才具備同等購買力。`;
  }

  if (res.direction === 'same') {
    return `Start and target periods are both ${fromLabel} — purchasing power is unchanged at ${origFmt}.`;
  }
  if (res.direction === 'backward') {
    return `${origFmt} in ${fromLabel} had the same purchasing power as ${eqFmt} back in ${toLabel}.`;
  }
  return `${origFmt} in ${fromLabel} requires ${eqFmt} in ${toLabel} to maintain the same purchasing power.`;
}

export function formatRealWageNarrative(lang, res) {
  const pastLabel = formatPeriodDisplay(lang, res.pastPeriod);
  const currLabel = formatPeriodDisplay(lang, res.currentPeriod);
  const nomPct = formatSignedPct(res.nominalChangePct, 2);
  const infPct = formatSignedPct(res.cumulativeInflationPct, 2);
  const realPct = formatSignedPct(res.realChangePct, 2);
  const absGap = formatAudWhole(Math.abs(res.realGapAmount));

  if (lang === 'zh-TW') {
    if (res.status === 'ahead') {
      return `從 ${pastLabel} 到 ${currLabel}，你的名目薪資變動 ${nomPct}，扣除同期 ${infPct} 通膨後，實質購買力成長 ${realPct}（高於抗通膨門檻 ${absGap}）。`;
    }
    if (res.status === 'matched') {
      return `從 ${pastLabel} 到 ${currLabel}，你的名目薪資變動 ${nomPct}，剛好追平同期 ${infPct} 通膨，實質購買力維持不變。`;
    }
    return `從 ${pastLabel} 到 ${currLabel}，即使名目薪資變動 ${nomPct}，仍低於同期 ${infPct} 通膨，實質購買力縮水 ${realPct}（距離追平通膨還差 ${absGap}）。`;
  }

  if (res.status === 'ahead') {
    return `From ${pastLabel} to ${currLabel}, your ${nomPct} nominal change beat ${infPct} CPI inflation — a real gain of ${realPct} (${absGap} above break-even).`;
  }
  if (res.status === 'matched') {
    return `From ${pastLabel} to ${currLabel}, your ${nomPct} nominal pay change matched ${infPct} CPI inflation — real purchasing power held flat.`;
  }
  return `From ${pastLabel} to ${currLabel}, a ${nomPct} nominal pay change trailed ${infPct} CPI inflation — cutting real pay by ${realPct} (${absGap} below break-even).`;
}

export function formatRealWageGapNote(lang, res) {
  const { t } = useTranslations(lang);
  const absGap = formatAudWhole(Math.abs(res.realGapAmount));
  if (res.status === 'ahead') return t('inflation.rwGapAhead', { amount: absGap });
  if (res.status === 'matched') return t('inflation.rwGapMatched');
  return t('inflation.rwGapBehind', { amount: absGap });
}
