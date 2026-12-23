// Regression tests: HK standard-rate formula text (no "× 0%"), unified card titles & open-ended ranges.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { HK_HISTORICAL_TAX_YEARS } from '../hk/hk-tax-rates.js';
import {
  buildHkHistoricalComparisonRows,
  getHkMpfHistoricalPhases,
  getHkTaxRatesSnapshot,
} from './hk-tax-rates-charts.js';
import { buildHkStandardRateRows, formatHkBracketFormula, getHkTaxRatesLabels } from './hk-tax-rates-i18n.js';
import { getDictionary } from '../../i18n/index.js';
import { getTwTaxRatesLabels } from '../tw/tw-i18n.js';

const LOCALES = ['en', 'zh-TW', 'zh-CN', 'ko', 'ja', 'es', 'vi', 'th', 'id'];
const BAD = [/× 0%/, /\$0 \+ 超過 \$0/, /\$0 \+ 超过 \$0/];

function stdRows(year, lang) {
  const snapshot = getHkTaxRatesSnapshot({ salary: 360000, taxYear: year, employmentMode: 'hkEmployment' });
  return buildHkStandardRateRows(lang, snapshot);
}

describe('HK standard-rate formulas — no "× 0%" for any year / locale', () => {
  for (const lang of LOCALES) {
    it(`all years ${lang}`, () => {
      for (const y of HK_HISTORICAL_TAX_YEARS) {
        const year = typeof y === 'string' ? y : y.year ?? String(y);
        for (const row of stdRows(year, lang)) {
          for (const re of BAD) assert.doesNotMatch(row.formula, re, `${year} ${lang}: ${row.formula}`);
          assert.match(row.formula, /\d/);
        }
      }
    });
  }

  it('2026/27 two-tier rows (zh-TW)', () => {
    const rows = stdRows('2026/27', 'zh-TW');
    assert.equal(rows.length, 2);
    assert.equal(rows[0].formula, '首 $5,000,000 × 15%');
    assert.equal(rows[0].range, '$0 – $5,000,000');
    assert.equal(rows[1].formula, '$750,000 + 超過 $5,000,000 部分 × 16%');
    assert.equal(rows[1].range, '$5,000,001 以上');
  });

  it('2023/24 flat standard rate', () => {
    assert.equal(stdRows('2023/24', 'zh-TW')[0].formula, '入息淨額 × 15%');
    assert.equal(stdRows('2023/24', 'en')[0].formula, 'Net total income × 15%');
    assert.equal(stdRows('2023/24', 'en')[0].range, '$1 and over');
  });

  it('progressive last row uses 部分 wording', () => {
    const snap = getHkTaxRatesSnapshot({ salary: 360000, taxYear: '2026/27', employmentMode: 'hkEmployment' });
    const last = snap.bracketRows[snap.bracketRows.length - 1];
    assert.equal(formatHkBracketFormula('zh-TW', last), '$16,000 + 超過 $200,000 部分 × 17%');
  });
});

describe('Card titles unified across AU / TW / HK', () => {
  it('TW zh-TW / zh-CN / en titles', () => {
    assert.equal(getTwTaxRatesLabels('zh-TW').tableTitle, '個人綜合所得稅級距與累進速算公式');
    assert.equal(getTwTaxRatesLabels('zh-CN').tableTitle, '个人综合所得税级距与累进速算公式');
    assert.equal(getTwTaxRatesLabels('en').tableTitle, 'Individual Income Tax Brackets & Formula');
  });
  it('HK titles', () => {
    assert.equal(getHkTaxRatesLabels('zh-TW').tableTitle, '薪俸稅稅階與累進速算公式');
    assert.equal(getHkTaxRatesLabels('zh-TW').standardRateTableTitle, '薪俸稅標準稅率（與累進稅階雙軌取較低者）');
    assert.equal(getHkTaxRatesLabels('zh-CN').standardRateTableTitle, '薪俸税标准税率（与累进税阶双轨取较低者）');
    assert.equal(getHkTaxRatesLabels('en').standardRateTableTitle, 'Salaries Tax Standard Rates (Lower of Progressive or Standard)');
    assert.equal(getHkTaxRatesLabels('zh-TW').colStdFormula, '計算公式');
    assert.equal(getHkTaxRatesLabels('en').colStdFormula, 'Formula');
  });
  it('HK open-ended range matches AU bracketOver in all locales', () => {
    for (const lang of LOCALES) {
      const expected = getDictionary(lang).taxRates.bracketOver.replace('{start}', '$5,000,001');
      assert.equal(stdRows('2026/27', lang)[1].range, expected);
    }
  });
});

