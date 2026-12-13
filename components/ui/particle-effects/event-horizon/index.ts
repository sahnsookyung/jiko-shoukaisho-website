import { getConfig, getNeutralIntercept, IDS } from './config';
import { createGravityMap } from './gravityMap';
import { buildFilterMarkup } from './filterMarkup';

// Filter just the small moving patch under the cursor. The painting and its
// keyboard targets stay in place, and a stationary pointer costs no frames.
export function initEventHorizon(scene: HTMLElement) {
    const image = scene.querySelector<HTMLImageElement>('#landscape')!;
    const patch = document.createElement('div');
    patch.className = 'lens';
    patch.setAttribute('aria-hidden', 'true');
    const filter = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    filter.setAttribute('width', '0');
    filter.setAttribute('height', '0');
    filter.setAttribute('aria-hidden', 'true');
    let frame = 0;
    let x = 0, y = 0, targetX = 0, targetY = 0;
    let radius = 0;
    let map: string | undefined;

    function move() {
        x += (targetX - x) * .2;
        y += (targetY - y) * .2;
        const left = Math.round(x - radius);
        const top = Math.round(y - radius);
        patch.style.transform = `translate(${left}px, ${top}px)`;
        patch.style.backgroundPosition = `${-left}px ${-top}px`;
        frame = Math.hypot(targetX - x, targetY - y) > .5 ? requestAnimationFrame(move) : 0;
    }

    function follow(event: PointerEvent) {
        if (event.pointerType !== 'mouse' || !image.naturalWidth) return;
        // Let the laptop's own edge light and label remain undistorted.
        if (event.target instanceof Element && event.target.id === 'laptop') {
            if (patch.isConnected) clear();
            return;
        }
        const bounds = scene.getBoundingClientRect();
        targetX = event.clientX - bounds.left;
        targetY = event.clientY - bounds.top;
        if (!patch.isConnected) {
            x = targetX;
            y = targetY;
            const config = getConfig();
            radius = config.diameter / 2;
            map ??= createGravityMap(256);
            filter.innerHTML = buildFilterMarkup({
                ...config, gradientUrl: map, neutralIntercept: getNeutralIntercept(),
            });
            document.body.append(filter);
            patch.style.cssText = `width:${config.diameter}px;height:${config.diameter}px;
                background-image:url("${image.currentSrc}");background-size:${bounds.width}px ${bounds.height}px;
                filter:url(#${IDS.filter})`;
            image.after(patch);
        }
        if (!frame) frame = requestAnimationFrame(move);
    }

    function clear() {
        cancelAnimationFrame(frame);
        frame = 0;
        patch.remove();
        filter.remove();
    }

    return {
        start() {
            scene.addEventListener('pointermove', follow);
            scene.addEventListener('pointerleave', clear);
            window.addEventListener('resize', clear);
        },
        stop() {
            scene.removeEventListener('pointermove', follow);
            scene.removeEventListener('pointerleave', clear);
            window.removeEventListener('resize', clear);
            clear();
        },
    };
}
