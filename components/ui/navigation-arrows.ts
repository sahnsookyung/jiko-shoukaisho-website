class NavigationArrows extends HTMLElement {
    static observedAttributes = ['can-prev', 'can-next'];
    private readonly previous: HTMLButtonElement;
    private readonly next: HTMLButtonElement;

    constructor() {
        super();
        const root = this.attachShadow({ mode: 'open' });
        root.innerHTML = `
            <style>
                :host { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
                :host([hidden]) { display: none; }
                button {
                    display: grid; place-items: center; width: 44px; height: 44px; flex: none;
                    border: 1px solid currentColor; border-radius: 50%;
                    color: inherit; background: transparent; cursor: pointer;
                }
                button:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
                button:disabled { opacity: .36; cursor: default; }
                @media (hover: hover) {
                    button:hover:enabled { background: color-mix(in srgb, currentColor 12%, transparent); }
                }
                svg { fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
            </style>
            <button type="button" part="previous" class="prev" aria-label="Previous">
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
            </button>
            <slot></slot>
            <button type="button" part="next" class="next" aria-label="Next">
                <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
            </button>
        `;

        this.previous = root.querySelector('.prev')!;
        this.next = root.querySelector('.next')!;
        this.previous.addEventListener('click', () => this.dispatchEvent(new CustomEvent('prev')));
        this.next.addEventListener('click', () => this.dispatchEvent(new CustomEvent('next')));
    }

    connectedCallback(): void {
        document.addEventListener('keydown', this.onKey);
    }

    disconnectedCallback(): void {
        document.removeEventListener('keydown', this.onKey);
    }

    private readonly onKey = (event: KeyboardEvent): void => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        if (!this.previous.getClientRects().length) return;
        event.preventDefault();
        const button = event.key === 'ArrowLeft' ? this.previous : this.next;
        button.click();
    };

    attributeChangedCallback(): void {
        const focused = this.shadowRoot?.activeElement;
        this.previous.disabled = this.getAttribute('can-prev') === 'false';
        this.next.disabled = this.getAttribute('can-next') === 'false';

        // At either end of the sequence, keep keyboard focus in the same control group.
        if (focused === this.previous && this.previous.disabled) this.next.focus({ preventScroll: true });
        if (focused === this.next && this.next.disabled) this.previous.focus({ preventScroll: true });
    }
}

customElements.define('navigation-arrows', NavigationArrows);
