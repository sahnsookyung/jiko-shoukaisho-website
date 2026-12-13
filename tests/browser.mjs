import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';
import { preview } from 'vite';
import { checkGallery } from './gallery.mjs';
import { checkReading } from './reading.mjs';
import { checkExplore } from './explore.mjs';

const server = await preview({ configFile: false, preview: { host: '127.0.0.1', port: 0 } });
const base = server.resolvedUrls.local[0];
const { sections } = JSON.parse(readFileSync('dist/content/resume.json', 'utf8'));
const projects = sections.find(section => section.kind === 'projects').items;
const mobile = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

async function checkFraming(page, viewport) {
    await page.setViewportSize(viewport);
    await page.waitForFunction(() => {
        const img = document.querySelector('#landscape');
        return img.complete && img.naturalWidth > 0 &&
            (img.naturalHeight > img.naturalWidth) === matchMedia('(orientation: portrait)').matches;
    });
    // Hit-test known points in the painting independently of the SVG transform.
    const missed = await page.locator('#landscape').evaluate(img => {
        const frame = img.getBoundingClientRect();
        const scale = frame.width / 1760;
        const points = {
            laptop: [530, 611], person: [711, 432], philosopher: [1195, 553], scroll: [849, 635],
            'iceland-mountains': [267, 317], europe: [543, 437], japan: [1167, 371], 'plane-skydiver': [1020, 123],
        };
        return Object.entries(points).filter(([id, [x, y]]) => {
            const hit = document.elementFromPoint(frame.x + (x + 176) * scale,
                frame.y + frame.height / 2 + (y - 383) * scale);
            return hit?.closest('[role=button]')?.id !== id;
        });
    });
    assert.deepEqual(missed, []);
}

async function checkScene(page) {
    await page.goto(base);
    await page.locator('.scene.hint').waitFor();
    assert.equal(await page.locator('#interactive-overlays > [role=button][tabindex="0"]').count(), 8);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await page.locator('summary').tap();
    assert.equal(await page.locator('.hint').count(), 0);
    await page.locator('[data-spot="iceland-mountains"]').tap();
    await page.locator('gallery-viewer .photo img').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForURL(base);
    await page.locator('summary:focus').waitFor();
    assert.equal(await page.evaluate(async () => (await document.fonts.load('32px "Water Brush"', 'Explore'))[0]?.status), 'loaded');
    // Reach just beyond each narrow silhouette on the 390px canvas.
    for (const [id, dx, dy, route] of [['philosopher', 20, 0, 'writing'], ['scroll', 0, 20, 'timeline']]) {
        const box = await page.locator('#' + id).boundingBox();
        await page.touchscreen.tap(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy);
        await page.waitForURL(base + '#' + route);
        await page.locator('#viewer .close').tap();
        await page.waitForURL(base);
    }
    await checkFraming(page, { width: 844, height: 390 });
    await checkFraming(page, mobile.viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await page.locator('#laptop[role=button]').waitFor();
    assert.equal(await page.locator('.bg-char, .hint').count(), 0);
    await page.locator('#laptop').focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(base + '#resume');
    const reader = page.locator('laptop-viewer article.resume');
    await reader.waitFor();
    assert.ok(await reader.evaluate(el => getComputedStyle(el.parentElement, '::before')
        .backgroundImage.includes('laptop-screen-cutout')));
    await reader.locator('a[href="/resume/"]').tap();
    await page.waitForURL(base + 'resume/');
    await page.locator('#main-content h1').waitFor();
    await page.setViewportSize({ width: 320, height: 568 });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    for (const [selector, min] of [['.entry-period', 14], ['.highlights li', 16], ['.project-description', 16]]) {
        assert.ok(await page.locator(selector).first().evaluate((el, size) =>
            parseFloat(getComputedStyle(el).fontSize) >= size, min), selector);
    }
    await page.setViewportSize(mobile.viewport);
    await page.goto(base + 'resume/#project-points-api-pos-demo');
    await page.locator('#project-points-api-pos-demo[open]').waitFor();
    assert.equal(await page.locator('.project').count(), projects.length);
    await page.locator('.project-toggle').click();
    assert.equal(await page.locator('.project[open]').count(), projects.length);
}

async function checkLaptop(page) {
    const screen = page.locator('laptop-viewer article.resume');
    await screen.locator('a[href="/resume/"]').waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await screen.locator('a[download]').count(), 1);
    assert.equal(await screen.locator('.profiles a').count(), 2);
    assert.deepEqual(await screen.locator('section h3').allTextContents(), sections.map(section => section.title));
    assert.equal(await screen.locator('a[href^="/resume/#project-"]').count(), projects.length);
    assert.ok(await screen.evaluate(el => {
        const wrap = el.parentElement;
        return getComputedStyle(wrap).backgroundImage.includes('laptop-screen-cutout') &&
            getComputedStyle(wrap, '::after').backgroundImage.includes('laptop-frame');
    }));
    for (const [width, height, colorScheme] of [[1440, 900, 'light'], [1280, 720, 'dark'], [900, 600, 'light']]) {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ colorScheme });
        assert.ok(await screen.evaluate(el => el.scrollHeight > el.clientHeight &&
            el.scrollWidth <= el.clientWidth), `Résumé should scroll vertically at ${width}×${height}`);
        assert.ok(await screen.locator('section p').first().evaluate(el => {
            const style = getComputedStyle(el);
            return parseFloat(style.fontSize) >= 18 && parseFloat(style.lineHeight) >= 1.5 * parseFloat(style.fontSize);
        }));
        assert.ok(await screen.locator('section').evaluateAll(items => items.every((item, i) =>
            !i || items[i - 1].getBoundingClientRect().bottom <= item.getBoundingClientRect().top)));
    }
    await screen.locator('a[href="/resume/#projects"]').focus();
    assert.ok(await screen.evaluate(el => el.scrollTop > 0 && el.scrollWidth <= el.clientWidth));
    await page.setViewportSize({ width: 1440, height: 900 });
}

