// src/lib/au/budget-data.js
// AUTO-GENERATED from official Australian Government Budget Paper No. 1 (Statement 6) via:
//   node scripts/build-budget-data.mjs
//
// Source: Budget 2026–27, Budget Paper No. 1: Budget Strategy and Outlook
// Table:  Table 6.3: Estimates of expenses by function (cross-checked with Table A.6.1) (Page 225)
// Target Financial Year: 2026-27
// Basis:  General government sector expenses by function (accrual accounting basis)

export const AU_BUDGET_METADATA = Object.freeze({
  "source": "Australian Government — Treasury",
  "publication": "Budget 2026–27, Budget Paper No. 1: Budget Strategy and Outlook",
  "statement": "Statement 6: Expenses and Net Capital Investment",
  "table": "Table 6.3: Estimates of expenses by function (cross-checked with Table A.6.1)",
  "documentPage": 225,
  "sourceFile": "docs/au-budget/bp1_bs-6.pdf",
  "sourceUrl": "https://budget.gov.au/",
  "financialYear": "2026-27",
  "basis": "General government sector expenses by function (accrual accounting basis)",
  "unit": "AUD millions ($m)",
  "categoryCount": 14,
  "publishedTotalExpensesMillions": 833262,
  "publishedTotalExpensesAud": 833262000000,
  "sumOfFunctionsMillions": 833264,
  "sumOfFunctionsAud": 833264000000,
  "tableRoundingDifferenceMillions": 2,
  "proportionDenominatorNote": "Individual function rows in Table 6.3 are published rounded to the nearest $m and sum to $833,264m vs published Total expenses of $833,262m (+$2m rounding difference). Category shares use the exact sum of the 14 function rows ($833,264m) so proportions sum strictly to 100%."
});

/**
 * General government sector expenses by function for FY 2026-27,
 * sorted from largest to smallest budget allocation.
 *
 * Each entry provides:
 * - id: stable kebab-case identifier
 * - nameEn: exact official English function name from Table 6.3
 * - nameZh: Traditional Chinese function name
 * - amountMillions: official FY 2026-27 estimate in $m
 * - amountAud: official FY 2026-27 estimate in AUD
 * - share: exact proportion of total functional expenses (0..1, sums to 1.0)
 * - percentage: exact percentage of total functional expenses (0..100, sums to 100)
 * - displayPercentage: 2-decimal percentage allocated via Largest Remainder Method (sums to exact 100.00)
 * - officialTableOrder: 1-based row position in Table 6.3
 */
export const AU_BUDGET_FUNCTIONS = Object.freeze([
  Object.freeze({"id":"social-security-and-welfare","nameEn":"Social security and welfare","nameZh":"社會安全與福利","amountMillions":308737,"amountAud":308737000000,"share":0.3705152268668753,"percentage":37.051522686687534,"displayPercentage":37.05,"officialTableOrder":6}),
  Object.freeze({"id":"other-purposes","nameEn":"Other purposes","nameZh":"其他用途（州政府撥款與公債利息）","amountMillions":163622,"amountAud":163622000000,"share":0.19636273737975,"percentage":19.636273737975,"displayPercentage":19.64,"officialTableOrder":14}),
  Object.freeze({"id":"health","nameEn":"Health","nameZh":"醫療與衛生","amountMillions":136918,"amountAud":136918000000,"share":0.16431527103054974,"percentage":16.431527103054975,"displayPercentage":16.43,"officialTableOrder":5}),
  Object.freeze({"id":"education","nameEn":"Education","nameZh":"教育","amountMillions":57349,"amountAud":57349000000,"share":0.06882452620057988,"percentage":6.882452620057988,"displayPercentage":6.88,"officialTableOrder":4}),
  Object.freeze({"id":"defence","nameEn":"Defence","nameZh":"國防","amountMillions":52055,"amountAud":52055000000,"share":0.06247119760364062,"percentage":6.247119760364062,"displayPercentage":6.25,"officialTableOrder":2}),
  Object.freeze({"id":"general-public-services","nameEn":"General public services","nameZh":"一般公共服務","amountMillions":32499,"amountAud":32499000000,"share":0.039002044970141515,"percentage":3.9002044970141516,"displayPercentage":3.9,"officialTableOrder":1}),
  Object.freeze({"id":"transport-and-communication","nameEn":"Transport and communication","nameZh":"交通與通訊","amountMillions":15338,"amountAud":15338000000,"share":0.01840713147333858,"percentage":1.840713147333858,"displayPercentage":1.84,"officialTableOrder":12}),
  Object.freeze({"id":"fuel-and-energy","nameEn":"Fuel and energy","nameZh":"燃料與能源","amountMillions":15207,"amountAud":15207000000,"share":0.018249918393210315,"percentage":1.8249918393210316,"displayPercentage":1.82,"officialTableOrder":9}),
  Object.freeze({"id":"other-economic-affairs","nameEn":"Other economic affairs","nameZh":"其他經濟事務","amountMillions":13773,"amountAud":13773000000,"share":0.016528975210737533,"percentage":1.6528975210737533,"displayPercentage":1.65,"officialTableOrder":13}),
  Object.freeze({"id":"housing-and-community-amenities","nameEn":"Housing and community amenities","nameZh":"住宅與社區設施","amountMillions":11454,"amountAud":11454000000,"share":0.013745943662512722,"percentage":1.374594366251272,"displayPercentage":1.37,"officialTableOrder":7}),
  Object.freeze({"id":"public-order-and-safety","nameEn":"Public order and safety","nameZh":"公共秩序與安全","amountMillions":9709,"amountAud":9709000000,"share":0.011651769427216345,"percentage":1.1651769427216345,"displayPercentage":1.17,"officialTableOrder":3}),
  Object.freeze({"id":"recreation-and-culture","nameEn":"Recreation and culture","nameZh":"娛樂與文化","amountMillions":6292,"amountAud":6292000000,"share":0.0075510282455500295,"percentage":0.755102824555003,"displayPercentage":0.76,"officialTableOrder":8}),
  Object.freeze({"id":"mining-manufacturing-and-construction","nameEn":"Mining, manufacturing and construction","nameZh":"礦業、製造與營建","amountMillions":5563,"amountAud":5563000000,"share":0.0066761554561339505,"percentage":0.6676155456133951,"displayPercentage":0.67,"officialTableOrder":11}),
  Object.freeze({"id":"agriculture-forestry-and-fishing","nameEn":"Agriculture, forestry and fishing","nameZh":"農林漁業","amountMillions":4748,"amountAud":4748000000,"share":0.005698074079763436,"percentage":0.5698074079763437,"displayPercentage":0.57,"officialTableOrder":10})
]);

export const AU_BUDGET_FUNCTIONS_BY_ID = Object.freeze(
  Object.fromEntries(AU_BUDGET_FUNCTIONS.map((item) => [item.id, item]))
);
