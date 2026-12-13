// scripts/build-cpi-data.mjs
// Extracts official ABS All Groups CPI (Australia — Weighted average of eight capital cities,
// Series ID A2325846C) from docs/abs-cpi/TABLE 17 and generates src/lib/au/cpi-data.js.
// Zero external dependencies (uses built-in node:zlib to read XLSX XML directly).
//
// Run with: node scripts/build-cpi-data.mjs

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const SOURCE_REL_PATH =
  'docs/abs-cpi/TABLE 17. CPI Quarterly All Groups, Index numbers and Percentage change.xlsx';
const CROSS_CHECK_REL_PATH =
  'docs/abs-cpi/TABLE 18. CPI Quarterly Group, Sub-group and Expenditure Class, Weighted Average of Eight Capital Cities.xlsx';
const OUTPUT_REL_PATH = 'src/lib/au/cpi-data.js';
const TARGET_SERIES_ID = 'A2325846C';

const MONTH_TO_QUARTER = {
  3: 1,
  6: 2,
  9: 3,
  12: 4,
};

const QUARTER_LABELS = {
  1: 'Mar',
  2: 'Jun',
  3: 'Sep',
  4: 'Dec',
};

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

function colToIndex(col) {
  let idx = 0;
  for (let i = 0; i < col.length; i++) {
    idx = idx * 26 + (col.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function findSheetTarget(zip, targetName) {
  const wbXml = zip.get('xl/workbook.xml').toString('utf8');
  const relsXml = zip.get('xl/_rels/workbook.xml.rels').toString('utf8');
  const relMap = new Map();
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
    relMap.set(m[1], m[2]);
  }
  for (const m of wbXml.matchAll(/<sheet\b([^>]*)\/>/g)) {
    const attrs = m[1];
    const name = decodeXmlEntities(/name="([^"]+)"/.exec(attrs)?.[1] ?? '');
    if (name === targetName) {
      const rId = /r:id="([^"]+)"/.exec(attrs)?.[1];
      let target = relMap.get(rId) || '';
      if (target.startsWith('/')) target = target.slice(1);
      if (!target.startsWith('xl/')) target = 'xl/' + target;
      return target;
    }
  }
  throw new Error(`Worksheet "${targetName}" not found in workbook.`);
}