describe('Built HK tax-rates pages (skipped when dist missing)', () => {
  const dist = path.resolve('dist');
  const files = [];
  if (fs.existsSync(dist)) {
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name === 'index.html' && /[\\/]hk[\\/]tax-rates[\\/]index\.html$/.test(p)) files.push(p);
      }
    };
    walk(dist);
  }
  it('no "× 0%" / "$0 + 超過 $0" in any built HK tax-rates page', { skip: files.length === 0 }, () => {
    assert.ok(files.length >= 9, `expected 9 locales, got ${files.length}`);
    for (const f of files) {
      const html = fs.readFileSync(f, 'utf8');
      for (const re of BAD) assert.doesNotMatch(html, re, f);
    }
  });
  it('non-English built HK tax-rates pages localize MPF "Present"', { skip: files.length === 0 }, () => {
    for (const f of files) {
      const html = fs.readFileSync(f, 'utf8');
      assert.match(html, /data-tr="mpf-history-card"/, f);
      if (/[\\/]dist[\\/]hk[\\/]tax-rates[\\/]index\.html$/.test(f)) {
        assert.match(html, /2014-06-01 – Present/, f);
      } else {
        assert.doesNotMatch(html, /– Present/, f);
      }
    }
  });
});

describe('MPFA historical phases — localization, highlight index & pre-MPF hiding', () => {
  const EXPECTED_PRESENT = {
    'zh-TW': '現在',
    'zh-CN': '现在',
    en: 'Present',
    ja: '現在',
    ko: '현재',
    es: 'Actualidad',
    vi: 'Hiện tại',
    th: 'ปัจจุบัน',
    id: 'Sekarang',
  };

  it('localizes latest phase end label in all 9 locales', () => {
    for (const lang of LOCALES) {
      const phases = getHkMpfHistoricalPhases(lang);
      assert.equal(phases.length, 6);
      assert.equal(phases[0].label, `2014-06-01 – ${EXPECTED_PRESENT[lang]}`, lang);
    }
  });

  it('resolves active row index for 2026/27, 2013/14, 2005/06 and hides 1999/00', () => {
    const phases = getHkMpfHistoricalPhases('zh-TW');
    const cases = [
      { year: '2026/27', applicable: true, phase: 6, rowIndex: 0 },
      { year: '2013/14', applicable: true, phase: 5, rowIndex: 1 },
      { year: '2005/06', applicable: true, phase: 2, rowIndex: 4 },
      { year: '1999/00', applicable: false, phase: 0, rowIndex: -1 },
    ];
    for (const c of cases) {
      const snap = getHkTaxRatesSnapshot({ salary: 360000, taxYear: c.year, employmentMode: 'hkEmployment' });
      assert.equal(snap.schedule.mpf.applicable, c.applicable, c.year);
      assert.equal(snap.schedule.mpf.phase, c.phase, c.year);
      const idx = c.applicable ? phases.findIndex((p) => p.phase === snap.schedule.mpf.phase) : -1;
      assert.equal(idx, c.rowIndex, c.year);
    }
  });

  it('highlights matching milestone row in historical tax reform table', () => {
    const cases = [
      { year: '2026/27', expectedMilestone: '2026/27', rowIndex: 0 },
      { year: '2013/14', expectedMilestone: '2008/09', rowIndex: 8 },
      { year: '2005/06', expectedMilestone: '2004/05', rowIndex: 9 },
      { year: '1999/00', expectedMilestone: '1998/99', rowIndex: 11 },
    ];
    for (const c of cases) {
      const rows = buildHkHistoricalComparisonRows({
        salary: 360000,
        selectedYear: c.year,
        employmentMode: 'hkEmployment',
      });
      const selected = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.isSelected);
      assert.equal(selected.length, 1, c.year);
      assert.equal(selected[0].r.taxYear, c.expectedMilestone, c.year);
      assert.equal(selected[0].i, c.rowIndex, c.year);
    }
  });
});
