import https from 'node:https';

const BASE_URL = 'https://threathawk.kumardileep5231.workers.dev';

const ROUTES = [
    { path: '/', title: 'Free Browser-Based Cybersecurity Tools | ThreatHawk', canonical: 'https://threathawk.net/' },
    { path: '/tools/password-analyzer/', title: 'Password Strength Analyzer | ThreatHawk', canonical: 'https://threathawk.net/tools/password-analyzer/' },
    { path: '/tools/url-analyzer/', title: 'URL Analyzer & Phishing Scanner | ThreatHawk', canonical: 'https://threathawk.net/tools/url-analyzer/' },
    { path: '/tools/hash-analyzer/', title: 'Cryptographic Hash Analyzer & Identifier | ThreatHawk', canonical: 'https://threathawk.net/tools/hash-analyzer/' },
    { path: '/tools/log-analyzer/', title: 'Security Log Analyzer & Threat Detector | ThreatHawk', canonical: 'https://threathawk.net/tools/log-analyzer/' },
    { path: '/tools/encoder-decoder/', title: 'Cybersecurity Data Encoder & Decoder | ThreatHawk', canonical: 'https://threathawk.net/tools/encoder-decoder/' },
    { path: '/guides/', title: 'Cybersecurity Educational Guides & Learning Hub | ThreatHawk', canonical: 'https://threathawk.net/guides/' },
    { path: '/guides/how-to-check-if-a-url-is-safe/', title: 'How to Check if a URL Is Safe: Practical Phishing & Link Safety Guide | ThreatHawk', canonical: 'https://threathawk.net/guides/how-to-check-if-a-url-is-safe/' },
    { path: '/guides/how-to-read-security-logs/', title: 'How to Read Security Logs: A Beginner\'s Guide to Threat Analysis | ThreatHawk', canonical: 'https://threathawk.net/guides/how-to-read-security-logs/' },
    { path: '/guides/md5-vs-sha1-vs-sha256-vs-sha512/', title: 'MD5 vs SHA-1 vs SHA-256 vs SHA-512: Cryptographic Hashes Compared | ThreatHawk', canonical: 'https://threathawk.net/guides/md5-vs-sha1-vs-sha256-vs-sha512/' },
    { path: '/guides/what-are-indicators-of-compromise/', title: 'What Are Indicators of Compromise (IOCs)? Types, Examples & Detection Guide | ThreatHawk', canonical: 'https://threathawk.net/guides/what-are-indicators-of-compromise/' },
    { path: '/guides/what-is-base64-encoding/', title: 'What Is Base64 Encoding? How It Works, Why It\'s Not Encryption & Security Uses | ThreatHawk', canonical: 'https://threathawk.net/guides/what-is-base64-encoding/' },
    { path: '/guides/what-is-phishing/', title: 'What Is Phishing? Types, Attack Vectors & Protection Guide | ThreatHawk', canonical: 'https://threathawk.net/guides/what-is-phishing/' },
    { path: '/guides/what-makes-a-password-strong/', title: 'What Makes a Password Strong? The Science of Entropy & Authentication Security | ThreatHawk', canonical: 'https://threathawk.net/guides/what-makes-a-password-strong/' },
    { path: '/about/', title: 'About ThreatHawk | Mission, Philosophy & Free Security Architecture', canonical: 'https://threathawk.net/about/' },
    { path: '/contact/', title: 'Contact & Vulnerability Disclosure | ThreatHawk', canonical: 'https://threathawk.net/contact/' },
    { path: '/privacy-policy/', title: 'Privacy Policy | ThreatHawk', canonical: 'https://threathawk.net/privacy-policy/' },
    { path: '/terms/', title: 'Terms of Service | ThreatHawk', canonical: 'https://threathawk.net/terms/' },
    { path: '/disclaimer/', title: 'Cybersecurity Disclaimer | ThreatHawk', canonical: 'https://threathawk.net/disclaimer/' }
];

function fetchUrl(url, options = {}) {
    return new Promise((resolve, reject) => {
        const u = new URL(url);
        const req = https.request(u, options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({
                status: res.statusCode,
                headers: res.headers,
                body: data
            }));
        });
        req.on('error', reject);
        if (options.body) req.write(options.body);
        req.end();
    });
}

