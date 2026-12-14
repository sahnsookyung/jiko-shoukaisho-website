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
    const strip = gallery.locator('.filmstrip');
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
    assert.ok(!await strip.isVisible());
    await checkCentered(gallery);
    assert.ok(await gallery.locator('.caption').evaluate(el => {
        const paper = getComputedStyle(el.parentElement);
        const caption = getComputedStyle(el);
        return paper.backgroundColor !== 'rgba(0, 0, 0, 0)' && paper.colorScheme.includes('light')
            && parseFloat(caption.fontSize) >= 22;
    }), 'The desktop caption should be large and stay on the light camera paper in dark mode');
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
        const gap = margin - parseFloat(edge.height);
        return edge.backgroundImage.includes('camera-viewfinder') && gap >= 0 && gap < el.clientWidth * .02;
    }), 'The painted markings should hug the photo without covering it');

    const firstButtonY = (await next.boundingBox()).y;
    const selected = strip.locator('[aria-current="true"]');
    await selected.locator('img[src]').waitFor();
    assert.match(await selected.locator('img').getAttribute('src'), /-160\.webp$/);
    assert.equal(await strip.locator('button:last-child img[src]').count(), 0, 'Do not load distant previews');
    await strip.locator('button').nth(3).tap();
    await page.waitForURL(iceland + '4');
    await photo.waitFor();
    assert.match(await selected.getAttribute('aria-label'), /^Photo 4\./);
    await selected.focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForURL(iceland + '5');
    assert.ok(await selected.evaluate(el => el.matches(':focus')));
    await strip.locator('button').first().tap();
    await page.waitForURL(iceland + '1');
    await photo.waitFor();

    await next.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(iceland + '2');
    await photo.waitFor();
    assert.ok(await next.evaluate(button => button.matches(':focus')));
    assert.notEqual(await gallery.locator('.caption').innerText(), caption);
    assert.equal((await next.boundingBox()).y, firstButtonY);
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
    assert.ok(!await strip.isVisible());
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

    await page.setViewportSize({ width: 900, height: 600 });
    await checkCentered(gallery);
    assert.ok(await gallery.locator('.caption').evaluate(el => {
        const bounds = el.getBoundingClientRect();
        const frame = el.parentElement.querySelector('.frame').getBoundingClientRect();
        const controls = el.parentElement.querySelector('.controls').getBoundingClientRect();
        return parseFloat(getComputedStyle(el).fontSize) >= 18 && el.scrollHeight <= el.clientHeight + 1
            && bounds.top >= frame.bottom && bounds.right <= controls.left && bounds.bottom <= innerHeight;
    }), 'Long captions should fit below the artwork and clear the buttons on small laptops');

    await page.setViewportSize({ width: 320, height: 568 });
    assert.ok(!await strip.isVisible());
    await page.setViewportSize({ width: 390, height: 844 });
    await selected.locator('img[src]').waitFor();
    assert.ok(await selected.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth;
    }), 'Rotating back to portrait should reveal the selected preview');
    assert.equal((await next.boundingBox()).y, firstButtonY);
    const imagePattern = '**/generated/travel/*.webp';
    const block = route => route.abort();
    await page.route(imagePattern, block);
    await page.goto(baseURL + '#travel/japan/1');
    await gallery.locator('.retry').waitFor();
    await page.unroute(imagePattern, block);
    await gallery.locator('.retry').tap();
    await photo.waitFor();
    assert.ok(!await next.isVisible(), 'Single-photo albums should hide navigation');
    assert.ok(!await strip.isVisible());
    await page.setViewportSize({ width: 768, height: 1024 });
    await gallery.locator('.show-edges').waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 1280, height: 720 });
    await checkCentered(gallery);
    assert.ok(await gallery.locator('.frame').evaluate(el =>
        getComputedStyle(el).backgroundImage.includes('camera-viewfinder')));
    assert.equal(await stage.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
    await page.setViewportSize({ width: 390, height: 844 });
}
