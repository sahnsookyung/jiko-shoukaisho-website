import type { ContentConfig } from '../../config/content-map';
import '../ui/navigation-arrows';
import styles from './gallery-viewer.css?inline';

interface GalleryImage {
    src: string;
    thumbnail: string;
    srcset?: string;
    caption?: string;
    alt?: string;
    width: number;
    height: number;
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
    private readonly observer = new ResizeObserver(() => {
        this.fitCameraEdges();
        this.syncFilmstrip();
    });
    private readonly thumbnails = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
            if (!isIntersecting || !(target instanceof HTMLImageElement)) continue;
            target.src = target.dataset.src!;
            this.thumbnails.unobserve(target);
        }
    });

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
                <div class="filmstrip" role="group" aria-label="Choose a photo"></div>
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
        this.clearFilmstrip();
        this.images = value.images;
        this.get('.filmstrip').hidden = this.images.length <= 1 || this.images.some(photo => !photo.thumbnail);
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
        this.observer.observe(this.get('.filmstrip'));
        this.render();
    }

    disconnectedCallback(): void {
        this.observer.disconnect();
        this.clearFilmstrip();
        this.cancelLoad();
        this.swipe = undefined;
    }

    private clearFilmstrip() {
        this.thumbnails.disconnect();
        this.get('.filmstrip').replaceChildren();
    }

    // Build the strip only on screens with spare height. Load just the visible previews.
    private syncFilmstrip() {
        const strip = this.get('.filmstrip');
        if (!strip.clientWidth || !this.images.length) return;
        if (!strip.childElementCount) {
            this.images.forEach((photo, index) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.tabIndex = -1;
                button.setAttribute('aria-label', `Photo ${index + 1}. ${photo.alt ?? photo.caption ?? ''}`);
                button.addEventListener('click', () => this.goTo(index));
                const preview = new Image();
                preview.alt = '';
                preview.dataset.src = photo.thumbnail;
                preview.fetchPriority = 'low';
                button.append(preview);
                strip.append(button);
                this.thumbnails.observe(preview);
            });
        }
        const previous = strip.querySelector<HTMLButtonElement>('[aria-current]');
        if (previous) {
            previous.removeAttribute('aria-current');
            previous.tabIndex = -1;
        }
        const current = strip.children[this.index] as HTMLButtonElement;
        current.setAttribute('aria-current', 'true');
        current.tabIndex = 0;
        if (strip.matches(':focus-within')) current.focus({ preventScroll: true });
        strip.scrollLeft = current.offsetLeft + (current.offsetWidth - strip.clientWidth) / 2;
    }

    // Use the manifest dimensions. WebKit can briefly report zero natural
    // width while switching srcset candidates during rotation.
    private fitCameraEdges() {
        const stage = this.get('.viewfinder');
        const current = this.images[this.index];
        const width = stage.clientWidth;
        const photoHeight = current && stage.querySelector('img') ? width * current.height / current.width : Infinity;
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

    // Keep the frame, controls and focused button mounted while the next image loads.
    render(): void {
        this.cancelLoad();
        const current = this.images[this.index];
        const photo = this.get('.photo');
        const status = this.get('[role="status"]');
        const retry = this.get('.retry');
        const caption = this.get('.caption');

        const controls = this.get('.controls');
        controls.hidden = this.images.length <= 1;
        controls.setAttribute('can-prev', String(this.index > 0));
        controls.setAttribute('can-next', String(this.index < this.images.length - 1));
        this.get('.count').textContent = current ? `${this.index + 1} / ${this.images.length}` : '';
        caption.textContent = current?.caption ?? '';
        caption.scrollTop = 0;
        retry.hidden = true;

        if (!current) {
            photo.removeAttribute('aria-busy');
            photo.replaceChildren();
            status.textContent = 'There are no photos in this album yet.';
            return;
        }

        this.get('.frame').style.setProperty('--photo-ratio', String(current.height / current.width));
        this.syncFilmstrip();
        status.textContent = 'Loading photo…';
        photo.setAttribute('aria-busy', 'true');

        const image = new Image();
        this.pending = image;
        image.alt = current.alt ?? current.caption ?? `Photo ${this.index + 1}`;
        image.draggable = false;
        image.width = current.width;
        image.height = current.height;

        // A resize can change the srcset candidate and reject decode() even
        // when the replacement loads successfully. Follow the image's events.
        const finish = (loaded: boolean) => {
            if (this.pending !== image) return;
            this.pending = undefined;
            image.onload = image.onerror = null;
            if (loaded) photo.replaceChildren(image);
            else photo.replaceChildren();
            status.textContent = loaded ? '' : 'Unable to load this photo.';
            retry.hidden = loaded;
            this.fitCameraEdges();
            photo.removeAttribute('aria-busy');
        };
        image.onload = () => finish(true);
        image.onerror = () => finish(false);
        if (current.srcset) {
            image.sizes = '(min-width: 900px) and (min-height: 600px) 70vw, 100vw';
            image.srcset = current.srcset;
        }
        image.src = current.src;
    }
}

customElements.define('gallery-viewer', GalleryViewer);
