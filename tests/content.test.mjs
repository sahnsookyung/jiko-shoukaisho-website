import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { destinations, getContentConfig, parseRoute } from '../config/content-map.ts';
import { prepareMedia, publishMedia, splitScene, validateContent } from '../scripts/media.mjs';
import { renderHome } from '../scripts/render-home.mjs';
import { renderResumePage, validateResume } from '../scripts/render-resume.mjs';

const text = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(text(path));
const sceneFile = 'public/site-component-images/inkscape_svg/main.min.interactiveLayerApplied-optimized.svg';
const resume = json('public/content/resume.json');
const albums = destinations.filter(item => item.type === 'gallery');

test('home keeps every scene destination, work link and profile available in the HTML', () => {
    const { art, overlay } = splitScene(text(sceneFile), destinations);
    assert.ok(!art.includes('interactive-overlays'));
    const scene = [960, 1760].map(width => ({ width, url: `/generated/scene-${width}.webp` }));
    const portrait = [{ width: 960, url: '/generated/portrait-960.webp' }];
    const html = renderHome(text('index.html'), destinations, { overlay, scene, portrait });

    assert.ok(html.includes(resume.name));
    assert.ok(html.includes(resume.title));
    assert.ok(html.includes('href="/resume/"'));
    assert.ok(html.includes('href="/resume/#projects"'));
    assert.ok(html.includes(overlay));
    const viewBox = art.toString().match(/viewBox="[^"]+"/)[0];
    assert.ok(html.includes(`id="main-svg-object" ${viewBox}`));
    assert.ok(!html.includes('feTurbulence'));
    for (const { url, width } of [...scene, ...portrait]) assert.ok(html.includes(`${url} ${width}w`));
    for (const { url } of resume.links) assert.ok(html.includes(`href="${url}"`));
    for (const item of destinations) {
        assert.equal(getContentConfig(item.id), item);
        assert.deepEqual(parseRoute('#' + item.route), { cfg: item, index: 0 });
        assert.ok(html.includes(`data-spot="${item.id}"`), item.id);
        if (item.type !== 'resume') assert.ok(html.includes(`href="#${item.route}"`), item.route);
    }
});

test('paint beyond each side of the original page survives export', async () => {
    const { art } = splitScene(text(sceneFile), destinations);
    const { data, info } = await sharp(art).extractChannel('alpha').raw().toBuffer({ resolveWithObject: true });
    const [x, y, width, height] = art.toString().match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    assert.deepEqual([info.width, info.height], [width, height]);
    const alpha = (u, v) => data[(v - y) * width + u - x];
    assert.equal(alpha(x, y), 0, 'the corner should show the page background');
    for (const [u, v] of [[-50, 380], [1200, -20], [1380, 80], [200, 760]]) {
        assert.ok(alpha(u, v) > 0, `missing brushwork at ${u}, ${v}`);
    }
});

test('missing artwork or duplicate routes fail before publishing misaligned controls', () => {
    const svg = text(sceneFile);
    const [first, second] = destinations;
    assert.throws(() => splitScene(svg.replace('1366 738', '1200 700'), destinations), /viewBox/);
    assert.throws(() => splitScene(svg, [{ ...first, id: 'missing-region' }]), /missing-region/);
    assert.throws(() => splitScene(svg, [first, { ...second, route: first.route }]), /duplicate/);
});

test('gallery fragments are one-based and resolve to the correct zero-based image', () => {
    for (const cfg of albums) {
        assert.deepEqual(parseRoute(`#${cfg.route}/2`), { cfg, index: 1 });
        for (const suffix of ['0', '-1', '1.5', 'abc', '2/3', '']) {
            assert.equal(parseRoute(`#${cfg.route}/${suffix}`), undefined);
        }
    }
    assert.equal(parseRoute('#about/1'), undefined);
    assert.equal(parseRoute('#missing'), undefined);
});

test('all authored content and linked files exist, including originals and the résumé PDF', () => {
    for (const cfg of destinations) {
        if (cfg.type === 'resume') continue;
        const path = cfg.type === 'gallery' ? `/content/${cfg.route}/index.json` : cfg.contentPath;
        const data = json(join('public', path));
        validateContent(path, data);
        for (const image of data.images ?? []) {
            assert.ok(statSync(join('public', image.src)).isFile(), image.src);
        }
    }
    validateResume(resume);
    const pdf = readFileSync(join('public', decodeURI(resume.pdfUrl)));
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.equal(pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length, 2);
});

test('invalid content fails with the affected path or field', () => {
    assert.throws(() => validateContent('/content/about.json', { text: 'Paragraph' }), /about.json/);
    assert.throws(() => validateContent('/content/timeline.json', { events: [] }), /events/);
    assert.throws(() => validateContent('/content/thoughts/index.json', {
        thoughts: [{ title: 'Essay', date: 'Jan 2026', content: ' ' }],
    }), /thoughts\[0\].content/);
    assert.throws(() => validateContent('/content/travel/test/index.json', {
        images: [{ src: 'photo.jpg', caption: 'Caption' }],
    }), /images\[0\].alt/);
});

