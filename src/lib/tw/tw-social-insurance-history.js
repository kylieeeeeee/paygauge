/**
 * Historical Taiwan Social Insurance & Labor Pension tables (2013–2025 / 民國 102–114 年).
 *
 * All tier ladders, effective dates, decrees, and source filenames are extracted directly
 * from official government documents stored in `docs/tw/social-insurance-history/`:
 * - `bli/`: 勞動部勞工保險局「勞工保險投保薪資分級表」(102–114 年，採該年度最後生效版本)
 * - `nhi/`: 衛生福利部中央健康保險署「全民健康保險投保金額分級表」(102–114 年，採該年度最後生效版本)
 * - `pension/`: 勞動部勞工保險局「勞工退休金月提繳(工資)分級表」(102–114 年，採該年度最後生效版本)
 *
 * Carry-over years (依法沿用前一生效版本，無單獨新版公告):
 * - 2016 (105) NHI: 沿用 104 年 7 月 1 日生效版 (`2015-07-01`)
 * - 2016 (105) Labor Pension: 沿用 104 年 7 月 1 日生效版 (`2015-07-01`)
 * - 2023 (112) Labor Pension: 沿用 111 年 1 月 1 日生效版 (`2022-01-01`)
 *
 * Mid-year adjustments use the year-end effective official version:
 * - 2016 (105) Labor Insurance: 採 `2016-05-01` 生效版（上限由 $43,900 調升至 $45,800）
 * - 2022 (111) NHI: 採 `2022-07-01` 生效版（上限由 $182,000 調升至 $219,500）
 *
 * Exact official rounding rules verified 0-mismatch against 2026–2027 BLI/NHIA share tables:
 * - Labor Insurance (30-day monthly share):
 *   ordinary share = Math.round(insuredSalary * ordinaryRate * shareRatio)
 *   EI share       = Math.round(insuredSalary * 0.01 * shareRatio)
 *   with EI        = ordinary share + EI share
 * - NHI (Category 1 employed workers):
 *   employee (d dep) = Math.round(insuredAmount * rate * 0.3) * (1 + d), d in [0..3]
 *   employer         = Math.round(insuredAmount * rate * 0.6 * (1 + avgDependents))
 *   government       = Math.round(insuredAmount * rate * 0.1 * (1 + avgDependents))
 */

export const TW_SOCIAL_INSURANCE_HISTORY_YEARS = Object.freeze([
  '2013',
  '2014',
  '2015',
  '2016',
  '2017',
  '2018',
  '2019',
  '2020',
  '2021',
  '2022',
  '2023',
  '2024',
  '2025',
]);

const NHI_SUPPLEMENTARY_COMMON = Object.freeze({
  bonusMultiplier: 4,
  singlePaymentCap: 10000000,
  isSupplementalConstantOutsideDocs: false,
});

function buildRangesFromInsuredValues(values, valueKey) {
  return Object.freeze(
    values.map((val, idx) => {
      const min = idx === 0 ? 0 : values[idx - 1] + 1;
      const max = idx === values.length - 1 ? null : val;
      return Object.freeze({
        grade: idx + 1,
        min,
        max,
        [valueKey]: val,
      });
    })
  );
}

function buildLaborInsuranceTiers(values, ordinaryRate, eiRate = 0.01) {
  return Object.freeze(
    values.map((insuredSalary, idx) => {
      const min = idx === 0 ? 0 : values[idx - 1] + 1;
      const max = idx === values.length - 1 ? null : insuredSalary;

      const ordEmp = Math.round(insuredSalary * ordinaryRate * 0.2);
      const ordEr = Math.round(insuredSalary * ordinaryRate * 0.7);
      const eiEmp = Math.round(insuredSalary * eiRate * 0.2);
      const eiEr = Math.round(insuredSalary * eiRate * 0.7);

      return Object.freeze({
        grade: idx + 1,
        min,
        max,
        insuredSalary,
        withEmploymentInsurance: Object.freeze({
          employee: ordEmp + eiEmp,
          employer: ordEr + eiEr,
        }),
        withoutEmploymentInsurance: Object.freeze({
          employee: ordEmp,
          employer: ordEr,
        }),
      });
    })
  );
}

