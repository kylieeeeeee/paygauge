/**
 * Taiwan official salary, Labor Insurance (勞工保險), Labor Pension (勞工退休金),
 * National Health Insurance (全民健康保險 + 二代健保補充保費),
 * Individual Income Tax (個人綜合所得稅), and Non-Resident Withholding (非居住者薪資扣繳) tables.
 *
 * Official documents compiled from `docs/tw/salary/`:
 * - 115年1月全民健康保險投保金額分級表.csv (2026 / 民國 115 年)
 * - 115年1月有一定雇主受僱者健保費負擔金額表.csv (2026 / 民國 115 年)
 * - 115年度綜合所得稅及所得基本稅額相關免稅額、扣除額及課稅級距金額一覽表.pdf (114年11月27日製表)
 * - 115年度綜合所得稅速算公式.pdf (2026 / 民國 115 年)
 * - 勞工保險投保薪資分級表(115年1月1日起適用).pdf (勞動部114年11月21日勞動保2字第1140091863號令)
 * - 勞工保險投保薪資分級表(116年1月1日起適用).pdf (勞動部115年11月17日勞動保2字第1150092891號令)
 * - 勞工保險普通事故保險費分擔金額表(自115年1月1日起適用).pdf (普通事故 11.5%，不含就保)
 * - 勞工保險普通事故保險費分擔金額表(自116年1月1日起適用).pdf (普通事故 12.0%，不含就保)
 * - 勞工保險普通事故及就業保險合計之保險費分擔金額表(自115年1月1日起適用).pdf (普通事故 11.5% + 就保 1% = 12.5%)
 * - 勞工保險普通事故及就業保險合計之保險費分擔金額表(自116年1月1日起適用).pdf (普通事故 12.0% + 就保 1% = 13.0%)
 * - 勞工退休金月提繳分級表(註明1150101生效).pdf (勞動部114年11月24日勞動福3字第1140153598號令)
 * - 勞工退休金月提繳分級表(註明1160101生效).pdf (勞動部115年11月20日勞動福3字第1150154418號令)
 *
 * Intentionally skipped from `docs/tw/salary/`:
 * - 就業保險費分擔金額表（自115年1月1日起適用）.pdf (僅參加就業保險者用表)
 * - 就業保險費分擔金額表（自116年1月1日起適用）.pdf (僅參加就業保險者用表)
 *
 * Supplemental statutory constants NOT contained in `docs/tw/salary/` (explicitly flagged below):
 * 1. 二代健保補充保費 (Supplementary NHI Premium on bonuses):
 *    - 費率 2.11% (0.0211): 全民健康保險法 §31 & 衛生福利部 109年12月31日衛部保字第1091260498號令 (自110年1月1日起適用)
 *    - 起徵門檻: 同一年度累計獎金超過當月健保投保金額 4 倍之超出部分 (全民健康保險法 §31 第1項第1款)
 *    - 單次計費上限: NT$10,000,000 (全民健康保險法 §31 第2項)
 * 2. 勞工退休金提繳率 (Labor Pension statutory rates):
 *    - 雇主法定最低提繳率 6% (0.06)，勞工自願提繳上限 6% (0.06) 且依法不計入提繳年度薪資所得課稅 (勞工退休金條例 §14)
 * 3. 非居住者薪資扣繳規則 (Non-resident < 183 days withholding):
 *    - 全月薪資給付總額 <= 當年度最低工資 1.5 倍：扣繳 6% (0.06)
 *    - 全月薪資給付總額 >  當年度最低工資 1.5 倍：扣繳 18% (0.18)
 *    - 來源：各類所得扣繳率標準 §3 第1項第2款
 */

import {
  HISTORICAL_LABOR_INSURANCE_SCHEDULES,
  HISTORICAL_LABOR_PENSION_SCHEDULES,
  HISTORICAL_MINIMUM_WAGES,
  HISTORICAL_NHI_SCHEDULES,
  HISTORICAL_TW_SOCIAL_SOURCES,
  TW_SOCIAL_INSURANCE_HISTORY_YEARS,
} from './tw-social-insurance-history.js';

export const DEFAULT_TW_TAX_YEAR = '2027';
export const LATEST_COMPLETE_TW_TAX_YEAR = '2026';

export {
  HISTORICAL_TW_SOCIAL_SOURCES,
  TW_SOCIAL_INSURANCE_HISTORY_YEARS,
};

