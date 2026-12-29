import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const PUBLIC_INDEXABLE_ROUTES = [
  { file: 'index.html', url: 'https://threathawk.net/' },
  { file: 'about/index.html', url: 'https://threathawk.net/about/' },
  { file: 'contact/index.html', url: 'https://threathawk.net/contact/' },
  { file: 'privacy-policy/index.html', url: 'https://threathawk.net/privacy-policy/' },
  { file: 'terms/index.html', url: 'https://threathawk.net/terms/' },
];

const PRIVATE_NOINDEX_ROUTES = [
  'activity/index.html',
  'websites/index.html',
  'websites/detail/index.html',
  'tasks/index.html',
  'inventory/index.html',
  'notes/index.html',
  'settings/index.html',
  '404.html',
];

const ALL_ROUTES = [...PUBLIC_INDEXABLE_ROUTES.map((r) => r.file), ...PRIVATE_NOINDEX_ROUTES];

test('Public routes have index,follow, unique titles/descriptions, OG, Twitter, canonical, and single H1', () => {
  assert.ok(fs.existsSync(distDir), 'dist/ directory exists');
  assert.ok(!fs.existsSync(path.join(distDir, 'server')), 'dist/server/ must not exist for pure static build');

  const titles = new Set();
  const descriptions = new Set();

  for (const { file, url } of PUBLIC_INDEXABLE_ROUTES) {
    const html = fs.readFileSync(path.join(distDir, file), 'utf8');
    assert.ok(html.includes('name="robots" content="index, follow"'), `${file} has index, follow`);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`), `${file} has canonical ${url}`);
    assert.ok(html.includes('<meta property="og:title"'), `${file} has og:title`);
    assert.ok(html.includes('<meta name="twitter:card"'), `${file} has twitter:card`);
    assert.ok(!html.includes('ca-pub-'), `${file} has no AdSense ID`);
    assert.ok(!html.includes('G-9595S5GKM8'), `${file} has no GA4 ID`);
    assert.ok(!html.includes('xsgijywudn'), `${file} has no Clarity ID`);
    assert.ok(!html.includes('SAFE_BROWSING'), `${file} has no Safe Browsing reference`);

    const titleMatch = html.match(/<title>([^<]+)<\/title>/);
    const descMatch = html.match(/<meta name="description" content="([^"]+)">/);
    assert.ok(titleMatch, `${file} has a title`);
    assert.ok(descMatch, `${file} has a meta description`);
    assert.ok(!titles.has(titleMatch[1]), `${file} has a unique title`);
    assert.ok(!descriptions.has(descMatch[1]), `${file} has a unique description`);
    titles.add(titleMatch[1]);
    descriptions.add(descMatch[1]);

    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
      m[1].replace(/<[^>]+>/g, '').trim()
    );
    assert.equal(h1s.length, 1, `${file} has exactly one H1`);
    assert.ok(h1s[0].length > 0, `${file} H1 is non-empty`);
  }
});

test('Private routes and 404 remain strictly noindex, nofollow with clean single H1', () => {
  for (const route of PRIVATE_NOINDEX_ROUTES) {
    const html = fs.readFileSync(path.join(distDir, route), 'utf8');
    assert.ok(html.includes('name="robots" content="noindex, nofollow"'), `${route} has noindex, nofollow`);
    assert.ok(!html.includes('ca-pub-'), `${route} has no AdSense ID`);
    assert.ok(!html.includes('SAFE_BROWSING'), `${route} has no Safe Browsing reference`);

    if (route === '404.html') {
      assert.ok(!html.includes('rel="canonical"'), '404.html omits canonical tag');
    }

    const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) =>
      m[1].replace(/<[^>]+>/g, '').trim()
    );
    assert.equal(h1s.length, 1, `${route} has exactly one H1`);
    assert.ok(h1s[0].length > 0, `${route} H1 is non-empty`);
  }
});

test('All internal links resolve with consistent trailing slashes', () => {
  for (const route of ALL_ROUTES) {
    const html = fs.readFileSync(path.join(distDir, route), 'utf8');
    for (const m of html.matchAll(/<a[^>]+href="(\/[^"]*)"/g)) {
      const raw = m[1];
      const [href] = raw.split('#')[0].split('?');
      if (!href) continue;
      if (href !== '/' && !path.extname(href)) {
        assert.ok(href.endsWith('/'), `${route} internal link uses trailing slash: ${raw}`);
      }
      const candidate = href.endsWith('/')
        ? path.join(distDir, href, 'index.html')
        : path.join(distDir, href);
      assert.ok(fs.existsSync(candidate), `${route} internal link resolves: ${raw}`);
    }
  }
});

test('sitemap.xml contains strictly the 5 public canonical HTTPS URLs', () => {
  const xml = fs.readFileSync(path.join(distDir, 'sitemap.xml'), 'utf8');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'), 'XML declaration present');
  assert.ok(xml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'), 'Valid sitemap namespace');
  assert.ok(!xml.includes('<lastmod>'), 'No fabricated lastmod dates');

  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(
    locs,
    PUBLIC_INDEXABLE_ROUTES.map((r) => r.url),
    'Sitemap contains strictly the 5 public canonical URLs'
  );
  assert.equal(new Set(locs).size, locs.length, 'No duplicate sitemap URLs');
});

test('robots.txt allows public pages/assets, disallows private routes, and links sitemap', () => {
  const robots = fs.readFileSync(path.join(distDir, 'robots.txt'), 'utf8');
  assert.ok(robots.includes('Sitemap: https://threathawk.net/sitemap.xml'), 'Sitemap reference present');
  assert.ok(robots.includes('Allow: /_astro/'), 'Rendering assets allowed');
  for (const pub of ['/about/', '/contact/', '/privacy-policy/', '/terms/']) {
    assert.ok(robots.includes(`Allow: ${pub}`), `Public page allowed: ${pub}`);
  }
  for (const priv of ['/websites/', '/tasks/', '/inventory/', '/notes/', '/settings/', '/activity/']) {
    assert.ok(robots.includes(`Disallow: ${priv}`), `Private route disallowed: ${priv}`);
  }
});

test('Homepage contains SEO title, single H1, FAQ section, and valid JSON-LD matching visible FAQ', () => {
  const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  assert.ok(
    html.includes('<title>Website Management Tool for Multiple Websites | Website Manager</title>'),
    'Homepage has exact target SEO title'
  );
  assert.ok(html.includes('Manage All Your Websites in One Place'), 'Homepage has expected H1 copy');
  assert.ok(html.includes('Frequently Asked Questions'), 'Homepage has FAQ section');

  const ldBlocks = [...html.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map((m) =>
    JSON.parse(m[1])
  );
  const types = ldBlocks.map((b) => b['@type']);
  assert.ok(types.includes('WebSite'), 'WebSite JSON-LD present');
  assert.ok(types.includes('SoftwareApplication'), 'SoftwareApplication JSON-LD present');
  assert.ok(types.includes('FAQPage'), 'FAQPage JSON-LD present');

  const faqSchema = ldBlocks.find((b) => b['@type'] === 'FAQPage');
  assert.equal(faqSchema.mainEntity.length, 10, 'FAQPage schema has all 10 questions');
  for (const entry of faqSchema.mainEntity) {
    assert.ok(html.includes(entry.name), `Visible HTML includes FAQ question: ${entry.name}`);
  }
});

test('Security & caching headers, CNAME, favicon.svg, and Wrangler Worker config are valid', () => {
  const headers = fs.readFileSync(path.join(distDir, '_headers'), 'utf8');
  assert.ok(headers.includes('X-Content-Type-Options: nosniff'), '_headers has nosniff');
  assert.ok(headers.includes('X-Frame-Options: DENY'), '_headers has X-Frame-Options');
  assert.ok(headers.includes('Referrer-Policy: strict-origin-when-cross-origin'), '_headers has Referrer-Policy');
  assert.ok(headers.includes('Permissions-Policy:'), '_headers has Permissions-Policy');
  assert.ok(headers.includes('Cache-Control: public, max-age=31536000, immutable'), '_headers caches /_astro/* immutably');
  assert.ok(fs.existsSync(path.join(distDir, 'CNAME')), 'CNAME exists');
  assert.ok(fs.existsSync(path.join(distDir, 'favicon.svg')), 'favicon.svg exists');

  const wrangler = fs.readFileSync(path.join(rootDir, 'wrangler.jsonc'), 'utf8');
  assert.ok(wrangler.includes('"name": "threathawk"'), 'Worker name preserved');
  assert.ok(wrangler.includes('"directory": "./dist"'), 'Static assets dir points to ./dist');
});

test('Favicon system assets exist with exact dimensions, valid ICO, SVG, and web manifest', () => {
  const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  // SVG
  const svg = fs.readFileSync(path.join(distDir, 'favicon.svg'), 'utf8');
  assert.ok(svg.includes('<svg') && svg.includes('viewBox="0 0 64 64"'), 'Valid 64x64 SVG');
  assert.ok(svg.includes('prefers-color-scheme: dark'), 'SVG supports light/dark themes');
  assert.ok(!svg.includes('<text'), 'SVG uses pure vector paths, not system text');

  // ICO (16, 32, 48)
  const ico = fs.readFileSync(path.join(distDir, 'favicon.ico'));
  assert.equal(ico.readUInt16LE(0), 0, 'ICO reserved = 0');
  assert.equal(ico.readUInt16LE(2), 1, 'ICO type = 1');
  const frameCount = ico.readUInt16LE(4);
  assert.equal(frameCount, 3, 'ICO contains 3 frames (16, 32, 48)');
  const firstOffset = ico.readUInt32LE(18);
  assert.deepEqual(ico.subarray(firstOffset, firstOffset + 8), PNG_MAGIC, 'First ICO frame is valid PNG');

  // PNG dimensions
  const expectedPngs = [
    { file: 'favicon-16x16.png', w: 16, h: 16 },
    { file: 'favicon-32x32.png', w: 32, h: 32 },
    { file: 'apple-touch-icon.png', w: 180, h: 180 },
    { file: 'android-chrome-192x192.png', w: 192, h: 192 },
    { file: 'android-chrome-512x512.png', w: 512, h: 512 },
  ];
  for (const item of expectedPngs) {
    const buf = fs.readFileSync(path.join(distDir, item.file));
    assert.deepEqual(buf.subarray(0, 8), PNG_MAGIC, `${item.file} has PNG signature`);
    assert.equal(buf.readUInt32BE(16), item.w, `${item.file} width = ${item.w}`);
    assert.equal(buf.readUInt32BE(20), item.h, `${item.file} height = ${item.h}`);
  }

  // Manifest
  const manifest = JSON.parse(fs.readFileSync(path.join(distDir, 'site.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'Website Manager');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length === 2);
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(distDir, icon.src.replace(/^\//, ''))), `Manifest icon exists: ${icon.src}`);
  }
});
