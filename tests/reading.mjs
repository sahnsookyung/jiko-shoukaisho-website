import assert from 'node:assert/strict';

export async function checkReading(page, baseURL) {
    const initial = page.viewportSize();
    const phone = { width: 390, height: 844 };
    const desktop = { width: 1440, height: 900 };
    const book = page.locator('#viewer[open] thought-viewer');
    const content = book.locator('.content');
    const next = book.locator('button.next');

    await page.setViewportSize(desktop);
    await page.goto(baseURL + '#writing');
    await next.waitFor();
    await page.evaluate(() => document.fonts.ready);
    await next.focus();
    const seen = new Set();
    for (;;) {
        // CSS columns can leave text in the DOM while translating it entirely off the paper.
        const visible = await content.evaluate(view => {
            const bounds = view.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(view.querySelector('article'));
            return [...range.getClientRects()].some(rect =>
                rect.right > bounds.left && rect.left < bounds.right && rect.width > 0 &&
                rect.bottom > bounds.top && rect.top < bounds.bottom && rect.height > 0);
        });
        const position = await book.locator('.count').innerText();
        assert.ok(visible, 'Blank spread at ' + position);
        assert.ok(!seen.has(position), 'Pagination stalled at ' + position);
        seen.add(position);
        if (await next.isDisabled()) break;
        await page.keyboard.press('ArrowRight');
    }
    assert.ok(seen.size > 1, 'Long essays should paginate');
    assert.ok(await book.locator('button.prev').evaluate(button => button.matches(':focus')));

    const title = await book.locator('h2').innerText();
    for (const size of [phone, { width: 844, height: 390 }]) {
        await page.setViewportSize(size);
        await book.locator('.context').waitFor();
        assert.ok(await book.locator('.wrap').evaluate(el =>
            getComputedStyle(el, '::before').backgroundImage.includes('book.webp')));
        assert.equal(await book.locator('h2').innerText(), title);
        assert.equal(await book.locator('article').evaluate(el => getComputedStyle(el).columnCount), 'auto');
        const bounds = await content.boundingBox();
        assert.ok(bounds.y + bounds.height <= (await next.boundingBox()).y, 'Essay controls cover the text');
        assert.ok(await content.evaluate(el => el.scrollHeight > el.clientHeight), 'The essay should scroll');
    }

    await page.setViewportSize(desktop);
    await page.goto(baseURL + '#timeline');
    const timeline = page.locator('#viewer[open] timeline-viewer');
    const viewport = timeline.locator('.content-area');
    await timeline.locator('button.next:enabled').waitFor();
    await page.keyboard.press('ArrowRight');
    await timeline.locator('button.prev:enabled').waitFor();
    await page.setViewportSize(phone);
    await timeline.locator('.context').waitFor();
    assert.ok(await timeline.locator('.wrap').evaluate(el =>
        getComputedStyle(el, '::before').backgroundImage.includes('scroll.webp')));
    assert.ok(await viewport.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight > el.clientHeight));
    const bottom = await viewport.evaluate(el => {
        el.scrollTop = el.scrollHeight;
        return el.querySelector('li:last-child .desc').getBoundingClientRect().bottom;
    });
    assert.ok(bottom <= phone.height, 'The end of the timeline is clipped');
    if (initial) await page.setViewportSize(initial);
}