export const TW_SOURCES = Object.freeze({
  laborInsurance2026: Object.freeze({
    rocYear: 115,
    effectiveDate: '2026-01-01',
    authority: '勞動部勞工保險局 (BLI)',
    decree: '114年11月21日勞動保2字第1140091863號令',
    files: Object.freeze([
      'docs/tw/salary/勞工保險投保薪資分級表(115年1月1日起適用).pdf',
      'docs/tw/salary/勞工保險普通事故保險費分擔金額表(自115年1月1日起適用).pdf',
      'docs/tw/salary/勞工保險普通事故及就業保險合計之保險費分擔金額表(自115年1月1日起適用).pdf',
    ]),
  }),
  laborInsurance2027: Object.freeze({
    rocYear: 116,
    effectiveDate: '2027-01-01',
    authority: '勞動部勞工保險局 (BLI)',
    decree: '115年11月17日勞動保2字第1150092891號令',
    files: Object.freeze([
      'docs/tw/salary/勞工保險投保薪資分級表(116年1月1日起適用).pdf',
      'docs/tw/salary/勞工保險普通事故保險費分擔金額表(自116年1月1日起適用).pdf',
      'docs/tw/salary/勞工保險普通事故及就業保險合計之保險費分擔金額表(自116年1月1日起適用).pdf',
    ]),
  }),
  laborPension2026: Object.freeze({
    rocYear: 115,
    effectiveDate: '2026-01-01',
    authority: '勞動部勞工保險局 (BLI)',
    decree: '114年11月24日勞動福3字第1140153598號令',
    files: Object.freeze([
      'docs/tw/salary/勞工退休金月提繳分級表(註明1150101生效).pdf',
    ]),
  }),
  laborPension2027: Object.freeze({
    rocYear: 116,
    effectiveDate: '2027-01-01',
    authority: '勞動部勞工保險局 (BLI)',
    decree: '115年11月20日勞動福3字第1150154418號令',
    files: Object.freeze([
      'docs/tw/salary/勞工退休金月提繳分級表(註明1160101生效).pdf',
    ]),
  }),
  nhi2026: Object.freeze({
    rocYear: 115,
    effectiveDate: '2026-01-01',
    authority: '衛生福利部中央健康保險署 (NHIA)',
    files: Object.freeze([
      'docs/tw/salary/115年1月全民健康保險投保金額分級表.csv',
      'docs/tw/salary/115年1月有一定雇主受僱者健保費負擔金額表.csv',
    ]),
  }),
  incomeTax2026: Object.freeze({
    rocYear: 115,
    effectiveDate: '2026-01-01',
    authority: '財政部賦稅署 (MOF)',
    publishedDate: '2025-11-27',
    files: Object.freeze([
      'docs/tw/salary/115年度綜合所得稅及所得基本稅額相關免稅額、扣除額及課稅級距金額一覽表.pdf',
      'docs/tw/salary/115年度綜合所得稅速算公式.pdf',
    ]),
  }),
  supplementalConstants: Object.freeze({
    nhiSupplementary: Object.freeze({
      rate: 0.0211,
      bonusMultiplier: 4,
      singlePaymentCap: 10000000,
      basis: '全民健康保險法 §31；衛部保字第1091260498號令（自110年1月1日起費率2.11%，累計獎金逾4倍投保金額部分計收，單次計費上限1,000萬元）',
    }),
    laborPensionRates: Object.freeze({
      employerRate: 0.06,
      voluntaryMinRate: 0,
      voluntaryMaxRate: 0.06,
      basis: '勞工退休金條例 §14（雇主提繳不得低於6%，勞工自願提繳上限6%並自年度薪資所得總額免稅扣除）',
    }),
    nonResidentWithholding: Object.freeze({
      minimumWageMultiplier: 1.5,
      lowRate: 0.06,
      highRate: 0.18,
      basis: '各類所得扣繳率標準 §3 第1項第2款（非居住者全月薪資給付總額在最低工資1.5倍以下按6%扣繳，超過按18%扣繳）',
    }),
  }),
});

const freezeList = (items) => Object.freeze(items.map((item) => Object.freeze(item)));

// ---------------------------------------------------------------------------
// Labor Insurance (勞工保險) — Regular Employed Workers (一般受僱勞工)
// Official 30-day monthly share tables (被保險人 20%、投保單位 70%、政府 10%)
// Excludes occupational accident insurance (職災保險費依行業別由雇主全額負擔)
// ---------------------------------------------------------------------------

const LI_TIERS_2026 = Object.freeze([
  { grade: 1, min: 0, max: 29500, insuredSalary: 29500, withEmploymentInsurance: { employee: 738, employer: 2582 }, withoutEmploymentInsurance: { employee: 679, employer: 2375 } },
  { grade: 2, min: 29501, max: 30300, insuredSalary: 30300, withEmploymentInsurance: { employee: 758, employer: 2651 }, withoutEmploymentInsurance: { employee: 697, employer: 2439 } },
  { grade: 3, min: 30301, max: 31800, insuredSalary: 31800, withEmploymentInsurance: { employee: 795, employer: 2783 }, withoutEmploymentInsurance: { employee: 731, employer: 2560 } },
  { grade: 4, min: 31801, max: 33300, insuredSalary: 33300, withEmploymentInsurance: { employee: 833, employer: 2914 }, withoutEmploymentInsurance: { employee: 766, employer: 2681 } },
  { grade: 5, min: 33301, max: 34800, insuredSalary: 34800, withEmploymentInsurance: { employee: 870, employer: 3045 }, withoutEmploymentInsurance: { employee: 800, employer: 2801 } },
  { grade: 6, min: 34801, max: 36300, insuredSalary: 36300, withEmploymentInsurance: { employee: 908, employer: 3176 }, withoutEmploymentInsurance: { employee: 835, employer: 2922 } },
  { grade: 7, min: 36301, max: 38200, insuredSalary: 38200, withEmploymentInsurance: { employee: 955, employer: 3342 }, withoutEmploymentInsurance: { employee: 879, employer: 3075 } },
  { grade: 8, min: 38201, max: 40100, insuredSalary: 40100, withEmploymentInsurance: { employee: 1002, employer: 3509 }, withoutEmploymentInsurance: { employee: 922, employer: 3228 } },
  { grade: 9, min: 40101, max: 42000, insuredSalary: 42000, withEmploymentInsurance: { employee: 1050, employer: 3675 }, withoutEmploymentInsurance: { employee: 966, employer: 3381 } },
  { grade: 10, min: 42001, max: 43900, insuredSalary: 43900, withEmploymentInsurance: { employee: 1098, employer: 3841 }, withoutEmploymentInsurance: { employee: 1010, employer: 3534 } },
  { grade: 11, min: 43901, max: null, insuredSalary: 45800, withEmploymentInsurance: { employee: 1145, employer: 4008 }, withoutEmploymentInsurance: { employee: 1053, employer: 3687 } },
].map((t) =>
  Object.freeze({
    ...t,
    withEmploymentInsurance: Object.freeze(t.withEmploymentInsurance),
    withoutEmploymentInsurance: Object.freeze(t.withoutEmploymentInsurance),
  })
));

