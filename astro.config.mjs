import { satteri } from '@astrojs/markdown-satteri';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { siteUrl } from './src/site.ts';

export default defineConfig({
  site: siteUrl,
  // Pages are written as /privacy.html and served at /privacy, matching the routes in the brief.
  build: { format: 'file' },
  trailingSlash: 'never',
  // The CSP blocks inline scripts and data: URIs, so Vite must never inline small assets.
  vite: { build: { assetsInlineLimit: 0 } },
  markdown: {
    // The policy copy uses straight quotes, so smart punctuation stays off.
    processor: satteri({ features: { smartPunctuation: false } }),
  },
  integrations: [mdx(), sitemap({ filter: (page) => !page.endsWith('/404') })],
});
