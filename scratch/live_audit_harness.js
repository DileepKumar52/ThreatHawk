import http from 'node:http';
import https from 'node:https';

const BASE_URL = 'https://threathawk.kumardileep5231.workers.dev';

const ROUTES = [
    '/',
    '/tools/password-analyzer/',
    '/tools/url-analyzer/',
    '/tools/hash-analyzer/',
    '/tools/log-analyzer/',
    '/tools/encoder-decoder/',
    '/guides/',
    '/guides/how-to-check-if-a-url-is-safe/',
    '/guides/how-to-read-security-logs/',
    '/guides/md5-vs-sha1-vs-sha256-vs-sha512/',
    '/guides/what-are-indicators-of-compromise/',
    '/guides/what-is-base64-encoding/',
    '/guides/what-is-phishing/',
    '/guides/what-makes-a-password-strong/',
    '/about/',
    '/contact/',
    '/privacy-policy/',
    '/terms/',
    '/disclaimer/'
];

const STATIC_ASSETS = [
    '/favicon.svg',
    '/favicon.ico',
    '/favicon-96x96.png',
    '/apple-touch-icon.png',
    '/site.webmanifest',
    '/robots.txt',
    '/sitemap.xml',
    '/ads.txt',
    '/assets/logo.svg',
    '/assets/og-image.png'
];

function fetchUrl(url, options = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const req = https.request(u, options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: data
                });
            });
        });
        req.on('error', reject);
        if (options.body) {
            req.write(options.body);
        }
        req.end();
    });
}

async function runAudit() {
    console.log(`=== LIVE AUDIT: ${BASE_URL} ===\n`);
    
    // 1. Verify all 19 routes
    console.log('--- 1. Testing 19 Public Routes ---');
    const routeResults = [];
    const discoveredAssets = new Set();
    
    for (const route of ROUTES) {
        const res = await fetchUrl(`${BASE_URL}${route}`);
        const pass = res.status === 200 && res.body.includes('<!DOCTYPE html>');
        routeResults.push({ route, status: res.status, pass, length: res.body.length });
        console.log(`[${res.status}] ${route} - ${pass ? 'PASS' : 'FAIL'} (${res.body.length} bytes)`);

        // Extract assets from HTML
        const scriptMatches = [...res.body.matchAll(/src="(\/_astro\/[^"]+)"/g)].map(m => m[1]);
        const styleMatches = [...res.body.matchAll(/href="(\/_astro\/[^"]+\.css)"/g)].map(m => m[1]);
        scriptMatches.forEach(s => discoveredAssets.add(s));
        styleMatches.forEach(s => discoveredAssets.add(s));
    }

    // 2. Test static assets
    console.log('\n--- 2. Testing Static Root Assets ---');
    const assetResults = [];
    for (const asset of STATIC_ASSETS) {
        const res = await fetchUrl(`${BASE_URL}${asset}`);
        const pass = res.status === 200 && res.body.length > 0;
        assetResults.push({ asset, status: res.status, pass, length: res.body.length });
        console.log(`[${res.status}] ${asset} - ${pass ? 'PASS' : 'FAIL'} (${res.body.length} bytes, type: ${res.headers['content-type']})`);
    }

    // 3. Test compiled Astro bundle assets
    console.log('\n--- 3. Testing Bundled Astro JS/CSS Assets ---');
    const bundleResults = [];
    for (const asset of discoveredAssets) {
        const res = await fetchUrl(`${BASE_URL}${asset}`);
        const pass = res.status === 200 && res.body.length > 0;
        bundleResults.push({ asset, status: res.status, pass, length: res.body.length, cacheControl: res.headers['cache-control'] });
        console.log(`[${res.status}] ${asset} - ${pass ? 'PASS' : 'FAIL'} (Cache-Control: ${res.headers['cache-control']})`);
    }

    // 4. Test Safe Browsing API
    console.log('\n--- 4. Testing Safe Browsing API (/api/safe-browsing) ---');
    const apiResults = [];

    // 4.1 OPTIONS
    const optRes = await fetchUrl(`${BASE_URL}/api/safe-browsing`, { method: 'OPTIONS' });
    const optPass = optRes.status === 204 && optRes.headers['access-control-allow-origin'] === '*';
    apiResults.push({ test: 'OPTIONS preflight', status: optRes.status, pass: optPass, headers: optRes.headers });
    console.log(`OPTIONS: status ${optRes.status}, Allow: ${optRes.headers['access-control-allow-methods']}, CORS: ${optRes.headers['access-control-allow-origin']}`);

    // 4.2 GET (Method Not Allowed)
    const getRes = await fetchUrl(`${BASE_URL}/api/safe-browsing`, { method: 'GET' });
    const getPass = getRes.status === 405;
    apiResults.push({ test: 'GET (Method Not Allowed)', status: getRes.status, pass: getPass, body: getRes.body });
    console.log(`GET: status ${getRes.status}, body: ${getRes.body}`);

    // 4.3 POST empty body
    const postEmptyRes = await fetchUrl(`${BASE_URL}/api/safe-browsing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
    });
    const postEmptyPass = postEmptyRes.status === 400;
    apiResults.push({ test: 'POST empty body', status: postEmptyRes.status, pass: postEmptyPass, body: postEmptyRes.body });
    console.log(`POST empty: status ${postEmptyRes.status}, body: ${postEmptyRes.body}`);

    // 4.4 POST invalid JSON
    const postInvalidJsonRes = await fetchUrl(`${BASE_URL}/api/safe-browsing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: 'invalid-json'
    });
    const postInvalidJsonPass = postInvalidJsonRes.status === 400;
    apiResults.push({ test: 'POST invalid JSON', status: postInvalidJsonRes.status, pass: postInvalidJsonPass, body: postInvalidJsonRes.body });
    console.log(`POST invalid JSON: status ${postInvalidJsonRes.status}, body: ${postInvalidJsonRes.body}`);

    // 4.5 POST without API secret configured
    const postUrlRes = await fetchUrl(`${BASE_URL}/api/safe-browsing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://google.com' })
    });
    const postUrlPass = postUrlRes.status === 500 && postUrlRes.body.includes('Safe Browsing is not configured');
    apiResults.push({ test: 'POST with missing secret (proper 500 error)', status: postUrlRes.status, pass: postUrlPass, body: postUrlRes.body });
    console.log(`POST with missing secret: status ${postUrlRes.status}, body: ${postUrlRes.body}`);

    // Summary
    const totalRoutePass = routeResults.filter(r => r.pass).length;
    const totalAssetPass = assetResults.filter(r => r.pass).length;
    const totalBundlePass = bundleResults.filter(r => r.pass).length;
    const totalApiPass = apiResults.filter(r => r.pass).length;

    console.log('\n=== AUDIT SUMMARY ===');
    console.log(`Routes: ${totalRoutePass}/${ROUTES.length} PASS`);
    console.log(`Static Assets: ${totalAssetPass}/${STATIC_ASSETS.length} PASS`);
    console.log(`Bundled Assets: ${totalBundlePass}/${discoveredAssets.size} PASS`);
    console.log(`API Tests: ${totalApiPass}/${apiResults.length} PASS`);
}

runAudit().catch(console.error);
