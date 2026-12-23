// tests/dist-build-regression.test.mjs
// Post-build static HTML regression guard scanning dist/ across all 9 locales.
// Verifies:
// 1. Minimalist global landing (/ & /[locale]) renders inline SVG flags, hides top-left Logo
//    and country switcher, and links to both AU (AUD) and TW (TWD) with no AU lock-in.
// 2. All 45 Taiwan pages (dist/tw/** & dist/*/tw/**) contain zero `>undefined<`, zero `NaN`,
//    zero Australian government domains, topbar TWD badge, zero hero-currency-pill / stage-badge,
//    and exact official Taiwan government links per module.
// 3. All 45 Australia pages (dist/au/** & dist/*/au/**) display topbar AUD badge, zero hero-currency-pill,
//    zero `>undefined<`, and brand logo links to localized global root.
// 4. Unified <title> format across all 9 locales (ends with ` | PayGauge`, zero duplicate,
//    country prefix rules for zh-tw / zh-cn / en) and zero residual `澳洲` in dist/zh-cn/**.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { LOCALES } from '../src/i18n/locales.js';
import {
  NO_SPACE_TITLE_LOCALES,
  getCountryByCode,
  getCountryNameForLocale,
} from '../src/lib/site-nav.js';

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

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'");
}

function extractTitle(html) {
  const m = html.match(/<title>([^<]*)<\/title>/i);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

function extractH1(html) {
  const m = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  return m ? decodeHtmlEntities(m[1].replace(/<[^>]+>/g, '')).trim() : '';
}

describe('Build output static HTML regression checks (dist/)', () => {
  it('exists and contains global landing, AU/TW/HK 5-module, info, and AU long-tail pages across all 9 locales (exact 270 pages)', () => {
    assert.ok(fs.existsSync(DIST_DIR), 'dist/ directory must exist (run npm run build first)');
    const allHtml = walkHtmlFiles(DIST_DIR);
    assert.equal(allHtml.length, 270, `Expected exact 270 built HTML pages, found ${allHtml.length}`);

    for (const loc of LOCALES) {
      const prefix = loc.slug ? `${loc.slug}/` : '';
      for (const rel of [
        `${prefix}index.html`,
        `${prefix}au/index.html`,
        `${prefix}au/inflation/index.html`,
        `${prefix}au/tax-rates/index.html`,
        `${prefix}au/tax-allocation/index.html`,
        `${prefix}au/income-percentile/index.html`,
        `${prefix}tw/index.html`,
        `${prefix}tw/inflation/index.html`,
        `${prefix}tw/tax-rates/index.html`,
        `${prefix}tw/tax-allocation/index.html`,
        `${prefix}tw/income-percentile/index.html`,
        `${prefix}hk/index.html`,
        `${prefix}hk/inflation/index.html`,
        `${prefix}hk/tax-rates/index.html`,
        `${prefix}hk/tax-allocation/index.html`,
        `${prefix}hk/income-percentile/index.html`,
        `${prefix}salary/80000-after-tax-australia/index.html`,
      ]) {
        assert.ok(fs.existsSync(path.join(DIST_DIR, rel)), `Missing expected built page: dist/${rel}`);
      }
    }
  });

  it('verifies all 9 global landing pages render inline SVG flags, hide top-left logo & country switcher, and link to AU (AUD), TW (TWD), and HK (HKD)', () => {
    for (const loc of LOCALES) {
      const rel = loc.slug ? `${loc.slug}/index.html` : 'index.html';
      const html = fs.readFileSync(path.join(DIST_DIR, rel), 'utf8');
      const title = extractTitle(html);
      const expectedAuHref = loc.prefix ? `${loc.prefix}/au` : '/au';
      const expectedTwHref = loc.prefix ? `${loc.prefix}/tw` : '/tw';
      const expectedHkHref = loc.prefix ? `${loc.prefix}/hk` : '/hk';

      const headerMatch = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/i);
      const headerHtml = headerMatch ? headerMatch[0] : '';

      assert.ok(!html.includes('>undefined<'), `${rel} must not contain >undefined<`);
      assert.ok(!html.includes('ato.gov.au'), `${rel} global landing must not bind ato.gov.au`);
      assert.ok(title.startsWith('PayGauge | '), `${rel} global title must start with "PayGauge | ", got "${title}"`);
      assert.ok(!title.includes('PayGauge | PayGauge'), `${rel} must not duplicate PayGauge in title`);
      assert.ok(html.includes('flag-svg-hero') && html.includes('<svg'), `${rel} must render inline SVG flags`);
      assert.ok(!headerHtml.includes('class="brand"'), `${rel} global landing must not render top-left brand logo`);
      assert.ok(!headerHtml.includes('data-top-dd="country"'), `${rel} global landing must not render country switcher`);
      assert.ok(!headerHtml.includes('data-topbar-currency'), `${rel} global landing must not render topbar currency badge`);
      assert.ok(html.includes('>AUD<'), `${rel} global landing must display AUD under AU flag`);
      assert.ok(html.includes('>TWD<'), `${rel} global landing must display TWD under TW flag`);
      assert.ok(html.includes('>HKD<'), `${rel} global landing must display HKD under HK flag`);
      assert.ok(html.includes(`href="${expectedAuHref}"`), `${rel} must link to ${expectedAuHref}`);
      assert.ok(html.includes(`href="${expectedTwHref}"`), `${rel} must link to ${expectedTwHref}`);
      assert.ok(html.includes(`href="${expectedHkHref}"`), `${rel} must link to ${expectedHkHref}`);
    }
  });

  it('verifies all 45 Taiwan HTML pages have unified titles, dropdown TWD (no duplicate topbar code), zero redundant badges, zero AU gov links, and exact TW gov footer links', () => {
    const allHtml = walkHtmlFiles(DIST_DIR);
    const twFiles = allHtml.filter((f) => {
      const rel = toRelPosix(f);
      return rel.startsWith('tw/') || /^[^/]+\/tw\//.test(rel);
    });

    assert.equal(twFiles.length, LOCALES.length * 5, `Expected ${LOCALES.length * 5} Taiwan HTML pages, found ${twFiles.length}`);

    for (const full of twFiles) {
      const rel = toRelPosix(full);
      const html = fs.readFileSync(full, 'utf8');
      const title = extractTitle(html);

      assert.ok(!html.includes('>undefined<'), `${rel} contains >undefined<`);
      assert.ok(!/(?:>NaN<|NaN%|NT\$NaN|AU\$NaN)/.test(html), `${rel} contains NaN output`);
      assert.ok(!html.includes('ato.gov.au'), `${rel} leaked ato.gov.au`);
      assert.ok(!html.includes('abs.gov.au'), `${rel} leaked abs.gov.au`);
      assert.ok(!html.includes('budget.gov.au'), `${rel} leaked budget.gov.au`);
      assert.ok(!html.includes('rba.gov.au'), `${rel} leaked rba.gov.au`);
      assert.ok(!html.includes('class="source-caption"'), `${rel} must not duplicate source-caption inside cards`);
      assert.ok(!html.includes('hero-currency-pill'), `${rel} must not render Hero KPI currency pill`);
      assert.ok(!html.includes('hero-currency-meta'), `${rel} must not render hero-currency-meta`);
      assert.ok(!html.includes('data-ta="stage-badge"'), `${rel} must not render orange budget stage-badge`);
      assert.ok(!html.includes('type="range"'), `${rel} must not render salary range slider`);
      assert.ok(!html.includes('vol-rate-label'), `${rel} must not render redundant vol-rate-label`);
      assert.ok(!html.includes('data-topbar-currency'), `${rel} must not render duplicate standalone topbar currency label`);
      assert.ok(html.includes('class="top-dd-opt-code">TWD<'), `${rel} must keep TWD currency code inside country dropdown`);

      // Unified title checks
      assert.ok(title.endsWith(' | PayGauge'), `${rel} title must end with " | PayGauge", got "${title}"`);
      assert.ok(!title.includes('undefined'), `${rel} title contains undefined: "${title}"`);
      assert.ok(!title.includes('PayGauge | PayGauge'), `${rel} title duplicates PayGauge: "${title}"`);

      if (rel.startsWith('zh-tw/tw/')) {
        assert.ok(/^中華民國[^\s]/.test(title), `${rel} zh-tw title must start with 中華民國 with no space, got "${title}"`);
      } else if (rel.startsWith('zh-cn/tw/')) {
        assert.ok(/^中华民国[^\s]/.test(title), `${rel} zh-cn title must start with 中华民国 with no space, got "${title}"`);
      } else if (rel.startsWith('tw/')) {
        assert.ok(title.startsWith('ROC (Taiwan) '), `${rel} en title must start with "ROC (Taiwan) ", got "${title}"`);
      }

      if (rel.endsWith('/tw/index.html') || rel === 'tw/index.html' || rel.includes('/tw/tax-rates/') || rel.startsWith('tw/tax-rates/')) {
        assert.ok(html.includes('mof.gov.tw'), `${rel} missing mof.gov.tw footer link`);
        assert.ok(html.includes('bli.gov.tw'), `${rel} missing bli.gov.tw footer link`);
        assert.ok(html.includes('nhi.gov.tw'), `${rel} missing nhi.gov.tw footer link`);
      } else if (rel.includes('tw/inflation/') || rel.includes('tw/income-percentile/')) {
        assert.ok(html.includes('stat.gov.tw'), `${rel} missing stat.gov.tw footer link`);
      } else if (rel.includes('tw/tax-allocation/')) {
        assert.ok(html.includes('dgbas.gov.tw'), `${rel} missing dgbas.gov.tw footer link`);
        assert.ok(html.includes('mof.gov.tw'), `${rel} missing mof.gov.tw footer link`);
      }

      if (rel.endsWith('/tw/index.html') || rel === 'tw/index.html') {
        assert.ok(!html.includes('data-tw-out="emp-ins-y"'), `${rel} must not render employer insurance row`);
        assert.ok(!html.includes('data-tw-out="emp-ins-m"'), `${rel} must not render employer insurance row`);
        assert.ok(!html.includes('data-tw-out="emp-tot-y"'), `${rel} must not render employer total cost row`);
        assert.ok(!html.includes('data-tw-out="emp-tot-m"'), `${rel} must not render employer total cost row`);
        assert.ok(!html.includes('data-tw-i18n="rowEmployerIns"'), `${rel} must not render rowEmployerIns`);
        assert.ok(!html.includes('data-tw-i18n="rowEmployerTotal"'), `${rel} must not render rowEmployerTotal`);
        assert.ok(html.includes('data-tw-out="emp-lp-y"'), `${rel} must keep employer labor pension 6% row`);
        assert.ok(html.includes('data-dash="donut-ins"'), `${rel} donut must include separate ins segment`);
        for (let yr = 2013; yr <= 2027; yr++) {
          assert.ok(
            html.includes(`data-pg-option="${yr}"`),
            `${rel} year dropdown must include ${yr} (2013–2027 15-year coverage)`
          );
        }
      }
    }
  });

  it('verifies all 45 Australia HTML pages have unified titles, dropdown AUD (no duplicate topbar code), zero redundant pills, and brand logo links to global root', () => {
    const allHtml = walkHtmlFiles(DIST_DIR);
    const auFiles = allHtml.filter((f) => {
      const rel = toRelPosix(f);
      return rel.startsWith('au/') || /^[^/]+\/au\//.test(rel);
    });

    assert.equal(auFiles.length, LOCALES.length * 5, `Expected ${LOCALES.length * 5} Australia HTML pages, found ${auFiles.length}`);

    for (const full of auFiles) {
      const rel = toRelPosix(full);
      const html = fs.readFileSync(full, 'utf8');
      const title = extractTitle(html);
      const localeMatch = rel.match(/^([^/]+)\/au\//);
      const expectedBrandHref = localeMatch ? `/${localeMatch[1]}` : '/';

      assert.ok(!html.includes('>undefined<'), `${rel} contains >undefined<`);
      assert.ok(!html.includes('hero-currency-pill'), `${rel} must not render Hero KPI currency pill`);
      assert.ok(!html.includes('hero-currency-meta'), `${rel} must not render hero-currency-meta`);
      assert.ok(!html.includes('type="range"'), `${rel} must not render salary range slider`);
      assert.ok(!html.includes('data-topbar-currency'), `${rel} must not render duplicate standalone topbar currency label`);
      assert.ok(html.includes('class="top-dd-opt-code">AUD<'), `${rel} must keep AUD currency code inside country dropdown`);
      assert.ok(title.endsWith(' | PayGauge'), `${rel} title must end with " | PayGauge", got "${title}"`);
      assert.ok(!title.includes('undefined'), `${rel} title contains undefined: "${title}"`);
      assert.ok(!title.includes('PayGauge | PayGauge'), `${rel} title duplicates PayGauge: "${title}"`);
      assert.ok(
        html.includes(`class="brand" href="${expectedBrandHref}"`),
        `${rel} brand logo should link to global root ${expectedBrandHref}`
      );
    }
  });

  it('verifies dist/zh-cn/** has zero residual "澳洲" (all unified to "澳大利亚")', () => {
    const zhCnDir = path.join(DIST_DIR, 'zh-cn');
    assert.ok(fs.existsSync(zhCnDir), 'dist/zh-cn/ directory must exist');
    const zhCnFiles = walkHtmlFiles(zhCnDir);
    assert.ok(zhCnFiles.length >= 20, `Expected >= 20 zh-cn HTML files, found ${zhCnFiles.length}`);

    for (const full of zhCnFiles) {
      const rel = toRelPosix(full);
      const html = fs.readFileSync(full, 'utf8');
      // Strip embedded multi-locale JSON blobs that legitimately store zh-TW strings for client-side locale switching
      const visibleHtml = html.replace(/<script[^>]*type="application\/json"[^>]*>[\s\S]*?<\/script>/gi, '');
      assert.ok(
        !visibleHtml.includes('澳洲'),
        `${rel} still contains residual "澳洲" in Simplified Chinese HTML`
      );
    }
  });

  it('verifies all 45 Hong Kong HTML pages have unified titles, dropdown HKD, zero NaN/undefined/range/× 0%, and exact HK gov footer links', () => {
    const allHtml = walkHtmlFiles(DIST_DIR);
    const hkFiles = allHtml.filter((f) => {
      const rel = toRelPosix(f);
      return rel.startsWith('hk/') || /^[^/]+\/hk\//.test(rel);
    });

    assert.equal(hkFiles.length, LOCALES.length * 5, `Expected ${LOCALES.length * 5} Hong Kong HTML pages, found ${hkFiles.length}`);

    for (const full of hkFiles) {
      const rel = toRelPosix(full);
      const html = fs.readFileSync(full, 'utf8');
      const title = extractTitle(html);

      assert.ok(!html.includes('>undefined<'), `${rel} contains >undefined<`);
      assert.ok(!/(?:>NaN<|NaN%|HK\$NaN|NT\$NaN|AU\$NaN)/.test(html), `${rel} contains NaN output`);
      assert.ok(!html.includes('type="range"'), `${rel} must not render range slider`);
      assert.ok(!html.includes('× 0%'), `${rel} must not contain × 0%`);
      assert.ok(!html.includes('data-topbar-currency'), `${rel} must not render duplicate standalone topbar currency label`);
      assert.ok(html.includes('class="top-dd-opt-code">HKD<'), `${rel} must keep HKD currency code inside country dropdown`);
      assert.ok(title.endsWith(' | PayGauge'), `${rel} title must end with " | PayGauge", got "${title}"`);
      assert.ok(!title.includes('undefined'), `${rel} title contains undefined: "${title}"`);
      assert.ok(!title.includes('PayGauge | PayGauge'), `${rel} title duplicates PayGauge: "${title}"`);

      if (rel.endsWith('/hk/index.html') || rel === 'hk/index.html') {
        assert.ok(html.includes('ird.gov.hk'), `${rel} missing ird.gov.hk`);
        assert.ok(html.includes('mpfa.org.hk'), `${rel} missing mpfa.org.hk`);
      } else if (rel.includes('hk/tax-rates/')) {
        assert.ok(html.includes('ird.gov.hk'), `${rel} missing ird.gov.hk`);
        assert.ok(html.includes('mpfa.org.hk'), `${rel} missing mpfa.org.hk`);
      } else if (rel.includes('hk/inflation/') || rel.includes('hk/income-percentile/')) {
        assert.ok(html.includes('censtatd.gov.hk'), `${rel} missing censtatd.gov.hk`);
      } else if (rel.includes('hk/tax-allocation/')) {
        assert.ok(html.includes('budget.gov.hk'), `${rel} missing budget.gov.hk`);
        assert.ok(html.includes('censtatd.gov.hk'), `${rel} missing censtatd.gov.hk`);
      }
    }
  });

  it('verifies all 135 tool main pages (3 countries x 5 modules x 9 locales) have <title> strictly equal to "{country}(space?){rendered <h1>} | PayGauge"', () => {
    const toolModules = ['', 'tax-rates/', 'inflation/', 'tax-allocation/', 'income-percentile/'];
    let checked = 0;

    for (const loc of LOCALES) {
      const prefix = loc.slug ? `${loc.slug}/` : '';
      const sep = NO_SPACE_TITLE_LOCALES.has(loc.code) ? '' : ' ';

      for (const countryCode of ['au', 'tw', 'hk']) {
        const countryName = getCountryNameForLocale(getCountryByCode(countryCode), loc.code);

        for (const mod of toolModules) {
          const rel = `${prefix}${countryCode}/${mod}index.html`;
          const full = path.join(DIST_DIR, rel);
          assert.ok(fs.existsSync(full), `Missing expected tool page: dist/${rel}`);

          const html = fs.readFileSync(full, 'utf8');
          const title = extractTitle(html);
          const h1 = extractH1(html);

          assert.ok(h1.length > 0, `${rel} must render a non-empty <h1>`);
          const expectedTitle = `${countryName}${sep}${h1} | PayGauge`;
          assert.equal(
            title,
            expectedTitle,
            `${rel} <title> must strictly match rendered <h1>: expected "${expectedTitle}", got "${title}"`
          );
          checked++;
        }
      }
    }

    assert.equal(checked, 135, `Expected to verify 135 tool main pages, verified ${checked}`);
  });

  it('verifies all 4 global info pages (/about, /privacy, /terms, /mcp) across 9 locales hide country switcher and match "{rendered <h1>} | PayGauge"', () => {
    const infoSlugs = ['about', 'privacy', 'terms', 'mcp'];
    let checked = 0;

    for (const loc of LOCALES) {
      const prefix = loc.slug ? `${loc.slug}/` : '';

      for (const slug of infoSlugs) {
        const rel = `${prefix}${slug}/index.html`;
        const full = path.join(DIST_DIR, rel);
        assert.ok(fs.existsSync(full), `Missing expected info page: dist/${rel}`);

        const html = fs.readFileSync(full, 'utf8');
        const title = extractTitle(html);
        const h1 = extractH1(html);
        const headerMatch = html.match(/<header\b[^>]*>[\s\S]*?<\/header>/i);
        const headerHtml = headerMatch ? headerMatch[0] : '';

        assert.ok(h1.length > 0, `${rel} must render a non-empty <h1>`);
        assert.ok(!headerHtml.includes('data-top-dd="country"'), `${rel} info page must hide topbar country switcher`);
        assert.ok(headerHtml.includes('data-info-back'), `${rel} info page must include top-left back icon button`);
        if (slug === 'mcp') {
          assert.ok(html.includes('calculate_hk_salary'), `${rel} missing calculate_hk_salary`);
          assert.ok(html.includes('get_hk_tax_rates'), `${rel} missing get_hk_tax_rates`);
        }
        const expectedTitle = `${h1} | PayGauge`;
        assert.equal(
          title,
          expectedTitle,
          `${rel} <title> must strictly match rendered <h1>: expected "${expectedTitle}", got "${title}"`
        );
        checked++;
      }
    }

    assert.equal(checked, 36, `Expected to verify 36 info pages, verified ${checked}`);
  });

  it('verifies PWA manifest, solid PNG icons with exact dimensions, and shared <head> tags across key routes', () => {
    const manifestPath = path.join(DIST_DIR, 'manifest.webmanifest');
    assert.ok(fs.existsSync(manifestPath), 'Missing dist/manifest.webmanifest');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    assert.equal(manifest.id, '/');
    assert.equal(manifest.name, 'PayGauge');
    assert.equal(manifest.short_name, 'PayGauge');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');
    assert.ok(manifest.background_color, 'manifest missing background_color');
    assert.ok(manifest.theme_color, 'manifest missing theme_color');
    assert.deepEqual(
      manifest.icons.map((i) => [i.src, i.sizes, i.type, i.purpose]),
      [
        ['/icon-192.png', '192x192', 'image/png', 'any'],
        ['/icon-512.png', '512x512', 'image/png', 'any'],
        ['/icon-maskable-512.png', '512x512', 'image/png', 'maskable'],
      ]
    );

    const pngChecks = [
      ['apple-touch-icon.png', 180, 180],
      ['icon-192.png', 192, 192],
      ['icon-512.png', 512, 512],
      ['icon-maskable-512.png', 512, 512],
    ];
    for (const [name, expW, expH] of pngChecks) {
      const full = path.join(DIST_DIR, name);
      assert.ok(fs.existsSync(full), `Missing dist/${name}`);
      const buf = fs.readFileSync(full);
      assert.deepEqual(
        [...buf.subarray(0, 8)],
        [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
        `${name} is not a valid PNG`
      );
      const width = buf.readUInt32BE(16);
      const height = buf.readUInt32BE(20);
      assert.equal(width, expW, `${name} width mismatch`);
      assert.equal(height, expH, `${name} height mismatch`);
      // Color type byte 25: 2 = RGB (no alpha channel / solid background)
      assert.equal(buf[25], 2, `${name} must be solid RGB PNG without transparency`);
    }

    // Verify existing favicon preserved
    assert.ok(fs.existsSync(path.join(DIST_DIR, 'favicon.svg')), 'favicon.svg must remain');
    assert.ok(fs.existsSync(path.join(DIST_DIR, 'favicon.ico')), 'favicon.ico must remain');

    const headRoutes = [
      'index.html',
      'zh-tw/index.html',
      'au/index.html',
      'tw/index.html',
      'about/index.html',
      'privacy/index.html',
      'terms/index.html',
      'mcp/index.html',
    ];
    for (const rel of headRoutes) {
      const html = fs.readFileSync(path.join(DIST_DIR, rel), 'utf8');
      assert.ok(html.includes('<link rel="manifest" href="/manifest.webmanifest">') || html.includes('<link rel="manifest" href="/manifest.webmanifest" />'), `${rel} missing manifest link`);
      assert.ok(html.includes('<link rel="apple-touch-icon" href="/apple-touch-icon.png">') || html.includes('<link rel="apple-touch-icon" href="/apple-touch-icon.png" />'), `${rel} missing apple-touch-icon link`);
      assert.ok(html.includes('name="theme-color" content="#fbfbfd" media="(prefers-color-scheme: light)"'), `${rel} missing light theme-color`);
      assert.ok(html.includes('name="theme-color" content="#000000" media="(prefers-color-scheme: dark)"'), `${rel} missing dark theme-color`);
      assert.ok(html.includes('name="mobile-web-app-capable" content="yes"'), `${rel} missing mobile-web-app-capable`);
      assert.ok(html.includes('name="apple-mobile-web-app-capable" content="yes"'), `${rel} missing apple-mobile-web-app-capable`);
      assert.ok(html.includes('name="apple-mobile-web-app-title" content="PayGauge"'), `${rel} missing apple-mobile-web-app-title`);
      assert.ok(html.includes('name="apple-mobile-web-app-status-bar-style" content="default"'), `${rel} missing apple-mobile-web-app-status-bar-style`);
      assert.ok(!html.includes('msapplication-'), `${rel} must not contain msapplication-* tags`);
      assert.ok(!html.includes('apple-touch-icon-precomposed'), `${rel} must not contain apple-touch-icon-precomposed`);
      assert.ok(!html.includes('serviceWorker.register'), `${rel} must not register a service worker`);
    }
  });
});