function buildNhiTiers(values, rate, employerAvgDependentsFactor) {
  return Object.freeze(
    values.map((insuredAmount, idx) => {
      const min = idx === 0 ? 0 : values[idx - 1] + 1;
      const max = idx === values.length - 1 ? null : insuredAmount;
      const emp0 = Math.round(insuredAmount * rate * 0.3);

      return Object.freeze({
        grade: idx + 1,
        min,
        max,
        insuredAmount,
        employeeByDependents: Object.freeze([emp0, emp0 * 2, emp0 * 3, emp0 * 4]),
        employer: Math.round(insuredAmount * rate * 0.6 * employerAvgDependentsFactor),
        government: Math.round(insuredAmount * rate * 0.1 * employerAvgDependentsFactor),
      });
    })
  );
}

// ---------------------------------------------------------------------------
// Shared tail ladders from official PDFs
// ---------------------------------------------------------------------------

const NHI_SHARED_MIDDLE_28800_TO_182000 = [
  28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800,
  48200, 50600, 53000, 55400, 57800, 60800, 63800, 66800, 69800, 72800,
  76500, 80200, 83900, 87600, 92100, 96600, 101100, 105600, 110100,
  115500, 120900, 126300, 131700, 137100, 142500, 147900, 150000,
  156400, 162800, 169200, 175600, 182000,
];

const NHI_TAIL_189500_TO_219500 = [189500, 197000, 204500, 212000, 219500];

const NHI_TAIL_228200_TO_313000 = [
  228200, 236900, 245600, 254300, 263000, 273000, 283000, 293000, 303000, 313000,
];

const LP_HEAD_1500_TO_19047 = [
  1500, 3000, 4500, 6000, 7500, 8700, 9900, 11100, 12540, 13500,
  15840, 16500, 17280, 17880, 19047,
];

const LP_TAIL_28800_TO_150000 = [
  28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800,
  48200, 50600, 53000, 55400, 57800, 60800, 63800, 66800, 69800, 72800,
  76500, 80200, 83900, 87600, 92100, 96600, 101100, 105600, 110100,
  115500, 120900, 126300, 131700, 137100, 142500, 147900, 150000,
];

// ---------------------------------------------------------------------------
// Raw year-by-year official definitions (2013–2025)
// ---------------------------------------------------------------------------

