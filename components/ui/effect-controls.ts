import { initWatermark } from '../korean-words-bg/korean-words-bg';
import { initEventHorizon } from './particle-effects/event-horizon';
import { isSafari } from '../../utils/browser-detection';

export function setupEffects(scene: HTMLElement) {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const pointer = matchMedia('(hover: hover) and (pointer: fine)');
    const effects = [
        { id: 'letters', controller: initWatermark(), supported: () => true },
        { id: 'lens', controller: initEventHorizon(scene), supported: () => pointer.matches && !isSafari() },
    ];
    const state = effects.map(effect => {
        let enabled = !isSafari();
        try {
            const saved = localStorage.getItem('portfolio-' + effect.id);
            if (saved !== null) enabled = saved === 'on';
        } catch { /* Settings still work for this page. */ }
        const button = document.getElementById(effect.id) as HTMLButtonElement;
        button.addEventListener('click', () => {
            enabled = !enabled;
            try { localStorage.setItem('portfolio-' + effect.id, enabled ? 'on' : 'off'); } catch { /* Optional */ }
            apply();
        });
        let running = false;
        return (paused: boolean) => {
            button.hidden = !effect.supported();
            button.disabled = reducedMotion.matches;
            button.setAttribute('aria-pressed', String(enabled && !reducedMotion.matches));
            const active = enabled && !paused && !button.hidden && !button.disabled;
            if (active === running) return;
            running = active;
            if (active) effect.controller.start();
            else effect.controller.stop();
        };
    });
    let paused = false;
    function apply() {
        document.getElementById('effects')!.hidden = reducedMotion.matches;
        state.forEach(update => update(paused));
    }
    pointer.addEventListener('change', apply);
    reducedMotion.addEventListener('change', apply);

    // Reveal the laptop only on an untouched page, after the painting arrives.
    const firstVisit = new AbortController();
    const finish = () => {
        firstVisit.abort();
        scene.classList.remove('hint');
    };
    if (!location.hash && !reducedMotion.matches) {
        for (const event of ['pointerdown', 'keydown']) {
            document.addEventListener(event, finish, { once: true, signal: firstVisit.signal });
        }
        scene.querySelector('#laptop')!.addEventListener('pointermove', finish, { signal: firstVisit.signal });
        reducedMotion.addEventListener('change', finish, { signal: firstVisit.signal });
        const image = scene.querySelector('img')!;
        void image.decode().then(() => {
            if (firstVisit.signal.aborted) return;
            scene.classList.add('hint');
            scene.querySelector('#light')!.addEventListener('animationend', event => {
                if (event.target === event.currentTarget) finish();
            }, { signal: firstVisit.signal });
        }).catch(finish);
    }
    return { pause(value: boolean) { paused = value; apply(); } };
}
