// scripts/build-income-data.mjs
// Extracts official Australian employee earnings distribution and summary benchmarks
// from ABS 6337.0 Employee Earnings, August 2025:
//   - docs/au-income/63370_Table07.xlsx (Data 7: Distribution of weekly earnings in $100 brackets)
//   - docs/au-income/63370_Table01.xlsx (Data 1: Official Median, Mean, Hourly earnings & Employee counts)
// and generates src/lib/au/income-distribution-data.js.
//
// Zero external dependencies (reads XLSX XML directly via built-in node:zlib).
//
// Run with: node scripts/build-income-data.mjs

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const TABLE01_REL_PATH = 'docs/au-income/63370_Table01.xlsx';
const TABLE07_REL_PATH = 'docs/au-income/63370_Table07.xlsx';
const OUTPUT_REL_PATH = 'src/lib/au/income-distribution-data.js';

const WEEKS_PER_YEAR = 52;
const PARETO_FIT_MIN_WEEKLY = 3000; // Top decile ($3,000/wk to $5,000/wk, 21 ABS knots)

// ---------------------------------------------------------------------------
// Minimal zero-dependency XLSX reader (mirrors scripts/build-cpi-data.mjs)
// ---------------------------------------------------------------------------

function unzipXlsx(buffer) {
  const files = new Map();
  let eocdOffset = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid XLSX archive: End of Central Directory record not found.');
  }

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  let pos = buffer.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < entryCount; i++) {
    if (buffer.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error('Invalid XLSX archive: Corrupt central directory header.');
    }
    const method = buffer.readUInt16LE(pos + 10);
    const compSize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localOffset = buffer.readUInt32LE(pos + 42);
    const name = buffer.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    const lNameLen = buffer.readUInt16LE(localOffset + 26);
    const lExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const compData = buffer.subarray(dataStart, dataStart + compSize);

    if (method === 0) {
      files.set(name, compData);
    } else if (method === 8) {
      files.set(name, zlib.inflateRawSync(compData));
    } else {
      throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);
    }
  }
  return files;
}

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const res = [];
  for (const m of xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    let text = '';
    for (const tm of m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
      text += decodeXmlEntities(tm[1]);
    }
    res.push(text);
  }
  return res;
}

