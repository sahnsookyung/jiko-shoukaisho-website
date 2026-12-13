import { readFileSync } from 'node:fs';
import { escapeHtml as escape } from '../utils/string-utils.js';
import { sceneHeight, sceneViewBox, sceneWidth } from './media.mjs';

export function renderHome(html, destinations, { overlay, scene, portrait }) {
    if (!html.includes('<!-- scene -->')) return html;
    const profile = JSON.parse(readFileSync('public/content/resume.json', 'utf8'));
    const lid = overlay.match(/<path[^>]+id="laptop"[^>]+\sd="([^"]+)"/)?.[1];
    if (!lid) throw new Error("Laptop outline is missing from the painting");
    const groups = { profile: [], travel: [] };
    for (const item of destinations) {
        const url = item.type === 'resume' ? '/resume/' : '#' + item.route;
        const links = item.type === 'gallery' ? groups.travel : groups.profile;
        links.push(`<a href="${url}" data-spot="${item.id}">${escape(item.label)}</a>`);
        if (item.type === 'resume') links.push('<a href="/resume/#projects">Projects</a>');
    }
    const socials = profile.links.map(link =>
        `<a href="${escape(link.url)}" target="_blank" rel="noopener noreferrer">${escape(link.platform)} ↗</a>`
    );
    const srcset = assets => assets.map(asset => `${asset.url} ${asset.width}w`).join(', ');
    return html
        .replaceAll('%%name%%', () => escape(profile.name))
        .replaceAll('%%role%%', () => escape(profile.title))
        .replace('%%cover%%', scene[1].url)
        .replace('<!-- profile -->', () => groups.profile.join('\n'))
        .replace('<!-- travel -->', () => groups.travel.join('\n'))
        .replace('<!-- socials -->', () => socials.join('\n'))
        .replace('<!-- scene -->', () => `
            <picture>
                <source media="(orientation: portrait)" srcset="${srcset(portrait)}" sizes="150vw">
                <img id="landscape" src="${scene[1].url}" srcset="${srcset(scene)}" sizes="min(120vw, 205vh)"
                    width="${sceneWidth}" height="${sceneHeight}" alt="A scholar at a table with a laptop and scroll, surrounded by mountains, castles and a skydiver." fetchpriority="high">
            </picture>
            <svg id="main-svg-object" viewBox="${sceneViewBox}" aria-label="Explore the painting" role="group">
                <defs>
                    <linearGradient id="mountain-wash" x2="1">
                        <stop stop-color="#00ffff" stop-opacity="0"/>
                        <stop offset=".1" stop-color="#00ffff"/>
                    </linearGradient>
                    <linearGradient id="reflection" x1="0" x2="1" y1=".3" y2="0">
                        <stop stop-color="#ffe299" stop-opacity="0"/>
                        <stop offset=".5" stop-color="#fff0ac"/>
                        <stop offset="1" stop-color="#ffd47e" stop-opacity="0"/>
                    </linearGradient>
                    <path id="lid-outline" d="${lid}"/>
                    <clipPath id="lid"><use href="#lid-outline"/></clipPath>
                </defs>
                ${overlay}
                <g id="light" aria-hidden="true" pointer-events="none" transform="${overlay.match(/transform="([^"]+)"/)[1]}">
                    <use class="rim" href="#lid-outline"/>
                    <g clip-path="url(#lid)">
                        <rect class="glint" x="540" y="465" width="135" height="220" fill="url(#reflection)"/>
                    </g>
                </g>
            </svg>`);
}
