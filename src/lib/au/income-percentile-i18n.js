// src/lib/au/income-percentile-i18n.js
// Bilingual (EN / zh-TW) copy and formatting helpers for /au/income-percentile
// and the homepage Income Percentile Bento preview card.

export const DEFAULT_INCOME_PERCENTILE_SALARY = 80000;

export function getIncomePercentileLabels(lang = 'en') {
  const isZh = lang === 'zh-TW';
  return isZh
    ? {
        pageTitle: '澳洲全國收入百分位試算（ABS 官方薪資分布） | PayGauge',
        metaDescription:
          '輸入年薪查詢你在澳洲受僱者中的全國收入百分位（Top %）、ABS 週薪級距、與官方中位數及平均數比較，以及 P10–P99 薪資門檻分布曲線。',
        heading: '全國收入百分位',
        basisLabel: '比較母體',
        optAll: '全體受僱者',
        optFullTime: '全職受僱者',
        salaryLabel: '稅前年薪',
        unitYear: 'AUD / 年',
        targetPctLabel: '目標百分位反查',
        sampleBadgeAll: '母體：12,257,650 名全澳受僱者（2025 年 8 月）',
        sampleBadgeFullTime: '母體：8,450,044 名全澳全職受僱者（2025 年 8 月）',
        heroKickerAll: '高於全澳受僱者比例',
        heroKickerFullTime: '高於全澳全職受僱者比例',
        beatsPrefix: '贏過',
        topPrefix: '前',
        statBracket: '所屬 ABS 週薪級距',
        statVsMedian: '與官方中位數相比',
        statVsMean: '與官方平均數相比',
        medianLabel: '中位數',
        meanLabel: '平均數',
        perWeekSuffix: '/ 週',
        perYearSuffix: '/ 年',
        chartTitle: '全國薪資分布曲線',
        sliderLabel: '微調年薪',
        legendYou: '您的年薪',
        legendMedian: '官方中位數 (P50)',
        legendMean: '官方平均數',
        milestonesTitle: 'P10 – P99 關鍵年薪門檻對照',
        colMilestone: '百分位',
        colTopBand: '排名前段',
        colAnnual: '門檻年薪',
        colWeekly: '換算週薪',
        colGap: '與您目前年薪差距',
        colStatus: '狀態',
        statusReached: '✓ 已超越',
        statusTarget: '—',
        tailNoteTag: 'Pareto 右尾',
        anchorNoteTag: '官方中位數',
        sourceText:
          '資料來源：ABS Employee Earnings（2025 年 8 月，對象為全澳受僱者）。百分位依官方每週 $100 薪資區間分布採分段線性插值（高薪右尾採 Pareto 推估），以週薪 × 52 換算年薪，故推算結果與官方原始樣本中位數可能存在約 1% 統計落差。',
        ctaBackTitle: '想同步試算該年薪的所得稅、實領薪資與 Super？',
        ctaBackButton: '前往完整薪資計算機',
        previewTitle: '全國收入百分位',
        previewCta: '查看完整分布與 P10–P99',
        aboveChartNote: '超出 $364k 圖表上限（Pareto 高薪右尾）',
      }
    : {
        pageTitle: 'Australia Income Percentile Calculator (ABS Earnings Distribution) | PayGauge',
        metaDescription:
          'Find your income percentile among Australian employees (all or full-time) using official ABS 6337.0 August 2025 earnings brackets, median/mean benchmarks, and P10–P99 thresholds.',
        heading: 'National Income Percentile',
        basisLabel: 'Comparison cohort',
        optAll: 'All Employees',
        optFullTime: 'Full-Time Employees',
        salaryLabel: 'Annual gross salary',
        unitYear: 'AUD / yr',
        targetPctLabel: 'Jump to percentile',
        sampleBadgeAll: 'Cohort: 12,257,650 Australian employees (Aug 2025)',
        sampleBadgeFullTime: 'Cohort: 8,450,044 full-time employees (Aug 2025)',
        heroKickerAll: 'Higher than % of all Australian employees',
        heroKickerFullTime: 'Higher than % of full-time Australian employees',
        beatsPrefix: 'Beats',
        topPrefix: 'Top',
        statBracket: 'ABS weekly bracket',
        statVsMedian: 'vs Official Median',
        statVsMean: 'vs Official Mean',
        medianLabel: 'Median',
        meanLabel: 'Mean',
        perWeekSuffix: '/ wk',
        perYearSuffix: '/ yr',
        chartTitle: 'National Earnings Distribution',
        sliderLabel: 'Adjust salary',
        legendYou: 'Your salary',
        legendMedian: 'Official Median (P50)',
        legendMean: 'Official Mean',
        milestonesTitle: 'P10 – P99 Key Salary Milestones',
        colMilestone: 'Percentile',
        colTopBand: 'Top Band',
        colAnnual: 'Annual Salary',
        colWeekly: 'Weekly Equiv.',
        colGap: 'Difference vs Yours',
        colStatus: 'Status',
        statusReached: '✓ Reached',
        statusTarget: '—',
        tailNoteTag: 'Pareto tail',
        anchorNoteTag: 'Official median',
        sourceText:
          'Source: ABS Employee Earnings (Aug 2025, all Australian employees). Percentiles use piecewise-linear interpolation across official $100 weekly brackets (with a Pareto right-tail for high earners) annualised at weekly × 52; estimates may differ by ~1% from the ungrouped survey median.',
        ctaBackTitle: 'Want to check take-home pay, income tax & Super at this salary?',
        ctaBackButton: 'Open Salary Calculator',
        previewTitle: 'National Income Percentile',
        previewCta: 'Explore full curve & P10–P99',
        aboveChartNote: 'Beyond $364k chart domain (Pareto right tail)',
      };
}

export function formatSignedAudWhole(n) {
  const rounded = Math.round(Number(n || 0));
  if (rounded === 0) return '$0';
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}$${Math.abs(rounded).toLocaleString('en-AU')}`;
}

export function formatAudWhole(n) {
  return '$' + Math.round(Number(n || 0)).toLocaleString('en-AU');
}

export function formatAud2(n) {
  return (
    '$' +
    Number(n || 0).toLocaleString('en-AU', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatTopBadge(topPercent, lang = 'en') {
  const num = Number(topPercent).toFixed(topPercent < 1 ? 2 : 1);
  return lang === 'zh-TW' ? `前 ${num}%` : `Top ${num}%`;
}

export function formatCompactWeeklyLabel(weeklyLabel) {
  return String(weeklyLabel || '').replace(/\s*-\s*/, '–');
}

export function formatCompactAnnualRange(annualMin, annualMax, lang = 'en') {
  const fmtK = (v) => {
    if (v === 0) return '$0';
    const k = v / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  };
  const suffix = lang === 'zh-TW' ? '/ 年' : '/ yr';
  if (annualMax === null) return `${fmtK(annualMin)}+ ${suffix}`;
  return `${fmtK(annualMin)}–${fmtK(annualMax)} ${suffix}`;
}