const LI_TIERS_2027 = Object.freeze([
  { grade: 1, min: 0, max: 30900, insuredSalary: 30900, withEmploymentInsurance: { employee: 804, employer: 2812 }, withoutEmploymentInsurance: { employee: 742, employer: 2596 } },
  { grade: 2, min: 30901, max: 31800, insuredSalary: 31800, withEmploymentInsurance: { employee: 827, employer: 2894 }, withoutEmploymentInsurance: { employee: 763, employer: 2671 } },
  { grade: 3, min: 31801, max: 33300, insuredSalary: 33300, withEmploymentInsurance: { employee: 866, employer: 3030 }, withoutEmploymentInsurance: { employee: 799, employer: 2797 } },
  { grade: 4, min: 33301, max: 34800, insuredSalary: 34800, withEmploymentInsurance: { employee: 905, employer: 3167 }, withoutEmploymentInsurance: { employee: 835, employer: 2923 } },
  { grade: 5, min: 34801, max: 36300, insuredSalary: 36300, withEmploymentInsurance: { employee: 944, employer: 3303 }, withoutEmploymentInsurance: { employee: 871, employer: 3049 } },
  { grade: 6, min: 36301, max: 38200, insuredSalary: 38200, withEmploymentInsurance: { employee: 993, employer: 3476 }, withoutEmploymentInsurance: { employee: 917, employer: 3209 } },
  { grade: 7, min: 38201, max: 40100, insuredSalary: 40100, withEmploymentInsurance: { employee: 1042, employer: 3649 }, withoutEmploymentInsurance: { employee: 962, employer: 3368 } },
  { grade: 8, min: 40101, max: 42000, insuredSalary: 42000, withEmploymentInsurance: { employee: 1092, employer: 3822 }, withoutEmploymentInsurance: { employee: 1008, employer: 3528 } },
  { grade: 9, min: 42001, max: 43900, insuredSalary: 43900, withEmploymentInsurance: { employee: 1142, employer: 3995 }, withoutEmploymentInsurance: { employee: 1054, employer: 3688 } },
  { grade: 10, min: 43901, max: null, insuredSalary: 45800, withEmploymentInsurance: { employee: 1191, employer: 4168 }, withoutEmploymentInsurance: { employee: 1099, employer: 3847 } },
].map((t) =>
  Object.freeze({
    ...t,
    withEmploymentInsurance: Object.freeze(t.withEmploymentInsurance),
    withoutEmploymentInsurance: Object.freeze(t.withoutEmploymentInsurance),
  })
));

export const LABOR_INSURANCE_SCHEDULES = Object.freeze({
  ...HISTORICAL_LABOR_INSURANCE_SCHEDULES,
  '2027': Object.freeze({
    rocYear: 116,
    effectiveDate: '2027-01-01',
    statutoryOrdinaryRate: 0.13,
    ordinaryRate: 0.12, // 依法調降 1% (13% -> 12%)
    employmentInsuranceRate: 0.01,
    combinedRate: 0.13, // 普通事故 12% + 就保 1%
    employeeShareRatio: 0.2,
    employerShareRatio: 0.7,
    governmentShareRatio: 0.1,
    excludesOccupationalAccident: true,
    maxInsuredSalary: 45800,
    tiers: LI_TIERS_2027,
  }),
  '2026': Object.freeze({
    rocYear: 115,
    effectiveDate: '2026-01-01',
    statutoryOrdinaryRate: 0.125,
    ordinaryRate: 0.115, // 依法調降 1% (12.5% -> 11.5%)
    employmentInsuranceRate: 0.01,
    combinedRate: 0.125, // 普通事故 11.5% + 就保 1%
    employeeShareRatio: 0.2,
    employerShareRatio: 0.7,
    governmentShareRatio: 0.1,
    excludesOccupationalAccident: true,
    maxInsuredSalary: 45800,
    tiers: LI_TIERS_2026,
  }),
});

