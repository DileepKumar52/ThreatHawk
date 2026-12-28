import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const ROUTES = [
  'index.html',
  'activity/index.html',
  'websites/index.html',
  'websites/detail/index.html',
  'tasks/index.html',
  'inventory/index.html',
  'notes/index.html',
  'settings/index.html',
  '404.html',
];

test('Static build outputs all 8 Website Manager routes with noindex and zero legacy leaks', () => {
  assert.ok(fs.existsSync(distDir), 'dist/ directory exists');
  assert.ok(!fs.existsSync(path.join(distDir, 'server')), 'dist/server/ must not exist for pure static build');

  for (const route of ROUTES) {
    const filePath = path.join(distDir, route);
    assert.ok(fs.existsSync(filePath), `Built route exists: ${route}`);
    const html = fs.readFileSync(filePath, 'utf8');

    assert.ok(html.includes('name="robots" content="noindex, nofollow"'), `${route} has noindex, nofollow`);
    assert.ok(html.includes('<title>'), `${route} has a title`);
    assert.ok(html.includes('rel="canonical"'), `${route} has a canonical URL`);
    assert.ok(!html.includes('ca-pub-'), `${route} has no AdSense ID`);
    assert.ok(!html.includes('G-9595S5GKM8'), `${route} has no GA4 ID`);
    assert.ok(!html.includes('xsgijywudn'), `${route} has no Clarity ID`);
    assert.ok(!html.includes('SAFE_BROWSING'), `${route} has no Safe Browsing reference`);
  }
});

test('Static build preserves robots.txt, _headers, CNAME, and favicon.svg', () => {
  const robots = fs.readFileSync(path.join(distDir, 'robots.txt'), 'utf8');
  assert.ok(robots.includes('Disallow: /'), 'robots.txt disallows crawling');

  const headers = fs.readFileSync(path.join(distDir, '_headers'), 'utf8');
  assert.ok(headers.includes('X-Content-Type-Options: nosniff'), '_headers has nosniff');
  assert.ok(headers.includes('X-Frame-Options: DENY'), '_headers has X-Frame-Options');

  assert.ok(fs.existsSync(path.join(distDir, 'CNAME')), 'CNAME exists');
  assert.ok(fs.existsSync(path.join(distDir, 'favicon.svg')), 'favicon.svg exists');
});

test('Wrangler config preserves threathawk Worker identity and static assets dir', () => {
  const wrangler = fs.readFileSync(path.join(rootDir, 'wrangler.jsonc'), 'utf8');
  assert.ok(wrangler.includes('"name": "threathawk"'), 'Worker name preserved');
  assert.ok(wrangler.includes('"directory": "./dist"'), 'Static assets dir points to ./dist');
});
