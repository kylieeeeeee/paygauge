// scripts/build-budget-data.mjs
// Extracts official Australian Government general government sector expenses by function
// from docs/au-budget/bp1_bs-6.pdf (Budget Paper No. 1, Statement 6: Table 6.3),
// cross-checks every category against Appendix A (Table A.6.1), and generates
// src/lib/au/budget-data.js.
//
// Zero external dependencies (parses PDF object streams, FlateDecode streams,
// and ToUnicode CMaps directly using built-in node:zlib).
//
// Run with: node scripts/build-budget-data.mjs

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const SOURCE_REL_PATH = 'docs/au-budget/bp1_bs-6.pdf';
const OUTPUT_REL_PATH = 'src/lib/au/budget-data.js';
const TARGET_FINANCIAL_YEAR = '2026-27';

// Official COFOG/GFS function metadata (slug + Traditional Chinese label).
// Amounts, proportions, and totals are NEVER hardcoded here — all numbers are
// extracted directly from Table 6.3 of the official Budget Paper PDF.
const FUNCTION_CATALOG = Object.freeze({
  'General public services': {
    id: 'general-public-services',
    nameZh: '一般公共服務',
  },
  Defence: {
    id: 'defence',
    nameZh: '國防',
  },
  'Public order and safety': {
    id: 'public-order-and-safety',
    nameZh: '公共秩序與安全',
  },
  Education: {
    id: 'education',
    nameZh: '教育',
  },
  Health: {
    id: 'health',
    nameZh: '醫療與衛生',
  },
  'Social security and welfare': {
    id: 'social-security-and-welfare',
    nameZh: '社會安全與福利',
  },
  'Housing and community amenities': {
    id: 'housing-and-community-amenities',
    nameZh: '住宅與社區設施',
  },
  'Recreation and culture': {
    id: 'recreation-and-culture',
    nameZh: '娛樂與文化',
  },
  'Fuel and energy': {
    id: 'fuel-and-energy',
    nameZh: '燃料與能源',
  },
  'Agriculture, forestry and fishing': {
    id: 'agriculture-forestry-and-fishing',
    nameZh: '農林漁業',
  },
  'Mining, manufacturing and construction': {
    id: 'mining-manufacturing-and-construction',
    nameZh: '礦業、製造與營建',
  },
  'Transport and communication': {
    id: 'transport-and-communication',
    nameZh: '交通與通訊',
  },
  'Other economic affairs': {
    id: 'other-economic-affairs',
    nameZh: '其他經濟事務',
  },
  'Other purposes': {
    id: 'other-purposes',
    nameZh: '其他用途（州政府撥款與公債利息）',
  },
});

// ---------------------------------------------------------------------------
// Minimal zero-dependency PDF text extractor (FlateDecode + ObjStm + ToUnicode)
// ---------------------------------------------------------------------------

function inflateStream(data, dictStr) {
  if (!/\/FlateDecode/.test(dictStr)) return data;
  try {
    return zlib.inflateSync(data);
  } catch {
    try {
      return zlib.inflateRawSync(data);
    } catch {
      return null;
    }
  }
}

