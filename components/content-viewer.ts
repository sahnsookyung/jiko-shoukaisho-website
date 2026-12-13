import type { ContentConfig, ContentType } from '../config/content-map';
import './ui/loading-spinner';

const laptop = { tag: 'laptop-viewer', load: () => import('./viewers/laptop-viewer') };
const viewers = {
    resume: laptop,
    about: laptop,
    gallery: { tag: 'gallery-viewer', load: () => import('./viewers/gallery-viewer') },
    thoughts: { tag: 'thought-viewer', load: () => import('./viewers/thought-viewer') },
    timeline: { tag: 'timeline-viewer', load: () => import('./viewers/timeline-viewer') },
} satisfies Record<ContentType, { tag: string; load: () => Promise<unknown> }>;

const dataCache = new Map<string, unknown>();

async function readContent(path: string, signal: AbortSignal) {
    if (dataCache.has(path)) return dataCache.get(path);
    const response = await fetch(path, { signal });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object') throw new Error('Invalid viewer content');
    dataCache.set(path, data);
    return data;
}

export class ContentViewer {
    private request?: AbortController;
    private readonly panel: HTMLElement;
    private readonly closeButton: HTMLButtonElement;

    constructor(readonly dialog: HTMLDialogElement, onDismiss: () => void) {
        this.panel = dialog.querySelector('.panel')!;
        this.closeButton = dialog.querySelector('.close')!;
        this.closeButton.addEventListener('click', onDismiss);
        dialog.addEventListener('cancel', event => {
            event.preventDefault();
            onDismiss();
        });
        this.panel.addEventListener('click', event => {
            if (event.target === this.panel) onDismiss();
        });
    }

    async show(cfg: ContentConfig, index: number) {
        this.request?.abort();
        this.request = new AbortController();
        const { signal } = this.request;
        this.dialog.setAttribute('aria-label', cfg.label);
        this.panel.replaceChildren(document.createElement('loading-spinner'));
        if (!this.dialog.open) this.dialog.showModal();
        this.closeButton.focus({ preventScroll: true });

        try {
            const { load, tag } = viewers[cfg.type];
            // Both files are independent. Do not block the data fetch on downloading JS.
            const [data] = await Promise.all([readContent(cfg.contentPath, signal), load()]);
            if (signal.aborted) return;
            const view = document.createElement(tag);
            Object.assign(view, { config: cfg, index, data });
            this.panel.replaceChildren(view);
            if (cfg.type === 'gallery') {
                const normalized = (view as HTMLElement & { index: number }).index;
                if (normalized !== index) {
                    view.dispatchEvent(new CustomEvent('photo-change', { detail: normalized, bubbles: true }));
                }
            }
        } catch (error) {
            if (signal.aborted) return;
            dataCache.delete(cfg.contentPath);
            console.error('Could not open', cfg.id, error);
            const message = document.createElement('div');
            message.className = 'error';
            message.innerHTML = `<p role="alert">Couldn’t load this section.</p>
                <button type="button">Retry</button><a href="/resume/">View résumé</a>`;
            message.querySelector('button')!.onclick = () => void this.show(cfg, index);
            this.panel.replaceChildren(message);
        }
    }

    hide() {
        this.request?.abort();
        this.panel.replaceChildren();
        this.dialog.close();
    }
}