// ---------------------------------------------------------------------------
// Labor Pension (勞工退休金月提繳分級表) — 62 Grades
// Employer mandatory: 6%; Employee voluntary: 0% to 6% (tax-exempt)
// ---------------------------------------------------------------------------

const LP_SHARED_GRADES_1_TO_25 = [
  { grade: 1, min: 0, max: 1500, insuredWage: 1500 },
  { grade: 2, min: 1501, max: 3000, insuredWage: 3000 },
  { grade: 3, min: 3001, max: 4500, insuredWage: 4500 },
  { grade: 4, min: 4501, max: 6000, insuredWage: 6000 },
  { grade: 5, min: 6001, max: 7500, insuredWage: 7500 },
  { grade: 6, min: 7501, max: 8700, insuredWage: 8700 },
  { grade: 7, min: 8701, max: 9900, insuredWage: 9900 },
  { grade: 8, min: 9901, max: 11100, insuredWage: 11100 },
  { grade: 9, min: 11101, max: 12540, insuredWage: 12540 },
  { grade: 10, min: 12541, max: 13500, insuredWage: 13500 },
  { grade: 11, min: 13501, max: 15840, insuredWage: 15840 },
  { grade: 12, min: 15841, max: 16500, insuredWage: 16500 },
  { grade: 13, min: 16501, max: 17280, insuredWage: 17280 },
  { grade: 14, min: 17281, max: 17880, insuredWage: 17880 },
  { grade: 15, min: 17881, max: 19047, insuredWage: 19047 },
  { grade: 16, min: 19048, max: 20008, insuredWage: 20008 },
  { grade: 17, min: 20009, max: 21009, insuredWage: 21009 },
  { grade: 18, min: 21010, max: 22000, insuredWage: 22000 },
  { grade: 19, min: 22001, max: 23100, insuredWage: 23100 },
  { grade: 20, min: 23101, max: 24000, insuredWage: 24000 },
  { grade: 21, min: 24001, max: 25250, insuredWage: 25250 },
  { grade: 22, min: 25251, max: 26400, insuredWage: 26400 },
  { grade: 23, min: 26401, max: 27600, insuredWage: 27600 },
  { grade: 24, min: 27601, max: 28590, insuredWage: 28590 },
  { grade: 25, min: 28591, max: 29500, insuredWage: 29500 },
];

const LP_SHARED_GRADES_28_TO_62 = [
  { grade: 28, min: 31801, max: 33300, insuredWage: 33300 },
  { grade: 29, min: 33301, max: 34800, insuredWage: 34800 },
  { grade: 30, min: 34801, max: 36300, insuredWage: 36300 },
  { grade: 31, min: 36301, max: 38200, insuredWage: 38200 },
  { grade: 32, min: 38201, max: 40100, insuredWage: 40100 },
  { grade: 33, min: 40101, max: 42000, insuredWage: 42000 },
  { grade: 34, min: 42001, max: 43900, insuredWage: 43900 },
  { grade: 35, min: 43901, max: 45800, insuredWage: 45800 },
  { grade: 36, min: 45801, max: 48200, insuredWage: 48200 },
  { grade: 37, min: 48201, max: 50600, insuredWage: 50600 },
  { grade: 38, min: 50601, max: 53000, insuredWage: 53000 },
  { grade: 39, min: 53001, max: 55400, insuredWage: 55400 },
  { grade: 40, min: 55401, max: 57800, insuredWage: 57800 },
  { grade: 41, min: 57801, max: 60800, insuredWage: 60800 },
  { grade: 42, min: 60801, max: 63800, insuredWage: 63800 },
  { grade: 43, min: 63801, max: 66800, insuredWage: 66800 },
  { grade: 44, min: 66801, max: 69800, insuredWage: 69800 },
  { grade: 45, min: 69801, max: 72800, insuredWage: 72800 },
  { grade: 46, min: 72801, max: 76500, insuredWage: 76500 },
  { grade: 47, min: 76501, max: 80200, insuredWage: 80200 },
  { grade: 48, min: 80201, max: 83900, insuredWage: 83900 },
  { grade: 49, min: 83901, max: 87600, insuredWage: 87600 },
  { grade: 50, min: 87601, max: 92100, insuredWage: 92100 },
  { grade: 51, min: 92101, max: 96600, insuredWage: 96600 },
  { grade: 52, min: 96601, max: 101100, insuredWage: 101100 },
  { grade: 53, min: 101101, max: 105600, insuredWage: 105600 },
  { grade: 54, min: 105601, max: 110100, insuredWage: 110100 },
  { grade: 55, min: 110101, max: 115500, insuredWage: 115500 },
  { grade: 56, min: 115501, max: 120900, insuredWage: 120900 },
  { grade: 57, min: 120901, max: 126300, insuredWage: 126300 },
  { grade: 58, min: 126301, max: 131700, insuredWage: 131700 },
  { grade: 59, min: 131701, max: 137100, insuredWage: 137100 },
  { grade: 60, min: 137101, max: 142500, insuredWage: 142500 },
  { grade: 61, min: 142501, max: 147900, insuredWage: 147900 },
  { grade: 62, min: 147901, max: null, insuredWage: 150000 },
];