function parseWorksheetRows(xml, sharedStrings) {
  const rows = [];
  for (const m of xml.matchAll(/<row\b[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rowNumber = Number(m[1]);
    const cells = [];
    for (const cm of m[2].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cm[1];
      const inner = cm[2];
      const colRef = /r="([A-Z]+)\d+"/.exec(attrs)?.[1];
      if (!colRef) continue;
      const type = /t="([^"]+)"/.exec(attrs)?.[1];
      const vMatch = /<v>([\s\S]*?)<\/v>/.exec(inner);
      const isMatch = /<is>[\s\S]*?<t[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/.exec(inner);

      let value = '';
      if (type === 's' && vMatch) {
        value = sharedStrings[Number(vMatch[1])] ?? '';
      } else if (type === 'inlineStr' && isMatch) {
        value = decodeXmlEntities(isMatch[1]);
      } else if (vMatch) {
        value = vMatch[1];
      }
      cells[colToIndex(colRef)] = value;
    }
    rows.push({ rowNumber, cells });
  }
  return rows;
}

function excelSerialToQuarterKey(serial) {
  const n = Number(serial);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid Excel date serial: ${serial}`);
  }
  const ms = Date.UTC(1899, 11, 30) + n * 86400000;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth() + 1;
  const quarter = MONTH_TO_QUARTER[month];
  if (!quarter) {
    throw new Error(`Unexpected quarter collection month ${month} for date ${d.toISOString()}`);
  }
  return {
    key: `${year}-Q${quarter}`,
    year,
    quarter,
    label: `${QUARTER_LABELS[quarter]} ${year}`,
  };
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function extractSeries(xlsxRelPath, seriesId) {
  const absPath = path.join(ROOT_DIR, xlsxRelPath);
  const zip = unzipXlsx(fs.readFileSync(absPath));
  const ss = parseSharedStrings(zip.get('xl/sharedStrings.xml')?.toString('utf8'));
  const dataTarget = findSheetTarget(zip, 'Data1');
  const rows = parseWorksheetRows(zip.get(dataTarget).toString('utf8'), ss);

  // Locate Series ID row (row 10 in ABS Time Series Workbooks)
  const seriesIdRow = rows.find((r) => r.cells[0] === 'Series ID');
  if (!seriesIdRow) {
    throw new Error(`"Series ID" metadata row not found in ${xlsxRelPath}`);
  }
  const colIdx = seriesIdRow.cells.indexOf(seriesId);
  if (colIdx === -1) {
    throw new Error(`Series ID "${seriesId}" not found in ${xlsxRelPath}`);
  }

  const description = (rows[0]?.cells[colIdx] ?? '').replace(/\s+/g, ' ').trim();
  const unit = rows.find((r) => r.cells[0] === 'Unit')?.cells[colIdx] ?? 'Index Numbers';
  const frequency = rows.find((r) => r.cells[0] === 'Frequency')?.cells[colIdx] ?? 'Quarter';

  // Extract reference period note from comments if present
  let referencePeriod = 'September 2025 = 100.0';
  const commentsXml = zip.get('xl/comments1.xml')?.toString('utf8') ?? '';
  const refMatch = /reference period of each index:\s*([^<\r\n]+)/i.exec(commentsXml);
  if (refMatch) {
    referencePeriod = refMatch[1].trim();
  }

  // Extract workbook modified timestamp from docProps/core.xml
  const coreXml = zip.get('docProps/core.xml')?.toString('utf8') ?? '';
  const modifiedMatch = /<dcterms:modified[^>]*>([^<]+)<\/dcterms:modified>/.exec(coreXml);
  const workbookModifiedAt = modifiedMatch ? modifiedMatch[1].trim() : null;

  const seriesIdRowIndex = rows.indexOf(seriesIdRow);
  const observations = [];

  for (let i = seriesIdRowIndex + 1; i < rows.length; i++) {
    const r = rows[i];
    const serialRaw = r.cells[0];
    const valueRaw = r.cells[colIdx];
    if (serialRaw === undefined || serialRaw === '' || valueRaw === undefined || valueRaw === '') {
      continue;
    }
    const parsed = Number(valueRaw);
    if (!Number.isFinite(parsed)) {
      throw new Error(`Non-numeric CPI value "${valueRaw}" at row ${r.rowNumber}`);
    }
    // ABS quarterly index numbers are published to 2 decimal places; strip IEEE-754 XML float noise.
    const value = roundTo(parsed, 2);
    const period = excelSerialToQuarterKey(serialRaw);
    observations.push({ ...period, value });
  }

  return {
    description,
    unit,
    frequency,
    referencePeriod,
    workbookModifiedAt,
    observations,
  };
}

function buildAnnualAverages(observations) {
  const byYear = new Map();
  for (const obs of observations) {
    if (!byYear.has(obs.year)) byYear.set(obs.year, []);
    byYear.get(obs.year).push(obs);
  }

  const annual = {};
  const years = [...byYear.keys()].sort((a, b) => a - b);
  for (const year of years) {
    const list = byYear.get(year);
    if (list.length !== 4) continue; // Only complete 4-quarter calendar years
    const quarters = new Set(list.map((o) => o.quarter));
    if (quarters.size !== 4) continue;
    const sum = list.reduce((acc, o) => acc + o.value, 0);
    // Exact average of 4 two-decimal numbers has at most 4 decimal places (multiples of 0.0025).
    annual[String(year)] = roundTo(sum / 4, 4);
  }
  return annual;
}

function buildFinancialYearAverages(quarterlyMap) {
  const fyMap = {};
  const quarterKeys = Object.keys(quarterlyMap);
  const years = new Set(quarterKeys.map((k) => Number(k.slice(0, 4))));
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);

  for (let y = minYear; y <= maxYear; y++) {
    const q1 = quarterlyMap[`${y}-Q3`];
    const q2 = quarterlyMap[`${y}-Q4`];
    const q3 = quarterlyMap[`${y + 1}-Q1`];
    const q4 = quarterlyMap[`${y + 1}-Q2`];
    if (q1 === undefined || q2 === undefined || q3 === undefined || q4 === undefined) continue;
    const fyKey = `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
    fyMap[fyKey] = roundTo((q1 + q2 + q3 + q4) / 4, 4);
  }
  return fyMap;
}

