import DOMPurify from 'dompurify';
import '../ui/navigation-arrows';
import readingStyles from './reading-frame.css?inline';

interface Thought {
    title: string;
    date: string;
    content: string;
}

interface ThoughtData {
    thoughts: Thought[];
}

const columnGap = 0.08;

class ThoughtViewer extends HTMLElement {
    private readonly content: HTMLElement;
    private readonly pages: HTMLElement;
    private readonly arrows: HTMLElement;
    private readonly count: HTMLElement;
    private readonly observer = new ResizeObserver(() => this.reflow());
    private essays: Thought[] = [];
    private essayIndex = 0;
    private spreadIndex = 0;
    private spreadCount = 1;
    private paged = false;
    private readingAnchor?: { block: Element; fragment: number } | 'end';
    private lastWidth = 0;

    constructor() {
        super();
        const root = this.attachShadow({ mode: 'open' });
        root.innerHTML = `
            <style>${readingStyles}</style>
            <div class="wrap book">
                <div class="context">
                    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15"/>
                        <path d="M5 8q2-.3 4 1m-4 3q2-.3 4 1m6-4q2-1.3 4-1m-4 5q2-1.3 4-1"/>
                    </svg>
                    Thoughts &amp; reflections
                </div>
                <div class="paper">
                    <div class="content" role="region" aria-labelledby="essay-title">
                        <article class="pages-container">
                            <h2 id="essay-title"></h2>
                            <p class="date"></p>
                            <div class="prose"></div>
                        </article>
                    </div>
                </div>
                <div class="nav">
                    <navigation-arrows><span class="count" role="status"></span></navigation-arrows>
                </div>
            </div>`;
        this.content = root.querySelector('.content')!;
        this.pages = root.querySelector('.pages-container')!;
        this.arrows = root.querySelector('navigation-arrows')!;
        this.count = root.querySelector('.count')!;
        this.pages.style.columnGap = `${columnGap * 100}%`;
        this.arrows.addEventListener('prev', () => this.prev());
        this.arrows.addEventListener('next', () => this.next());
        this.content.addEventListener('scroll', () => this.rememberPosition());
    }

    set data(value: ThoughtData) {
        this.essays = value.thoughts;
        this.showEssay(0);
    }

    connectedCallback(): void {
        this.observer.observe(this.content);
        document.fonts.addEventListener('loadingdone', this.reflow);
        this.reflow();
    }

    disconnectedCallback(): void {
        this.observer.disconnect();
        document.fonts.removeEventListener('loadingdone', this.reflow);
    }

    private showEssay(index: number, fromEnd = false): void {
        this.essayIndex = index;
        this.spreadIndex = fromEnd ? Infinity : 0;
        this.readingAnchor = undefined;
        const essay = this.essays[index];
        this.pages.querySelector('h2')!.textContent = essay?.title ?? 'No essays yet';
        this.pages.querySelector('.date')!.textContent = essay?.date ?? '';
        this.pages.querySelector('.prose')!.innerHTML = DOMPurify.sanitize(essay?.content ?? '');
        this.content.scrollTop = 0;
        if (this.isConnected) this.reflow();
    }

    private rememberPosition(): void {
        // Switching layouts can reset scrollTop before the ResizeObserver runs.
        if (this.content.clientWidth !== this.lastWidth) return;
        const { scrollTop, clientHeight, scrollHeight } = this.content;
        const atEnd = this.paged
            ? this.spreadIndex > 0 && this.spreadIndex === this.spreadCount - 1
            : scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1;
        if (atEnd) {
            this.readingAnchor = 'end';
            return;
        }
        const { top, bottom, left, right } = this.content.getBoundingClientRect();
        const firstLine = top + parseFloat(getComputedStyle(this.content).paddingTop);
        // A paragraph can have a different rectangle in each column it occupies.
        for (const block of this.pages.querySelectorAll('h2, .prose p, .prose li')) {
            const fragment = [...block.getClientRects()].findIndex(rect =>
                rect.bottom > firstLine && rect.top < bottom && rect.right > left && rect.left < right
            );
            if (fragment >= 0) {
                this.readingAnchor = { block, fragment };
                return;
            }
        }
    }

    private readonly reflow = (): void => {
        if (!this.isConnected || !this.content.clientWidth) return;
        const widthChanged = this.lastWidth !== this.content.clientWidth;
        this.lastWidth = this.content.clientWidth;
        this.paged = getComputedStyle(this.pages).columnCount === '2';
        this.content.tabIndex = this.paged ? -1 : 0;
        this.spreadCount = 1;
        if (this.paged) {
            // A spread includes both columns and the *following* gap. Count columns
            // before pairing them so a half-full last spread never adds a blank one.
            const width = parseFloat(getComputedStyle(this.pages).width);
            const stride = width * (1 + columnGap);
            const columns = Math.round((this.pages.scrollWidth + width * columnGap) / (stride / 2));
            this.spreadCount = Math.max(1, Math.ceil(columns / 2));
            if (this.readingAnchor === 'end') {
                this.spreadIndex = this.spreadCount - 1;
            } else if (this.readingAnchor) {
                const { block, fragment } = this.readingAnchor;
                const rects = block.getClientRects();
                const page = this.pages.getBoundingClientRect();
                const offset = rects[Math.min(fragment, rects.length - 1)].left - page.left;
                this.spreadIndex = Math.max(0, Math.floor((offset + 1) / (page.width * (1 + columnGap))));
            }
        } else if (this.readingAnchor === 'end') {
            this.content.scrollTop = this.content.scrollHeight;
        } else if (widthChanged && this.readingAnchor) {
            const { block } = this.readingAnchor;
            const top = block.getBoundingClientRect().top - this.content.getBoundingClientRect().top;
            this.content.scrollTop += top - parseFloat(getComputedStyle(this.content).paddingTop);
        }
        this.spreadIndex = Math.min(this.spreadIndex, this.spreadCount - 1);
        this.updateSpread();
    };

    private updateSpread(): void {
        const offset = this.spreadIndex * (1 + columnGap) * 100;
        this.pages.style.transform = offset ? `translateX(-${offset}%)` : '';
        this.arrows.setAttribute('can-prev', String(this.essayIndex > 0 || this.spreadIndex > 0));
        this.arrows.setAttribute('can-next', String(
            this.essayIndex + 1 < this.essays.length || this.spreadIndex + 1 < this.spreadCount
        ));
        const essayCount = `Essay ${this.essayIndex + 1} of ${this.essays.length}`;
        const spread = this.paged && this.spreadCount > 1
            ? ` · Spread ${this.spreadIndex + 1} of ${this.spreadCount}` : '';
        this.count.textContent = this.essays.length ? essayCount + spread : 'No essays';
        this.rememberPosition();
    }

    prev(): void {
        if (this.spreadIndex > 0) {
            this.spreadIndex--;
            this.updateSpread();
        } else if (this.essayIndex > 0) {
            this.showEssay(this.essayIndex - 1, true);
        }
    }

    next(): void {
        if (this.spreadIndex + 1 < this.spreadCount) {
            this.spreadIndex++;
            this.updateSpread();
        } else if (this.essayIndex + 1 < this.essays.length) {
            this.showEssay(this.essayIndex + 1);
        }
    }
}

customElements.define('thought-viewer', ThoughtViewer);
