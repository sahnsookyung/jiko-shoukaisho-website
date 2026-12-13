import { readFileSync } from 'node:fs';
import { escapeHtml as escape } from '../utils/string-utils.js';

const kinds = ['summary', 'experience', 'education', 'skills', 'projects'];
const isText = value => typeof value === 'string' && value.trim().length > 0;
const textList = value => Array.isArray(value) && value.every(isText);

function requireField(condition, field) {
    if (!condition) throw new Error(`Invalid or missing field in public/content/resume.json: ${field}`);
}

function validateLinks(links, path, label, url) {
    requireField(Array.isArray(links), path);
    links.forEach((link, index) => {
        requireField(isText(link?.[label]), `${path}[${index}].${label}`);
        const href = link[url];
        requireField(isText(href) && URL.canParse(href) && new URL(href).protocol === 'https:',
            `${path}[${index}].${url}`);
    });
}

export function validateResume(data) {
    requireField(data && typeof data === 'object', 'resume');
    requireField(isText(data.name), 'name');
    requireField(isText(data.title), 'title');
    requireField(/^\/content\/[^/\\]+\.pdf$/.test(data.pdfUrl), 'pdfUrl');
    validateLinks(data.links, 'links', 'platform', 'url');

    const ids = new Set(['main-content', 'project-list', 'appearance']);
    function reserveId(id, path) {
        requireField(isText(id) && /^[a-z0-9-]+$/.test(id) && !ids.has(id), path);
        ids.add(id);
    }

    requireField(Array.isArray(data.sections), 'sections');
    const seen = new Set();
    data.sections.forEach((section, index) => {
        const path = `sections[${index}]`;
        reserveId(section?.id, path + '.id');
        reserveId(section.id + '-title', path + '.id');
        requireField(isText(section.title), path + '.title');
        requireField(kinds.includes(section.kind) && !seen.has(section.kind), path + '.kind');
        seen.add(section.kind);
        requireField(Array.isArray(section.items) && section.items.length, path + '.items');

        section.items.forEach((item, i) => {
            const field = `${path}.items[${i}].`;
            requireField(isText(item?.description), field + 'description');
            if (section.kind === 'summary') return;
            if (section.kind === 'skills') {
                requireField(isText(item.label), field + 'label');
                return;
            }
            requireField(isText(item.role), field + 'role');
            requireField(textList(item.highlights), field + 'highlights');
            if (section.kind === 'projects') {
                requireField(isText(item.id), field + 'id');
                reserveId('project-' + item.id, field + 'id');
                reserveId('project-' + item.id + '-name', field + 'id');
                requireField(typeof item.featured === 'boolean', field + 'featured');
                requireField(textList(item.stack), field + 'stack');
                validateLinks(item.links, field + 'links', 'label', 'href');
            } else {
                requireField(isText(item.company), field + 'company');
                requireField(isText(item.period), field + 'period');
            }
        });
    });
    for (const kind of kinds) requireField(seen.has(kind), `sections (${kind})`);
}

function highlights(items) {
    return items.length
        ? `<ul class="highlights">${items.map(text => `<li>${escape(text)}</li>`).join('')}</ul>`
        : '';
}

function project(item, index) {
    const id = 'project-' + item.id;
    const links = item.links.map(link =>
        `<a href="${escape(link.href)}" target="_blank" rel="noopener noreferrer">${escape(link.label)}</a>`
    ).join('');
    return `
        <details class="project" id="${id}" ${item.featured ? 'data-featured' : ''} ${index === 0 ? 'open' : ''}>
            <summary class="project-summary" aria-labelledby="${id}-name">
                <span class="project-heading">
                    <span class="project-name" id="${id}-name">${escape(item.role)}</span>
                    <span class="disclosure-mark" aria-hidden="true"></span>
                </span>
                <span class="project-description">${escape(item.description)}</span>
            </summary>
            <div class="project-body">
                ${links ? `<div class="project-links">${links}</div>` : ''}
                ${highlights(item.highlights)}
                ${item.stack.length ? `<p class="project-stack"><span>Built with</span> ${escape(item.stack.join(', '))}</p>` : ''}
            </div>
        </details>`;
}

