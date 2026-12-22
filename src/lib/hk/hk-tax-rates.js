// src/lib/hk/hk-tax-rates.js
// Complete historical Hong Kong Salaries Tax schedules (Cap. 112 Inland Revenue Ordinance:
// Schedules 1, 2, 3A-3G, 4, 43) and MPFA Relevant Income Levels (EE & SEP, 2000-12-01 to present).
// Official source baseline: Cap. 112 e-Legislation (04/12/2026) & MPFA Summary Tables.

export const DEFAULT_HK_TAX_YEAR = '2026/27';
export const FIRST_HK_HISTORICAL_YEAR = 1947; // 1947/48
export const FIRST_HK_CALC_YEAR = 1989; // 1989/90 (Schedule 4 starts here)
export const LATEST_HK_TAX_YEAR = 2026; // 2026/27

/**
 * Format a starting calendar year (e.g. 2026) as a Hong Kong Year of Assessment ('2026/27').
 * @param {number} startYear
 */
export function formatHkTaxYear(startYear) {
  const nextTwo = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}/${nextTwo}`;
}

/**
 * Parse a Hong Kong Year of Assessment string or number into its starting calendar year.
 * Accepts: '2026/27', '2026-27', '2026', 2026, 'latest'.
 * @param {string | number} [year]
 */
export function parseHkTaxYearStart(year = DEFAULT_HK_TAX_YEAR) {
  if (year === null || year === undefined || year === '' || String(year).toLowerCase() === 'latest') {
    return LATEST_HK_TAX_YEAR;
  }
  if (typeof year === 'number') {
    if (Number.isInteger(year) && year >= FIRST_HK_HISTORICAL_YEAR && year <= LATEST_HK_TAX_YEAR) {
      return year;
    }
    throw new RangeError(`Unsupported Hong Kong tax year: ${year}`);
  }
  const s = String(year).trim();
  const m = /^(\d{4})(?:[/-](\d{2,4}))?$/.exec(s);
  if (!m) {
    throw new RangeError(`Invalid Hong Kong tax year format: "${year}"`);
  }
  const startYear = Number(m[1]);
  if (startYear < FIRST_HK_HISTORICAL_YEAR || startYear > LATEST_HK_TAX_YEAR) {
    throw new RangeError(
      `Hong Kong tax year "${year}" is outside supported range (${formatHkTaxYear(FIRST_HK_HISTORICAL_YEAR)} to ${DEFAULT_HK_TAX_YEAR}).`
    );
  }
  return startYear;
}

/**
 * Normalize any valid Hong Kong tax year input to canonical 'YYYY/YY' format (e.g. '2026/27').
 * @param {string | number} [year]
 */
export function normalizeHkTaxYear(year = DEFAULT_HK_TAX_YEAR) {
  return formatHkTaxYear(parseHkTaxYearStart(year));
}

function buildYearRange(fromStart, toStart) {
  const list = [];
  for (let y = fromStart; y <= toStart; y++) {
    list.push(formatHkTaxYear(y));
  }
  return Object.freeze(list);
}

export const HK_HISTORICAL_TAX_YEARS = buildYearRange(FIRST_HK_HISTORICAL_YEAR, LATEST_HK_TAX_YEAR);
export const HK_CALC_SUPPORTED_YEARS = buildYearRange(FIRST_HK_CALC_YEAR, LATEST_HK_TAX_YEAR);

// ---------------------------------------------------------------------------
// Schedule 1 — Standard Rate (1947/48 – 2026/27+)
// ---------------------------------------------------------------------------
export const HK_SCHEDULE_1_STANDARD_RATES = Object.freeze([
  Object.freeze({ from: 1947, to: 1949, label: '1947/48–1949/50', type: 'flat', rate: 0.10 }),
  Object.freeze({ from: 1950, to: 1965, label: '1950/51–1965/66', type: 'flat', rate: 0.125 }),
  Object.freeze({ from: 1966, to: 1983, label: '1966/67–1983/84', type: 'flat', rate: 0.15 }),
  Object.freeze({ from: 1984, to: 1986, label: '1984/85–1986/87', type: 'flat', rate: 0.17 }),
  Object.freeze({ from: 1987, to: 1987, label: '1987/88', type: 'flat', rate: 0.165 }),
  Object.freeze({ from: 1988, to: 1988, label: '1988/89', type: 'flat', rate: 0.155 }),
  Object.freeze({ from: 1989, to: 2002, label: '1989/90–2002/03', type: 'flat', rate: 0.15 }),
  Object.freeze({ from: 2003, to: 2003, label: '2003/04', type: 'flat', rate: 0.155 }),
  Object.freeze({ from: 2004, to: 2007, label: '2004/05–2007/08', type: 'flat', rate: 0.16 }),
  Object.freeze({ from: 2008, to: 2023, label: '2008/09–2023/24', type: 'flat', rate: 0.15 }),
  Object.freeze({
    from: 2024,
    to: null,
    label: '2024/25+',
    type: 'twoTiered',
    rate: 0.15,
    tier1Limit: 5000000,
    tier1Rate: 0.15,
    tier2Rate: 0.16,
  }),
]);

// ---------------------------------------------------------------------------
// Schedule 2 — Progressive Tax Rates (1947/48 – 2026/27+, all 21 phases)
// Each bracket: { width: number | null, rate: number }
// ---------------------------------------------------------------------------
function makeBrackets(specs) {
  let cursor = 0;
  return Object.freeze(
    specs.map(([width, rate]) => {
      const min = cursor;
      const max = width === null ? null : cursor + width;
      if (width !== null) cursor += width;
      return Object.freeze({ width, min, max, rate });
    })
  );
}

export const HK_SCHEDULE_2_PROGRESSIVE_RATES = Object.freeze([
  // 1. 1947/48 – 1949/50 (fractions of 10% standard rate: 1/4, 1/4, 3/4, 1, 1.25, 1.5, 1.75, 2)
  Object.freeze({
    from: 1947,
    to: 1949,
    label: '1947/48–1949/50',
    brackets: makeBrackets([
      [5000, 0.025],
      [5000, 0.025],
      [5000, 0.075],
      [5000, 0.10],
      [5000, 0.125],
      [5000, 0.15],
      [5000, 0.175],
      [null, 0.20],
    ]),
  }),
  // 2. 1950/51 – 1965/66 (fractions of 12.5% standard rate: 1/5 .. 9/5, 2)
  Object.freeze({
    from: 1950,
    to: 1965,
    label: '1950/51–1965/66',
    brackets: makeBrackets([
      [5000, 0.025],
      [5000, 0.05],
      [5000, 0.075],
      [5000, 0.10],
      [5000, 0.125],
      [5000, 0.15],
      [5000, 0.175],
      [5000, 0.20],
      [5000, 0.225],
      [null, 0.25],
    ]),
  }),
  // 3. 1966/67 – 1971/72
  Object.freeze({
    from: 1966,
    to: 1971,
    label: '1966/67–1971/72',
    brackets: makeBrackets([
      [5000, 0.0275],
      [5000, 0.055],
      [5000, 0.0825],
      [5000, 0.11],
      [5000, 0.14],
      [5000, 0.17],
      [5000, 0.20],
      [5000, 0.23],
      [5000, 0.26],
      [null, 0.30],
    ]),
  }),
  // 4. 1972/73
  Object.freeze({
    from: 1972,
    to: 1972,
    label: '1972/73',
    brackets: makeBrackets([
      [5000, 0.025],
      [5000, 0.05],
      [5000, 0.075],
      [5000, 0.10],
      [5000, 0.125],
      [5000, 0.15],
      [5000, 0.175],
      [5000, 0.20],
      [5000, 0.225],
      [5000, 0.25],
      [5000, 0.275],
      [null, 0.30],
    ]),
  }),
  // 5. 1973/74 – 1977/78
  Object.freeze({
    from: 1973,
    to: 1977,
    label: '1973/74–1977/78',
    brackets: makeBrackets([
      [10000, 0.05],
      [10000, 0.10],
      [10000, 0.15],
      [10000, 0.20],
      [10000, 0.25],
      [null, 0.30],
    ]),
  }),
  // 6. 1978/79 – 1984/85
  Object.freeze({
    from: 1978,
    to: 1984,
    label: '1978/79–1984/85',
    brackets: makeBrackets([
      [10000, 0.05],
      [10000, 0.10],
      [10000, 0.15],
      [10000, 0.20],
      [null, 0.25],
    ]),
  }),
  // 7. 1985/86 – 1986/87
  Object.freeze({
    from: 1985,
    to: 1986,
    label: '1985/86–1986/87',
    brackets: makeBrackets([
      [10000, 0.05],
      [10000, 0.10],
      [10000, 0.15],
      [20000, 0.20],
      [null, 0.25],
    ]),
  }),
  // 8. 1987/88
  Object.freeze({
    from: 1987,
    to: 1987,
    label: '1987/88',
    brackets: makeBrackets([
      [10000, 0.05],
      [10000, 0.10],
      [20000, 0.15],
      [20000, 0.20],
      [null, 0.25],
    ]),
  }),
  // 9. 1988/89 – 1989/90
  Object.freeze({
    from: 1988,
    to: 1989,
    label: '1988/89–1989/90',
    brackets: makeBrackets([
      [10000, 0.03],
      [10000, 0.06],
      [10000, 0.09],
      [10000, 0.12],
      [10000, 0.15],
      [10000, 0.18],
      [10000, 0.21],
      [null, 0.25],
    ]),
  }),
  // 10. 1990/91
  Object.freeze({
    from: 1990,
    to: 1990,
    label: '1990/91',
    brackets: makeBrackets([
      [10000, 0.02],
      [10000, 0.04],
      [10000, 0.09],
      [10000, 0.12],
      [10000, 0.15],
      [10000, 0.18],
      [10000, 0.21],
      [null, 0.25],
    ]),
  }),
  // 11. 1991/92 – 1992/93
  Object.freeze({
    from: 1991,
    to: 1992,
    label: '1991/92–1992/93',
    brackets: makeBrackets([
      [20000, 0.02],
      [20000, 0.09],
      [20000, 0.17],
      [null, 0.25],
    ]),
  }),
  // 12. 1993/94
  Object.freeze({
    from: 1993,
    to: 1993,
    label: '1993/94',
    brackets: makeBrackets([
      [20000, 0.02],
      [30000, 0.09],
      [30000, 0.17],
      [null, 0.25],
    ]),
  }),
  // 13. 1994/95 – 1996/97
  Object.freeze({
    from: 1994,
    to: 1996,
    label: '1994/95–1996/97',
    brackets: makeBrackets([
      [20000, 0.02],
      [30000, 0.09],
      [30000, 0.17],
      [null, 0.20],
    ]),
  }),
  // 14. 1997/98
  Object.freeze({
    from: 1997,
    to: 1997,
    label: '1997/98',
    brackets: makeBrackets([
      [30000, 0.02],
      [30000, 0.08],
      [30000, 0.14],
      [null, 0.20],
    ]),
  }),
  // 15. 1998/99 – 2002/03
  Object.freeze({
    from: 1998,
    to: 2002,
    label: '1998/99–2002/03',
    brackets: makeBrackets([
      [35000, 0.02],
      [35000, 0.07],
      [35000, 0.12],
      [null, 0.17],
    ]),
  }),
  // 16. 2003/04
  Object.freeze({
    from: 2003,
    to: 2003,
    label: '2003/04',
    brackets: makeBrackets([
      [32500, 0.02],
      [32500, 0.075],
      [32500, 0.13],
      [null, 0.185],
    ]),
  }),
  // 17. 2004/05 – 2005/06
  Object.freeze({
    from: 2004,
    to: 2005,
    label: '2004/05–2005/06',
    brackets: makeBrackets([
      [30000, 0.02],
      [30000, 0.08],
      [30000, 0.14],
      [null, 0.20],
    ]),
  }),
  // 18. 2006/07
  Object.freeze({
    from: 2006,
    to: 2006,
    label: '2006/07',
    brackets: makeBrackets([
      [30000, 0.02],
      [30000, 0.07],
      [30000, 0.13],
      [null, 0.19],
    ]),
  }),
  // 19. 2007/08
  Object.freeze({
    from: 2007,
    to: 2007,
    label: '2007/08',
    brackets: makeBrackets([
      [35000, 0.02],
      [35000, 0.07],
      [35000, 0.12],
      [null, 0.17],
    ]),
  }),
  // 20. 2008/09 – 2016/17
  Object.freeze({
    from: 2008,
    to: 2016,
    label: '2008/09–2016/17',
    brackets: makeBrackets([
      [40000, 0.02],
      [40000, 0.07],
      [40000, 0.12],
      [null, 0.17],
    ]),
  }),
  // 21. 2017/18
  Object.freeze({
    from: 2017,
    to: 2017,
    label: '2017/18',
    brackets: makeBrackets([
      [45000, 0.02],
      [45000, 0.07],
      [45000, 0.12],
      [null, 0.17],
    ]),
  }),
  // 22. 2018/19+ (Current)
  Object.freeze({
    from: 2018,
    to: null,
    label: '2018/19+',
    brackets: makeBrackets([
      [50000, 0.02],
      [50000, 0.06],
      [50000, 0.10],
      [50000, 0.14],
      [null, 0.17],
    ]),
  }),
]);

// ---------------------------------------------------------------------------
// Schedule 4 — Allowances (1989/90 – 2026/27+)
// ---------------------------------------------------------------------------
export const HK_SCHEDULE_4_ALLOWANCES = Object.freeze([
  Object.freeze({
    from: 1989, to: 1989, label: '1989/90',
    basic: 39000, married: 80000, singleParent: 20000,
    childSchedule: [13000, 9000, 3000, 2000, 2000, 2000, 1000, 1000, 1000], childCap: 34000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 11000, parent60Additional: 3000, parent55: 0, parent55Additional: 0,
    sibling: 0, disabledDependant: 0, personalDisability: 0,
  }),
  Object.freeze({
    from: 1990, to: 1990, label: '1990/91',
    basic: 39000, married: 80000, singleParent: 20000,
    childSchedule: [14000, 10000, 3000, 2000, 2000, 2000, 1000, 1000, 1000], childCap: 36000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 12000, parent60Additional: 3000, parent55: 0, parent55Additional: 0,
    sibling: 0, disabledDependant: 0, personalDisability: 0,
  }),
  Object.freeze({
    from: 1991, to: 1991, label: '1991/92',
    basic: 41000, married: 82000, singleParent: 20000,
    childSchedule: [14000, 10000, 3000, 2000, 2000, 2000, 1000, 1000, 1000], childCap: 36000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 12000, parent60Additional: 3000, parent55: 0, parent55Additional: 0,
    sibling: 0, disabledDependant: 0, personalDisability: 0,
  }),
  Object.freeze({
    from: 1992, to: 1992, label: '1992/93',
    basic: 46000, married: 92000, singleParent: 23000,
    childSchedule: [15500, 11500, 3000, 2000, 2000, 2000, 1000, 1000, 1000], childCap: 39000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 13500, parent60Additional: 3000, parent55: 0, parent55Additional: 0,
    sibling: 0, disabledDependant: 0, personalDisability: 0,
  }),
  Object.freeze({
    from: 1993, to: 1993, label: '1993/94',
    basic: 56000, married: 112000, singleParent: 27000,
    childSchedule: [17000, 17000, 3000, 2000, 2000, 2000, 1000, 1000, 1000], childCap: 46000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 17000, parent60Additional: 3000, parent55: 0, parent55Additional: 0,
    sibling: 0, disabledDependant: 0, personalDisability: 0,
  }),
  Object.freeze({
    from: 1994, to: 1994, label: '1994/95',
    basic: 72000, married: 144000, singleParent: 32000,
    childSchedule: [20000, 20000, 3000, 2000, 2000, 2000, 1000, 1000, 1000], childCap: 52000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 20000, parent60Additional: 3000, parent55: 0, parent55Additional: 0,
    sibling: 0, disabledDependant: 0, personalDisability: 0,
  }),
  Object.freeze({
    from: 1995, to: 1995, label: '1995/96',
    basic: 79000, married: 158000, singleParent: 40000,
    childSchedule: [22000, 22000, 11000, 11000, 11000, 11000, 11000, 11000, 11000], childCap: 121000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 22000, parent60Additional: 6000, parent55: 0, parent55Additional: 0,
    sibling: 0, disabledDependant: 11000, personalDisability: 0,
  }),
  Object.freeze({
    from: 1996, to: 1996, label: '1996/97',
    basic: 90000, married: 180000, singleParent: 45000,
    childSchedule: [24500, 24500, 12500, 12500, 12500, 12500, 12500, 12500, 12500], childCap: 136500,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 24500, parent60Additional: 7000, parent55: 0, parent55Additional: 0,
    sibling: 24500, disabledDependant: 15000, personalDisability: 0,
  }),
  Object.freeze({
    from: 1997, to: 1997, label: '1997/98',
    basic: 100000, married: 200000, singleParent: 75000,
    childSchedule: [27000, 27000, 14000, 14000, 14000, 14000, 14000, 14000, 14000], childCap: 152000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 27000, parent60Additional: 8000, parent55: 0, parent55Additional: 0,
    sibling: 27000, disabledDependant: 25000, personalDisability: 0,
  }),
  Object.freeze({
    from: 1998, to: 2002, label: '1998/99–2002/03',
    basic: 108000, married: 216000, singleParent: 108000,
    childSchedule: [30000, 30000, 15000, 15000, 15000, 15000, 15000, 15000, 15000], childCap: 165000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 30000, parent60Additional: 30000, parent55: 0, parent55Additional: 0,
    sibling: 30000, disabledDependant: 60000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2003, to: 2003, label: '2003/04',
    basic: 104000, married: 208000, singleParent: 104000,
    childPerChild: 30000, childCap: 270000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 30000, parent60Additional: 30000, parent55: 0, parent55Additional: 0,
    sibling: 30000, disabledDependant: 60000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2004, to: 2004, label: '2004/05',
    basic: 100000, married: 200000, singleParent: 100000,
    childPerChild: 30000, childCap: 270000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 30000, parent60Additional: 30000, parent55: 0, parent55Additional: 0,
    sibling: 30000, disabledDependant: 60000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2005, to: 2006, label: '2005/06–2006/07',
    basic: 100000, married: 200000, singleParent: 100000,
    childPerChild: 40000, childCap: 360000,
    childNewbornAdditional: 0, childNewbornYears: 0,
    parent60: 30000, parent60Additional: 30000, parent55: 15000, parent55Additional: 15000,
    sibling: 30000, disabledDependant: 60000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2007, to: 2007, label: '2007/08',
    basic: 100000, married: 200000, singleParent: 100000,
    childPerChild: 50000, childCap: 450000,
    childNewbornAdditional: 50000, childNewbornYears: 1,
    parent60: 30000, parent60Additional: 30000, parent55: 15000, parent55Additional: 15000,
    sibling: 30000, disabledDependant: 60000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2008, to: 2010, label: '2008/09–2010/11',
    basic: 108000, married: 216000, singleParent: 108000,
    childPerChild: 50000, childCap: 450000,
    childNewbornAdditional: 50000, childNewbornYears: 1,
    parent60: 30000, parent60Additional: 30000, parent55: 15000, parent55Additional: 15000,
    sibling: 30000, disabledDependant: 60000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2011, to: 2011, label: '2011/12',
    basic: 108000, married: 216000, singleParent: 108000,
    childPerChild: 60000, childCap: 540000,
    childNewbornAdditional: 60000, childNewbornYears: 1,
    parent60: 36000, parent60Additional: 36000, parent55: 18000, parent55Additional: 18000,
    sibling: 30000, disabledDependant: 60000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2012, to: 2012, label: '2012/13',
    basic: 120000, married: 240000, singleParent: 120000,
    childPerChild: 63000, childCap: 567000,
    childNewbornAdditional: 63000, childNewbornYears: 1,
    parent60: 38000, parent60Additional: 38000, parent55: 19000, parent55Additional: 19000,
    sibling: 33000, disabledDependant: 66000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2013, to: 2013, label: '2013/14',
    basic: 120000, married: 240000, singleParent: 120000,
    childPerChild: 70000, childCap: 630000,
    childNewbornAdditional: 70000, childNewbornYears: 1,
    parent60: 38000, parent60Additional: 38000, parent55: 19000, parent55Additional: 19000,
    sibling: 33000, disabledDependant: 66000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2014, to: 2014, label: '2014/15',
    basic: 120000, married: 240000, singleParent: 120000,
    childPerChild: 70000, childCap: 630000,
    childNewbornAdditional: 70000, childNewbornYears: 1,
    parent60: 40000, parent60Additional: 40000, parent55: 20000, parent55Additional: 20000,
    sibling: 33000, disabledDependant: 66000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2015, to: 2015, label: '2015/16',
    basic: 120000, married: 240000, singleParent: 120000,
    childPerChild: 100000, childCap: 900000,
    childNewbornAdditional: 100000, childNewbornYears: 1,
    parent60: 40000, parent60Additional: 40000, parent55: 20000, parent55Additional: 20000,
    sibling: 33000, disabledDependant: 66000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2016, to: 2016, label: '2016/17',
    basic: 132000, married: 264000, singleParent: 132000,
    childPerChild: 100000, childCap: 900000,
    childNewbornAdditional: 100000, childNewbornYears: 1,
    parent60: 46000, parent60Additional: 46000, parent55: 23000, parent55Additional: 23000,
    sibling: 33000, disabledDependant: 66000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2017, to: 2017, label: '2017/18',
    basic: 132000, married: 264000, singleParent: 132000,
    childPerChild: 100000, childCap: 900000,
    childNewbornAdditional: 100000, childNewbornYears: 1,
    parent60: 46000, parent60Additional: 46000, parent55: 23000, parent55Additional: 23000,
    sibling: 37500, disabledDependant: 75000, personalDisability: 0,
  }),
  Object.freeze({
    from: 2018, to: 2022, label: '2018/19–2022/23',
    basic: 132000, married: 264000, singleParent: 132000,
    childPerChild: 120000, childCap: 1080000,
    childNewbornAdditional: 120000, childNewbornYears: 1,
    parent60: 50000, parent60Additional: 50000, parent55: 25000, parent55Additional: 25000,
    sibling: 37500, disabledDependant: 75000, personalDisability: 75000,
  }),
  Object.freeze({
    from: 2023, to: 2025, label: '2023/24–2025/26',
    basic: 132000, married: 264000, singleParent: 132000,
    childPerChild: 130000, childCap: 1170000,
    childNewbornAdditional: 130000, childNewbornYears: 1,
    parent60: 50000, parent60Additional: 50000, parent55: 25000, parent55Additional: 25000,
    sibling: 37500, disabledDependant: 75000, personalDisability: 75000,
  }),
  Object.freeze({
    from: 2026, to: null, label: '2026/27+',
    basic: 145000, married: 290000, singleParent: 145000,
    childPerChild: 140000, childCap: 1260000,
    childNewbornAdditional: 140000, childNewbornYears: 2,
    parent60: 55000, parent60Additional: 55000, parent55: 27500, parent55Additional: 27500,
    sibling: 37500, disabledDependant: 75000, personalDisability: 75000,
  }),
]);

// ---------------------------------------------------------------------------
// Schedules 3A – 3G — Concessionary Deduction Ceilings (1996/97 – 2026/27+)
// ---------------------------------------------------------------------------
export const HK_SCHEDULE_3_DEDUCTIONS = Object.freeze({
  // Schedule 3A: Expenses of Self-Education (1996/97+)
  selfEducation: Object.freeze([
    Object.freeze({ from: 1996, to: 1996, amount: 12000 }),
    Object.freeze({ from: 1997, to: 1997, amount: 20000 }),
    Object.freeze({ from: 1998, to: 2000, amount: 30000 }),
    Object.freeze({ from: 2001, to: 2006, amount: 40000 }),
    Object.freeze({ from: 2007, to: 2012, amount: 60000 }),
    Object.freeze({ from: 2013, to: 2016, amount: 80000 }),
    Object.freeze({ from: 2017, to: null, amount: 100000 }),
  ]),
  // Schedule 3B: Mandatory MPF Contributions (s.16AA / s.26G, 2000/01+)
  mpfMandatory: Object.freeze([
    Object.freeze({ from: 2000, to: 2011, amount: 12000 }),
    Object.freeze({ from: 2012, to: 2012, amount: 14500 }),
    Object.freeze({ from: 2013, to: 2013, amount: 15000 }),
    Object.freeze({ from: 2014, to: 2014, amount: 17500 }),
    Object.freeze({ from: 2015, to: null, amount: 18000 }),
  ]),
  // Schedule 3C: Elderly Residential Care Expenses (1998/99+)
  elderlyResidentialCare: Object.freeze([
    Object.freeze({ from: 1998, to: 2010, amount: 60000 }),
    Object.freeze({ from: 2011, to: 2011, amount: 72000 }),
    Object.freeze({ from: 2012, to: 2013, amount: 76000 }),
    Object.freeze({ from: 2014, to: 2015, amount: 80000 }),
    Object.freeze({ from: 2016, to: 2017, amount: 92000 }),
    Object.freeze({ from: 2018, to: 2025, amount: 100000 }),
    Object.freeze({ from: 2026, to: null, amount: 110000 }),
  ]),
  // Schedule 3D Part 1 & Part 2: Home Loan Interest (1998/99+; additional $20k from 2024/25+)
  homeLoanInterestBasic: Object.freeze([
    Object.freeze({ from: 1998, to: 2000, amount: 100000 }),
    Object.freeze({ from: 2001, to: 2002, amount: 150000 }),
    Object.freeze({ from: 2003, to: null, amount: 100000 }),
  ]),
  homeLoanInterestAdditional: Object.freeze([
    Object.freeze({ from: 2024, to: null, amount: 20000 }),
  ]),
  // Schedule 3E: VHIS Qualifying Premiums per Insured Person (2019/20+)
  vhisPerInsured: Object.freeze([
    Object.freeze({ from: 2019, to: null, amount: 8000 }),
  ]),
  // Schedule 3F: QDAP + TVC Combined Ceiling (2019/20+)
  qdapTvcCombined: Object.freeze([
    Object.freeze({ from: 2019, to: null, amount: 60000 }),
  ]),
  // Schedule 3G Part 1 & Part 2: Domestic Rents (2022/23+; additional $20k from 2024/25+)
  domesticRentBasic: Object.freeze([
    Object.freeze({ from: 2022, to: null, amount: 100000 }),
  ]),
  domesticRentAdditional: Object.freeze([
    Object.freeze({ from: 2024, to: null, amount: 20000 }),
  ]),
  // Assisted Reproductive Service Expenses (s.26ZD, 2024/25+)
  assistedReproductiveService: Object.freeze([
    Object.freeze({ from: 2024, to: null, amount: 100000 }),
  ]),
  // Approved Charitable Donations percentage ceiling (s.26C)
  charitableDonationRate: Object.freeze([
    Object.freeze({ from: 1989, to: 2002, amount: 0.10 }),
    Object.freeze({ from: 2003, to: 2007, amount: 0.25 }),
    Object.freeze({ from: 2008, to: null, amount: 0.35 }),
  ]),
});

// ---------------------------------------------------------------------------
// Schedule 43 — One-off Reduction of Salaries Tax (2017/18 – 2025/26; 2026/27 = $0)
// ---------------------------------------------------------------------------
export const HK_SCHEDULE_43_TAX_REDUCTIONS = Object.freeze({
  '2017/18': Object.freeze({ year: '2017/18', rate: 0.75, cap: 30000, applicable: true }),
  '2018/19': Object.freeze({ year: '2018/19', rate: 1.00, cap: 20000, applicable: true }),
  '2019/20': Object.freeze({ year: '2019/20', rate: 1.00, cap: 20000, applicable: true }),
  '2020/21': Object.freeze({ year: '2020/21', rate: 1.00, cap: 10000, applicable: true }),
  '2021/22': Object.freeze({ year: '2021/22', rate: 1.00, cap: 10000, applicable: true }),
  '2022/23': Object.freeze({ year: '2022/23', rate: 1.00, cap: 6000, applicable: true }),
  '2023/24': Object.freeze({ year: '2023/24', rate: 1.00, cap: 3000, applicable: true }),
  '2024/25': Object.freeze({ year: '2024/25', rate: 1.00, cap: 1500, applicable: true }),
  '2025/26': Object.freeze({ year: '2025/26', rate: 1.00, cap: 3000, applicable: true }),
  '2026/27': Object.freeze({ year: '2026/27', rate: 0, cap: 0, applicable: false }),
});

// ---------------------------------------------------------------------------
// MPFA Relevant Income Levels — 6 Statutory Phases (2000-12-01 to present)
// Dual-track: Employees (EE) & Self-Employed Persons (SEP)
// ---------------------------------------------------------------------------
export const HK_MPF_RATE = 0.05;

export const HK_MPF_PHASES = Object.freeze([
  Object.freeze({
    phase: 1,
    effectiveFrom: '2000-12-01',
    effectiveTo: '2003-01-31',
    label: '2000-12-01 – 2003-01-31',
    ee: Object.freeze({
      minMonthly: 4000,
      maxMonthly: 20000,
      minDaily: null, // prorated from $4,000/month
      maxDaily: null, // prorated from $20,000/month
      maxMonthlyContribution: 1000,
      maxAnnualContribution: 12000,
    }),
    sep: Object.freeze({
      minMonthly: 4000,
      maxMonthly: 20000,
      minYearly: 48000,
      maxYearly: 240000,
      maxMonthlyContribution: 1000,
      maxAnnualContribution: 12000,
    }),
  }),
  Object.freeze({
    phase: 2,
    effectiveFrom: '2003-02-01',
    effectiveTo: '2011-10-31',
    label: '2003-02-01 – 2011-10-31',
    ee: Object.freeze({
      minMonthly: 5000,
      maxMonthly: 20000,
      minDaily: 160,
      maxDaily: 650,
      maxMonthlyContribution: 1000,
      maxAnnualContribution: 12000,
    }),
    sep: Object.freeze({
      minMonthly: 5000,
      maxMonthly: 20000,
      minYearly: 60000,
      maxYearly: 240000,
      maxMonthlyContribution: 1000,
      maxAnnualContribution: 12000,
    }),
  }),
  Object.freeze({
    phase: 3,
    effectiveFrom: '2011-11-01',
    effectiveTo: '2012-05-31',
    label: '2011-11-01 – 2012-05-31',
    ee: Object.freeze({
      minMonthly: 6500,
      maxMonthly: 20000,
      minDaily: 250,
      maxDaily: 650,
      maxMonthlyContribution: 1000,
      maxAnnualContribution: 12000,
    }),
    sep: Object.freeze({
      minMonthly: 6500,
      maxMonthly: 20000,
      minYearly: 78000,
      maxYearly: 240000,
      maxMonthlyContribution: 1000,
      maxAnnualContribution: 12000,
    }),
  }),
  Object.freeze({
    phase: 4,
    effectiveFrom: '2012-06-01',
    effectiveTo: '2013-10-31',
    label: '2012-06-01 – 2013-10-31',
    ee: Object.freeze({
      minMonthly: 6500,
      maxMonthly: 25000,
      minDaily: 250,
      maxDaily: 830,
      maxMonthlyContribution: 1250,
      maxAnnualContribution: 15000,
    }),
    sep: Object.freeze({
      minMonthly: 6500,
      maxMonthly: 25000,
      minYearly: 78000,
      maxYearly: 300000,
      maxMonthlyContribution: 1250,
      maxAnnualContribution: 15000,
    }),
  }),
  Object.freeze({
    phase: 5,
    effectiveFrom: '2013-11-01',
    effectiveTo: '2014-05-31',
    label: '2013-11-01 – 2014-05-31',
    ee: Object.freeze({
      minMonthly: 7100,
      maxMonthly: 25000,
      minDaily: 280,
      maxDaily: 830,
      maxMonthlyContribution: 1250,
      maxAnnualContribution: 15000,
    }),
    sep: Object.freeze({
      minMonthly: 7100,
      maxMonthly: 25000,
      minYearly: 85200,
      maxYearly: 300000,
      maxMonthlyContribution: 1250,
      maxAnnualContribution: 15000,
    }),
  }),
  Object.freeze({
    phase: 6,
    effectiveFrom: '2014-06-01',
    effectiveTo: null,
    label: '2014-06-01 – Present',
    ee: Object.freeze({
      minMonthly: 7100,
      maxMonthly: 30000,
      minDaily: 280,
      maxDaily: 1000,
      maxMonthlyContribution: 1500,
      maxAnnualContribution: 18000,
    }),
    sep: Object.freeze({
      minMonthly: 7100,
      maxMonthly: 30000,
      minYearly: 85200,
      maxYearly: 360000,
      maxMonthlyContribution: 1500,
      maxAnnualContribution: 18000,
    }),
  }),
]);

function findRangeEntry(list, startYear) {
  for (const item of list) {
    if (startYear >= item.from && (item.to === null || startYear <= item.to)) {
      return item;
    }
  }
  return null;
}

function findDeductionCap(list, startYear) {
  const entry = findRangeEntry(list, startYear);
  return entry ? entry.amount : 0;
}

/**
 * Resolve MPF limits applicable for a given Hong Kong Year of Assessment.
 * - Pre-MPF years (< 2000/01, ending on or before 2000-03-31): `applicable: false`, all limits 0.
 * - 2000/01 onwards: resolves the statutory phase active at the end of the assessment year
 *   (March 31 of `startYear + 1`), matching e.g. 2001/02 ($4k/$20k), 2012/13 ($6.5k/$25k), 2014/15+ ($7.1k/$30k).
 */
export function getHkMpfLimitsForTaxYear(taxYear = DEFAULT_HK_TAX_YEAR) {
  const startYear = parseHkTaxYearStart(taxYear);
  const yearLabel = formatHkTaxYear(startYear);
  // MPF launched on 1 December 2000 (during 2000/01 assessment year).
  if (startYear < 2000) {
    return Object.freeze({
      taxYear: yearLabel,
      applicable: false,
      phase: 0,
      rate: 0,
      minMonthly: 0,
      maxMonthly: 0,
      maxMonthlyContribution: 0,
      maxAnnualContribution: 0,
      activeMonthsInYear: 0,
      sep: Object.freeze({
        minMonthly: 0,
        maxMonthly: 0,
        minYearly: 0,
        maxYearly: 0,
      }),
    });
  }

  const endDate = `${startYear + 1}-03-31`;
  let matched = HK_MPF_PHASES[HK_MPF_PHASES.length - 1];
  for (const p of HK_MPF_PHASES) {
    if (endDate >= p.effectiveFrom && (p.effectiveTo === null || endDate <= p.effectiveTo)) {
      matched = p;
      break;
    }
  }

  // 2000/01 only had 4 MPF contribution months (Dec 2000 – Mar 2001)
  const activeMonthsInYear = startYear === 2000 ? 4 : 12;

  return Object.freeze({
    taxYear: yearLabel,
    applicable: true,
    phase: matched.phase,
    effectiveFrom: matched.effectiveFrom,
    effectiveTo: matched.effectiveTo,
    rate: HK_MPF_RATE,
    minMonthly: matched.ee.minMonthly,
    maxMonthly: matched.ee.maxMonthly,
    maxMonthlyContribution: matched.ee.maxMonthlyContribution,
    maxAnnualContribution: matched.ee.maxMonthlyContribution * activeMonthsInYear,
    activeMonthsInYear,
    sep: matched.sep,
  });
}

/**
 * Resolve the complete statutory tax schedule (Schedules 1, 2, 3A-3G, 4, 43 + MPF)
 * for any Hong Kong Year of Assessment from 1947/48 to 2026/27.
 * Note: Schedule 4 allowances are available from 1989/90 onwards (null for 1947/48–1988/89).
 */
export function getHkTaxYearSchedule(taxYear = DEFAULT_HK_TAX_YEAR) {
  const startYear = parseHkTaxYearStart(taxYear);
  const yearLabel = formatHkTaxYear(startYear);

  const standardRate = findRangeEntry(HK_SCHEDULE_1_STANDARD_RATES, startYear);
  const progressivePhase = findRangeEntry(HK_SCHEDULE_2_PROGRESSIVE_RATES, startYear);
  const allowances = findRangeEntry(HK_SCHEDULE_4_ALLOWANCES, startYear);
  const taxReduction = HK_SCHEDULE_43_TAX_REDUCTIONS[yearLabel] ?? Object.freeze({
    year: yearLabel,
    rate: 0,
    cap: 0,
    applicable: false,
  });

  const deductions = Object.freeze({
    selfEducation: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.selfEducation, startYear),
    mpfMandatory: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.mpfMandatory, startYear),
    elderlyResidentialCare: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.elderlyResidentialCare, startYear),
    homeLoanInterestBasic: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.homeLoanInterestBasic, startYear),
    homeLoanInterestAdditional: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.homeLoanInterestAdditional, startYear),
    vhisPerInsured: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.vhisPerInsured, startYear),
    qdapTvcCombined: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.qdapTvcCombined, startYear),
    domesticRentBasic: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.domesticRentBasic, startYear),
    domesticRentAdditional: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.domesticRentAdditional, startYear),
    assistedReproductiveService: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.assistedReproductiveService, startYear),
    charitableDonationRate: findDeductionCap(HK_SCHEDULE_3_DEDUCTIONS.charitableDonationRate, startYear),
  });

  const mpf = getHkMpfLimitsForTaxYear(yearLabel);

  return Object.freeze({
    taxYear: yearLabel,
    startYear,
    hasAllowances: allowances !== null,
    standardRate,
    progressivePhase,
    progressiveBrackets: progressivePhase.brackets,
    allowances,
    deductions,
    taxReduction,
    mpf,
  });
}

/**
 * High-level snapshot for `/hk/tax-rates` UI and API consumers.
 */
export function getHkTaxRatesSnapshot(taxYear = DEFAULT_HK_TAX_YEAR) {
  const schedule = getHkTaxYearSchedule(taxYear);
  return Object.freeze({
    ...schedule,
    metadata: Object.freeze({
      defaultTaxYear: DEFAULT_HK_TAX_YEAR,
      historicalYearsCount: HK_HISTORICAL_TAX_YEARS.length,
      calcSupportedYearsCount: HK_CALC_SUPPORTED_YEARS.length,
      mpfPhasesCount: HK_MPF_PHASES.length,
      sources: Object.freeze([
        'Cap. 112 Inland Revenue Ordinance (Schedules 1, 2, 3A–3G, 4, 43; 04/12/2026)',
        'MPFA Summary Tables of Legislative Amendment History (EE & SEP, 2000–Present)',
      ]),
    }),
  });
}