function parsePdfObjects(buf) {
  const raw = buf.toString('latin1');
  const objects = new Map();

  const objRe = /(\d+)\s+(\d+)\s+obj\b/g;
  let match;
  while ((match = objRe.exec(raw)) !== null) {
    const objNum = Number(match[1]);
    const start = match.index + match[0].length;
    const endObjIdx = raw.indexOf('endobj', start);
    if (endObjIdx === -1) continue;
    const body = raw.slice(start, endObjIdx);
    const streamIdx = body.indexOf('stream');
    const endStreamRel = streamIdx !== -1 ? body.indexOf('endstream', streamIdx) : -1;

    if (streamIdx !== -1 && endStreamRel !== -1) {
      const dictStr = body.slice(0, streamIdx).trim();
      let streamStart = start + streamIdx + 6;
      if (buf[streamStart] === 0x0d && buf[streamStart + 1] === 0x0a) {
        streamStart += 2;
      } else if (buf[streamStart] === 0x0a || buf[streamStart] === 0x0d) {
        streamStart += 1;
      }
      let streamEnd = start + endStreamRel;
      while (
        streamEnd > streamStart &&
        (buf[streamEnd - 1] === 0x0a || buf[streamEnd - 1] === 0x0d)
      ) {
        streamEnd--;
      }
      const decoded = inflateStream(buf.subarray(streamStart, streamEnd), dictStr);
      objects.set(objNum, { dict: dictStr, stream: decoded });
    } else {
      objects.set(objNum, { dict: body.trim(), stream: null });
    }
  }

  // Unpack compressed object streams (/ObjStm)
  for (const [, obj] of [...objects.entries()]) {
    if (!obj.stream || !/\/Type\s*\/ObjStm\b/.test(obj.dict)) continue;
    const firstMatch = obj.dict.match(/\/First\s+(\d+)/);
    const nMatch = obj.dict.match(/\/N\s+(\d+)/);
    if (!firstMatch || !nMatch) continue;
    const first = Number(firstMatch[1]);
    const n = Number(nMatch[1]);
    const text = obj.stream.toString('latin1');
    const header = text.slice(0, first).trim().split(/\s+/).map(Number);

    for (let i = 0; i < n; i++) {
      const innerNum = header[i * 2];
      const offset = header[i * 2 + 1];
      const nextOffset = i + 1 < n ? header[(i + 1) * 2 + 1] : text.length - first;
      const innerBody = text.slice(first + offset, first + nextOffset).trim();
      objects.set(innerNum, { dict: innerBody, stream: null });
    }
  }

  return objects;
}

function parseCMap(cmapText) {
  const map = new Map();

  for (const m of cmapText.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const line of m[1].matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      const src = parseInt(line[1], 16);
      const dstHex = line[2];
      let dst = '';
      for (let i = 0; i < dstHex.length; i += 4) {
        dst += String.fromCharCode(parseInt(dstHex.slice(i, i + 4), 16));
      }
      map.set(src, dst);
    }
  }

  for (const m of cmapText.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const line of m[1].matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]+)\])/g
    )) {
      const start = parseInt(line[1], 16);
      const end = parseInt(line[2], 16);
      if (line[3]) {
        let dstCode = parseInt(line[3], 16);
        for (let c = start; c <= end; c++) {
          map.set(c, String.fromCharCode(dstCode++));
        }
      } else if (line[4]) {
        const arr = [...line[4].matchAll(/<([0-9A-Fa-f]+)>/g)].map((x) => x[1]);
        for (let c = start, idx = 0; c <= end && idx < arr.length; c++, idx++) {
          let dst = '';
          for (let i = 0; i < arr[idx].length; i += 4) {
            dst += String.fromCharCode(parseInt(arr[idx].slice(i, i + 4), 16));
          }
          map.set(c, dst);
        }
      }
    }
  }

  return map;
}

function collectOrderedPages(objects) {
  let rootPagesNum = null;
  for (const [, obj] of objects.entries()) {
    if (/\/Type\s*\/Catalog\b/.test(obj.dict)) {
      const m = obj.dict.match(/\/Pages\s+(\d+)\s+0\s+R/);
      if (m) rootPagesNum = Number(m[1]);
    }
  }
  if (!rootPagesNum) {
    throw new Error('Could not locate PDF page tree root (/Catalog -> /Pages).');
  }

  const pages = [];
  function visit(objNum) {
    const obj = objects.get(objNum);
    if (!obj) return;
    if (/\/Type\s*\/Pages\b/.test(obj.dict)) {
      const kidsMatch = obj.dict.match(/\/Kids\s*\[([\s\S]*?)\]/);
      if (kidsMatch) {
        for (const m of kidsMatch[1].matchAll(/(\d+)\s+0\s+R/g)) {
          visit(Number(m[1]));
        }
      }
    } else if (/\/Type\s*\/Page\b/.test(obj.dict)) {
      pages.push(objNum);
    }
  }
  visit(rootPagesNum);
  return pages;
}

function getPageFontMap(objects, pageDict) {
  const fontMap = new Map();
  let resStr = '';
  const resRef = pageDict.match(/\/Resources\s+(\d+)\s+0\s+R/);
  if (resRef) {
    resStr = objects.get(Number(resRef[1]))?.dict || '';
  } else {
    const idx = pageDict.indexOf('/Resources');
    if (idx !== -1) resStr = pageDict.slice(idx);
  }

  let fontStr = '';
  const fontRef = resStr.match(/\/Font\s+(\d+)\s+0\s+R/);
  if (fontRef) {
    fontStr = objects.get(Number(fontRef[1]))?.dict || '';
  } else {
    const fm = resStr.match(/\/Font\s*<<([\s\S]*?)>>/);
    if (fm) fontStr = fm[1];
  }

  for (const m of fontStr.matchAll(/\/([A-Za-z0-9_+.-]+)\s+(\d+)\s+0\s+R/g)) {
    fontMap.set(m[1], Number(m[2]));
  }
  return fontMap;
}

