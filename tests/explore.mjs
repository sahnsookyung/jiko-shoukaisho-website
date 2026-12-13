import assert from 'node:assert/strict';

export async function checkExplore(browser, base) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
    page.setDefaultTimeout(8000);
    await page.addInitScript(() => {
        for (const id of ['letters', 'lens']) {
            const key = 'portfolio-' + id;
            if (!localStorage.getItem(key)) localStorage.setItem(key, 'off');
        }
    });
    await page.goto(base);
    const menu = page.locator('#explore');
    const trigger = menu.locator('summary');
    await trigger.click();
    assert.deepEqual(await menu.locator('section[aria-labelledby="profile-heading"] a').allTextContents(),
        ['Résumé', 'Projects', 'About me', 'Writing', 'Timeline']);
    assert.deepEqual(await menu.locator('section[aria-labelledby="travel-heading"] a').allTextContents(),
        ['Iceland', 'Europe', 'Japan', 'Skydiving']);
    assert.equal(await menu.locator('nav button').count(), 0);

    // Read each region's original inline fill, including the groups with several paths.
    const links = await menu.locator('[data-spot]').all();
    assert.equal(links.length, 8);
    for (const link of links) {
        const id = await link.getAttribute('data-spot');
        await link.hover();
        const target = page.locator('#' + id + '.highlight');
        await target.waitFor();
        assert.equal(await page.locator('#interactive-overlays .highlight').count(), 1);
        const ink = await target.evaluate(el => el.style.fill || el.querySelector('path').style.fill);
        assert.equal(await target.evaluate(el => el.style.getPropertyValue('--spot-ink')), ink);
        assert.equal(await link.evaluate(el => el.style.getPropertyValue('--spot-ink')), ink);
        assert.ok(await target.evaluate(el => {
            const path = el.querySelector('path') || el;
            const style = getComputedStyle(path);
            return Number(style.fillOpacity) <= .2 && style.stroke !== 'none' &&
                (el === path || style.filter === 'none');
        }), id + ' should keep the painting visible');
    }

    for (const id of ['lens', 'letters']) {
        const button = menu.locator('#' + id);
        if (id === 'lens' && !await button.isVisible()) continue;
        assert.ok(await button.getAttribute('aria-label'));
        await button.hover();
        assert.ok(await button.evaluate(el => getComputedStyle(el, '::after').content !== 'none'));
        await button.click();
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
    }
    await page.keyboard.press('Escape');
    await page.locator('.bg-char').first().waitFor();
    await page.reload();
    await trigger.click();
    assert.equal(await menu.locator('#letters').getAttribute('aria-pressed'), 'true');
    await menu.locator('#letters').click();
    await page.setViewportSize({ width: 320, height: 568 });
    const summary = await trigger.boundingBox();
    for (const button of await menu.locator('#effects button:visible').all()) {
        const box = await button.boundingBox();
        assert.ok(box.x + box.width <= summary.x || box.x >= summary.x + summary.width,
            'Effect icons must leave Explore unobstructed');
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await trigger.click();
    const point = await page.locator('#landscape').evaluate(img => {
        const box = img.getBoundingClientRect();
        return { x: box.x + 443 * box.width / 1760, y: box.y + box.height / 2 - 66 * box.width / 1760 };
    });
    await page.mouse.move(point.x, point.y);
    await page.locator('#iceland-mountains.highlight').waitFor();
    const label = page.locator('tooltip-display.visible');
    await label.waitFor();
    assert.equal(await label.locator('strong').innerText(), 'Iceland');
    assert.equal(await label.evaluate(el => el.style.getPropertyValue('--spot-ink')), 'rgb(0, 255, 255)');
    await page.mouse.click(point.x, point.y);
    await page.locator('gallery-viewer .photo img').waitFor();
    await page.locator('#viewer .close').click();
    await page.waitForURL(base);
    const region = page.locator('#iceland-mountains');
    assert.equal(await page.locator('.highlight').count(), 0);
    assert.ok(await region.evaluate(el => getComputedStyle(el).outlineStyle === 'none'));
    await page.keyboard.press('Tab');
    assert.ok(await page.locator('#interactive-overlays > :focus-visible').evaluate(el =>
        getComputedStyle(el.querySelector('path') || el).stroke !== 'none'));
    await page.close();
}