async function runComprehensiveAudit() {
    console.log(`=== RUNNING COMPREHENSIVE AUDIT AGAINST ${BASE_URL} ===\n`);

    // Section 1: Route Integrity, Canonical, Meta, SEO
    console.log('--- SECTION 1: ROUTE INTEGRITY & SEO AUDIT ---');
    let routePassCount = 0;
    for (const r of ROUTES) {
        const res = await fetchUrl(`${BASE_URL}${r.path}`);
        const hasCanonical = res.body.includes(`<link rel="canonical" href="${r.canonical}">`);
        const hasTitle = res.body.includes(r.title);
        const hasMetaDesc = /<meta\s+name="description"\s+content="[^"]+"/.test(res.body);
        const hasRobots = res.body.includes('<meta name="robots" content="index, follow">');
        const hasAdSense = res.body.includes('ca-pub-2329858525106937');
        const hasGA4 = res.body.includes('G-9595S5GKM8');
        const hasClarity = res.body.includes('xsgijywudn');
        const hasImpact = res.body.includes('e664eb54-340b-4695-8b47-b7e4c23b77d4');

        const allOk = res.status === 200 && hasCanonical && hasTitle && hasMetaDesc && hasRobots && hasAdSense && hasGA4 && hasClarity && hasImpact;
        if (allOk) routePassCount++;

        console.log(`[${res.status}] ${r.path} -> ${allOk ? 'PASS' : 'FAIL'} (Canonical: ${hasCanonical}, Title: ${hasTitle}, AdSense: ${hasAdSense}, GA4: ${hasGA4})`);
    }
    console.log(`\nRoute Verification Result: ${routePassCount}/${ROUTES.length} PASS\n`);

    // Section 2: Security Headers
    console.log('--- SECTION 2: LIVE HEADERS INSPECTION ---');
    const rootRes = await fetchUrl(`${BASE_URL}/`);
    console.log('Server:', rootRes.headers['server']);
    console.log('Cache-Control:', rootRes.headers['cache-control']);
    console.log('X-Content-Type-Options:', rootRes.headers['x-content-type-options'] || 'Not Set');
    console.log('X-Frame-Options:', rootRes.headers['x-frame-options'] || 'Not Set');
    console.log('Referrer-Policy:', rootRes.headers['referrer-policy'] || 'Not Set');
    console.log('Permissions-Policy:', rootRes.headers['permissions-policy'] || 'Not Set');

    // Section 3: Safe Browsing API Matrix
    console.log('\n--- SECTION 3: SAFE BROWSING API TEST MATRIX ---');
    
    // 3.1 OPTIONS
    const opt = await fetchUrl(`${BASE_URL}/api/safe-browsing`, { method: 'OPTIONS' });
    console.log(`OPTIONS -> Status: ${opt.status} (Expected: 204), CORS: ${opt.headers['access-control-allow-origin']}`);

    // 3.2 GET
    const get = await fetchUrl(`${BASE_URL}/api/safe-browsing`, { method: 'GET' });
    console.log(`GET -> Status: ${get.status} (Expected: 405), Body: ${get.body}`);

    // 3.3 POST empty body
    const postEmpty = await fetchUrl(`${BASE_URL}/api/safe-browsing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
    });
    console.log(`POST empty {} -> Status: ${postEmpty.status} (Expected: 400), Body: ${postEmpty.body}`);

    // 3.4 POST malformed JSON
    const postMalformed = await fetchUrl(`${BASE_URL}/api/safe-browsing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"url": "malformed'
    });
    console.log(`POST malformed JSON -> Status: ${postMalformed.status} (Expected: 400), Body: ${postMalformed.body}`);

    // 3.5 POST invalid URL
    const postInvalidUrl = await fetchUrl(`${BASE_URL}/api/safe-browsing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'not-a-valid-url' })
    });
    console.log(`POST invalid URL -> Status: ${postInvalidUrl.status} (Expected: 400), Body: ${postInvalidUrl.body}`);

    // 3.6 POST valid URL (testing unconfigured secret behavior)
    const postValidUrl = await fetchUrl(`${BASE_URL}/api/safe-browsing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'https://example.com' })
    });
    console.log(`POST valid URL -> Status: ${postValidUrl.status}, Body: ${postValidUrl.body}`);
}

runComprehensiveAudit().catch(console.error);
