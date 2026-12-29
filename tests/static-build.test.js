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

test('Static build outputs public routes with index,follow and unique titles/descriptions', () => {
  assert.ok(fs.existsSync(distDir), 'dist/ directory exists');
  assert.ok(!fs.existsSync(path.join(distDir, 'server')), 'dist/server/ must not exist for pure static build');

  const titles = new Set();
  const descriptions = new Set();

  for (const { file, url } of PUBLIC_INDEXABLE_ROUTES) {
    const filePath = path.join(distDir, file);
    assert.ok(fs.existsSync(filePath), `Built public route exists: ${file}`);
    const html = fs.readFileSync(filePath, 'utf8');

    assert.ok(html.includes('name="robots" content="index, follow"'), `${file} has index, follow`);
    assert.ok(html.includes(`<link rel="canonical" href="${url}">`), `${file} has canonical ${url}`);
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
  }
});

test('Static build keeps all private app routes and 404 strictly noindex, nofollow', () => {
  for (const route of PRIVATE_NOINDEX_ROUTES) {
    const filePath = path.join(distDir, route);
    assert.ok(fs.existsSync(filePath), `Built private route exists: ${route}`);
    const html = fs.readFileSync(filePath, 'utf8');
    assert.ok(html.includes('name="robots" content="noindex, nofollow"'), `${route} has noindex, nofollow`);
    assert.ok(!html.includes('ca-pub-'), `${route} has no AdSense ID`);
    assert.ok(!html.includes('SAFE_BROWSING'), `${route} has no Safe Browsing reference`);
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

test('Homepage contains SEO title, single H1, FAQ section, and valid JSON-LD structured data', () => {
  const html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  assert.ok(
    html.includes('<title>Website Management Tool for Multiple Websites | Website Manager</title>'),
    'Homepage has exact target SEO title'
  );
  const h1Matches = html.match(/<h1[\s>]/g) ?? [];
  assert.equal(h1Matches.length, 1, 'Homepage has exactly one H1');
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
});

test('Static build preserves _headers, CNAME, favicon.svg, and Wrangler Worker config', () => {
  const headers = fs.readFileSync(path.join(distDir, '_headers'), 'utf8');
  assert.ok(headers.includes('X-Content-Type-Options: nosniff'), '_headers has nosniff');
  assert.ok(headers.includes('X-Frame-Options: DENY'), '_headers has X-Frame-Options');
  assert.ok(fs.existsSync(path.join(distDir, 'CNAME')), 'CNAME exists');
  assert.ok(fs.existsSync(path.join(distDir, 'favicon.svg')), 'favicon.svg exists');

  const wrangler = fs.readFileSync(path.join(rootDir, 'wrangler.jsonc'), 'utf8');
  assert.ok(wrangler.includes('"name": "threathawk"'), 'Worker name preserved');
  assert.ok(wrangler.includes('"directory": "./dist"'), 'Static assets dir points to ./dist');
});
