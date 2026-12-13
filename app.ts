import { getContentConfig, parseRoute, type ContentConfig } from './config/content-map';
import { ContentViewer } from './components/content-viewer';
import './components/tooltip-display';
import { setupEffects } from './components/ui/effect-controls';

const menu = document.querySelector<HTMLDetailsElement>('#explore')!;
const summary = menu.querySelector('summary')!;
const scene = document.querySelector<HTMLElement>('.scene')!;
const layer = document.querySelector<SVGGElement>('#interactive-overlays')!;
const tooltip = document.querySelector('tooltip-display')!;
const dialog = document.querySelector<HTMLDialogElement>('#viewer')!;
const viewer = new ContentViewer(dialog, dismiss);
const effects = setupEffects(scene);
let opener: Element | null = null;
let highlighted: Element | undefined;

function highlight(spot?: Element) {
    if (highlighted === spot) return;
    highlighted?.classList.remove('highlight');
    highlighted = spot;
    highlighted?.classList.add('highlight');
}

function updateEffects() {
    effects.pause(document.hidden || dialog.open || menu.open);
}

function open(cfg: ContentConfig, trigger: Element) {
    opener = menu.contains(trigger) ? summary : trigger;
    menu.open = false;
    const fragment = cfg.route + (cfg.type === 'gallery' ? '/1' : '');
    history.pushState({ portfolio: true }, '', '#' + fragment);
    renderRoute();
}

function dismiss() {
    if (history.state?.portfolio) {
        history.back();
    } else {
        // An externally shared URL has no preceding scene entry.
        history.replaceState(null, '', location.pathname + location.search);
        renderRoute();
    }
}

function renderRoute() {
    const route = parseRoute(location.hash);
    highlight();
    tooltip.hide();
    if (route) {
        menu.open = false;
        void viewer.show(route.cfg, route.index);
    } else if (dialog.open) {
        viewer.hide();
        const target = opener instanceof SVGElement || opener instanceof HTMLElement ? opener : summary;
        target.focus({ preventScroll: true });
        opener = null;
    }
    updateEffects();
}

dialog.addEventListener('photo-change', event => {
    const route = parseRoute(location.hash);
    if (route?.cfg.type !== 'gallery') return;
    const index = (event as CustomEvent<number>).detail;
    history.replaceState(history.state, '', '#' + route.cfg.route + '/' + (index + 1));
});
window.addEventListener('hashchange', renderRoute);
document.addEventListener('visibilitychange', updateEffects);

// Give narrow objects a finger-sized target in the empty space around them.
// Only a tap on the SVG background qualifies, so adjacent painted shapes always win.
const painting = layer.ownerSVGElement!;
painting.addEventListener('click', event => {
    if (event.target !== painting || !matchMedia('(pointer: coarse)').matches) return;
    for (const region of layer.querySelectorAll<SVGGraphicsElement>('#philosopher, #scroll, #laptop')) {
        const { x, y, width, height } = region.getBoundingClientRect();
        if (Math.min(width, height) >= 44) continue;
        if (Math.abs(event.clientX - x - width / 2) <= Math.max(22, width / 2) &&
            Math.abs(event.clientY - y - height / 2) <= Math.max(22, height / 2)) {
            open(getContentConfig(region.id)!, region);
            return;
        }
    }
});

// Enhance the original eight painted shapes. The same routes are available from
// the native disclosure menu even if an image fails or a visitor cannot hover.
for (const region of layer.children as HTMLCollectionOf<SVGGraphicsElement>) {
    const cfg = getContentConfig(region.id);
    if (!cfg) continue;
    // The original SVG carries its ink on either the region or its child paths.
    const ink = region.style.fill || region.querySelector('path')?.style.fill || 'currentColor';
    region.style.setProperty('--spot-ink', ink);
    region.setAttribute('role', 'button');
    region.setAttribute('aria-label', cfg.label);
    region.setAttribute('tabindex', '0');
    const activate = () => open(cfg, region);
    region.addEventListener('click', activate);
    region.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            activate();
        }
    });
    region.addEventListener('mouseenter', event => {
        if (matchMedia('(hover: hover)').matches && !dialog.open && !menu.open) {
            highlight(region);
            tooltip.show(cfg, event, ink);
        }
    });
    region.addEventListener('mousemove', event => tooltip.updatePosition(event));
    region.addEventListener('mouseleave', () => {
        if (highlighted === region) highlight();
        tooltip.hide();
    });
    region.addEventListener('focus', () => {
        if (region.matches(':focus-visible') && !dialog.open) {
            const rect = region.getBoundingClientRect();
            tooltip.show(cfg, { clientX: rect.left + rect.width / 2, clientY: rect.top }, ink);
        }
    });
    region.addEventListener('blur', () => tooltip.hide());
}

// Preview the matching painted region from the menu without adding permanent pins.
for (const link of menu.querySelectorAll<HTMLAnchorElement>('[data-spot]')) {
    const spot = document.getElementById(link.dataset.spot!)!;
    link.style.setProperty('--spot-ink', spot.style.getPropertyValue('--spot-ink'));
    const preview = () => {
        if (menu.open && link.matches(':focus-visible, :hover')) highlight(spot);
        else if (highlighted === spot) highlight();
    };
    for (const event of ['focus', 'blur', 'mouseenter', 'mouseleave']) {
        link.addEventListener(event, preview);
    }
}

menu.addEventListener('toggle', () => {
    // A delayed toggle can arrive after the pointer has already entered the painting.
    if (!menu.open && !highlighted?.matches(':hover')) highlight();
    if (menu.open) tooltip.hide();
    updateEffects();
});
menu.addEventListener('click', event => {
    const link = (event.target as Element).closest('a');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const route = link.pathname === location.pathname && parseRoute(link.hash);
    if (route) {
        event.preventDefault();
        open(route.cfg, link);
    }
});
document.addEventListener('pointerdown', event => {
    if (!menu.contains(event.target as Node)) menu.open = false;
});
document.addEventListener('focusin', event => {
    if (!menu.contains(event.target as Node)) menu.open = false;
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
        menu.open = false;
        summary.focus();
    }
});
renderRoute();
