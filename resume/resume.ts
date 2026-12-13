function initializeInteractions(root: HTMLElement): () => void {
    const events = new AbortController();
    const options = { signal: events.signal };
    const projects = Array.from(root.querySelectorAll<HTMLDetailsElement>('.project'));
    const toggle = root.querySelector<HTMLButtonElement>('.project-toggle');
    if (toggle) toggle.hidden = false;
    const updateToggle = () => {
        if (toggle) toggle.textContent = projects.every(project => project.open) ? 'Collapse all' : 'Expand all';
    };
    toggle?.addEventListener('click', () => {
        const open = !projects.every(project => project.open);
        projects.forEach(project => { project.open = open; });
        updateToggle();
    }, options);
    projects.forEach(project => project.addEventListener('toggle', updateToggle, options));
    updateToggle();

    // Expand project permalinks, including those opened directly in a new tab.
    const revealHash = () => {
        const target = document.getElementById(window.location.hash.slice(1));
        if (target instanceof HTMLDetailsElement && target.classList.contains('project')) target.open = true;
        target?.scrollIntoView({ behavior: 'instant' });
    };
    window.addEventListener('hashchange', revealHash, options);
    if (window.location.hash) revealHash();

    const navigation = Array.from(root.querySelectorAll<HTMLAnchorElement>('.document-index a'));
    const visible = new Set<string>();
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) visible.add(entry.target.id);
            else visible.delete(entry.target.id);
        });
        const active = [...navigation].reverse().find(link => visible.has(link.hash.slice(1)));
        if (!active) return;
        navigation.forEach(link => {
            if (link === active) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        });
    }, { rootMargin: '-10% 0px -55% 0px' });
    root.querySelectorAll('.resume-section').forEach(section => observer.observe(section));

    const appearance = root.querySelector<HTMLSelectElement>('#appearance');
    const themeKey = 'resume-appearance';
    if (appearance) {
        const control = appearance.closest<HTMLElement>('.appearance-control');
        if (control) control.hidden = false;
        try {
            const saved = localStorage.getItem(themeKey);
            if (saved === 'light' || saved === 'dark') appearance.value = saved;
        } catch { /* System appearance remains usable when storage is unavailable. */ }
        const applyAppearance = () => { document.documentElement.dataset.theme = appearance.value; };
        applyAppearance();
        appearance.addEventListener('change', () => {
            applyAppearance();
            try { localStorage.setItem(themeKey, appearance.value); } catch { /* The current page still updates. */ }
        }, options);
    }

    // Only featured projects appear on paper. Restore the reader’s choices afterward.
    let printState: boolean[] | undefined;
    window.addEventListener('beforeprint', () => {
        printState ??= projects.map(project => project.open);
        projects.forEach(project => { project.open = project.hasAttribute('data-featured'); });
    }, options);
    window.addEventListener('afterprint', () => {
        if (!printState) return;
        projects.forEach((project, index) => { project.open = printState![index]; });
        printState = undefined;
    }, options);

    return () => { events.abort(); observer.disconnect(); };
}

const app = document.getElementById('resume-app');
if (app) {
    const dispose = initializeInteractions(app);
    window.addEventListener('pagehide', event => { if (!event.persisted) dispose(); });
}

export {};
