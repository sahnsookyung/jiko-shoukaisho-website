import type { ContentConfig } from '../../config/content-map';
import '../ui/navigation-arrows';
import styles from './gallery-viewer.css?inline';

interface GalleryImage {
    src: string;
    srcset?: string;
    caption?: string;
    alt?: string;
    width?: number;
    height?: number;
}

interface GalleryData {
    images: GalleryImage[];
}

class GalleryViewer extends HTMLElement {
    private readonly root = this.attachShadow({ mode: 'open' });
    private images: GalleryImage[] = [];
    private position = 0;
    private pending?: HTMLImageElement;
    private swipe?: { id: number; x: number; y: number };
    private readonly observer = new ResizeObserver(() => this.fitCameraEdges());

    constructor() {
        super();
        this.root.innerHTML = `
            <style>${styles}</style>
            <section class="gallery" role="region" aria-roledescription="carousel" aria-labelledby="album">
                <header>
                    <svg class="camera" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 7h2l2-3h8l2 3h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/>
                        <circle cx="12" cy="13" r="4"/>
                    </svg>
                    <h2 id="album">Photos</h2>
                    <a class="original" target="_blank" rel="noopener noreferrer" hidden
                       aria-label="Open original photo in a new tab" title="Open original photo">
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M14 4h6v6m0-6-9 9m-1-8H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"/>
                        </svg>
                    </a>
                </header>
                <div class="frame">
                    <div class="viewfinder">
                        <div class="photo"></div>
                        <div class="notice">
                            <span role="status"></span>
                            <button type="button" class="retry" hidden>Retry</button>
                        </div>
                    </div>
                </div>
                <p class="caption" aria-live="polite" aria-atomic="true"></p>
                <navigation-arrows class="controls">
                    <output class="count" aria-label="Photo position"></output>
                </navigation-arrows>
            </section>
        `;
        this.get('.controls').addEventListener('prev', () => this.goTo(this.index - 1));
        this.get('.controls').addEventListener('next', () => this.goTo(this.index + 1));
        this.get('.retry').addEventListener('click', () => {
            this.focus();
            this.render();
        });

        const stage = this.get('.viewfinder');
        stage.addEventListener('pointerdown', event => {
            if (event.pointerType === 'mouse' || !event.isPrimary || event.target instanceof HTMLButtonElement) {
                this.swipe = undefined;
                return;
            }
            this.swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
        });
        stage.addEventListener('pointercancel', () => { this.swipe = undefined; });
        stage.addEventListener('pointerup', event => {
            const start = this.swipe;
            this.swipe = undefined;
            if (!start || start.id !== event.pointerId) return;
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                this.goTo(this.index + (dx < 0 ? 1 : -1));
            }
        });
    }

    private get<T extends HTMLElement = HTMLElement>(selector: string): T {
        return this.root.querySelector<T>(selector)!;
    }

    set config(value: ContentConfig) {
        this.get('#album').textContent = value.label;
    }

    set data(value: GalleryData) {
        this.images = value.images;
        this.index = this.position;
    }

    get index(): number { return this.position; }

    set index(value: number) {
        const requested = Number.isInteger(value) && value >= 0 ? value : 0;
        this.position = this.images.length ? Math.min(requested, this.images.length - 1) : requested;
        if (this.isConnected) this.render();
    }

    connectedCallback(): void {
        this.observer.observe(this.get('.viewfinder'));
        this.render();
    }

    disconnectedCallback(): void {
        this.observer.disconnect();
        this.cancelLoad();
        this.swipe = undefined;
    }

    // With object-fit: contain, only the unused space above and below the
    // actual photo can carry the two strips of the original camera artwork.
    private fitCameraEdges() {
        const stage = this.get('.viewfinder');
        const image = stage.querySelector('img');
        const width = stage.clientWidth;
        const photoHeight = image?.naturalWidth ? width * image.naturalHeight / image.naturalWidth : Infinity;
        stage.classList.toggle('show-edges', width > 0 && stage.clientHeight - photoHeight >= 2 * width * .13);
    }

    private goTo(index: number): void {
        if (index === this.index || index < 0 || index >= this.images.length) return;
        this.index = index;
        this.dispatchEvent(new CustomEvent<number>('photo-change', {
            detail: index, bubbles: true, composed: true
        }));
    }

    private cancelLoad(): void {
        this.pending?.removeAttribute('src');
        this.pending?.removeAttribute('srcset');
        this.pending = undefined;
    }

    // Keep the frame, controls and focused button mounted while the next image decodes.
    async render(): Promise<void> {
        this.cancelLoad();
        const current = this.images[this.index];
        const photo = this.get('.photo');
        const status = this.get('[role="status"]');
        const retry = this.get('.retry');
        const original = this.get<HTMLAnchorElement>('.original');
        const caption = this.get('.caption');

        const controls = this.get('.controls');
        controls.hidden = this.images.length <= 1;
        controls.setAttribute('can-prev', String(this.index > 0));
        controls.setAttribute('can-next', String(this.index < this.images.length - 1));
        this.get('.count').textContent = current ? `${this.index + 1} / ${this.images.length}` : '';
        caption.textContent = current?.caption ?? '';
        caption.scrollTop = 0;
        retry.hidden = true;
        original.hidden = !current;

        if (!current) {
            photo.removeAttribute('aria-busy');
            photo.replaceChildren();
            status.textContent = 'There are no photos in this album yet.';
            return;
        }

        original.href = current.src;
        status.textContent = 'Loading photo…';
        photo.setAttribute('aria-busy', 'true');

        const image = new Image();
        this.pending = image;
        image.alt = current.alt ?? current.caption ?? `Photo ${this.index + 1}`;
        image.draggable = false;
        if (current.width && current.height) {
            image.width = current.width;
            image.height = current.height;
        }
        if (current.srcset) {
            image.sizes = '(min-width: 900px) and (min-height: 600px) 70vw, 100vw';
            image.srcset = current.srcset;
        }
        image.src = current.src;

        try {
            await image.decode();
            if (this.pending !== image) return;
            photo.replaceChildren(image);
            status.textContent = '';
        } catch {
            if (this.pending !== image) return;
            photo.replaceChildren();
            status.textContent = 'Unable to load this photo.';
            retry.hidden = false;
        } finally {
            if (this.pending === image) {
                this.fitCameraEdges();
                this.pending = undefined;
                photo.removeAttribute('aria-busy');
            }
        }
    }
}

customElements.define('gallery-viewer', GalleryViewer);