const LP_TIERS_2026 = freezeList([
  ...LP_SHARED_GRADES_1_TO_25,
  { grade: 26, min: 29501, max: 30300, insuredWage: 30300 },
  { grade: 27, min: 30301, max: 31800, insuredWage: 31800 },
  ...LP_SHARED_GRADES_28_TO_62,
]);

const LP_TIERS_2027 = freezeList([
  ...LP_SHARED_GRADES_1_TO_25,
  { grade: 26, min: 29501, max: 30900, insuredWage: 30900 },
  { grade: 27, min: 30901, max: 31800, insuredWage: 31800 },
  ...LP_SHARED_GRADES_28_TO_62,
]);

export const LABOR_PENSION_SCHEDULES = Object.freeze({
  ...HISTORICAL_LABOR_PENSION_SCHEDULES,
  '2027': Object.freeze({
    rocYear: 116,
    effectiveDate: '2027-01-01',
    employerRate: 0.06,
    voluntaryRateMin: 0,
    voluntaryRateMax: 0.06,
    maxMonthlyInsuredWage: 150000,
    maxInsuredWage: 150000,
    tiers: LP_TIERS_2027,
  }),
  '2026': Object.freeze({
    rocYear: 115,
    effectiveDate: '2026-01-01',
    employerRate: 0.06,
    voluntaryRateMin: 0,
    voluntaryRateMax: 0.06,
    maxMonthlyInsuredWage: 150000,
    maxInsuredWage: 150000,
    tiers: LP_TIERS_2026,
  }),
});

// ---------------------------------------------------------------------------
// National Health Insurance (全民健康保險) — Category 1 Employed Workers
// Exact official amounts from `115年1月全民健康保險投保金額分級表.csv`
// and `115年1月有一定雇主受僱者健保費負擔金額表.csv` (58 grades).
// employeeByDependents: [self (0 dep), +1 dep, +2 dep, +3 dep (cap)]
// ---------------------------------------------------------------------------

const NHI_SUPPLEMENTARY_RULES = Object.freeze({
  rate: 0.0211, // 2.11% (衛部保字第1091260498號令，自110年1月1日起適用)
  bonusMultiplier: 4, // 同一年度累計獎金超過當月投保金額 4 倍之超出部分
  singlePaymentCap: 10000000, // 單次計費上限 NT$10,000,000 (全民健康保險法 §31 第2項)
  isSupplementalConstantOutsideDocs: true,
});

