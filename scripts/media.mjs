import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const root = 'public';
const generated = 'public/generated';
const sceneFile = 'site-component-images/inkscape_svg/main.min.interactiveLayerApplied-optimized.svg';
// The original inline SVG allowed ink outside the 1366 × 738 Inkscape page.
// Give the paint and the interactive layer the same, larger drawing area.
export const sceneWidth = 1760;
export const sceneHeight = 990;
// Both compositions share a center so the same SVG paths work on rotation.
const viewBox = height => `-176 ${383 - height / 2} ${sceneWidth} ${height}`;
export const sceneViewBox = viewBox(sceneHeight);
const portraitHeight = 2420;
const thumbnailSize = 160;
const sizes = [480, 960, 1600];
const hash = buffer => createHash('sha256').update(buffer).digest('hex').slice(0, 12);
const read = path => readFile(join(root, path), 'utf8');

// The interactive layer is the last group in this Inkscape export. Fail the build
// rather than silently publishing misaligned hotspots after an illustration change.
export function splitScene(svg, destinations, edges = '', height = sceneHeight) {
    const start = svg.search(/<g\s+id="interactive-overlays"/);
    const end = svg.lastIndexOf('</g>') + 4;
    if (start < 0 || svg.slice(end).trim() !== '</svg>' || !svg.includes('viewBox="0 0 1366 738"')) {
        throw new Error('Unexpected Inkscape scene layout. Check viewBox and interactive-overlays.');
    }
    const overlay = svg.slice(start, end);
    const ids = new Set();
    const routes = new Set();
    for (const { id, route } of destinations) {
        if (!overlay.includes(`id="${id}"`) || ids.has(id) || routes.has(route)) {
            throw new Error(`Missing or duplicate scene destination: ${id} (${route})`);
        }
        ids.add(id);
        routes.add(route);
    }
    const painting = svg.slice(0, start)
        .replace('width="1366"', `width="${sceneWidth}"`)
        .replace('height="738"', `height="${height}"`)
        .replace('viewBox="0 0 1366 738"', `viewBox="${viewBox(height)}"`);
    return { art: Buffer.from(painting + edges + '</svg>'), overlay };
}

async function sceneVariants(art, widths, files) {
    const scene = [];
    const key = hash(art);
    let master;
    for (const width of widths) {
        const url = `/generated/scene-${key}-${width}.webp`;
        const output = join(root, url);
        if (!existsSync(output)) {
            const density = 72 * Math.max(...widths) / sceneWidth;
            master ??= await sharp(art, { density }).raw().toBuffer({ resolveWithObject: true });
            await sharp(master.data, { raw: master.info }).resize(width).webp({ quality: 94 }).toFile(output);
        }
        files.add(output);
        scene.push({ url, width });
    }
    return scene;
}

async function renderArtwork(destinations, files) {
    const svg = await read(sceneFile);
    const edges = await readFile(new URL('./ink-edges.svg', import.meta.url), 'utf8');
    const wash = await readFile(new URL('./portrait-wash.svg', import.meta.url), 'utf8');
    const { art, overlay } = splitScene(svg, destinations, edges);
    const scene = await sceneVariants(art, [960, sceneWidth, 2560, sceneWidth * 2], files);
    const tall = splitScene(svg, destinations, edges + wash, portraitHeight);
    const portrait = await sceneVariants(tall.art, [960, sceneWidth], files);
    for (const name of ['book', 'scroll', 'camera-viewfinder', 'laptop-frame', 'laptop-screen-cutout']) {
        const input = await readFile(`public/site-component-images/output_svgs/min/${name}.svg`);
        const output = `${generated}/frames/${name}.webp`;
        const stamp = `${output}.sha`;
        // The original painted screen is seen through a translucent reading surface.
        const width = name === 'laptop-screen-cutout' ? 1100 : 2200;
        const key = hash(Buffer.concat([input, Buffer.from(String(width))]));
        if (!existsSync(output) || !existsSync(stamp) || await readFile(stamp, 'utf8') !== key) {
            await sharp(input).resize(width).webp({ quality: 92, alphaQuality: 100 }).toFile(output);
            await writeFile(stamp, key);
        }
        files.add(output);
    }
    return { overlay, scene, portrait };
}