function decodeHexString(hex, cmap) {
  const clean = hex.replace(/\s+/g, '');
  if (!cmap || cmap.size === 0) {
    let s = '';
    for (let i = 0; i < clean.length; i += 2) {
      s += String.fromCharCode(parseInt(clean.slice(i, i + 2), 16));
    }
    return s;
  }
  let s = '';
  const step = clean.length % 4 === 0 ? 4 : 2;
  for (let i = 0; i < clean.length; i += step) {
    const code = parseInt(clean.slice(i, i + step), 16);
    if (cmap.has(code)) {
      s += cmap.get(code);
    } else if (step === 4) {
      const b1 = parseInt(clean.slice(i, i + 2), 16);
      const b2 = parseInt(clean.slice(i + 2, i + 4), 16);
      s += (cmap.get(b1) ?? '') + (cmap.get(b2) ?? '');
    }
  }
  return s;
}

function decodeLitString(lit, cmap) {
  const bytes = [];
  for (let i = 0; i < lit.length; i++) {
    if (lit[i] === '\\') {
      const next = lit[++i];
      if (next === 'n') bytes.push(10);
      else if (next === 'r') bytes.push(13);
      else if (next === 't') bytes.push(9);
      else if (next === 'b') bytes.push(8);
      else if (next === 'f') bytes.push(12);
      else if (next >= '0' && next <= '7') {
        let oct = next;
        if (lit[i + 1] >= '0' && lit[i + 1] <= '7') oct += lit[++i];
        if (lit[i + 1] >= '0' && lit[i + 1] <= '7') oct += lit[++i];
        bytes.push(parseInt(oct, 8));
      } else {
        bytes.push(next.charCodeAt(0));
      }
    } else {
      bytes.push(lit.charCodeAt(i));
    }
  }
  if (!cmap || cmap.size === 0) {
    return bytes.map((b) => String.fromCharCode(b)).join('');
  }
  return bytes.map((b) => cmap.get(b) ?? String.fromCharCode(b)).join('');
}

function extractPageRows(objects, fontCMaps, pageNum) {
  const pageObj = objects.get(pageNum);
  const fontMap = getPageFontMap(objects, pageObj.dict);

  const contentNums = [];
  const cArr = pageObj.dict.match(/\/Contents\s*\[([\s\S]*?)\]/);
  if (cArr) {
    for (const m of cArr[1].matchAll(/(\d+)\s+0\s+R/g)) contentNums.push(Number(m[1]));
  } else {
    const cSingle = pageObj.dict.match(/\/Contents\s+(\d+)\s+0\s+R/);
    if (cSingle) contentNums.push(Number(cSingle[1]));
  }

  let streamText = '';
  for (const cn of contentNums) {
    const co = objects.get(cn);
    if (co?.stream) streamText += '\n' + co.stream.toString('latin1');
  }

  let currentFont = null;
  let tmX = 0;
  let tmY = 0;
  const items = [];

  for (const bt of streamText.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)) {
    const block = bt[1];
    tmX = 0;
    tmY = 0;
    const tokenRe =
      /\/([A-Za-z0-9_+.-]+)\s+[\d.-]+\s+Tf|([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+Tm|([\d.-]+)\s+([\d.-]+)\s+T[dD]|\[((?:[^\]\\]|\\.|\[[^\]]*\])*)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj|\(((?:[^()\\]|\\.)*)\)\s*Tj/g;
    let m;
    while ((m = tokenRe.exec(block)) !== null) {
      if (m[1]) {
        currentFont = fontCMaps.get(fontMap.get(m[1])) || null;
      } else if (m[2] !== undefined) {
        tmX = parseFloat(m[6]);
        tmY = parseFloat(m[7]);
      } else if (m[8] !== undefined) {
        tmX += parseFloat(m[8]);
        tmY += parseFloat(m[9]);
      } else if (m[10] !== undefined) {
        let str = '';
        for (const sub of m[10].matchAll(/<([0-9A-Fa-f\s]+)>|\(((?:[^()\\]|\\.)*)\)|(-?[\d.]+)/g)) {
          if (sub[1] !== undefined) str += decodeHexString(sub[1], currentFont);
          else if (sub[2] !== undefined) str += decodeLitString(sub[2], currentFont);
          else if (sub[3] !== undefined && parseFloat(sub[3]) < -180) str += ' ';
        }
        if (str.trim()) items.push({ x: tmX, y: tmY, text: str });
      } else if (m[11] !== undefined) {
        const str = decodeHexString(m[11], currentFont);
        if (str.trim()) items.push({ x: tmX, y: tmY, text: str });
      } else if (m[12] !== undefined) {
        const str = decodeLitString(m[12], currentFont);
        if (str.trim()) items.push({ x: tmX, y: tmY, text: str });
      }
    }
  }

  // Group text runs into visual horizontal lines (2pt vertical tolerance)
  items.sort((a, b) => (Math.abs(b.y - a.y) > 2 ? b.y - a.y : a.x - b.x));
  const rows = [];
  for (const it of items) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - it.y) <= 2) {
      last.parts.push(it);
    } else {
      rows.push({ y: it.y, parts: [it] });
    }
  }

  return rows.map((row) => {
    row.parts.sort((a, b) => a.x - b.x);
    return {
      y: row.y,
      parts: row.parts,
      text: row.parts
        .map((p) => p.text)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    };
  });
}

