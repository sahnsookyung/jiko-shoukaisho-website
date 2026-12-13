import type { ContentConfig } from '../config/content-map';

type Position = Pick<MouseEvent, 'clientX' | 'clientY'>;

class TooltipDisplay extends HTMLElement {
    private readonly label: HTMLElement;
    private readonly description: HTMLElement;
    private width = 0;
    private height = 0;

    constructor() {
        super();
        const root = this.attachShadow({ mode: 'open' });
        root.innerHTML = `
            <style>
                :host { position: fixed; z-index: 3; left: 0; top: 0; pointer-events: none; visibility: hidden;
                    background: #11100bf5; color: #f9f2dd; padding: 10px 15px; border-radius: 8px;
                    max-width: min(260px, 80vw); border: 1px solid #dac18e; font-size: 14px; }
                :host(.visible) { visibility: visible; }
                strong { font: 1.14rem Georgia, serif; color: color-mix(in srgb, var(--spot-ink) 50%, white); }
                span { display: block; margin-top: 2px; }
            </style>
            <strong></strong><span></span>`;
        this.label = root.querySelector('strong')!;
        this.description = root.querySelector('span')!;
    }

    show(cfg: ContentConfig, position: Position, ink: string) {
        this.style.setProperty('--spot-ink', ink);
        this.label.textContent = cfg.label;
        this.description.textContent = cfg.description;
        this.classList.add('visible');
        this.width = this.offsetWidth;
        this.height = this.offsetHeight;
        this.updatePosition(position);
    }

    hide() { this.classList.remove('visible'); }

    updatePosition({ clientX, clientY }: Position) {
        if (!this.classList.contains('visible')) return;
        const x = clientX + 16 + this.width < innerWidth ? clientX + 16 : clientX - this.width - 16;
        const y = clientY + 16 + this.height < innerHeight ? clientY + 16 : clientY - this.height - 16;
        this.style.transform = `translate(${Math.max(0, x)}px,${Math.max(0, y)}px)`;
    }
}

declare global {
    interface HTMLElementTagNameMap { 'tooltip-display': TooltipDisplay }
}

customElements.define('tooltip-display', TooltipDisplay);