async function photoVariants(photo, files) {
    const path = photo.src.replace(/^\//, '');
    if (!/^content\/travel\/[\w./ -]+\.jpe?g$/i.test(path) || path.includes('..')) {
        throw new Error(`Invalid photo path: ${path}`);
    }
    const original = join(root, path);
    const image = await readFile(original);
    const info = await sharp(image).metadata();
    const rotated = info.orientation >= 5;
    const width = rotated ? info.height : info.width;
    const height = rotated ? info.width : info.height;
    const src = '/' + path;
    let thumbnail = src;
    const variants = [];
    files.add(original);
    const key = hash(image);
    for (const size of [thumbnailSize, ...sizes].filter(size => size < width)) {
        const url = `/generated/travel/${key}-${size}.webp`;
        const output = join(root, url);
        if (!existsSync(output)) {
            await sharp(image).rotate().resize(size).webp({ quality: 82 }).toFile(output);
        }
        if (size === thumbnailSize) thumbnail = url;
        else variants.push(`${url} ${size}w`);
        files.add(output);
    }
    return { ...photo, src, thumbnail, width, height, srcset: variants.join(', ') || `${src} ${width}w` };
}

const fields = { thoughts: ['title', 'date', 'content'], events: ['year', 'title', 'description'], images: ['src', 'caption', 'alt'] };

export function validateContent(path, data) {
    const key = path.includes('/travel/') ? 'images' : path.includes('/thoughts/') ? 'thoughts' : 'events';
    if (path.endsWith('about.json')) {
        if (!Array.isArray(data.text) || !data.text.length || data.text.some(t => typeof t !== 'string')) {
            throw new Error(`${path}: expected paragraphs`);
        }
        return;
    }
    if (!Array.isArray(data[key]) || !data[key].length) throw new Error(`${path}: missing ${key}`);
    for (const [index, entry] of data[key].entries()) {
        for (const field of fields[key]) {
            if (typeof entry[field] !== 'string' || !entry[field].trim()) {
                throw new Error(`${path}: missing ${key}[${index}].${field}`);
            }
        }
    }
}

export async function prepareMedia(destinations) {
    await mkdir(`${generated}/frames`, { recursive: true });
    await mkdir(`${generated}/travel`, { recursive: true });
    const files = new Set([
        'public/fonts/archivo/OFL.txt', 'public/fonts/archivo/archivo-latin-variable.woff2',
        'public/fonts/water-brush/OFL.txt', 'public/fonts/water-brush/explore.woff2',
        'public/fonts/poiret-one/OFL.txt', 'public/fonts/poiret-one/latin.woff2',
        'public/fonts/marck-script/OFL.txt', 'public/fonts/marck-script/latin.woff2',
        'public/fonts/bilbo-swash-caps/OFL.txt', 'public/fonts/bilbo-swash-caps/latin.woff2',
        'public/fonts/source-sans-3/OFL.txt', 'public/fonts/source-sans-3/latin-variable.woff2',
    ]);
    const artwork = await renderArtwork(destinations, files);
    for (const cfg of destinations) {
        const path = cfg.type === 'gallery' ? `/content/${cfg.route}/index.json` : cfg.contentPath;
        const data = JSON.parse(await read(path));
        files.add(join(root, path));
        if (cfg.type === 'resume') {
            files.add(join(root, decodeURI(data.pdfUrl)));
            continue;
        }
        validateContent(path, data);
        if (cfg.type !== 'gallery') continue;
        // Keep peak memory bounded on small CI runners.
        const images = [];
        for (const photo of data.images) images.push(await photoVariants(photo, files));
        const manifest = join(root, cfg.contentPath);
        await writeFile(manifest, JSON.stringify({ images }));
        files.add(manifest);
    }
    return { ...artwork, files };
}

// Preserve the original full-resolution downloads, but leave unpublished photos,
// SVG experiments, generators and stale cached sizes out of the deployment.
export async function publishMedia(files, directory) {
    for (const file of files) {
        const destination = join(directory, relative(root, file));
        await mkdir(dirname(destination), { recursive: true });
        await copyFile(file, destination);
    }
}