const NHI_TIERS_2026 = Object.freeze([
  { grade: 1, min: 0, max: 29500, insuredAmount: 29500, employeeByDependents: [458, 916, 1374, 1832], employer: 1428, government: 238 },
  { grade: 2, min: 29501, max: 30300, insuredAmount: 30300, employeeByDependents: [470, 940, 1410, 1880], employer: 1466, government: 244 },
  { grade: 3, min: 30301, max: 31800, insuredAmount: 31800, employeeByDependents: [493, 986, 1479, 1972], employer: 1539, government: 256 },
  { grade: 4, min: 31801, max: 33300, insuredAmount: 33300, employeeByDependents: [516, 1032, 1548, 2064], employer: 1611, government: 269 },
  { grade: 5, min: 33301, max: 34800, insuredAmount: 34800, employeeByDependents: [540, 1080, 1620, 2160], employer: 1684, government: 281 },
  { grade: 6, min: 34801, max: 36300, insuredAmount: 36300, employeeByDependents: [563, 1126, 1689, 2252], employer: 1757, government: 293 },
  { grade: 7, min: 36301, max: 38200, insuredAmount: 38200, employeeByDependents: [592, 1184, 1776, 2368], employer: 1849, government: 308 },
  { grade: 8, min: 38201, max: 40100, insuredAmount: 40100, employeeByDependents: [622, 1244, 1866, 2488], employer: 1940, government: 323 },
  { grade: 9, min: 40101, max: 42000, insuredAmount: 42000, employeeByDependents: [651, 1302, 1953, 2604], employer: 2032, government: 339 },
  { grade: 10, min: 42001, max: 43900, insuredAmount: 43900, employeeByDependents: [681, 1362, 2043, 2724], employer: 2124, government: 354 },
  { grade: 11, min: 43901, max: 45800, insuredAmount: 45800, employeeByDependents: [710, 1420, 2130, 2840], employer: 2216, government: 369 },
  { grade: 12, min: 45801, max: 48200, insuredAmount: 48200, employeeByDependents: [748, 1496, 2244, 2992], employer: 2332, government: 389 },
  { grade: 13, min: 48201, max: 50600, insuredAmount: 50600, employeeByDependents: [785, 1570, 2355, 3140], employer: 2449, government: 408 },
  { grade: 14, min: 50601, max: 53000, insuredAmount: 53000, employeeByDependents: [822, 1644, 2466, 3288], employer: 2565, government: 427 },
  { grade: 15, min: 53001, max: 55400, insuredAmount: 55400, employeeByDependents: [859, 1718, 2577, 3436], employer: 2681, government: 447 },
  { grade: 16, min: 55401, max: 57800, insuredAmount: 57800, employeeByDependents: [896, 1792, 2688, 3584], employer: 2797, government: 466 },
  { grade: 17, min: 57801, max: 60800, insuredAmount: 60800, employeeByDependents: [943, 1886, 2829, 3772], employer: 2942, government: 490 },
  { grade: 18, min: 60801, max: 63800, insuredAmount: 63800, employeeByDependents: [990, 1980, 2970, 3960], employer: 3087, government: 515 },
  { grade: 19, min: 63801, max: 66800, insuredAmount: 66800, employeeByDependents: [1036, 2072, 3108, 4144], employer: 3233, government: 539 },
  { grade: 20, min: 66801, max: 69800, insuredAmount: 69800, employeeByDependents: [1083, 2166, 3249, 4332], employer: 3378, government: 563 },
  { grade: 21, min: 69801, max: 72800, insuredAmount: 72800, employeeByDependents: [1129, 2258, 3387, 4516], employer: 3523, government: 587 },
  { grade: 22, min: 72801, max: 76500, insuredAmount: 76500, employeeByDependents: [1187, 2374, 3561, 4748], employer: 3702, government: 617 },
  { grade: 23, min: 76501, max: 80200, insuredAmount: 80200, employeeByDependents: [1244, 2488, 3732, 4976], employer: 3881, government: 647 },
  { grade: 24, min: 80201, max: 83900, insuredAmount: 83900, employeeByDependents: [1301, 2602, 3903, 5204], employer: 4060, government: 677 },
  { grade: 25, min: 83901, max: 87600, insuredAmount: 87600, employeeByDependents: [1359, 2718, 4077, 5436], employer: 4239, government: 707 },
  { grade: 26, min: 87601, max: 92100, insuredAmount: 92100, employeeByDependents: [1428, 2856, 4284, 5712], employer: 4457, government: 743 },
  { grade: 27, min: 92101, max: 96600, insuredAmount: 96600, employeeByDependents: [1498, 2996, 4494, 5992], employer: 4675, government: 779 },
  { grade: 28, min: 96601, max: 101100, insuredAmount: 101100, employeeByDependents: [1568, 3136, 4704, 6272], employer: 4892, government: 815 },
  { grade: 29, min: 101101, max: 105600, insuredAmount: 105600, employeeByDependents: [1638, 3276, 4914, 6552], employer: 5110, government: 852 },
  { grade: 30, min: 105601, max: 110100, insuredAmount: 110100, employeeByDependents: [1708, 3416, 5124, 6832], employer: 5328, government: 888 },
  { grade: 31, min: 110101, max: 115500, insuredAmount: 115500, employeeByDependents: [1791, 3582, 5373, 7164], employer: 5589, government: 932 },
  { grade: 32, min: 115501, max: 120900, insuredAmount: 120900, employeeByDependents: [1875, 3750, 5625, 7500], employer: 5850, government: 975 },
  { grade: 33, min: 120901, max: 126300, insuredAmount: 126300, employeeByDependents: [1959, 3918, 5877, 7836], employer: 6112, government: 1019 },
  { grade: 34, min: 126301, max: 131700, insuredAmount: 131700, employeeByDependents: [2043, 4086, 6129, 8172], employer: 6373, government: 1062 },
  { grade: 35, min: 131701, max: 137100, insuredAmount: 137100, employeeByDependents: [2126, 4252, 6378, 8504], employer: 6634, government: 1106 },
  { grade: 36, min: 137101, max: 142500, insuredAmount: 142500, employeeByDependents: [2210, 4420, 6630, 8840], employer: 6896, government: 1149 },
  { grade: 37, min: 142501, max: 147900, insuredAmount: 147900, employeeByDependents: [2294, 4588, 6882, 9176], employer: 7157, government: 1193 },
  { grade: 38, min: 147901, max: 150000, insuredAmount: 150000, employeeByDependents: [2327, 4654, 6981, 9308], employer: 7259, government: 1210 },
  { grade: 39, min: 150001, max: 156400, insuredAmount: 156400, employeeByDependents: [2426, 4852, 7278, 9704], employer: 7568, government: 1261 },
  { grade: 40, min: 156401, max: 162800, insuredAmount: 162800, employeeByDependents: [2525, 5050, 7575, 10100], employer: 7878, government: 1313 },
  { grade: 41, min: 162801, max: 169200, insuredAmount: 169200, employeeByDependents: [2624, 5248, 7872, 10496], employer: 8188, government: 1365 },
  { grade: 42, min: 169201, max: 175600, insuredAmount: 175600, employeeByDependents: [2724, 5448, 8172, 10896], employer: 8497, government: 1416 },
  { grade: 43, min: 175601, max: 182000, insuredAmount: 182000, employeeByDependents: [2823, 5646, 8469, 11292], employer: 8807, government: 1468 },
  { grade: 44, min: 182001, max: 189500, insuredAmount: 189500, employeeByDependents: [2939, 5878, 8817, 11756], employer: 9170, government: 1528 },
  { grade: 45, min: 189501, max: 197000, insuredAmount: 197000, employeeByDependents: [3055, 6110, 9165, 12220], employer: 9533, government: 1589 },
  { grade: 46, min: 197001, max: 204500, insuredAmount: 204500, employeeByDependents: [3172, 6344, 9516, 12688], employer: 9896, government: 1649 },
  { grade: 47, min: 204501, max: 212000, insuredAmount: 212000, employeeByDependents: [3288, 6576, 9864, 13152], employer: 10259, government: 1710 },
  { grade: 48, min: 212001, max: 219500, insuredAmount: 219500, employeeByDependents: [3404, 6808, 10212, 13616], employer: 10622, government: 1770 },
  { grade: 49, min: 219501, max: 228200, insuredAmount: 228200, employeeByDependents: [3539, 7078, 10617, 14156], employer: 11043, government: 1840 },
  { grade: 50, min: 228201, max: 236900, insuredAmount: 236900, employeeByDependents: [3674, 7348, 11022, 14696], employer: 11464, government: 1911 },
  { grade: 51, min: 236901, max: 245600, insuredAmount: 245600, employeeByDependents: [3809, 7618, 11427, 15236], employer: 11885, government: 1981 },
  { grade: 52, min: 245601, max: 254300, insuredAmount: 254300, employeeByDependents: [3944, 7888, 11832, 15776], employer: 12306, government: 2051 },
  { grade: 53, min: 254301, max: 263000, insuredAmount: 263000, employeeByDependents: [4079, 8158, 12237, 16316], employer: 12727, government: 2121 },
  { grade: 54, min: 263001, max: 273000, insuredAmount: 273000, employeeByDependents: [4234, 8468, 12702, 16936], employer: 13211, government: 2202 },
  { grade: 55, min: 273001, max: 283000, insuredAmount: 283000, employeeByDependents: [4389, 8778, 13167, 17556], employer: 13695, government: 2282 },
  { grade: 56, min: 283001, max: 293000, insuredAmount: 293000, employeeByDependents: [4544, 9088, 13632, 18176], employer: 14179, government: 2363 },
  { grade: 57, min: 293001, max: 303000, insuredAmount: 303000, employeeByDependents: [4700, 9400, 14100, 18800], employer: 14663, government: 2444 },
  { grade: 58, min: 303001, max: null, insuredAmount: 313000, employeeByDependents: [4855, 9710, 14565, 19420], employer: 15146, government: 2524 },
].map((t) =>
  Object.freeze({
    ...t,
    employeeByDependents: Object.freeze(t.employeeByDependents),
  })
));