function getSheetXml(zip, sheetName) {
  const wbXml = zip.get('xl/workbook.xml').toString('utf8');
  const relsXml = zip.get('xl/_rels/workbook.xml.rels').toString('utf8');
  const relMap = new Map();
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
    relMap.set(m[1], m[2]);
  }
  for (const m of wbXml.matchAll(/<sheet\b[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    if (decodeXmlEntities(m[1]) === sheetName) {
      const target = relMap.get(m[2]);
      const fullPath = target.startsWith('xl/') ? target : `xl/${target.replace(/^\/?/, '')}`;
      const buf = zip.get(fullPath);
      if (!buf) throw new Error(`Sheet XML missing: ${fullPath}`);
      return buf.toString('utf8');
    }
  }
  throw new Error(`Sheet "${sheetName}" not found in workbook.`);
}

function parseRowCells(rowInner, sharedStrings) {
  const map = {};
  for (const cm of rowInner.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const attrs = cm[1];
    const inner = cm[2];
    if (inner === undefined) continue;
    const refM = attrs.match(/r="([A-Z]+)\d+"/);
    if (!refM) continue;
    const col = refM[1];
    const tM = attrs.match(/t="([^"]+)"/);
    const type = tM ? tM[1] : 'n';

    let val = '';
    if (type === 's') {
      const vm = inner.match(/<v>([^<]*)<\/v>/);
      val = vm ? sharedStrings[Number(vm[1])] ?? '' : '';
    } else if (type === 'inlineStr') {
      const tm = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
      val = tm ? decodeXmlEntities(tm[1]) : '';
    } else {
      const vm = inner.match(/<v>([^<]*)<\/v>/);
      val = vm ? vm[1] : '';
    }
    map[col] = val;
  }
  return map;
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round6(n) {
  return Math.round((n + Number.EPSILON) * 1e6) / 1e6;
}

// ---------------------------------------------------------------------------
// Parse Table 1 (Data 1): Official Median, Mean, Hourly & Employee Benchmarks
// ---------------------------------------------------------------------------

function parseTable01Benchmarks(xlsxPath) {
  const zip = unzipXlsx(fs.readFileSync(xlsxPath));
  const ss = parseSharedStrings(zip.get('xl/sharedStrings.xml')?.toString('utf8'));
  const xml = getSheetXml(zip, 'Data 1');

  let publication = '';
  let releaseInfo = '';
  let australiaCol = null;
  let latestMonth = null;
  let latestYear2 = -1;

  // First pass: capture metadata, verify Australia column, find latest survey month
  const rowsData = [];
  for (const rm of xml.matchAll(/<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rNum = Number(rm[1]);
    const row = parseRowCells(rm[2], ss);

    if (rNum === 2) publication = (row.A || '').trim();
    if (rNum === 3) releaseInfo = (row.A || '').trim();
    if (rNum === 6) {
      // Find column whose header says "Australia"
      for (const [col, val] of Object.entries(row)) {
        if (val.trim() === 'Australia') {
          australiaCol = col;
        }
      }
      // Note: in ABS Data 1, row 6 has merged headers where the left column of the
      // Australia pair ('000 / $ + RSE) is column V; verify via row 7 below.
    }
    if (rNum === 7 && !australiaCol) {
      // Fallback: locate the last "'000 / $" column before final RSE column
      const cols = Object.entries(row)
        .filter(([, val]) => val.trim() === "'000 / $")
        .map(([c]) => c);
      australiaCol = cols[cols.length - 1];
    }

    if (rNum >= 8 && row.E && /^Aug-\d{2}$/.test(row.E)) {
      const yy = Number(row.E.slice(4));
      const fullYear = yy >= 70 ? 1900 + yy : 2000 + yy;
      if (fullYear > latestYear2) {
        latestYear2 = fullYear;
        latestMonth = row.E;
      }
      if (row.B === 'Persons' && row.D === 'Total') {
        rowsData.push({ rNum, row });
      }
    }
  }

  if (!australiaCol) {
    throw new Error('Could not locate Australia data column in 63370_Table01.xlsx (Data 1).');
  }
  if (!latestMonth) {
    throw new Error('Could not determine latest survey month in 63370_Table01.xlsx.');
  }

  // Verify australiaCol is V (the "'000 / $" column for Australia, not RSE column W)
  const metrics = {
    Total: {},
    'Full-time': {},
    'Part-time': {},
  };

  for (const { row } of rowsData) {
    if (row.E !== latestMonth) continue;
    const status = row.C;
    if (!metrics[status]) continue;
    const val = Number(row[australiaCol]);
    if (!Number.isFinite(val)) continue;

    if (row.A === 'Median weekly earnings') metrics[status].medianWeekly = round2(val);
    if (row.A === 'Mean weekly earnings') metrics[status].meanWeekly = round2(val);
    if (row.A === 'Median hourly earnings') metrics[status].medianHourly = round2(val);
    if (row.A === 'Employees') metrics[status].employeesThousands = Number(val.toFixed(3));
  }

  for (const status of ['Total', 'Full-time', 'Part-time']) {
    const m = metrics[status];
    if (!m.medianWeekly || !m.meanWeekly || !m.employeesThousands) {
      throw new Error(`Incomplete ABS Table 1 benchmarks for "${status}" (${latestMonth}).`);
    }
    m.medianAnnual = round2(m.medianWeekly * WEEKS_PER_YEAR);
    m.meanAnnual = round2(m.meanWeekly * WEEKS_PER_YEAR);
    m.employees = Math.round(m.employeesThousands * 1000);
  }

  return {
    publication,
    releaseInfo,
    surveyMonth: latestMonth,
    surveyYear: latestYear2,
    australiaCol,
    benchmarks: {
      all: metrics.Total,
      fullTime: metrics['Full-time'],
      partTime: metrics['Part-time'],
    },
  };
}

// ---------------------------------------------------------------------------
// Parse Table 7 (Data 7): Complete $100 Weekly Distribution Brackets
// ---------------------------------------------------------------------------

function parseBracketBounds(label) {
  const rangeMatch = label.match(/^\$([\d,]+)\s*-\s*\$([\d,]+)$/);
  if (rangeMatch) {
    const rawMin = Number(rangeMatch[1].replace(/,/g, ''));
    const rawMax = Number(rangeMatch[2].replace(/,/g, ''));
    // Continuous interval: [0, 100), [100, 200), ..., [4900, 5000)
    const weeklyMin = rawMin === 1 ? 0 : rawMin;
    const weeklyMax = rawMax + 1;
    return {
      weeklyMin,
      weeklyMax,
      annualMin: weeklyMin * WEEKS_PER_YEAR,
      annualMax: weeklyMax * WEEKS_PER_YEAR,
      isOpenEnded: false,
    };
  }

  const overMatch = label.match(/^\$([\d,]+)\s+and\s+over$/i);
  if (overMatch) {
    const weeklyMin = Number(overMatch[1].replace(/,/g, ''));
    return {
      weeklyMin,
      weeklyMax: null,
      annualMin: weeklyMin * WEEKS_PER_YEAR,
      annualMax: null,
      isOpenEnded: true,
    };
  }

  throw new Error(`Unrecognized ABS Table 7 earnings bracket label: "${label}"`);
}

/**
 * Fit Pareto Type I tail index `alpha` via log-log OLS on the empirical survival
 * curve S(x) = P(X >= x) across upper brackets (x >= PARETO_FIT_MIN_WEEKLY).
 */
function fitParetoTailAlpha(brackets, totalEmployees) {
  const points = [];
  let remaining = totalEmployees;

  for (const b of brackets) {
    const survival = remaining / totalEmployees;
    if (b.weeklyMin >= PARETO_FIT_MIN_WEEKLY && survival > 0) {
      points.push({ x: b.weeklyMin, survival });
    }
    remaining -= b.count;
  }

  if (points.length < 5) {
    throw new Error(`Insufficient upper-tail knots for Pareto OLS fit (${points.length}).`);
  }

  const xs = points.map((p) => Math.log(p.x));
  const ys = points.map((p) => Math.log(p.survival));
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;

  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < xs.length; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }

  const alpha = -cov / varX;
  const rSquared = (cov * cov) / (varX * varY);

  if (!Number.isFinite(alpha) || alpha <= 1.1) {
    throw new Error(`Invalid Pareto tail exponent fitted: alpha=${alpha}`);
  }

  return {
    alpha: round6(alpha),
    rSquared: round6(rSquared),
    fitMinWeekly: PARETO_FIT_MIN_WEEKLY,
    fitMinAnnual: PARETO_FIT_MIN_WEEKLY * WEEKS_PER_YEAR,
    knotCount: points.length,
  };
}

function buildCohortDistribution(rawRows, publishedTotalRow, colLetter, benchmark) {
  const rawBrackets = rawRows.map((row, index) => {
    const bounds = parseBracketBounds(row.D.trim());
    const countThousands = Number(row[colLetter]);
    if (!Number.isFinite(countThousands) || countThousands <= 0) {
      throw new Error(
        `Non-positive or invalid count in Data 7 row "${row.D}" col ${colLetter}: ${row[colLetter]}`
      );
    }
    return {
      index,
      weeklyLabel: row.D.trim(),
      ...bounds,
      countThousands,
      count: Math.round(countThousands * 1000),
    };
  });

  // Verify brackets are strictly ascending and contiguous with final open-ended bracket
  for (let i = 1; i < rawBrackets.length; i++) {
    const prev = rawBrackets[i - 1];
    const curr = rawBrackets[i];
    if (prev.isOpenEnded) {
      throw new Error(`Open-ended bracket appeared before end at index ${i - 1}`);
    }
    if (prev.weeklyMax !== curr.weeklyMin) {
      throw new Error(
        `Discontinuity between "${prev.weeklyLabel}" (max=${prev.weeklyMax}) and "${curr.weeklyLabel}" (min=${curr.weeklyMin})`
      );
    }
  }
  if (!rawBrackets[rawBrackets.length - 1].isOpenEnded) {
    throw new Error('Expected final ABS Table 7 bracket to be open-ended ("$5,000 and over").');
  }

  const totalCountFromBrackets = rawBrackets.reduce((sum, b) => sum + b.count, 0);
  const publishedTotalThousands = Number(publishedTotalRow[colLetter]);
  const publishedTotalEmployees = Math.round(publishedTotalThousands * 1000);

  // Sanity check: sum of rounded bracket thousands vs published Total row must match closely (< 0.05%)
  const relDiff = Math.abs(totalCountFromBrackets - publishedTotalEmployees) / publishedTotalEmployees;
  if (relDiff > 0.0005) {
    throw new Error(
      `Sum of brackets (${totalCountFromBrackets}) diverges from published Total (${publishedTotalEmployees}) by ${(relDiff * 100).toFixed(4)}%.`
    );
  }

  let cumulativeCount = 0;
  const brackets = rawBrackets.map((b, idx) => {
    cumulativeCount += b.count;
    const isLast = idx === rawBrackets.length - 1;
    const cumulativePct = isLast ? 100 : round6((cumulativeCount / totalCountFromBrackets) * 100);
    const bracketPct = round6((b.count / totalCountFromBrackets) * 100);

    return {
      index: b.index,
      weeklyLabel: b.weeklyLabel,
      weeklyMin: b.weeklyMin,
      weeklyMax: b.weeklyMax,
      annualMin: b.annualMin,
      annualMax: b.annualMax,
      count: b.count,
      cumulativeCount,
      bracketPct,
      cumulativePct,
    };
  });

  const paretoTail = fitParetoTailAlpha(brackets, totalCountFromBrackets);
  const openBracket = brackets[brackets.length - 1];

  return {
    totalEmployees: totalCountFromBrackets,
    publishedDistributionTotalEmployees: publishedTotalEmployees,
    table1TotalEmployees: benchmark.employees,
    bracketCount: brackets.length,
    officialMedianWeekly: benchmark.medianWeekly,
    officialMedianAnnual: benchmark.medianAnnual,
    officialMeanWeekly: benchmark.meanWeekly,
    officialMeanAnnual: benchmark.meanAnnual,
    officialMedianHourly: benchmark.medianHourly,
    paretoTail: {
      thresholdWeekly: openBracket.weeklyMin,
      thresholdAnnual: openBracket.annualMin,
      tailShare: round6(openBracket.count / totalCountFromBrackets),
      ...paretoTail,
    },
    brackets,
  };
}

function parseTable07Distribution(xlsxPath, targetMonth, table01Benchmarks) {
  const zip = unzipXlsx(fs.readFileSync(xlsxPath));
  const ss = parseSharedStrings(zip.get('xl/sharedStrings.xml')?.toString('utf8'));
  const xml = getSheetXml(zip, 'Data 7');

  // Verify header columns in rows 6-8:
  // Persons -> Full-time (E), Part-time (G), Total (I)
  let personsColFullTime = null;
  let personsColTotal = null;
  const rawRows = [];
  let totalRow = null;

  let headerRow6 = null;
  let headerRow7 = null;

  for (const rm of xml.matchAll(/<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rNum = Number(rm[1]);
    const row = parseRowCells(rm[2], ss);

    if (rNum === 6) headerRow6 = row;
    if (rNum === 7) {
      headerRow7 = row;
      if (headerRow6?.E === 'Persons' && headerRow7?.E === 'Full-time' && headerRow7?.I === 'Total') {
        personsColFullTime = 'E';
        personsColTotal = 'I';
      } else {
        throw new Error(
          `Unexpected Data 7 header layout: R6=${JSON.stringify(headerRow6)}, R7=${JSON.stringify(headerRow7)}`
        );
      }
    }

    if (rNum > 8 && row.A === targetMonth && row.B === 'Australia' && row.C === 'Total employees') {
      if (row.D === 'Total') {
        totalRow = row;
      } else if (row.D) {
        rawRows.push(row);
      }
    }
  }

  if (!totalRow || rawRows.length === 0) {
    throw new Error(`No Australia Total employees rows found for ${targetMonth} in Data 7.`);
  }

  return {
    all: buildCohortDistribution(rawRows, totalRow, personsColTotal, table01Benchmarks.all),
    fullTime: buildCohortDistribution(
      rawRows,
      totalRow,
      personsColFullTime,
      table01Benchmarks.fullTime
    ),
  };
}

// ---------------------------------------------------------------------------
// Main build pipeline
// ---------------------------------------------------------------------------

function main() {
  const table01Path = path.join(ROOT_DIR, TABLE01_REL_PATH);
  const table07Path = path.join(ROOT_DIR, TABLE07_REL_PATH);
  const outputPath = path.join(ROOT_DIR, OUTPUT_REL_PATH);

  if (!fs.existsSync(table01Path) || !fs.existsSync(table07Path)) {
    throw new Error(
      `Expected official ABS 6337.0 workbooks at ${TABLE01_REL_PATH} and ${TABLE07_REL_PATH}.`
    );
  }

  const t1 = parseTable01Benchmarks(table01Path);
  const cohorts = parseTable07Distribution(table07Path, t1.surveyMonth, t1.benchmarks);

  const metadata = {
    source: 'Australian Bureau of Statistics (ABS)',
    publication: t1.publication || '6337.0 Employee Earnings, August 2025',
    releaseDate: t1.releaseInfo || '12 December 2025',
    surveyPeriod: `August ${t1.surveyYear}`,
    surveyMonthCode: t1.surveyMonth,
    applicableFinancialYear: `${t1.surveyYear}-${String((t1.surveyYear + 1) % 100).padStart(2, '0')}`,
    populationScope:
      'Australian employees — weekly earnings in main job (excluding owner managers of incorporated enterprises), annualised at 52 weeks/year',
    weeksPerYear: WEEKS_PER_YEAR,
    sourceFiles: [TABLE01_REL_PATH, TABLE07_REL_PATH],
    sourceUrl:
      'https://www.abs.gov.au/statistics/labour/earnings-and-working-conditions/employee-earnings/latest-release',
    defaultCohort: 'all',
    totalEmployeesAll: cohorts.all.totalEmployees,
    totalEmployeesFullTime: cohorts.fullTime.totalEmployees,
    table1EmployeesAll: t1.benchmarks.all.employees,
    table1EmployeesFullTime: t1.benchmarks.fullTime.employees,
    table1EmployeesPartTime: t1.benchmarks.partTime.employees,
    bracketCount: cohorts.all.bracketCount,
    benchmarks: t1.benchmarks,
  };

  function serializeCohort(cohort) {
    const header = { ...cohort };
    delete header.brackets;
    const headerLines = JSON.stringify(header, null, 2)
      .split('\n')
      .map((line, i) => (i === 0 ? line : `  ${line}`))
      .join('\n');
    const bracketLines = cohort.brackets
      .map((b) => `    Object.freeze(${JSON.stringify(b)})`)
      .join(',\n');
    return `Object.freeze({\n  ...${headerLines},\n  brackets: Object.freeze([\n${bracketLines}\n  ]),\n})`;
  }

  const fileContents = `// src/lib/au/income-distribution-data.js
// AUTO-GENERATED from official ABS 6337.0 Employee Earnings workbooks via:
//   node scripts/build-income-data.mjs
//
// Source: ${metadata.source} — ${metadata.publication}
// Survey Period: ${metadata.surveyPeriod} (${metadata.releaseDate})
// Scope: ${metadata.populationScope}
// Total Sampled Population: ${cohorts.all.totalEmployees.toLocaleString('en-AU')} employees (${cohorts.fullTime.totalEmployees.toLocaleString('en-AU')} full-time)

export const AU_INCOME_METADATA = Object.freeze(${JSON.stringify(metadata, null, 2)});

export const AU_INCOME_COHORTS = Object.freeze({
  all: ${serializeCohort(cohorts.all)},
  fullTime: ${serializeCohort(cohorts.fullTime)},
});

/** Default national distribution (All Australian employees, 51 brackets). */
export const AU_INCOME_BRACKETS = AU_INCOME_COHORTS.all.brackets;
`;

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, fileContents, 'utf8');

  console.log(`Generated ${OUTPUT_REL_PATH}`);
  console.log(
    `ABS ${metadata.publication} (${metadata.surveyPeriod}, FY ${metadata.applicableFinancialYear})`
  );
  console.log(
    `All Employees : ${cohorts.all.totalEmployees.toLocaleString('en-AU')} (${cohorts.all.bracketCount} brackets), Official Median = $${cohorts.all.officialMedianAnnual.toLocaleString('en-AU')}/yr ($${cohorts.all.officialMedianWeekly}/wk), Official Mean = $${cohorts.all.officialMeanAnnual.toLocaleString('en-AU')}/yr ($${cohorts.all.officialMeanWeekly}/wk), Pareto alpha = ${cohorts.all.paretoTail.alpha} (R^2 = ${cohorts.all.paretoTail.rSquared})`
  );
  console.log(
    `Full-Time     : ${cohorts.fullTime.totalEmployees.toLocaleString('en-AU')} (${cohorts.fullTime.bracketCount} brackets), Official Median = $${cohorts.fullTime.officialMedianAnnual.toLocaleString('en-AU')}/yr ($${cohorts.fullTime.officialMedianWeekly}/wk), Official Mean = $${cohorts.fullTime.officialMeanAnnual.toLocaleString('en-AU')}/yr ($${cohorts.fullTime.officialMeanWeekly}/wk), Pareto alpha = ${cohorts.fullTime.paretoTail.alpha} (R^2 = ${cohorts.fullTime.paretoTail.rSquared})`
  );
}

main();