test('résumé HTML is readable with JavaScript disabled and preserves public permalinks', () => {
    const html = renderResumePage(text('resume/index.html'));
    assert.ok(html.includes(`<h1>${resume.name}</h1>`));
    assert.ok(html.includes(`href="${encodeURI(resume.pdfUrl)}"`));
    assert.ok(!html.includes('<!-- resume-content -->'));
    assert.ok(!html.includes('mailto:'));
    for (const section of resume.sections) {
        if (section.kind === 'summary') continue;
        assert.ok(html.includes(`href="#${section.id}"`));
        assert.ok(html.includes(`id="${section.id}"`));
    }
    const projects = resume.sections.find(s => s.kind === 'projects').items;
    assert.equal(html.match(/<details\b/g)?.length, projects.length);
    assert.equal(html.match(/data-featured/g)?.length, projects.filter(p => p.featured).length);
    for (const item of projects) assert.ok(html.includes(`id="project-${item.id}"`));
    assert.ok(html.includes('id="project-jobscout"'));
    assert.ok(html.includes('id="project-points-api-pos-demo"'));
    assert.ok(html.includes('id="project-portfolio-personal-website-sookyungahn-com"'));
});

test('résumé validation distinguishes display labels from IDs and rejects bad links or duplicate IDs', () => {
    const data = structuredClone(resume);
    const section = data.sections.find(s => s.kind === 'projects');
    section.title = 'Selected work';
    validateResume(data);
    const [first, second] = section.items;
    first.links[0].href = 'not a URL';
    assert.throws(() => validateResume(data), /links\[0\].href/);
    first.links[0].href = 'https://example.com/';
    second.id = first.id;
    assert.throws(() => validateResume(data), /items\[1\].id/);
});

test('media pipeline sizes photos, preserves the original and publishes only referenced files', async () => {
    // Run the real build helpers on a tiny isolated portfolio, never the author’s public/ tree.
    const previous = process.cwd();
    const dir = mkdtempSync(join(tmpdir(), 'portfolio-media-'));
    try {
        process.chdir(dir);
        const path = 'public/content/travel/test';
        const frames = 'public/site-component-images/output_svgs/min';
        for (const folder of [path, frames, 'public/site-component-images/inkscape_svg']) {
            mkdirSync(folder, { recursive: true });
        }
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1366" height="738" viewBox="0 0 1366 738">';
        writeFileSync(sceneFile, svg + '<g id="interactive-overlays"><path id="trip" d="M0 0h10v10z"/></g></svg>');
        for (const frame of ['book', 'scroll', 'laptop-frame', 'laptop-screen-cutout', 'camera-viewfinder']) {
            writeFileSync(`${frames}/${frame}.svg`, svg + '</svg>');
        }
        cpSync(join(previous, 'public/fonts'), 'public/fonts', { recursive: true });
        const cfg = { type: 'gallery', route: 'travel/test', id: 'trip', contentPath: '/generated/travel/test.json' };
        const photo = { src: 'content/travel/test/photo.jpg', caption: 'Scene', alt: 'Sunlit coast' };
        const manifest = path + '/index.json';
        writeFileSync(manifest, JSON.stringify({ images: [photo] }));
        writeFileSync(path + '/unpublished.jpg', 'excluded');
        await sharp({ create: { width: 1024, height: 512, channels: 3, background: '#feb' } })
            .jpeg().toFile('public/' + photo.src);

        const media = await prepareMedia([cfg]);
        await publishMedia(media.files, 'output');
        const [image] = json('output' + cfg.contentPath).images;
        assert.deepEqual([image.width, image.height, image.alt, image.caption], [1024, 512, photo.alt, photo.caption]);
        assert.equal(image.src, '/' + photo.src);
        const thumbnail = await sharp('output' + image.thumbnail).metadata();
        assert.deepEqual([thumbnail.format, thumbnail.width, thumbnail.height], ['webp', 160, 80]);
        assert.deepEqual(readFileSync('output' + image.src), readFileSync('public/' + photo.src));
        assert.ok(!existsSync('output/content/travel/test/unpublished.jpg'));
        assert.ok(!existsSync('output/site-component-images'));
        const variants = image.srcset.split(', ').map(entry => entry.split(' '));
        assert.deepEqual(variants.map(([, size]) => size), ['480w', '960w']);
        for (const [url, size] of variants) {
            const info = await sharp('output' + url).metadata();
            assert.equal(info.format, 'webp');
            assert.equal(info.width + 'w', size);
        }
        writeFileSync(manifest, JSON.stringify({ images: [{ ...photo, src: 'content/travel/test/missing.jpg' }] }));
        await assert.rejects(prepareMedia([cfg]), /missing.jpg/);
    } finally {
        process.chdir(previous);
        rmSync(dir, { recursive: true, force: true });
    }
});