export const NHI_SCHEDULES = Object.freeze({
  ...HISTORICAL_NHI_SCHEDULES,
  '2026': Object.freeze({
    rocYear: 115,
    effectiveDate: '2026-01-01',
    rate: 0.0517,
    generalRate: 0.0517,
    employeeShareRatio: 0.3,
    employerShareRatio: 0.6,
    governmentShareRatio: 0.1,
    employerAvgDependentsFactor: 1.56, // 1 + 0.56 (官方平均眷口數)
    maxCountedDependents: 3,
    maxInsuredAmount: 313000,
    supplementary: NHI_SUPPLEMENTARY_RULES,
    tiers: NHI_TIERS_2026,
  }),
});

export const LATEST_NHI_YEAR = '2026';

// ---------------------------------------------------------------------------
// Individual Income Tax (個人綜合所得稅) — 115 年度 (2026)
// From `115年度綜合所得稅及所得基本稅額相關免稅額、扣除額及課稅級距金額一覽表.pdf`
// and `115年度綜合所得稅速算公式.pdf`
// ---------------------------------------------------------------------------

const INCOME_TAX_BASE_115 = Object.freeze({
  exemption: Object.freeze({
    general: 101000,
    senior70Plus: 151500,
  }),
  standardDeduction: Object.freeze({
    single: 136000,
    married: 272000,
  }),
  specialDeductions: Object.freeze({
    salary: 227000,
    disability: 227000,
  }),
  brackets: freezeList([
    { level: 1, min: 0, max: 610000, rate: 0.05, progressiveDifference: 0 },
    { level: 2, min: 610001, max: 1380000, rate: 0.12, progressiveDifference: 42700 },
    { level: 3, min: 1380001, max: 2770000, rate: 0.2, progressiveDifference: 153100 },
    { level: 4, min: 2770001, max: 5190000, rate: 0.3, progressiveDifference: 430100 },
    { level: 5, min: 5190001, max: null, rate: 0.4, progressiveDifference: 949100 },
  ]),
});

export const INCOME_TAX_SCHEDULES = Object.freeze({
  '2027': Object.freeze({
    rocYear: 116,
    ...INCOME_TAX_BASE_115,
  }),
  '2026': Object.freeze({
    rocYear: 115,
    ...INCOME_TAX_BASE_115,
  }),
});

export const LATEST_INCOME_TAX_YEAR = '2027';

// ---------------------------------------------------------------------------
// Minimum Wage (最低工資) & Non-Resident Withholding Threshold (1.5x)
// Minimum wage taken from Grade 1 of official 115 & 116 Labor Insurance tables.
// Non-resident rates (6% / 18%) per 各類所得扣繳率標準 §3 第1項第2款.
// ---------------------------------------------------------------------------

export const MINIMUM_WAGES = Object.freeze({
  ...HISTORICAL_MINIMUM_WAGES,
  '2027': 30900, // 116 年最低工資（源自 116 年勞保第 1 級與勞退第 26 級）
  '2026': 29500, // 115 年最低工資（源自 115 年勞保第 1 級與健保第 1 級）
});

