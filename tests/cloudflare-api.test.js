import { test } from 'node:test';
import assert from 'node:assert/strict';

// Import the API route handlers directly from the source
import { POST, OPTIONS, ALL } from '../src/pages/api/safe-browsing.ts';

test('Cloudflare API - OPTIONS returns 204 with CORS headers', async () => {
    const res = await OPTIONS();
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
    assert.ok(res.headers.get('Access-Control-Allow-Headers'));
});

test('Cloudflare API - Non-POST methods return 405 Method Not Allowed', async () => {
    const req = new Request('http://localhost/api/safe-browsing', { method: 'GET' });
    const res = await ALL({ request: req });
    assert.equal(res.status, 405);
    const body = await res.json();
    assert.equal(body.error, 'Method not allowed. Use POST.');
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res.headers.get('Allow'), 'POST, OPTIONS');
});

test('Cloudflare API - POST with empty body returns 400 Bad Request', async () => {
    const req = new Request('http://localhost/api/safe-browsing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
    });

    const res = await POST({ request: req, locals: {} });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'A URL is required.');
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('Cloudflare API - POST with unsupported protocol returns 400 Bad Request', async () => {
    const req = new Request('http://localhost/api/safe-browsing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: 'javascript:alert(1)' })
    });

    const res = await POST({ request: req, locals: {} });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'Only http, https, and ftp protocols are supported.');
});

test('Cloudflare API - POST with oversized URL returns 400 Bad Request', async () => {
    const oversizedUrl = 'https://example.com/' + 'a'.repeat(2050);
    const req = new Request('http://localhost/api/safe-browsing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: oversizedUrl })
    });

    const res = await POST({ request: req, locals: {} });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error, 'URL exceeds maximum permitted length (2048 characters).');
});

test('Cloudflare API - POST with missing API key returns 500 configuration error', async () => {
    const originalKey = process.env.SAFE_BROWSING_API_KEY;
    delete process.env.SAFE_BROWSING_API_KEY;

    try {
        const req = new Request('http://localhost/api/safe-browsing', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: 'https://example.com' })
        });

        const res = await POST({ request: req, locals: { runtime: { env: {} } } });
        assert.equal(res.status, 500);
        const body = await res.json();
        assert.equal(body.error, 'Safe Browsing is not configured.');
    } finally {
        if (originalKey) process.env.SAFE_BROWSING_API_KEY = originalKey;
    }
});
