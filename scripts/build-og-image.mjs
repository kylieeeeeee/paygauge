// scripts/build-og-image.mjs
// Generates `public/og-image.png` (1200x630) matching PayGauge's dark minimalist visual identity.

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const WIDTH = 1200;
const HEIGHT = 630;

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <radialGradient id="glow" cx="18%" cy="15%" r="72%">
      <stop offset="0%" stop-color="#1ed760" stop-opacity="0.14" />
      <stop offset="55%" stop-color="#1ed760" stop-opacity="0.03" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>
  </defs>

  <!-- Base canvas -->
  <rect width="${WIDTH}" height="${HEIGHT}" fill="#000000" />
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)" />

  <!-- Minimal outer card frame -->
  <rect x="44" y="44" width="1112" height="542" rx="18" fill="#121214" stroke="rgba(255,255,255,0.09)" stroke-width="1.5" />

  <!-- Top-left Brand Icon (exact favicon geometry) -->
  <g transform="translate(104, 114) scale(2.15)">
    <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="#0b0b0d" stroke="rgba(255,255,255,0.16)" stroke-width="1" />
    <path
      fill="#f5f5f7"
      fill-rule="evenodd"
      d="M 8.4 6.2 H 16.0 C 19.95 6.2 22.8 8.95 22.8 12.7 C 22.8 16.45 19.95 19.2 16.0 19.2 H 13.0 V 25.8 H 8.4 Z M 13.0 9.95 V 15.45 H 15.55 C 17.15 15.45 18.25 14.3 18.25 12.7 C 18.25 11.1 17.15 9.95 15.55 9.95 Z"
    />
    <rect x="15.2" y="21.6" width="8.4" height="4.2" rx="0.6" fill="#1ed760" />
  </g>

  <!-- Brand Wordmark + Precision Gauge Baseline -->
  <text
    x="196"
    y="168"
    fill="#f5f5f7"
    font-family="Inter, Segoe UI, Arial, sans-serif"
    font-size="64"
    font-weight="800"
    letter-spacing="-2.4"
  >PayGauge</text>
  <rect x="198" y="182" width="234" height="6" rx="3" fill="#1ed760" />
  <rect x="438" y="182" width="68" height="6" rx="3" fill="rgba(255,255,255,0.18)" />

  <!-- Clean positioning headline -->
  <text
    x="104"
    y="286"
    fill="#f5f5f7"
    font-family="Inter, Segoe UI, Arial, sans-serif"
    font-size="42"
    font-weight="700"
    letter-spacing="-1.1"
  >Official-Data Salary, Tax &amp; Inflation Suite</text>

  <text
    x="104"
    y="340"
    fill="#a1a1a6"
    font-family="Inter, Segoe UI, Arial, sans-serif"
    font-size="25"
    font-weight="400"
  >Take-Home Pay · Tax Rates · CPI Inflation · Tax Allocation · Income Percentile</text>

  <!-- Minimal metric tiles -->
  <g transform="translate(104, 404)">
    <rect x="0" y="0" width="308" height="96" rx="10" fill="#1c1c1f" stroke="rgba(255,255,255,0.08)" stroke-width="1" />
    <text x="24" y="38" fill="#a1a1a6" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="16" font-weight="600">AUSTRALIA</text>
    <text x="24" y="72" fill="#f5f5f7" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">AUD · ATO &amp; ABS</text>

    <rect x="332" y="0" width="332" height="96" rx="10" fill="#1c1c1f" stroke="rgba(255,255,255,0.08)" stroke-width="1" />
    <text x="356" y="38" fill="#a1a1a6" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="16" font-weight="600">ROC (TAIWAN)</text>
    <text x="356" y="72" fill="#f5f5f7" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">TWD · MOF &amp; DGBAS</text>

    <rect x="688" y="0" width="304" height="96" rx="10" fill="#1c1c1f" stroke="rgba(30,215,96,0.32)" stroke-width="1" />
    <text x="712" y="38" fill="#1ed760" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="16" font-weight="600">PRIVACY-FIRST</text>
    <text x="712" y="72" fill="#f5f5f7" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="26" font-weight="700">100% Local · 9 Langs</text>
  </g>

  <!-- Domain footer -->
  <text
    x="104"
    y="548"
    fill="#6e6e73"
    font-family="Inter, Segoe UI, Arial, sans-serif"
    font-size="19"
    font-weight="500"
  >paygauge.app</text>
</svg>`;

const outPath = path.resolve(process.cwd(), 'public', 'og-image.png');
const pngBuffer = await sharp(Buffer.from(svg))
  .png({ compressionLevel: 9 })
  .toBuffer();

fs.writeFileSync(outPath, pngBuffer);
console.log(`Generated ${outPath} (${WIDTH}x${HEIGHT}, ${pngBuffer.length} bytes)`);
