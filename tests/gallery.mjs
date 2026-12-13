import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

async function checkCentered(gallery, selector = '.caption') {
    const offset = await gallery.locator(selector).evaluate(label => {
        const image = label.getRootNode().querySelector('.photo img').getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(label);
        const text = range.getBoundingClientRect();
        return (text.left + text.right - image.left - image.right) / 2;
    });
    assert.ok(Math.abs(offset) < 1, `${selector} is ${offset}px off the photo center`);
}

export async function checkGallery(page, baseURL) {
    const gallery = page.locator('gallery-viewer');
    const photo = gallery.locator('.photo:not([aria-busy]) img');
    const next = gallery.locator('button.next');
    const counter = gallery.locator('.count');
    const iceland = baseURL + '#travel/iceland/';

    await page.goto(iceland + '1');
    await photo.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await gallery.locator('header a, header button').count(), 0);
    await checkCentered(gallery, '#album');
    await checkCentered(gallery);
    await page.setViewportSize({ width: 1440, height: 900 });
    await checkCentered(gallery);
    await page.setViewportSize({ width: 390, height: 844 });
    const frame = await gallery.locator('.frame').elementHandle();
    const caption = await gallery.locator('.caption').innerText();
    assert.ok(caption.trim());
    assert.ok((await photo.getAttribute('alt')).trim());
    assert.match(await photo.evaluate(img => img.currentSrc), /\/generated\/travel\/[^/]+-\d+\.webp$/);
    assert.equal(await photo.evaluate(img => getComputedStyle(img).objectFit), 'contain');
    assert.match(await counter.innerText(), /^1 \/ \d+$/);
    assert.ok((await photo.boundingBox()).width >= 380, 'Portrait photos should use the screen width');
    const stage = gallery.locator('.viewfinder');
    await gallery.locator('.show-edges').waitFor();
    assert.ok(await stage.evaluate(el => {
        const img = el.querySelector('img');
        const margin = (el.clientHeight - el.clientWidth * img.naturalHeight / img.naturalWidth) / 2;
        const edge = getComputedStyle(el, '::before');
        return edge.backgroundImage.includes('camera-viewfinder') && parseFloat(edge.height) <= margin;
    }), 'The painted camera markings must fit outside the photograph');

    await next.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(iceland + '2');
    await photo.waitFor();
    assert.ok(await next.evaluate(button => button.matches(':focus')));
    assert.notEqual(await gallery.locator('.caption').innerText(), caption);
    assert.match(await counter.innerText(), /^2 \/ /);
    await page.keyboard.press('ArrowRight');
    await page.waitForURL(iceland + '3');
    await gallery.locator('button.prev').tap();
    await page.waitForURL(iceland + '2');
    await photo.waitFor();

    if (page.context().browser().browserType().name() === 'chromium') {
        const session = await page.context().newCDPSession(page);
        try {
            const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
            await touch('touchStart', [{ x: 310, y: 390 }]);
            await touch('touchMove', [{ x: 90, y: 390 }]);
            await touch('touchEnd', []);
            await page.waitForURL(iceland + '3');
        } finally {
            await session.detach();
        }
    }
    assert.ok(await frame.evaluate(node => node.isConnected), 'Photo navigation should preserve the frame');
    await page.setViewportSize({ width: 844, height: 390 });
    await photo.waitFor();
    const bounds = await photo.boundingBox();
    assert.ok(bounds.height >= 300 && bounds.width >= 600, 'Landscape photo area is too small');
    assert.ok((await next.boundingBox()).x >= bounds.x + bounds.width, 'The button covers the photo');

    await page.setViewportSize({ width: 568, height: 320 });
    const { images } = JSON.parse(readFileSync('dist/generated/travel/iceland.json', 'utf8'));
    const longest = images.reduce((a, b) => a.caption.length >= b.caption.length ? a : b);
    await page.goto(iceland + (images.indexOf(longest) + 1));
    await gallery.locator('.caption').filter({ hasText: longest.caption }).waitFor();
    await photo.waitFor();
    await checkCentered(gallery);
    assert.ok(await gallery.locator('.caption').evaluate(el => el.scrollHeight <= el.clientHeight + 1),
        'A three-line caption should fit without a nested scroll');
    assert.ok((await photo.boundingBox()).height >= 230);

    await page.setViewportSize({ width: 390, height: 844 });
    const imagePattern = '**/generated/travel/*.webp';
    const block = route => route.abort();
    await page.route(imagePattern, block);
    await page.goto(baseURL + '#travel/japan/1');
    await gallery.locator('.retry').waitFor();
    await page.unroute(imagePattern, block);
    await gallery.locator('.retry').tap();
    await photo.waitFor();
    assert.ok(!await next.isVisible(), 'Single-photo albums should hide navigation');
    await page.setViewportSize({ width: 768, height: 1024 });
    await gallery.locator('.show-edges').waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 1280, height: 720 });
    await checkCentered(gallery);
    assert.ok(await gallery.locator('.frame').evaluate(el =>
        getComputedStyle(el).backgroundImage.includes('camera-viewfinder')));
    assert.equal(await stage.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
    await page.setViewportSize({ width: 390, height: 844 });
}