function buildNonResidentWithholding(minimumWage) {
  return Object.freeze({
    minimumWage,
    thresholdMultiplier: 1.5,
    threshold: Math.round(minimumWage * 1.5),
    lowRate: 0.06, // <= 1.5x 最低工資
    highRate: 0.18, // >  1.5x 最低工資
    isSupplementalConstantOutsideDocs: true,
  });
}

// ---------------------------------------------------------------------------
// Unified Taiwan Tax & Social Insurance Tables keyed by Western Year
// ---------------------------------------------------------------------------

const HISTORICAL_TAX_TABLES = Object.fromEntries(
  TW_SOCIAL_INSURANCE_HISTORY_YEARS.map((yr) => [
    yr,
    Object.freeze({
      year: yr,
      rocYear: Number(yr) - 1911,
      minimumWage: MINIMUM_WAGES[yr],
      laborInsurance: LABOR_INSURANCE_SCHEDULES[yr],
      laborPension: LABOR_PENSION_SCHEDULES[yr],
      nhi: NHI_SCHEDULES[yr],
      incomeTax: null, // Resolved via TW_HISTORICAL_TAX_SCHEDULES in tw-tax.js (Single Source of Truth, zero cycle)
      nonResidentWithholding: buildNonResidentWithholding(MINIMUM_WAGES[yr]),
      notes: Object.freeze({
        nhiPendingFallbackYear: null,
        incomeTaxPendingFallbackYear: null,
        nhiCarriedOverFromYear: NHI_SCHEDULES[yr].carriedOverFromYear ?? null,
        laborPensionCarriedOverFromYear: LABOR_PENSION_SCHEDULES[yr].carriedOverFromYear ?? null,
      }),
    }),
  ])
);

export const TW_TAX_TABLES = Object.freeze({
  ...HISTORICAL_TAX_TABLES,
  '2027': Object.freeze({
    year: '2027',
    rocYear: 116,
    minimumWage: MINIMUM_WAGES['2027'],
    laborInsurance: LABOR_INSURANCE_SCHEDULES['2027'],
    laborPension: LABOR_PENSION_SCHEDULES['2027'],
    nhi: null, // 116 年健保分級與負擔表尚未收錄於 docs/tw/，計算引擎暫行沿用 2026 (115年) 並於 metadata 標記
    incomeTax: INCOME_TAX_SCHEDULES['2027'], // 116 年度綜所稅級距與免稅／扣除額已正式定案沿用 115 年度
    nonResidentWithholding: buildNonResidentWithholding(MINIMUM_WAGES['2027']),
    notes: Object.freeze({
      nhiPendingFallbackYear: LATEST_NHI_YEAR,
      incomeTaxPendingFallbackYear: null,
    }),
  }),

  '2026': Object.freeze({
    year: '2026',
    rocYear: 115,
    minimumWage: MINIMUM_WAGES['2026'],
    laborInsurance: LABOR_INSURANCE_SCHEDULES['2026'],
    laborPension: LABOR_PENSION_SCHEDULES['2026'],
    nhi: NHI_SCHEDULES['2026'],
    incomeTax: INCOME_TAX_SCHEDULES['2026'],
    nonResidentWithholding: buildNonResidentWithholding(MINIMUM_WAGES['2026']),
    notes: Object.freeze({
      nhiPendingFallbackYear: null,
      incomeTaxPendingFallbackYear: null,
    }),
  }),
});

export const SUPPORTED_TW_TAX_YEARS = Object.freeze(
  Object.keys(TW_TAX_TABLES).sort((a, b) => Number(b) - Number(a))
);

export const TW_SALARY_YEARS = SUPPORTED_TW_TAX_YEARS;
export const TW_SOCIAL_INSURANCE_YEARS = SUPPORTED_TW_TAX_YEARS;

/**
 * Normalize a year input accepting Western year ('2026', 2026, '2027', 2027)
 * or ROC year ('115', 115, '116', 116).
 * @param {string | number} [year]
 * @returns {string}
 */
export function normalizeTwTaxYear(year = DEFAULT_TW_TAX_YEAR) {
  if (year === undefined || year === null || year === '') {
    return DEFAULT_TW_TAX_YEAR;
  }
  const raw = String(year).trim();
  if (TW_TAX_TABLES[raw]) return raw;
  const num = Number(raw);
  if (Number.isInteger(num) && num >= 100 && num < 1000) {
    const western = String(num + 1911);
    if (TW_TAX_TABLES[western]) return western;
  }
  return raw;
}

/**
 * Retrieve the Taiwan tax & insurance table for a given year (defaults to latest included year).
 * Accepts Western year ('2027', '2026') or ROC year ('116', '115').
 * @param {string | number} [year]
 */
export function getTwTaxTable(year = DEFAULT_TW_TAX_YEAR) {
  const normalized = normalizeTwTaxYear(year);
  const table = TW_TAX_TABLES[normalized];
  if (!table) {
    throw new Error(
      `Unsupported Taiwan tax year "${year}". Supported: ${SUPPORTED_TW_TAX_YEARS.join(', ')} (or ROC years 102–116)`
    );
  }
  return table;
}
