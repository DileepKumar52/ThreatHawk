import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distClient = path.resolve(__dirname, '..', 'dist', 'client');

const EXPECTED_PAGES = [
    { file: 'index.html', canonical: 'https://threathawk.net/' },
    { file: 'tools/password-analyzer/index.html', canonical: 'https://threathawk.net/tools/password-analyzer/' },
    { file: 'tools/url-analyzer/index.html', canonical: 'https://threathawk.net/tools/url-analyzer/' },
    { file: 'tools/hash-analyzer/index.html', canonical: 'https://threathawk.net/tools/hash-analyzer/' },
    { file: 'tools/log-analyzer/index.html', canonical: 'https://threathawk.net/tools/log-analyzer/' },
    { file: 'tools/encoder-decoder/index.html', canonical: 'https://threathawk.net/tools/encoder-decoder/' },
    { file: 'guides/index.html', canonical: 'https://threathawk.net/guides/' },
    { file: 'guides/how-to-check-if-a-url-is-safe/index.html', canonical: 'https://threathawk.net/guides/how-to-check-if-a-url-is-safe/' },
    { file: 'guides/how-to-read-security-logs/index.html', canonical: 'https://threathawk.net/guides/how-to-read-security-logs/' },
    { file: 'guides/md5-vs-sha1-vs-sha256-vs-sha512/index.html', canonical: 'https://threathawk.net/guides/md5-vs-sha1-vs-sha256-vs-sha512/' },
    { file: 'guides/what-are-indicators-of-compromise/index.html', canonical: 'https://threathawk.net/guides/what-are-indicators-of-compromise/' },
    { file: 'guides/what-is-base64-encoding/index.html', canonical: 'https://threathawk.net/guides/what-is-base64-encoding/' },
    { file: 'guides/what-is-phishing/index.html', canonical: 'https://threathawk.net/guides/what-is-phishing/' },
    { file: 'guides/what-makes-a-password-strong/index.html', canonical: 'https://threathawk.net/guides/what-makes-a-password-strong/' },
    { file: 'about/index.html', canonical: 'https://threathawk.net/about/' },
    { file: 'contact/index.html', canonical: 'https://threathawk.net/contact/' },
    { file: 'privacy-policy/index.html', canonical: 'https://threathawk.net/privacy-policy/' },
    { file: 'terms/index.html', canonical: 'https://threathawk.net/terms/' },
    { file: 'disclaimer/index.html', canonical: 'https://threathawk.net/disclaimer/' }
];

test('SEO & Verification - All 19 routes exist in dist/client with correct metadata', () => {
    for (const page of EXPECTED_PAGES) {
        const filePath = path.join(distClient, page.file);
        assert.ok(fs.existsSync(filePath), `Build output ${page.file} exists`);
        const html = fs.readFileSync(filePath, 'utf8');

        // Canonical URL
        assert.ok(
            html.includes(`<link rel="canonical" href="${page.canonical}">`),
            `${page.file} has canonical URL ${page.canonical}`
        );

        // Verification / Ads / Analytics tags
        assert.ok(html.includes('ca-pub-2329858525106937'), `${page.file} contains Google AdSense client ID`);
        assert.ok(html.includes('G-9595S5GKM8'), `${page.file} contains Google Analytics 4 ID`);
        assert.ok(html.includes('xsgijywudn'), `${page.file} contains Microsoft Clarity ID`);
        assert.ok(html.includes('e664eb54-340b-4695-8b47-b7e4c23b77d4'), `${page.file} contains Impact site verification meta tag`);

        // Essential OpenGraph and Twitter cards
        assert.ok(html.includes('property="og:title"'), `${page.file} has og:title`);
        assert.ok(html.includes('name="twitter:card"'), `${page.file} has twitter:card`);
    }
});

test('Static Assets - Root files exist in dist/client', () => {
    const requiredAssets = [
        'robots.txt',
        'sitemap.xml',
        'ads.txt',
        'favicon.svg',
        'favicon.ico',
        'favicon-96x96.png',
        'apple-touch-icon.png',
        'site.webmanifest'
    ];

    for (const asset of requiredAssets) {
        const fullPath = path.join(distClient, asset);
        assert.ok(fs.existsSync(fullPath), `Asset ${asset} exists in dist/client`);
        const stat = fs.statSync(fullPath);
        assert.ok(stat.size > 0, `Asset ${asset} is not empty`);
    }
});