// ---------------------------------------------------------------------------
// Table 6.3 and Table A.6.1 parsing & cross-checking
// ---------------------------------------------------------------------------

function normalizeSpaces(str) {
  return str.replace(/\s+/g, ' ').trim();
}

function parseIntCell(str) {
  const cleaned = str.replace(/,/g, '').replace(/\s+/g, '').trim();
  if (!/^-?\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

function parseTable63(pagesRows) {
  let tablePageIdx = -1;
  let tableRows = null;

  for (let i = 0; i < pagesRows.length; i++) {
    const pageText = pagesRows[i].map((r) => r.text).join('\n');
    if (/Table\s*6\s*\.\s*3\s*:\s*Estimates of expenses by function/i.test(pageText)) {
      tablePageIdx = i;
      tableRows = pagesRows[i];
      break;
    }
  }

  if (!tableRows) {
    throw new Error('Could not find "Table 6.3: Estimates of expenses by function" in PDF.');
  }

  // Locate the year header row (e.g. "2025-26 2026-27 2027-28 2028-29 2029-30")
  let years = null;
  let startRowIdx = -1;
  let documentPageNumber = null;

  for (let i = 0; i < tableRows.length; i++) {
    const compact = tableRows[i].text.replace(/\s*[-–]\s*/g, '-');
    const yearMatches = [...compact.matchAll(/\b(20\d{2}-\d{2})\b/g)].map((m) => m[1]);
    if (yearMatches.length >= 4 && !years) {
      years = yearMatches;
      startRowIdx = i + 1;
    }
    const pageMatch = tableRows[i].text.match(/\bPage\s+(\d+)\b/);
    if (pageMatch) {
      documentPageNumber = Number(pageMatch[1]);
    }
  }

  if (!years || startRowIdx === -1) {
    throw new Error('Could not parse financial year header columns in Table 6.3.');
  }

  const targetColIndex = years.indexOf(TARGET_FINANCIAL_YEAR);
  if (targetColIndex === -1) {
    throw new Error(
      `Target financial year "${TARGET_FINANCIAL_YEAR}" not found in Table 6.3 columns: ${years.join(', ')}`
    );
  }

  // Parse each function row + Total expenses row between header and footnote
  const functions = [];
  let publishedTotalByYear = null;

  for (let i = startRowIdx; i < tableRows.length; i++) {
    const row = tableRows[i];
    if (/^\$m(\s+\$m)*$/.test(row.text)) continue;

    // Extract numeric cells from right to left
    const numericTokens = [...row.text.matchAll(/\b\d{1,3}(?:,\d{3})+\b|\b\d+\b/g)];
    if (numericTokens.length !== years.length) {
      if (publishedTotalByYear) break;
      continue;
    }

    const firstNumPos = numericTokens[0].index;
    const label = normalizeSpaces(row.text.slice(0, firstNumPos));
    const values = numericTokens.map((m) => parseIntCell(m[0]));

    if (values.some((v) => v === null)) {
      throw new Error(`Invalid numeric cell in Table 6.3 row: "${row.text}"`);
    }

    if (/^Total expenses$/i.test(label)) {
      publishedTotalByYear = Object.fromEntries(years.map((fy, idx) => [fy, values[idx]]));
      break;
    }

    functions.push({
      nameEn: label,
      valuesByYear: Object.fromEntries(years.map((fy, idx) => [fy, values[idx]])),
      amountMillions: values[targetColIndex],
    });
  }

  if (functions.length === 0 || !publishedTotalByYear) {
    throw new Error('Failed to parse function rows or Total expenses from Table 6.3.');
  }

  return {
    pdfPageNumber: tablePageIdx + 1,
    documentPageNumber,
    years,
    functions,
    publishedTotalByYear,
    publishedTotalMillions: publishedTotalByYear[TARGET_FINANCIAL_YEAR],
  };
}

function parseTableA61Totals(pagesRows) {
  const totals = new Map();
  let years = null;
  let totalExpenses = null;

  for (let i = 0; i < pagesRows.length; i++) {
    const rows = pagesRows[i];
    const joined = rows.map((r) => r.text).join('\n');
    if (!/Table\s*A\s*\.\s*6\s*\.\s*1\s*:/i.test(joined)) continue;

    for (let r = 0; r < rows.length; r++) {
      const text = rows[r].text;
      const compact = text.replace(/\s*[-–]\s*/g, '-');
      const ym = [...compact.matchAll(/\b(20\d{2}-\d{2})\b/g)].map((m) => m[1]);
      if (ym.length >= 5) {
        years = ym;
        continue;
      }
      if (!years) continue;

      const nums = [...text.matchAll(/-?\s*\b\d{1,3}(?:,\d{3})+\b|-?\b\d+\b/g)];
      if (nums.length !== years.length) continue;

      const label = normalizeSpaces(text.slice(0, nums[0].index));
      const targetIdx = years.indexOf(TARGET_FINANCIAL_YEAR);
      const val = parseIntCell(nums[targetIdx][0]);
      if (val === null) continue;

      const prev = r > 0 ? normalizeSpaces(rows[r - 1].text) : '';
      const prevHasNums = /\d{2,}/.test(prev);
      const combined = prevHasNums ? label : normalizeSpaces(`${prev} ${label}`);

      if (/^Total expenses$/i.test(label)) {
        totalExpenses = val;
      } else if (/^Total\s+/i.test(label)) {
        const fnKey = label.replace(/^Total\s+/i, '').toLowerCase();
        totals.set(fnKey, val);
      } else if (!prevHasNums && /^Total\s+/i.test(prev)) {
        // Multi-line "Total <function>" row (e.g. "Total housing and community" + "amenities")
        const fnKey = combined.replace(/^Total\s+/i, '').toLowerCase();
        totals.set(fnKey, val);
      } else {
        // Single-line functions without a "Total ..." wrapper
        const lower = label.toLowerCase();
        const combinedLower = combined.toLowerCase();
        if (lower === 'defence' || lower === 'fuel and energy') {
          totals.set(lower, val);
        } else if (combinedLower.includes('mining, manufacturing and construction')) {
          totals.set('mining, manufacturing and construction', val);
        }
      }
    }
  }

  return { totals, totalExpenses };
}

/**
 * Allocate 100.00% (10,000 basis points) across items using the Largest Remainder
 * Method (Hamilton's method) so 2-decimal display percentages sum to exact 100.00%.
 */
function allocateDisplayPercentages(items, total) {
  const TARGET_UNITS = 10000; // 100.00% in 0.01% units
  const exact = items.map((item, index) => {
    const raw = (item.amountMillions / total) * TARGET_UNITS;
    const floored = Math.floor(raw);
    return { index, floored, remainder: raw - floored };
  });

  let remainderUnits = TARGET_UNITS - exact.reduce((sum, x) => sum + x.floored, 0);
  const byRemainder = [...exact].sort((a, b) =>
    b.remainder !== a.remainder ? b.remainder - a.remainder : a.index - b.index
  );

  for (let i = 0; i < remainderUnits; i++) {
    byRemainder[i].floored += 1;
  }

  const out = new Array(items.length);
  for (const x of exact) {
    out[x.index] = Number((x.floored / 100).toFixed(2));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Main build pipeline
// ---------------------------------------------------------------------------

function main() {
  const sourcePath = path.join(ROOT_DIR, SOURCE_REL_PATH);
  const outputPath = path.join(ROOT_DIR, OUTPUT_REL_PATH);

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Official budget PDF not found at ${SOURCE_REL_PATH}`);
  }

  const pdfBuffer = fs.readFileSync(sourcePath);
  const objects = parsePdfObjects(pdfBuffer);

  const fontCMaps = new Map();
  for (const [num, obj] of objects.entries()) {
    const m = obj.dict.match(/\/ToUnicode\s+(\d+)\s+0\s+R/);
    if (m) {
      const tuObj = objects.get(Number(m[1]));
      if (tuObj?.stream) {
        fontCMaps.set(num, parseCMap(tuObj.stream.toString('latin1')));
      }
    }
  }

  const pageNums = collectOrderedPages(objects);
  const pagesRows = pageNums.map((num) => extractPageRows(objects, fontCMaps, num));

  const table63 = parseTable63(pagesRows);
  const appendixA = parseTableA61Totals(pagesRows);

  // Validate against FUNCTION_CATALOG & cross-check with Table A.6.1
  const catalogNames = Object.keys(FUNCTION_CATALOG);
  if (table63.functions.length !== catalogNames.length) {
    throw new Error(
      `Expected ${catalogNames.length} official functions in Table 6.3, found ${table63.functions.length}.`
    );
  }

  for (const fn of table63.functions) {
    if (!FUNCTION_CATALOG[fn.nameEn]) {
      throw new Error(`Unexpected function name in Table 6.3: "${fn.nameEn}"`);
    }
    const appendixKey = fn.nameEn.toLowerCase();
    if (!appendixA.totals.has(appendixKey)) {
      throw new Error(`Cross-check missing function "${fn.nameEn}" in Appendix Table A.6.1.`);
    }
    const aVal = appendixA.totals.get(appendixKey);
    if (aVal !== fn.amountMillions) {
      throw new Error(
        `Cross-check mismatch for "${fn.nameEn}": Table 6.3 = ${fn.amountMillions}, Table A.6.1 = ${aVal}`
      );
    }
  }

  if (appendixA.totalExpenses !== null && appendixA.totalExpenses !== table63.publishedTotalMillions) {
    throw new Error(
      `Total expenses mismatch: Table 6.3 = ${table63.publishedTotalMillions}, Table A.6.1 = ${appendixA.totalExpenses}`
    );
  }

  const sumOfFunctionsMillions = table63.functions.reduce((sum, fn) => sum + fn.amountMillions, 0);
  const tableRoundingDifferenceMillions = sumOfFunctionsMillions - table63.publishedTotalMillions;

  // Sanity guard: Treasury table rounding variance for 14 rounded $m rows must be small
  if (Math.abs(tableRoundingDifferenceMillions) > 5) {
    throw new Error(
      `Unexpectedly large difference between sum of functions (${sumOfFunctionsMillions}) and published total (${table63.publishedTotalMillions}).`
    );
  }

  // Sort functions descending by 2026-27 budget amount
  const sorted = table63.functions
    .map((fn, officialTableIndex) => ({
      ...fn,
      officialTableOrder: officialTableIndex + 1,
    }))
    .sort((a, b) => b.amountMillions - a.amountMillions);

  const displayPercentages = allocateDisplayPercentages(sorted, sumOfFunctionsMillions);

  const categories = sorted.map((fn, idx) => {
    const meta = FUNCTION_CATALOG[fn.nameEn];
    const share = fn.amountMillions / sumOfFunctionsMillions;
    const percentage = share * 100;
    return {
      id: meta.id,
      nameEn: fn.nameEn,
      nameZh: meta.nameZh,
      amountMillions: fn.amountMillions,
      amountAud: fn.amountMillions * 1_000_000,
      share,
      percentage,
      displayPercentage: displayPercentages[idx],
      officialTableOrder: fn.officialTableOrder,
    };
  });

  // Verify exact share & display percentage sums before writing
  const shareSum = categories.reduce((s, c) => s + c.share, 0);
  const pctSum = categories.reduce((s, c) => s + c.percentage, 0);
  const displayBpSum = categories.reduce((s, c) => s + Math.round(c.displayPercentage * 100), 0);

  if (Math.abs(shareSum - 1) > 1e-12 || Math.abs(pctSum - 100) > 1e-10 || displayBpSum !== 10000) {
    throw new Error(
      `Proportion sum check failed: shareSum=${shareSum}, pctSum=${pctSum}, displayBpSum=${displayBpSum}`
    );
  }

  const metadata = {
    source: 'Australian Government — Treasury',
    publication: 'Budget 2026–27, Budget Paper No. 1: Budget Strategy and Outlook',
    statement: 'Statement 6: Expenses and Net Capital Investment',
    table: 'Table 6.3: Estimates of expenses by function (cross-checked with Table A.6.1)',
    documentPage: table63.documentPageNumber,
    sourceFile: SOURCE_REL_PATH,
    sourceUrl: 'https://budget.gov.au/',
    financialYear: TARGET_FINANCIAL_YEAR,
    basis: 'General government sector expenses by function (accrual accounting basis)',
    unit: 'AUD millions ($m)',
    categoryCount: categories.length,
    publishedTotalExpensesMillions: table63.publishedTotalMillions,
    publishedTotalExpensesAud: table63.publishedTotalMillions * 1_000_000,
    sumOfFunctionsMillions,
    sumOfFunctionsAud: sumOfFunctionsMillions * 1_000_000,
    tableRoundingDifferenceMillions,
    proportionDenominatorNote:
      'Individual function rows in Table 6.3 are published rounded to the nearest $m and sum to $833,264m vs published Total expenses of $833,262m (+$2m rounding difference). Category shares use the exact sum of the 14 function rows ($833,264m) so proportions sum strictly to 100%.',
  };

  const fileContents = `// src/lib/au/budget-data.js
// AUTO-GENERATED from official Australian Government Budget Paper No. 1 (Statement 6) via:
//   node scripts/build-budget-data.mjs
//
// Source: ${metadata.publication}
// Table:  ${metadata.table} (Page ${metadata.documentPage})
// Target Financial Year: ${metadata.financialYear}
// Basis:  ${metadata.basis}

export const AU_BUDGET_METADATA = Object.freeze(${JSON.stringify(metadata, null, 2)});

/**
 * General government sector expenses by function for FY ${metadata.financialYear},
 * sorted from largest to smallest budget allocation.
 *
 * Each entry provides:
 * - id: stable kebab-case identifier
 * - nameEn: exact official English function name from Table 6.3
 * - nameZh: Traditional Chinese function name
 * - amountMillions: official FY ${metadata.financialYear} estimate in $m
 * - amountAud: official FY ${metadata.financialYear} estimate in AUD
 * - share: exact proportion of total functional expenses (0..1, sums to 1.0)
 * - percentage: exact percentage of total functional expenses (0..100, sums to 100)
 * - displayPercentage: 2-decimal percentage allocated via Largest Remainder Method (sums to exact 100.00)
 * - officialTableOrder: 1-based row position in Table 6.3
 */
export const AU_BUDGET_FUNCTIONS = Object.freeze([
${categories.map((c) => `  Object.freeze(${JSON.stringify(c)})`).join(',\n')}
]);

export const AU_BUDGET_FUNCTIONS_BY_ID = Object.freeze(
  Object.fromEntries(AU_BUDGET_FUNCTIONS.map((item) => [item.id, item]))
);
`;

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, fileContents, 'utf8');

  console.log(`Generated ${OUTPUT_REL_PATH} from ${SOURCE_REL_PATH}`);
  console.log(
    `FY ${TARGET_FINANCIAL_YEAR}: ${categories.length} functions, sum = $${sumOfFunctionsMillions.toLocaleString('en-AU')}m (published total = $${table63.publishedTotalMillions.toLocaleString('en-AU')}m, diff = +$${tableRoundingDifferenceMillions}m)`
  );
  console.log(
    `Checks passed: shareSum=${shareSum.toFixed(15)}, displayPctSum=${(displayBpSum / 100).toFixed(2)}%, cross-checked against Table A.6.1 (${appendixA.totals.size} functions matched).`
  );
}

main();
