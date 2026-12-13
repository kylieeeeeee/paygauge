// src/lib/au/inflation-i18n.js
// Bilingual (EN / zh-TW) UI copy and plain-language formatters for
// PayGauge's Australian Inflation Bento Card and /au/inflation tool.

import { AU_CPI_METADATA } from './cpi-data.js';

export function formatAudExact(n, { decimals = 2 } = {}) {
  const safe = Number.isFinite(n) ? n : 0;
  const sign = safe < 0 ? '-' : '';
  return (
    sign +
    '$' +
    Math.abs(safe).toLocaleString('en-AU', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  );
}

export function formatAudWhole(n) {
  return formatAudExact(Math.round(Number.isFinite(n) ? n : 0), { decimals: 0 });
}

export function formatSignedPct(pct, decimals = 2) {
  const safe = Number.isFinite(pct) ? pct : 0;
  const sign = safe > 0 ? '+' : '';
  return `${sign}${safe.toFixed(decimals)}%`;
}

export function formatQuarterOptionLabel(lang, quarter) {
  const isZh = lang === 'zh-TW';
  if (quarter === 'annual') {
    return isZh ? '全年平均' : 'Annual avg';
  }
  const mapEn = { 1: 'Q1 (Mar)', 2: 'Q2 (Jun)', 3: 'Q3 (Sep)', 4: 'Q4 (Dec)' };
  const mapZh = { 1: 'Q1 (3月)', 2: 'Q2 (6月)', 3: 'Q3 (9月)', 4: 'Q4 (12月)' };
  return (isZh ? mapZh : mapEn)[quarter] || `Q${quarter}`;
}

export function formatPeriodDisplay(lang, periodDesc) {
  if (!periodDesc) return '';
  if (periodDesc.type === 'year') {
    return lang === 'zh-TW' ? `${periodDesc.year} 全年平均` : `${periodDesc.year} (annual avg)`;
  }
  if (periodDesc.type === 'fy') {
    return lang === 'zh-TW' ? `${periodDesc.key} 財年` : `FY ${periodDesc.key}`;
  }
  return lang === 'zh-TW' ? `${periodDesc.year} Q${periodDesc.quarter}` : periodDesc.label;
}

export function formatYearsSpan(lang, yearsElapsed) {
  const abs = Math.abs(yearsElapsed);
  const formatted = Number.isInteger(abs) ? String(abs) : String(Number(abs.toFixed(2)));
  return lang === 'zh-TW' ? `${formatted} 年` : `${formatted} ${abs === 1 ? 'yr' : 'yrs'}`;
}

/**
 * Copy for the Layer 3 Bento Preview Card on the Salary Calculator page.
 */
export function formatInflationPreviewCopy(lang, trend) {
  const isZh = lang === 'zh-TW';
  const cumPct = formatSignedPct(trend.cumulativeInflationPct, 1);
  const badge = isZh ? `累計通膨 ${cumPct}` : `${cumPct} CPI (5Y)`;
  const startLabel = formatPeriodDisplay(lang, trend.startPeriod);
  const endLabel = formatPeriodDisplay(lang, trend.endPeriod);

  if (!trend.currentSalary || trend.currentSalary <= 0) {
    return {
      title: isZh ? '通膨影響（近 5 年）' : 'Inflation Impact (5Y)',
      badge,
      summary: isZh
        ? `輸入年薪即可試算近 5 年（${startLabel}–${endLabel}，累計通膨 ${cumPct}）對薪資購買力的實際衝擊。`
        : `Enter a salary to see how ${cumPct} cumulative CPI inflation (${startLabel}–${endLabel}) affects your purchasing power.`,
      cta: isZh ? '深入試算通膨' : 'Check Inflation',
    };
  }

  const baseFmt = formatAudWhole(trend.currentSalary);
  const neededFmt = formatAudWhole(trend.requiredTodayToMatchStart);

  return {
    title: isZh ? '通膨影響（近 5 年）' : 'Inflation Impact (5Y)',
    badge,
    summary: isZh
      ? `若要維持 5 年前（${startLabel}）${baseFmt} 同等購買力，現在需要領到 ${neededFmt}（累計通膨 ${cumPct}）。`
      : `To match the purchasing power of ${baseFmt} five years ago (${startLabel}), you'd need ${neededFmt} today (${cumPct} CPI).`,
    cta: isZh ? '深入試算通膨' : 'Check Inflation',
  };
}

/**
 * Full static & dynamic UI labels for the standalone /au/inflation page.
 */
export function getInflationPageLabels(lang) {
  const isZh = lang === 'zh-TW';
  const latestLabel = isZh ? '2026 Q3（2026 年 9 月季）' : `${AU_CPI_METADATA.latestQuarterLabel} (${AU_CPI_METADATA.latestQuarter})`;

  return isZh
    ? {
        pageTitle: '澳洲通膨與購買力試算（ABS 官方 CPI） · Australia | PayGauge',
        eyebrow: '澳洲通膨 · ABS 官方 CPI',
        heading: '澳洲通膨與購買力試算',
        sub: '根據澳洲統計局（ABS）歷年季度 All Groups CPI，換算跨期購買力並檢驗薪資是否跑贏通膨。',
        tabPower: '跨期購買力換算',
        tabWage: '名目 vs. 實質薪資檢驗',
        // Purchasing Power tab
        ppAmountLabel: '原始金額',
        ppFromLabel: '起始期別',
        ppToLabel: '目標期別',
        ppSwapTitle: '對調起訖期別',
        ppPresetLabel: '快速跨期',
        ppPreset5y: '近 5 年',
        ppPreset10y: '近 10 年',
        ppPreset2015: '2015 → 最新',
        ppPreset2000: '2000 → 最新',
        ppResultEyebrow: '等值購買力金額',
        ppStatCumulative: '累計通膨率',
        ppStatCagr: '年化平均通膨 (CAGR)',
        ppStatSpan: '跨期長度',
        ppCpiFrom: '起始 CPI',
        ppCpiTo: '目標 CPI',
        ppCpiRatio: '物價倍數',
        ppChartTitle: '跨期購買力走勢',
        ppChartSubtitle: '等值購買力金額變化（依 ABS 季度 CPI 換算）',
        ppChartHoverHint: '移動滑鼠可檢視各期數據',
        ppPerYear: '/ 年',
        // Real Wage tab
        rwPastSalaryLabel: '過去年薪',
        rwPastPeriodLabel: '當時年份 / 季度',
        rwCurrSalaryLabel: '目前（或目標）年薪',
        rwCurrPeriodLabel: '目前 / 目標期別',
        rwPresetLabel: '比較區間',
        rwPreset3y: '3 年前',
        rwPreset5y: '5 年前',
        rwPreset10y: '10 年前',
        rwResultEyebrow: '扣掉通膨後的實質薪資漲跌幅',
        rwBreakEvenLabel: '至少要領多少才沒被通膨吃掉',
        rwBreakEvenPrefix: '至少要領',
        rwBreakEvenSuffix: '才沒被通膨吃掉',
        rwStatNominal: '名目薪資漲跌幅',
        rwStatInflation: '同期累計通膨',
        rwStatPastDollars: '折合過去物價實質薪資',
        rwChartTitle: '你的薪資 vs. 抗通膨基準線',
        rwLegendBreakEven: '抗通膨基準線（CPI）',
        rwLegendActual: '你的實際薪資',
        rwStatusAhead: '跑贏通膨 · 實質變有錢',
        rwStatusMatched: '剛好打平通膨',
        rwStatusBehind: '被通膨吃掉 · 實質縮水',
        // Source box
        sourceTitle: '官方資料來源與計算口徑',
        sourceLead: `澳洲統計局（Australian Bureau of Statistics, ABS）6401.0 Consumer Price Index, Australia — All Groups CPI（八大首府加權平均，數列代碼 ${AU_CPI_METADATA.seriesId}）。`,
        sourceCoverage: `季度數列涵蓋 1948 Q3 至 ${latestLabel}（共 ${AU_CPI_METADATA.quarterCount} 季，指數基期 September 2025 = 100.0；最新月度 CPI 公布至 2026 年 10 月，本工具採用連續季度數列以確保跨年代與 RBA 通膨計算器口徑一致）。`,
        sourceAbsLink: 'ABS 官方 CPI 數據',
        sourceRbaLink: 'RBA 官方通膨計算器對照',
      }
    : {
        pageTitle: 'Australia Inflation Calculator (ABS CPI) · Australia | PayGauge',
        eyebrow: 'AUSTRALIA · ABS OFFICIAL CPI',
        heading: 'Australia Inflation Calculator',
        sub: 'Convert purchasing power across decades with official ABS All Groups CPI and check if your salary kept up.',
        tabPower: 'Purchasing Power',
        tabWage: 'Real Wage Check',
        // Purchasing Power tab
        ppAmountLabel: 'Original amount',
        ppFromLabel: 'From period',
        ppToLabel: 'To period',
        ppSwapTitle: 'Swap start and target periods',
        ppPresetLabel: 'Quick spans',
        ppPreset5y: '5 years',
        ppPreset10y: '10 years',
        ppPreset2015: '2015 → Latest',
        ppPreset2000: '2000 → Latest',
        ppResultEyebrow: 'Equivalent purchasing power',
        ppStatCumulative: 'Cumulative inflation',
        ppStatCagr: 'Annualised (CAGR)',
        ppStatSpan: 'Time span',
        ppCpiFrom: 'Start CPI',
        ppCpiTo: 'Target CPI',
        ppCpiRatio: 'CPI multiplier',
        ppChartTitle: 'Purchasing Power Trajectory',
        ppChartSubtitle: 'Equivalent value over time based on ABS quarterly CPI',
        ppChartHoverHint: 'Hover chart to inspect periods',
        ppPerYear: '/ yr',
        // Real Wage tab
        rwPastSalaryLabel: 'Past annual salary',
        rwPastPeriodLabel: 'Past period',
        rwCurrSalaryLabel: 'Current / target salary',
        rwCurrPeriodLabel: 'Target period',
        rwPresetLabel: 'Compare against',
        rwPreset3y: '3 yrs ago',
        rwPreset5y: '5 yrs ago',
        rwPreset10y: '10 yrs ago',
        rwResultEyebrow: 'Real salary change (after inflation)',
        rwBreakEvenLabel: 'Minimum salary needed to keep up with inflation',
        rwBreakEvenPrefix: 'At least',
        rwBreakEvenSuffix: 'to beat inflation',
        rwStatNominal: 'Nominal pay change',
        rwStatInflation: 'Cumulative CPI',
        rwStatPastDollars: 'Value in past dollars',
        rwChartTitle: 'Your Salary vs. Inflation Break-Even',
        rwLegendBreakEven: 'Inflation break-even (CPI)',
        rwLegendActual: 'Your salary trajectory',
        rwStatusAhead: 'Ahead of inflation · Real gain',
        rwStatusMatched: 'Matched inflation · Break-even',
        rwStatusBehind: 'Behind inflation · Eroded',
        // Source box
        sourceTitle: 'Official Data Source & Methodology',
        sourceLead: `Australian Bureau of Statistics (ABS) 6401.0 Consumer Price Index, Australia — All Groups CPI, Weighted average of eight capital cities (Series ID ${AU_CPI_METADATA.seriesId}).`,
        sourceCoverage: `Quarterly series covers Sep 1948 to ${latestLabel} (${AU_CPI_METADATA.quarterCount} quarters; reference period September 2025 = 100.0). While ABS also publishes monthly CPI through Oct 2026, this calculator uses the continuous quarterly series for multi-decade consistency with the RBA Inflation Calculator.`,
        sourceAbsLink: 'ABS CPI Publication',
        sourceRbaLink: 'Compare on RBA Calculator',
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
  const absGap = formatAudWhole(Math.abs(res.realGapAmount));
  if (lang === 'zh-TW') {
    if (res.status === 'ahead') return `高出抗通膨門檻 ${absGap} / 年`;
    if (res.status === 'matched') return `剛好等於抗通膨門檻`;
    return `低於抗通膨門檻 ${absGap} / 年`;
  }
  if (res.status === 'ahead') return `${absGap} / yr above break-even`;
  if (res.status === 'matched') return `Exactly at inflation break-even`;
  return `${absGap} / yr short of break-even`;
}
