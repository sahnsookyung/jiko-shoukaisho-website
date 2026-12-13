import { escapeHtml as escape } from '../../utils/string-utils';
import styles from './laptop-viewer.css?inline';

interface ResumeItem {
    description: string;
    company?: string;
    period?: string;
    id?: string;
    role?: string;
    label?: string;
    highlights?: string[];
}

interface Resume {
    name: string;
    title: string;
    pdfUrl: string;
    sections: Array<{ kind: string; title: string; items: ResumeItem[] }>;
}
interface About { title: string; text: string[] }

function entry(kind: string, item: ResumeItem) {
    const description = escape(item.description);
    if (kind === 'summary') return `<p>${description}</p>`;
    if (kind === 'skills') return `<p><strong>${escape(item.label)}</strong> · ${description}</p>`;
    if (kind === 'projects') {
        return `<div class="entry">
            <h4><a href="/resume/#project-${escape(item.id)}">${escape(item.role)}</a></h4>
            <p>${description}</p>
        </div>`;
    }
    return `<div class="entry">
        <div class="heading">
            <h4><em>${escape(item.role)}</em> <span>@ ${escape(item.company)}</span></h4>
            <span class="period">${escape(item.period?.replace(' - ', ' – '))}</span>
        </div>
        <p>${description}</p>
        ${item.highlights?.length ? `<ul>${item.highlights.map(text => `<li>${escape(text)}</li>`).join('')}</ul>` : ''}
    </div>`;
}

function resume(profile: Resume) {
    return `
        <header>
            <div>
                <h2 id="title">${escape(profile.name)}</h2>
                <p class="role">${escape(profile.title)}</p>
            </div>
            <nav aria-label="Résumé">
                <a href="/resume/">Full résumé</a>
                <a href="${escape(encodeURI(profile.pdfUrl))}" download>Download PDF</a>
            </nav>
        </header>
        ${profile.sections.map(section => `
            <section>
                <h3>${escape(section.title)}</h3>
                ${section.items.map(item => entry(section.kind, item)).join('')}
            </section>`).join('')}
        <a href="/resume/#projects">All projects →</a>`;
}

class LaptopViewer extends HTMLElement {
    private readonly root = this.attachShadow({ mode: 'open' });

    set data(value: Resume | About) {
        const about = 'text' in value;
        const content = about
            ? `<header><h2 id="title">${escape(value.title)}</h2></header>${value.text.map(p => `<p>${escape(p)}</p>`).join('')}`
            : resume(value);

        this.root.innerHTML = `<style>${styles}</style><div class="wrap">
            <article class="${about ? 'about' : 'resume'}" tabindex="0" aria-labelledby="title">${content}</article></div>`;
        const profiles = document.querySelector('#explore .profiles');
        if (profiles) this.root.querySelector('article')!.append(profiles.cloneNode(true));
    }
}

customElements.define('laptop-viewer', LaptopViewer);