function formatObjectEntries(obj, entriesPerLine = 4) {
  const entries = Object.entries(obj);
  const lines = [];
  for (let i = 0; i < entries.length; i += entriesPerLine) {
    const chunk = entries
      .slice(i, i + entriesPerLine)
      .map(([k, v]) => `'${k}': ${v}`)
      .join(', ');
    lines.push(`  ${chunk},`);
  }
  return lines.join('\n');
}

function main() {
  const primary = extractSeries(SOURCE_REL_PATH, TARGET_SERIES_ID);

  // Cross-verify against TABLE 18 if present
  const crossCheckAbs = path.join(ROOT_DIR, CROSS_CHECK_REL_PATH);
  if (fs.existsSync(crossCheckAbs)) {
    const secondary = extractSeries(CROSS_CHECK_REL_PATH, TARGET_SERIES_ID);
    if (primary.observations.length !== secondary.observations.length) {
      throw new Error(
        `Observation count mismatch between TABLE 17 (${primary.observations.length}) and TABLE 18 (${secondary.observations.length}).`
      );
    }
    for (let i = 0; i < primary.observations.length; i++) {
      const a = primary.observations[i];
      const b = secondary.observations[i];
      if (a.key !== b.key || a.value !== b.value) {
        throw new Error(`Mismatch at ${a.key}: TABLE 17=${a.value}, TABLE 18=${b.value}`);
      }
    }
  }

  // Ensure strictly contiguous chronological quarterly sequence
  for (let i = 1; i < primary.observations.length; i++) {
    const prev = primary.observations[i - 1];
    const curr = primary.observations[i];
    const expectedYear = prev.quarter === 4 ? prev.year + 1 : prev.year;
    const expectedQuarter = prev.quarter === 4 ? 1 : prev.quarter + 1;
    if (curr.year !== expectedYear || curr.quarter !== expectedQuarter) {
      throw new Error(
        `Non-contiguous quarterly series between ${prev.key} and ${curr.key}`
      );
    }
  }

  const quarterly = {};
  for (const obs of primary.observations) {
    quarterly[obs.key] = obs.value;
  }

  const annual = buildAnnualAverages(primary.observations);
  const financialYear = buildFinancialYearAverages(quarterly);

  const firstObs = primary.observations[0];
  const latestObs = primary.observations[primary.observations.length - 1];
  const annualKeys = Object.keys(annual);
  const fyKeys = Object.keys(financialYear);

  const metadata = {
    source: 'Australian Bureau of Statistics (ABS)',
    publication: '6401.0 Consumer Price Index, Australia',
    table: 'TABLE 17. CPI: Quarterly All Groups, Index numbers and Percentage change',
    sourceFile: SOURCE_REL_PATH,
    sourceUrl:
      'https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia',
    seriesId: TARGET_SERIES_ID,
    seriesName: 'All Groups CPI — Weighted average of eight capital cities (Australia)',
    absDescription: primary.description,
    unit: primary.unit,
    frequency: primary.frequency,
    indexReferencePeriod: primary.referencePeriod,
    firstQuarter: firstObs.key,
    firstQuarterLabel: firstObs.label,
    latestQuarter: latestObs.key,
    latestQuarterLabel: latestObs.label,
    latestCpi: latestObs.value,
    quarterCount: primary.observations.length,
    firstFullYear: Number(annualKeys[0]),
    latestFullYear: Number(annualKeys[annualKeys.length - 1]),
    fullYearCount: annualKeys.length,
    firstFinancialYear: fyKeys[0],
    latestFinancialYear: fyKeys[fyKeys.length - 1],
    financialYearCount: fyKeys.length,
    workbookModifiedAt: primary.workbookModifiedAt,
  };

  const output = `// src/lib/au/cpi-data.js
// AUTO-GENERATED from official ABS Consumer Price Index workbooks via:
//   node scripts/build-cpi-data.mjs
//
// Series: ${metadata.seriesName}
// ABS Series ID: ${metadata.seriesId} (${metadata.publication})
// Index Reference Period: ${metadata.indexReferencePeriod}
// Coverage: ${metadata.firstQuarter} (${metadata.firstQuarterLabel}) to ${metadata.latestQuarter} (${metadata.latestQuarterLabel}), ${metadata.quarterCount} quarters

export const AU_CPI_METADATA = Object.freeze(${JSON.stringify(metadata, null, 2)});

/**
 * Quarterly All Groups CPI index numbers (Weighted average of eight capital cities).
 * Keys use ISO-style quarter notation: 'YYYY-Q1' (Mar), 'YYYY-Q2' (Jun), 'YYYY-Q3' (Sep), 'YYYY-Q4' (Dec).
 * Reference period: ${metadata.indexReferencePeriod}.
 */
export const AU_CPI_QUARTERLY = Object.freeze({
${formatObjectEntries(quarterly, 4)}
});

/**
 * Calendar-year annual average All Groups CPI index numbers (${metadata.firstFullYear}–${metadata.latestFullYear}).
 * Computed as the exact arithmetic mean of the 4 quarterly index numbers (Q1–Q4) for each complete year,
 * matching the RBA Inflation Calculator calendar-year methodology.
 */
export const AU_CPI_ANNUAL = Object.freeze({
${formatObjectEntries(annual, 4)}
});

/**
 * Australian Financial Year (Jul–Jun) average All Groups CPI index numbers (${metadata.firstFinancialYear}–${metadata.latestFinancialYear}).
 * Computed as the exact arithmetic mean of Q3, Q4 of the first year and Q1, Q2 of the following year.
 */
export const AU_CPI_FINANCIAL_YEAR = Object.freeze({
${formatObjectEntries(financialYear, 4)}
});

/** Ordered list of all available quarterly keys (${metadata.firstQuarter} .. ${metadata.latestQuarter}). */
export const AU_CPI_QUARTERS = Object.freeze(Object.keys(AU_CPI_QUARTERLY));

/** Ordered list of all complete calendar years (${metadata.firstFullYear} .. ${metadata.latestFullYear}). */
export const AU_CPI_YEARS = Object.freeze(Object.keys(AU_CPI_ANNUAL).map(Number));

/** Ordered list of all complete Australian financial years (${metadata.firstFinancialYear} .. ${metadata.latestFinancialYear}). */
export const AU_CPI_FINANCIAL_YEARS = Object.freeze(Object.keys(AU_CPI_FINANCIAL_YEAR));
`;

  const outAbs = path.join(ROOT_DIR, OUTPUT_REL_PATH);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, output, 'utf8');

  console.log(`Generated ${OUTPUT_REL_PATH}`);
  console.log(
    `  Series: ${metadata.seriesId} | Reference: ${metadata.indexReferencePeriod} | Quarters: ${metadata.firstQuarter}..${metadata.latestQuarter} (${metadata.quarterCount}) | Full Years: ${metadata.firstFullYear}..${metadata.latestFullYear} (${metadata.fullYearCount}) | FYs: ${metadata.firstFinancialYear}..${metadata.latestFinancialYear} (${metadata.financialYearCount})`
  );
}

main();
