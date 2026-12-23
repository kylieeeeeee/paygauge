// tests/seo-aeo-geo-regression.test.mjs
// Post-build SEO / AEO / GEO & SSR pre-rendering regression suite scanning dist/.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { LOCALES } from '../src/i18n/locales.js';
import { SITE_URL } from '../src/lib/site-config.js';
import { AU_INCOME_COHORTS } from '../src/lib/au/income-distribution-data.js';
import { TW_INCOME_COHORTS } from '../src/lib/tw/tw-income-distribution-data.js';
import { generateLlmsFullMarkdown } from '../scripts/build-llms-full.mjs';

const DIST_DIR = path.resolve(process.cwd(), 'dist');

function walkHtmlFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkHtmlFiles(full, acc);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      acc.push(full);
    }
  }
  return acc;
}

function toRelPosix(fullPath) {
  return path.relative(DIST_DIR, fullPath).split(path.sep).join('/');
}

function expectedCanonicalUrl(relPosix) {
  if (relPosix === 'index.html') return `${SITE_URL}/`;
  const dir = relPosix.replace(/\/index\.html$/, '');
  return `${SITE_URL}/${dir}`;
}

describe('GEO / AEO static assets (robots.txt, llms.txt, llms-full.txt, og-image.png)', () => {
  it('dist/robots.txt exists, allows search & AI crawlers, and declares sitemap + llms.txt', () => {
    const p = path.join(DIST_DIR, 'robots.txt');
    assert.ok(fs.existsSync(p), 'Missing dist/robots.txt');
    const txt = fs.readFileSync(p, 'utf8');
    for (const bot of [
      'User-agent: *',
      'User-agent: Googlebot',
      'User-agent: Bingbot',
      'User-agent: OAI-SearchBot',
      'User-agent: GPTBot',
      'User-agent: ChatGPT-User',
      'User-agent: PerplexityBot',
      'User-agent: ClaudeBot',
      'User-agent: Claude-SearchBot',
      'User-agent: Applebot',
      'Allow: /',
      `Sitemap: ${SITE_URL}/sitemap-index.xml`,
      `${SITE_URL}/llms.txt`,
    ]) {
      assert.ok(txt.includes(bot), `dist/robots.txt missing "${bot}"`);
    }
  });

  it('dist/llms.txt exists, lists all 15 MCP tools, and links to llms-full.txt', () => {
    const p = path.join(DIST_DIR, 'llms.txt');
    assert.ok(fs.existsSync(p), 'Missing dist/llms.txt');
    const txt = fs.readFileSync(p, 'utf8');
    assert.ok(txt.includes(`${SITE_URL}/llms-full.txt`), 'llms.txt missing llms-full.txt link');
    assert.ok(txt.includes(`${SITE_URL}/api/mcp`), 'llms.txt missing /api/mcp endpoint');
    for (const tool of [
      'calculate_au_salary',
      'calculate_au_inflation',
      'calculate_au_tax_allocation',
      'calculate_au_income_percentile',
      'analyze_au_tax_insights',
      'calculate_tw_salary',
      'calculate_tw_inflation',
      'calculate_tw_tax_allocation',
      'calculate_tw_income_percentile',
      'get_tw_tax_rates',
      'calculate_hk_salary',
      'calculate_hk_inflation',
      'calculate_hk_tax_allocation',
      'calculate_hk_income_percentile',
      'get_hk_tax_rates',
    ]) {
      assert.ok(txt.includes(tool), `llms.txt missing MCP tool "${tool}"`);
    }
  });

  it('dist/llms-full.txt matches live src/lib/ generator output 100% with zero undefined/NaN', () => {
    const p = path.join(DIST_DIR, 'llms-full.txt');
    assert.ok(fs.existsSync(p), 'Missing dist/llms-full.txt');
    const actual = fs.readFileSync(p, 'utf8');
    const expected = generateLlmsFullMarkdown();
    assert.equal(actual, expected, 'dist/llms-full.txt is out of sync with src/lib/ — re-run scripts/build-llms-full.mjs');
    assert.ok(!/\bundefined\b|\bNaN\b/.test(actual), 'dist/llms-full.txt must not contain undefined or NaN');
  });

  it('dist/og-image.png exists and is a valid 1200x630 PNG', () => {
    const p = path.join(DIST_DIR, 'og-image.png');
    assert.ok(fs.existsSync(p), 'Missing dist/og-image.png');
    const buf = fs.readFileSync(p);
    assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.equal(buf.readUInt32BE(16), 1200, 'og-image.png width must be 1200');
    assert.equal(buf.readUInt32BE(20), 630, 'og-image.png height must be 630');
  });
});

