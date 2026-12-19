// src/lib/tw/tw-income-distribution-data.js
// Extracted from official DGBAS (行政院主計總處) 114年 (2025) press release:
//   docs/tw/income-percentile/114年受僱員工薪資中位數統計結果新聞稿.pdf
//   (Published 民國 115 年 11 月 30 日 / 2026-11-30)
//
// IMPORTANT STATISTICAL SCOPE:
// - Population: Industrial & Services Sector Employees (工業及服務業受僱員工 — "Employees"),
//   NOT Taxpayers (納稅人).
// - Earnings definition: Annual Total Earnings (全年總薪資), including regular monthly pay
//   and irregular pay (year-end bonuses, performance bonuses, profit-sharing, overtime)
//   before tax/insurance/voluntary pension deductions. Excludes non-wage income (dividends,
//   interest, rent) and employer-paid social insurance/pension contributions.
// - Two official cohorts included:
//   1. `all`: 全體受僱員工 (表 3 & 表 4) — domestic full-time, part-time, and foreign industrial workers.
//   2. `domesticFullTime`: 本國籍全時受僱員工 (表 1 & 表 2).

export const TW_INCOME_METADATA = Object.freeze({
  source: '行政院主計總處（DGBAS）',
  sourceEn: 'Directorate-General of Budget, Accounting and Statistics (DGBAS)',
  publication: '114年工業及服務業受僱員工全年總薪資中位數及分布統計結果',
  publicationEn: '2025 Median and Distribution of Annual Total Earnings of Employees in Industry and Services',
  sourceFile: 'docs/tw/income-percentile/114年受僱員工薪資中位數統計結果新聞稿.pdf',
  publishedDate: '2026-11-30',
  publishedRocDate: '115年11月30日',
  surveyYear: 2025,
  surveyRocYear: 114,
  populationType: 'Employees',
  populationTypeZh: '工業及服務業受僱員工',
  populationNoteZh: '統計母體為「工業及服務業受僱員工（Employees）」，非「納稅人（Taxpayers）」；不含農林漁牧業、政府機關、小學以上各級公私立學校、宗教、職業團體及類似組織。',
  populationNoteEn: 'Population covers salaried employees in Industry and Services (Employees), NOT Taxpayers. Excludes agriculture/forestry/fisheries, government agencies, schools (elementary and above), religious and professional organizations.',
  earningsDefinitionZh: '全年總薪資含各月經常性薪資及年終獎金、紅利、績效獎金、加班費等非經常性薪資（未扣除所得稅、勞健保及勞退自提）。',
  unit: 'TWD (converted from 萬元 × 10,000)',
  partTimeBenchmark: Object.freeze({
    medianAnnual: 230000,
    meanAnnual: 262000,
    medianYoYPct: 2.16,
    meanYoYPct: 3.15,
  }),
});

/**
 * Compute local Pareto Type I shape parameter alpha from D8 (80%) and D9 (90%):
 *   S(D8) = 0.20, S(D9) = 0.10 => alpha = ln(0.20 / 0.10) / ln(D9 / D8) = ln(2) / ln(D9 / D8)
 */
function buildCohort({
  id,
  nameZh,
  nameEn,
  officialTableRef,
  medianAnnual,
  meanAnnual,
  medianYoYPct,
  meanYoYPct,
  realMedianYoYPct,
  realMeanYoYPct,
  belowMeanPct,
  quartiles,
  deciles,
}) {
  const d8 = deciles[7]; // D8 = P80
  const d9 = deciles[8]; // D9 = P90
  const alpha = Math.log(2) / Math.log(d9 / d8);

  // Ordered empirical knots combining official D1–D9 (10%..90%) and Q1 (25%), Q3 (75%)
  const knots = Object.freeze(
    [
      { percentile: 10, label: 'D1', annual: deciles[0] },
      { percentile: 20, label: 'D2', annual: deciles[1] },
      { percentile: 25, label: 'Q1', annual: quartiles.q1 },
      { percentile: 30, label: 'D3', annual: deciles[2] },
      { percentile: 40, label: 'D4', annual: deciles[3] },
      { percentile: 50, label: 'D5', annual: deciles[4] },
      { percentile: 60, label: 'D6', annual: deciles[5] },
      { percentile: 70, label: 'D7', annual: deciles[6] },
      { percentile: 75, label: 'Q3', annual: quartiles.q3 },
      { percentile: 80, label: 'D8', annual: deciles[7] },
      { percentile: 90, label: 'D9', annual: deciles[8] },
    ].map((k) => Object.freeze(k))
  );

  return Object.freeze({
    id,
    nameZh,
    nameEn,
    officialTableRef,
    officialMedianAnnual: medianAnnual,
    officialMeanAnnual: meanAnnual,
    medianYoYPct,
    meanYoYPct,
    realMedianYoYPct,
    realMeanYoYPct,
    belowMeanPct,
    quartiles: Object.freeze({ ...quartiles }),
    deciles: Object.freeze([...deciles]),
    knots,
    lowerTailPowerBeta: 1.5, // Smooth power ramp on [0, D1]: F(x) = 0.10 * (x / D1)^1.5
    paretoTail: Object.freeze({
      thresholdAnnual: d9,
      tailShare: 0.1,
      alpha: Number(alpha.toFixed(6)),
      calibrationMethod: 'Local Pareto Type I anchored at D9 (S=0.10) with alpha = ln(2) / ln(D9 / D8)',
    }),
  });
}

export const TW_INCOME_COHORTS = Object.freeze({
  all: buildCohort({
    id: 'all',
    nameZh: '全體受僱員工',
    nameEn: 'All Employees (Domestic Full-time, Part-time & Foreign Industrial Workers)',
    officialTableRef: '附表 3 & 附表 4（114年）',
    medianAnnual: 566000,
    meanAnnual: 761000,
    medianYoYPct: 3.63,
    meanYoYPct: 3.9,
    realMedianYoYPct: 1.94,
    realMeanYoYPct: 2.21,
    belowMeanPct: 69.0,
    quartiles: { q1: 419000, q2: 566000, q3: 871000 },
    deciles: [
      343000, // D1 (10%)
      395000, // D2 (20%)
      449000, // D3 (30%)
      503000, // D4 (40%)
      566000, // D5 (50% / Median)
      648000, // D6 (60%)
      777000, // D7 (70%)
      992000, // D8 (80%)
      1374000, // D9 (90%)
    ],
  }),
  domesticFullTime: buildCohort({
    id: 'domesticFullTime',
    nameZh: '本國籍全時受僱員工',
    nameEn: 'Domestic Full-time Employees',
    officialTableRef: '附表 1 & 附表 2（114年）',
    medianAnnual: 602000,
    meanAnnual: 806000,
    medianYoYPct: 2.8,
    meanYoYPct: 3.88,
    realMedianYoYPct: 1.12,
    realMeanYoYPct: 2.19,
    belowMeanPct: 68.11,
    quartiles: { q1: 450000, q2: 602000, q3: 936000 },
    deciles: [
      370000, // D1 (10%)
      420000, // D2 (20%)
      477000, // D3 (30%)
      530000, // D4 (40%)
      602000, // D5 (50% / Median)
      696000, // D6 (60%)
      839000, // D7 (70%)
      1060000, // D8 (80%)
      1439000, // D9 (90%)
    ],
  }),
});
