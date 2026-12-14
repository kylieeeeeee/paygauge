// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { LOCALES } from './src/i18n/locales.js';
import { SITE_URL } from './src/lib/site-config.js';

const sitemapLocales = Object.fromEntries(
  LOCALES.map((loc) => [loc.isDefault ? loc.code : loc.slug, loc.hreflang])
);

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: 'en',
        locales: sitemapLocales,
      },
    }),
  ],
});
