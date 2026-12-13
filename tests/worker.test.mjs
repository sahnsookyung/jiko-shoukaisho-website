import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../src/worker.ts';

function checkHeaders(response) {
    const headers = response.headers;
    assert.match(headers.get('Content-Security-Policy'), /default-src 'self'/);
    assert.equal(headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
    assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(headers.get('X-Frame-Options'), 'DENY');
    assert.ok(headers.has('Strict-Transport-Security'));
    assert.ok(headers.has('Permissions-Policy'));
}

test('JobScout redirects preserve the requested path and query', async () => {
    for (const [path, expected] of [
        ['/jobscout', '/'],
        ['/jobscout/', '/'],
        ['/jobscout/listings/42?role=front%20end&open=1', '/listings/42?role=front%20end&open=1'],
    ]) {
        const response = await worker.fetch(new Request('https://sookyungahn.com' + path), {});
        assert.equal(response.status, 307);
        assert.equal(response.headers.get('Location'), 'https://jobscout.sookyungahn.com' + expected);
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
        checkHeaders(response);
    }
});

test('JobScout accepts a configured host and allows HTTP between local development servers', async () => {
    for (const [origin, target] of [
        ['https://example.com', 'https://jobs.example.com'],
        ['http://localhost:3000', 'http://127.0.0.1:5000'],
    ]) {
        const response = await worker.fetch(new Request(origin + '/jobscout/search?q=java'), { JOBSCOUT_URL: target });
        assert.equal(response.status, 307);
        assert.equal(response.headers.get('Location'), target + '/search?q=java');
    }
});

test('invalid JobScout configuration produces an uncached service error', async () => {
    for (const target of ['', 'not a URL', 'https://sookyungahn.com', 'http://jobs.example.com']) {
        const response = await worker.fetch(new Request('https://sookyungahn.com/jobscout'), { JOBSCOUT_URL: target });
        assert.equal(response.status, 503);
        assert.ok(!response.headers.has('Location'));
        assert.equal(response.headers.get('Cache-Control'), 'no-store');
        checkHeaders(response);
    }
});

test('other paths preserve the static response body, status and cache headers', async () => {
    for (const path of ['/', '/resume/', '/jobscouts', '/generated/example.webp', '/missing']) {
        const request = new Request('https://sookyungahn.com' + path);
        const status = path === '/missing' ? 404 : 200;
        const response = await worker.fetch(request, {
            ASSETS: {
                async fetch(received) {
                    assert.equal(received, request);
                    return new Response(path, { status, headers: { 'Cache-Control': 'max-age=60' } });
                },
            },
        });
        assert.equal(response.status, status);
        assert.equal(await response.text(), path);
        assert.equal(response.headers.get('Cache-Control'), 'max-age=60');
        checkHeaders(response);
    }
});