const RAW_HISTORY = [
  {
    year: '2013',
    rocYear: 102,
    minimumWage: 19047,
    li: {
      effectiveDate: '2013-07-01',
      decree: '102年5月9日勞保2字第1020140307號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表_102年7月1日起適用_.pdf',
      combinedRate: 0.09,
      ordinaryRate: 0.08,
      values: [19047, 19200, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900],
    },
    nhi: {
      effectiveDate: '2013-07-01',
      decree: '102年6月11日衛署健保字第1020071622號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表(102.07.01生效).xls',
      carriedOverFromYear: null,
      rate: 0.0491,
      supplementaryRate: 0.02,
      avgDependents: 0.70,
      values: [19047, 19200, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2013-07-01',
      decree: '102年5月13日勞動4字第1020131009號令',
      file: 'docs/tw/social-insurance-history/pension/勞退月提繳工資分級表-102年7月1日生效.pdf',
      carriedOverFromYear: null,
      midValues: [19200, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2014',
    rocYear: 103,
    minimumWage: 19273,
    li: {
      effectiveDate: '2014-07-01',
      decree: '103年5月6日勞動保2字第1030140136號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(103年7月1日起適用).pdf',
      combinedRate: 0.095,
      ordinaryRate: 0.085,
      values: [19273, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900],
    },
    nhi: {
      effectiveDate: '2014-07-01',
      decree: '103年4月28日衛部保字第1030110941號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(103.07.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0491,
      supplementaryRate: 0.02,
      avgDependents: 0.70,
      values: [19273, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2014-07-01',
      decree: '103年5月12日勞動福3字第1030135477號令',
      file: 'docs/tw/social-insurance-history/pension/勞退月提繳工資分級表－103年7月1日1生效.pdf',
      carriedOverFromYear: null,
      midValues: [19273, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2015',
    rocYear: 104,
    minimumWage: 20008,
    li: {
      effectiveDate: '2015-07-01',
      decree: '104年4月24日勞動保2字第1040140205號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(104年7月1日起適用).pdf',
      combinedRate: 0.10,
      ordinaryRate: 0.09,
      values: [20008, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900],
    },
    nhi: {
      effectiveDate: '2015-07-01',
      decree: '104年4月16日衛部保字第1040109319號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(104.07.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0491,
      supplementaryRate: 0.02,
      avgDependents: 0.62,
      values: [20008, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2015-07-01',
      decree: '104年5月7日勞動福3字第1040135672號令',
      file: 'docs/tw/social-insurance-history/pension/1040507勞退月提繳工資分級表(1040701生效).pdf',
      carriedOverFromYear: null,
      midValues: [20008, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2016',
    rocYear: 105,
    minimumWage: 20008,
    li: {
      effectiveDate: '2016-05-01',
      decree: '105年3月18日勞動保2字第1050140080號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(105年5月1日起適用).pdf',
      combinedRate: 0.10,
      ordinaryRate: 0.09,
      values: [20008, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2015-07-01',
      decree: '104年4月16日衛部保字第1040109319號令（105年沿用）',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(104.07.01生效).pdf',
      carriedOverFromYear: '2015',
      rate: 0.0469,
      supplementaryRate: 0.0191,
      avgDependents: 0.61,
      values: [20008, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2015-07-01',
      decree: '104年5月7日勞動福3字第1040135672號令（105年沿用）',
      file: 'docs/tw/social-insurance-history/pension/1040507勞退月提繳工資分級表(1040701生效).pdf',
      carriedOverFromYear: '2015',
      midValues: [20008, 20100, 21000, 21900, 22800, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2017',
    rocYear: 106,
    minimumWage: 21009,
    li: {
      effectiveDate: '2017-01-01',
      decree: '105年11月3日勞動保2字第1050140619號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(106年1月1日起適用).pdf',
      combinedRate: 0.105,
      ordinaryRate: 0.095,
      values: [21009, 21900, 22800, 24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2017-01-01',
      decree: '105年12月15日衛部保字第1050136937號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(106.01.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0469,
      supplementaryRate: 0.0191,
      avgDependents: 0.61,
      values: [21009, 21900, 22800, 24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2017-01-01',
      decree: '105年11月3日勞動福3字第1050136323號令',
      file: 'docs/tw/social-insurance-history/pension/勞工退休金月提繳工資分級表(106年1月1日生效).pdf',
      carriedOverFromYear: null,
      midValues: [20008, 21009, 21900, 22800, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2018',
    rocYear: 107,
    minimumWage: 22000,
    li: {
      effectiveDate: '2018-01-01',
      decree: '106年11月8日勞動保2字第1060140514號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(107年1月1日起適用).pdf',
      combinedRate: 0.105,
      ordinaryRate: 0.095,
      values: [22000, 22800, 24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2018-01-01',
      decree: '106年11月27日衛部保字第1060134252號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(107.01.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0469,
      supplementaryRate: 0.0191,
      avgDependents: 0.61,
      values: [22000, 22800, 24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2018-01-01',
      decree: '106年11月8日勞動福3字第1060136271號令',
      file: 'docs/tw/social-insurance-history/pension/勞退月提繳工資分級表-107年1月1日生效.pdf',
      carriedOverFromYear: null,
      midValues: [20008, 21009, 22000, 22800, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2019',
    rocYear: 108,
    minimumWage: 23100,
    li: {
      effectiveDate: '2019-01-01',
      decree: '107年11月5日勞動保2字第1070140553號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(108年1月1日起適用).pdf',
      combinedRate: 0.11,
      ordinaryRate: 0.10,
      values: [23100, 24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2019-01-01',
      decree: '107年12月7日衛部保字第1070137953號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(108.01.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0469,
      supplementaryRate: 0.0191,
      avgDependents: 0.61,
      values: [23100, 24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2019-01-01',
      decree: '107年11月2日勞動福3字第1070136066號令',
      file: 'docs/tw/social-insurance-history/pension/勞工退休金月提繳工資分級表(註明1080101生效).pdf',
      carriedOverFromYear: null,
      midValues: [20008, 21009, 22000, 23100, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2020',
    rocYear: 109,
    minimumWage: 23800,
    li: {
      effectiveDate: '2020-01-01',
      decree: '108年10月30日勞動保2字第1080140541號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(109年1月1日起適用).pdf',
      combinedRate: 0.11,
      ordinaryRate: 0.10,
      values: [23800, 24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2020-01-01',
      decree: '108年11月8日衛部保字第1080137250號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(109.01.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0469,
      supplementaryRate: 0.0191,
      avgDependents: 0.58,
      values: [23800, 24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2020-01-01',
      decree: '108年10月30日勞動福3字第1080136084號令',
      file: 'docs/tw/social-insurance-history/pension/勞工退休金月提繳分級表(註明1090101生效).pdf',
      carriedOverFromYear: null,
      midValues: [20008, 21009, 22000, 23100, 23800, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2021',
    rocYear: 110,
    minimumWage: 24000,
    li: {
      effectiveDate: '2021-01-01',
      decree: '109年11月5日勞動保2字第1090140493號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(110年1月1日起適用).pdf',
      combinedRate: 0.115,
      ordinaryRate: 0.105,
      values: [24000, 25200, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2021-01-01',
      decree: '109年12月3日衛部保字第1090142439號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(110.01.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0517,
      supplementaryRate: 0.0211,
      avgDependents: 0.58,
      values: [24000, 25200, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000],
    },
    lp: {
      effectiveDate: '2021-01-01',
      decree: '109年11月5日勞動福3字第1090136036B號令',
      file: 'docs/tw/social-insurance-history/pension/勞工退休金月提繳分級表(註明1100101生效).pdf',
      carriedOverFromYear: null,
      midValues: [20008, 21009, 22000, 23100, 24000, 25200, 26400, 27600],
    },
  },
  {
    year: '2022',
    rocYear: 111,
    minimumWage: 25250,
    li: {
      effectiveDate: '2022-01-01',
      decree: '110年11月24日勞動保2字第1100140783號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(111年1月1日起適用).pdf',
      combinedRate: 0.115,
      ordinaryRate: 0.105,
      values: [25250, 26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2022-07-01',
      decree: '111年5月13日衛部保字第1110118301號令',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表 衛生福利部 令(111.07.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0517,
      supplementaryRate: 0.0211,
      avgDependents: 0.58,
      values: [25250, 26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000, ...NHI_TAIL_189500_TO_219500],
    },
    lp: {
      effectiveDate: '2022-01-01',
      decree: '110年11月24日勞動福3字第1100136255號令',
      file: 'docs/tw/social-insurance-history/pension/勞工退休金月提繳分級表(註明1110101生效).pdf',
      carriedOverFromYear: null,
      midValues: [20008, 21009, 22000, 23100, 24000, 25250, 26400, 27600],
    },
  },
  {
    year: '2023',
    rocYear: 112,
    minimumWage: 26400,
    li: {
      effectiveDate: '2023-01-01',
      decree: '111年10月26日勞動保2字第1110150621號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(112年1月1日起適用).pdf',
      combinedRate: 0.12,
      ordinaryRate: 0.11,
      values: [26400, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2023-01-01',
      decree: '112年1月1日生效之投保金額分級表',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表(112.01.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0517,
      supplementaryRate: 0.0211,
      avgDependents: 0.57,
      values: [26400, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000, ...NHI_TAIL_189500_TO_219500],
    },
    lp: {
      effectiveDate: '2022-01-01',
      decree: '110年11月24日勞動福3字第1100136255號令（112年沿用）',
      file: 'docs/tw/social-insurance-history/pension/勞工退休金月提繳分級表(註明1110101生效).pdf',
      carriedOverFromYear: '2022',
      midValues: [20008, 21009, 22000, 23100, 24000, 25250, 26400, 27600],
    },
  },
  {
    year: '2024',
    rocYear: 113,
    minimumWage: 27470,
    li: {
      effectiveDate: '2024-01-01',
      decree: '112年10月16日勞動保2字第1120077361號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(113年1月1日起適用).pdf',
      combinedRate: 0.12,
      ordinaryRate: 0.11,
      values: [27470, 27600, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2024-01-01',
      decree: '113年1月1日生效之投保金額分級表',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表(113.01.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0517,
      supplementaryRate: 0.0211,
      avgDependents: 0.56,
      values: [27470, 27600, ...NHI_SHARED_MIDDLE_28800_TO_182000, ...NHI_TAIL_189500_TO_219500],
    },
    lp: {
      effectiveDate: '2024-01-01',
      decree: '112年10月18日勞動福3字第1120153650號令',
      file: 'docs/tw/social-insurance-history/pension/勞工退休金月提繳分級表(註明1130101生效).pdf',
      carriedOverFromYear: null,
      midValues: [20008, 21009, 22000, 23100, 24000, 25250, 26400, 27470, 27600],
    },
  },
  {
    year: '2025',
    rocYear: 114,
    minimumWage: 28590,
    li: {
      effectiveDate: '2025-01-01',
      decree: '113年11月15日勞動保2字第1130087589號令',
      file: 'docs/tw/social-insurance-history/bli/勞工保險投保薪資分級表(114年1月1日起適用).pdf',
      combinedRate: 0.125,
      ordinaryRate: 0.115,
      values: [28590, 28800, 30300, 31800, 33300, 34800, 36300, 38200, 40100, 42000, 43900, 45800],
    },
    nhi: {
      effectiveDate: '2025-01-01',
      decree: '114年1月1日生效之投保金額分級表',
      file: 'docs/tw/social-insurance-history/nhi/投保金額分級表(114.01.01生效).pdf',
      carriedOverFromYear: null,
      rate: 0.0517,
      supplementaryRate: 0.0211,
      avgDependents: 0.56,
      values: [28590, ...NHI_SHARED_MIDDLE_28800_TO_182000, ...NHI_TAIL_189500_TO_219500, ...NHI_TAIL_228200_TO_313000],
    },
    lp: {
      effectiveDate: '2025-01-01',
      decree: '113年11月18日勞動福3字第1130153681號令',
      file: 'docs/tw/social-insurance-history/pension/勞工退休金月提繳分級表(註明1140101生效).pdf',
      carriedOverFromYear: null,
      midValues: [20008, 21009, 22000, 23100, 24000, 25250, 26400, 27600, 28590],
    },
  },
];

// ---------------------------------------------------------------------------
// Build frozen schedules keyed by Western year ('2013'..'2025')
// ---------------------------------------------------------------------------

const liSchedulesMap = {};
const nhiSchedulesMap = {};
const lpSchedulesMap = {};
const minWagesMap = {};
const sourcesMap = {};

for (const entry of RAW_HISTORY) {
  const { year, rocYear, minimumWage, li, nhi, lp } = entry;
  const employerAvgDependentsFactor = Number((1 + nhi.avgDependents).toFixed(2));
  const lpValues = [...LP_HEAD_1500_TO_19047, ...lp.midValues, ...LP_TAIL_28800_TO_150000];

  minWagesMap[year] = minimumWage;

  liSchedulesMap[year] = Object.freeze({
    rocYear,
    effectiveDate: li.effectiveDate,
    decree: li.decree,
    sourceFile: li.file,
    statutoryOrdinaryRate: li.combinedRate,
    ordinaryRate: li.ordinaryRate,
    employmentInsuranceRate: 0.01,
    combinedRate: li.combinedRate,
    employeeShareRatio: 0.2,
    employerShareRatio: 0.7,
    governmentShareRatio: 0.1,
    excludesOccupationalAccident: true,
    minInsuredSalary: li.values[0],
    maxInsuredSalary: li.values[li.values.length - 1],
    tierCount: li.values.length,
    tiers: buildLaborInsuranceTiers(li.values, li.ordinaryRate),
  });

  nhiSchedulesMap[year] = Object.freeze({
    rocYear,
    effectiveDate: nhi.effectiveDate,
    decree: nhi.decree,
    sourceFile: nhi.file,
    carriedOverFromYear: nhi.carriedOverFromYear,
    rate: nhi.rate,
    generalRate: nhi.rate,
    employeeShareRatio: 0.3,
    employerShareRatio: 0.6,
    governmentShareRatio: 0.1,
    avgDependents: nhi.avgDependents,
    employerAvgDependentsFactor,
    maxCountedDependents: 3,
    minInsuredAmount: nhi.values[0],
    maxInsuredAmount: nhi.values[nhi.values.length - 1],
    tierCount: nhi.values.length,
    supplementary: Object.freeze({
      ...NHI_SUPPLEMENTARY_COMMON,
      rate: nhi.supplementaryRate,
    }),
    tiers: buildNhiTiers(nhi.values, nhi.rate, employerAvgDependentsFactor),
  });

  lpSchedulesMap[year] = Object.freeze({
    rocYear,
    effectiveDate: lp.effectiveDate,
    decree: lp.decree,
    sourceFile: lp.file,
    carriedOverFromYear: lp.carriedOverFromYear,
    employerRate: 0.06,
    voluntaryRateMin: 0,
    voluntaryRateMax: 0.06,
    annualVoluntaryCap: 108000,
    minInsuredWage: lpValues[0],
    maxMonthlyInsuredWage: lpValues[lpValues.length - 1],
    maxInsuredWage: lpValues[lpValues.length - 1],
    tierCount: lpValues.length,
    tiers: buildRangesFromInsuredValues(lpValues, 'insuredWage'),
  });

  sourcesMap[year] = Object.freeze({
    rocYear,
    laborInsurance: Object.freeze({
      effectiveDate: li.effectiveDate,
      decree: li.decree,
      file: li.file,
    }),
    nhi: Object.freeze({
      effectiveDate: nhi.effectiveDate,
      decree: nhi.decree,
      file: nhi.file,
      carriedOverFromYear: nhi.carriedOverFromYear,
    }),
    laborPension: Object.freeze({
      effectiveDate: lp.effectiveDate,
      decree: lp.decree,
      file: lp.file,
      carriedOverFromYear: lp.carriedOverFromYear,
    }),
  });
}

export const HISTORICAL_LABOR_INSURANCE_SCHEDULES = Object.freeze(liSchedulesMap);
export const HISTORICAL_NHI_SCHEDULES = Object.freeze(nhiSchedulesMap);
export const HISTORICAL_LABOR_PENSION_SCHEDULES = Object.freeze(lpSchedulesMap);
export const HISTORICAL_MINIMUM_WAGES = Object.freeze(minWagesMap);
export const HISTORICAL_TW_SOCIAL_SOURCES = Object.freeze(sourcesMap);