function entry(item) {
    return `
        <article class="experience-entry">
            <div class="entry-heading">
                <div>
                    <p class="entry-company">${escape(item.company)}</p>
                    <h3 class="entry-role">${escape(item.role)}</h3>
                </div>
                <p class="entry-period">${escape(item.period)}</p>
            </div>
            <p class="entry-description">${escape(item.description)}</p>
            ${highlights(item.highlights)}
        </article>`;
}

function skills(items) {
    return `<dl class="skill-list">${items.map(item => `
        <div class="skill-group">
            <dt>${escape(item.label)}</dt>
            <dd>${escape(item.description)}</dd>
        </div>`).join('')}</dl>`;
}

function renderSection({ id, title, kind, items }) {
    const projects = kind === 'projects';
    const body = projects
        ? `<div id="project-list">${items.map(project).join('')}</div>`
        : kind === 'skills' ? skills(items) : items.map(entry).join('');
    return `
        <section id="${id}" class="resume-section ${kind}" aria-labelledby="${id}-title">
            <div class="section-heading">
                <h2 id="${id}-title">${escape(title)}</h2>
                ${projects ? '<button hidden class="text-button project-toggle" type="button" aria-controls="project-list">Expand all</button>' : ''}
            </div>
            ${body}
            ${projects ? `<p class="project-archive">All projects at <a href="https://sookyungahn.com/resume/#${id}">sookyungahn.com/resume/#${id}</a></p>` : ''}
        </section>`;
}

// Both the Vite HTML hook and the PDF exporter render from the same validated source.
export function renderResumePage(html) {
    const marker = '<!-- resume-content -->';
    if (!html.includes(marker)) return html;

    const data = JSON.parse(readFileSync(new URL('../public/content/resume.json', import.meta.url), 'utf8'));
    validateResume(data);
    const summary = data.sections.find(section => section.kind === 'summary');
    const sections = data.sections.filter(section => section.kind !== 'summary');
    const name = escape(data.name);
    const links = data.links.map(link => `
        <a href="${escape(link.url)}" target="_blank" rel="noopener noreferrer">${escape(link.platform)}<span aria-hidden="true"> ↗</span></a>
    `).join('');
    const printLinks = data.links.map(link =>
        `<a href="${escape(link.url)}">${escape(link.url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`
    ).join('');

    return html.replaceAll('{{resume-name}}', () => name).replace(marker, () => `
        <header class="site-header">
            <a class="portfolio-link" href="/" aria-label="Back to portfolio">sookyungahn.com</a>
            <div class="header-actions">
                ${links}
                <a class="pdf-link" href="${escape(encodeURI(data.pdfUrl))}" download>Download PDF<span aria-hidden="true"> ↓</span></a>
            </div>
        </header>
        <main id="main-content" tabindex="-1">
            <header class="masthead">
                <div class="identity">
                    <p class="document-label">Resume</p>
                    <h1>${name}</h1>
                    <p class="profession">${escape(data.title)}</p>
                    <div class="print-contact"><a href="https://sookyungahn.com">sookyungahn.com</a>${printLinks}</div>
                </div>
            </header>
            <div class="document-layout">
                <aside class="document-index">
                    <nav aria-label="Resume sections">
                        ${sections.map(section => `<a href="#${section.id}">${escape(section.title)}</a>`).join('')}
                    </nav>
                </aside>
                <div class="document-body">
                    ${summary.items.map(item => `<p class="introduction">${escape(item.description)}</p>`).join('')}
                    ${sections.map(renderSection).join('')}
                </div>
            </div>
        </main>
        <footer class="site-footer">
            <p>${name}</p>
            <label hidden class="appearance-control">Appearance
                <select id="appearance" aria-label="Color theme">
                    <option value="system">System</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                </select>
            </label>
            <a href="#main-content">Back to top<span aria-hidden="true"> ↑</span></a>
        </footer>`);
}
