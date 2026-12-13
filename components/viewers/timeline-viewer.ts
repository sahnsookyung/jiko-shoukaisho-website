import '../ui/navigation-arrows';
import { escapeHtml } from '../../utils/string-utils';
import readingStyles from './reading-frame.css?inline';

interface TimelineEvent {
    year: string;
    title: string;
    description: string;
}

interface TimelineData {
    events: TimelineEvent[];
}

class TimelineViewer extends HTMLElement {
    private readonly viewport: HTMLElement;
    private readonly strip: HTMLElement;
    private readonly arrows: HTMLElement;
    private readonly count: HTMLElement;
    private readonly observer = new ResizeObserver(() => this.reflow());
    private anchor?: Element;
    private lastWidth = 0;

    constructor() {
        super();
        const root = this.attachShadow({ mode: 'open' });
        root.innerHTML = `
            <style>${readingStyles}</style>
            <div class="wrap timeline">
                <div class="context">
                    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M3 18V5a2 2 0 0 1 4 0v13a2 2 0 0 1-4 0Zm14 0V5a2 2 0 0 1 4 0v13a2 2 0 0 1-4 0ZM7 6h10M7 18h10M10 10h4m-4 4h3"/>
                    </svg>
                    Timeline
                </div>
                <div class="paper">
                    <div class="content-area" tabindex="0" role="region" aria-label="Timeline">
                        <ol class="timeline-strip" role="list"></ol>
                    </div>
                </div>
                <div class="nav">
                    <navigation-arrows><span class="count" role="status"></span></navigation-arrows>
                </div>
            </div>`;
        this.viewport = root.querySelector('.content-area')!;
        this.strip = root.querySelector('.timeline-strip')!;
        this.arrows = root.querySelector('navigation-arrows')!;
        this.count = root.querySelector('.count')!;
        this.arrows.addEventListener('prev', () => this.step(-1));
        this.arrows.addEventListener('next', () => this.step(1));
        this.viewport.addEventListener('scroll', () => this.updatePosition());
    }

    set data(value: TimelineData) {
        this.strip.innerHTML = value.events.map(event => `
            <li class="timeline-item">
                <p class="year">${escapeHtml(event.year)}</p>
                <h2 class="title">${escapeHtml(event.title)}</h2>
                <p class="desc">${escapeHtml(event.description)}</p>
            </li>`).join('') || '<li>No events yet</li>';
        this.anchor = undefined;
        this.viewport.scrollTo(0, 0);
        if (this.isConnected) this.reflow();
    }

    connectedCallback(): void {
        // Set the initial page count before observing the space left by its controls.
        this.reflow();
        this.observer.observe(this.viewport);
    }

    disconnectedCallback(): void {
        this.observer.disconnect();
    }

    private step(direction: number): void {
        const card = this.strip.firstElementChild;
        if (!card) return;
        const width = card.getBoundingClientRect().width;
        const index = Math.round(this.viewport.scrollLeft / width);
        this.viewport.scrollTo({ left: (index + direction) * width, top: 0 });
    }

    private reflow(): void {
        const width = this.viewport.clientWidth;
        if (this.anchor && width !== this.lastWidth) {
            // Rotation can turn a column in the scroll into a vertical list item.
            const item = this.anchor.getBoundingClientRect();
            const bounds = this.viewport.getBoundingClientRect();
            if (this.arrows.getClientRects().length) {
                this.viewport.scrollBy(item.left - bounds.left, 0);
            } else {
                this.viewport.scrollBy(0, item.top - bounds.top - parseFloat(getComputedStyle(this.viewport).paddingTop));
            }
        }
        this.lastWidth = width;
        this.updatePosition();
    }

    private updatePosition(): void {
        if (!this.viewport.clientWidth || this.viewport.clientWidth !== this.lastWidth) return;
        if (!this.arrows.getClientRects().length) {
            const { scrollTop, clientHeight, scrollHeight } = this.viewport;
            const atEnd = scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1;
            const top = this.viewport.getBoundingClientRect().top + parseFloat(getComputedStyle(this.viewport).paddingTop);
            const items = [...this.strip.children];
            this.anchor = atEnd ? items.at(-1) : items.find(item => item.getBoundingClientRect().bottom > top + 1);
            return;
        }
        const card = this.strip.firstElementChild;
        if (!card) return;
        const width = card.getBoundingClientRect().width;
        const first = Math.round(this.viewport.scrollLeft / width) + 1;
        const total = this.strip.children.length;
        const last = Math.min(total, first + Math.round(this.viewport.clientWidth / width) - 1);
        this.anchor = this.strip.children[last === total && first > 1 ? last - 1 : first - 1];
        const label = `${first}–${last} of ${total}`;
        if (this.count.textContent === label) return;
        this.count.textContent = label;
        this.arrows.setAttribute('can-prev', String(first > 1));
        this.arrows.setAttribute('can-next', String(last < total));
    }
}

customElements.define('timeline-viewer', TimelineViewer);