async function checkDesktop(browser) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(8000);
    await page.goto(base);
    await checkFraming(page, page.viewportSize());
    await page.locator('#laptop[role=button]').focus();
    await page.keyboard.press('Enter');
    await checkLaptop(page);
    await page.keyboard.press('Escape');
    await page.locator('#laptop:focus').waitFor();
    await page.locator('#person').click();
    await page.locator('laptop-viewer h2').waitFor();
    await page.setViewportSize(mobile.viewport);
    const about = page.locator('laptop-viewer article.about');
    const close = await page.locator('#viewer .close').boundingBox();
    assert.ok((await about.boundingBox()).y >= close.y + close.height, 'Close must stay above scrolling text');
    await about.locator('.profiles a').last().focus();
    assert.ok(await about.evaluate(el => el.scrollTop > 0 && el.scrollWidth <= el.clientWidth));
    await page.goBack();
    await page.locator('dialog').waitFor({ state: 'hidden' });
    await page.close();

    const fallback = await browser.newPage({ javaScriptEnabled: false });
    await fallback.goto(base);
    await fallback.locator('summary').click();
    await fallback.locator('[data-spot=laptop]').click();
    assert.ok((await fallback.locator('h1').innerText()).includes('Soo Kyung'));
    await fallback.close();
}

try {
    for (const engine of [chromium, webkit]) {
        const browser = await engine.launch();
        try {
            const page = await browser.newPage({ ...mobile, colorScheme: 'dark' });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.setDefaultTimeout(8000);
            await checkScene(page);
            await checkGallery(page, base);
            const colors = () => page.locator('.gallery').evaluate(el => getComputedStyle(el).backgroundColor);
            const dark = await colors();
            await page.emulateMedia({ colorScheme: 'light' });
            assert.notEqual(await colors(), dark);
            await checkReading(page, base);
            await checkDesktop(browser);
            await checkExplore(browser, base);
            assert.deepEqual(errors, []);
            console.log(engine.name(), 'passed scene, modal, gallery, writing, timeline and résumé checks');
        } finally {
            await browser.close();
        }
    }
} finally {
    await server.close();
}