describe('Full-site dist/ HTML SEO, JSON-LD, OG, canonical, hreflang & sitemap audit', () => {
  it('validates every built HTML page across all 9 locales (270 pages)', () => {
    const allHtml = walkHtmlFiles(DIST_DIR);
    assert.equal(allHtml.length, 270, `Expected exact 270 HTML pages, found ${allHtml.length}`);

    const titlesByLocale = new Map();
    const expectedHreflangs = new Set([...LOCALES.map((l) => l.hreflang), 'x-default']);
    const localeSlugs = new Set(LOCALES.map((l) => l.slug).filter(Boolean));

    for (const full of allHtml) {
      const rel = toRelPosix(full);
      const html = fs.readFileSync(full, 'utf8');
      const firstSeg = rel.split('/')[0];
      const pageLocale = localeSlugs.has(firstSeg) ? firstSeg : 'en';

      // 1. Unique non-empty <title> within each locale
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      assert.ok(titleMatch && titleMatch[1].trim().length > 0, `${rel} missing <title>`);
      const title = titleMatch[1].trim();
      const titleKey = `${pageLocale}::${title}`;
      assert.ok(
        !titlesByLocale.has(titleKey),
        `Duplicate <title> "${title}" within locale "${pageLocale}" in ${rel} and ${titlesByLocale.get(titleKey)}`
      );
      titlesByLocale.set(titleKey, rel);

      // 2. Non-empty <meta name="description">
      const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
      assert.ok(descMatch && descMatch[1].trim().length >= 30, `${rel} missing or too short meta description`);

      // 3. Unique self-referencing canonical
      const canonicalMatches = [...html.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"/gi)];
      assert.equal(canonicalMatches.length, 1, `${rel} must have exactly 1 canonical link`);
      assert.equal(
        canonicalMatches[0][1],
        expectedCanonicalUrl(rel),
        `${rel} canonical mismatch`
      );

      // 4. Complete 9-locale hreflang + x-default
      const altMatches = [...html.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"/gi)];
      const foundHreflangs = new Set(altMatches.map((m) => m[1]));
      assert.equal(altMatches.length, 10, `${rel} must have 10 hreflang links (9 locales + x-default)`);
      for (const h of expectedHreflangs) {
        assert.ok(foundHreflangs.has(h), `${rel} missing hreflang="${h}"`);
      }

      // 5. Open Graph & Twitter meta tags
      assert.ok(html.includes('property="og:image" content="https://paygauge.app/og-image.png"'), `${rel} missing og:image`);
      assert.ok(html.includes('property="og:type" content="website"'), `${rel} missing og:type`);
      assert.ok(html.includes('name="twitter:card" content="summary_large_image"'), `${rel} missing twitter:card`);

      // 6. All JSON-LD scripts parse cleanly; zero hidden FAQPage
      const ldMatches = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
      assert.ok(ldMatches.length >= 1, `${rel} must have at least 1 JSON-LD block`);
      const schemaTypes = [];
      for (const m of ldMatches) {
        const parsed = JSON.parse(m[1]);
        assert.equal(parsed['@context'], 'https://schema.org');
        schemaTypes.push(parsed['@type']);
      }

      const isAbout = rel === 'about/index.html' || /^[^/]+\/about\/index\.html$/.test(rel);
      if (!isAbout) {
        assert.ok(!schemaTypes.includes('FAQPage'), `${rel} must not contain hidden FAQPage schema`);
      }

      const isGlobalHome =
        rel === 'index.html' ||
        (rel.endsWith('/index.html') && localeSlugs.has(rel.slice(0, -'/index.html'.length)));
      if (isGlobalHome) {
        assert.ok(schemaTypes.includes('WebSite'), `${rel} missing WebSite schema`);
        assert.ok(schemaTypes.includes('Organization'), `${rel} missing Organization schema`);
      }

      const isToolPage =
        /(?:^|\/)(?:au|tw|hk|salary)\//.test(rel);
      if (isToolPage) {
        assert.ok(schemaTypes.includes('WebApplication'), `${rel} missing WebApplication schema`);
        assert.ok(schemaTypes.includes('BreadcrumbList'), `${rel} missing BreadcrumbList schema`);
      }

      const isDataPage =
        /(?:^|\/)(?:au|tw)\/(?:tax-rates|inflation|tax-allocation|income-percentile)\/index\.html$/.test(rel);
      if (isDataPage) {
        assert.ok(schemaTypes.includes('Dataset'), `${rel} missing Dataset schema`);
      }

      // 7. Zero undefined, NaN, range sliders, or × 0%
      assert.ok(!html.includes('>undefined<'), `${rel} contains >undefined<`);
      assert.ok(!/(?:>NaN<|NaN%|NT\$NaN|AU\$NaN|HK\$NaN)/.test(html), `${rel} contains NaN`);
      assert.ok(!html.includes('type="range"'), `${rel} contains type="range"`);
      assert.ok(!html.includes('× 0%'), `${rel} contains × 0%`);
    }
  });

  it('verifies sitemap-index.xml & sitemap-0.xml include all built pages', () => {
    const indexPath = path.join(DIST_DIR, 'sitemap-index.xml');
    const mapPath = path.join(DIST_DIR, 'sitemap-0.xml');
    assert.ok(fs.existsSync(indexPath), 'Missing dist/sitemap-index.xml');
    assert.ok(fs.existsSync(mapPath), 'Missing dist/sitemap-0.xml');

    const mapXml = fs.readFileSync(mapPath, 'utf8');
    const locs = new Set(
      [...mapXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/\/$/, ''))
    );
    const allHtml = walkHtmlFiles(DIST_DIR);
    assert.equal(locs.size, allHtml.length, `Sitemap URL count (${locs.size}) must match built HTML count (${allHtml.length})`);
  });

  it('verifies AU, TW, and HK all 5 main tool modules pre-render real calculated numbers in static HTML', () => {
    const auMedianStr = `$${AU_INCOME_COHORTS.all.officialMedianAnnual.toLocaleString('en-US')}`;
    const twMedianStr = `$${TW_INCOME_COHORTS.all.officialMedianAnnual.toLocaleString('en-US')}`;
    const checks = [
      ['au/index.html', /\$[0-9,]{4,}/, 1],
      ['au/tax-rates/index.html', /\$18,200/, 5],
      ['au/inflation/index.html', /\$[0-9,]{3,}/, 0],
      ['au/tax-allocation/index.html', /37\.05%/, 10],
      ['au/income-percentile/index.html', new RegExp(auMedianStr.replace('$', '\\$')), 5],
      ['tw/index.html', /\$[0-9,]{4,}/, 1],
      ['tw/tax-rates/index.html', /\$610,000/, 5],
      ['tw/inflation/index.html', /\$[0-9,]{3,}/, 0],
      ['tw/tax-allocation/index.html', /%<\/td>|%\s*</, 8],
      ['tw/income-percentile/index.html', new RegExp(twMedianStr.replace('$', '\\$')), 5],
      ['hk/index.html', /\$[0-9,]{4,}/, 1],
      ['hk/tax-rates/index.html', /\$145,000/, 5],
      ['hk/inflation/index.html', /\$[0-9,]{3,}/, 0],
      ['hk/tax-allocation/index.html', /%<\/td>|%\s*</, 10],
      ['hk/income-percentile/index.html', /\+\$105,600/, 5],
    ];

    for (const [rel, pattern, minTr] of checks) {
      const html = fs.readFileSync(path.join(DIST_DIR, rel), 'utf8');
      assert.match(html, pattern, `${rel} static HTML missing expected pre-rendered figure (${pattern})`);
      const emptyTbodies = (html.match(/<tbody[^>]*>\s*<\/tbody>/gi) || []).length;
      assert.equal(emptyTbodies, 0, `${rel} has empty <tbody> waiting for JS`);
      const trCount = (html.match(/<tr\b/gi) || []).length;
      assert.ok(trCount >= minTr, `${rel} expected >= ${minTr} <tr> rows in SSR HTML, found ${trCount}`);
    }
  });
});
