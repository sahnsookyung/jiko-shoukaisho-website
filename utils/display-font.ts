// Fetch only the Hangul characters used by the optional animated backdrop.
export function loadDisplayFont(family: string, characters?: string) {
    if (document.querySelector(`link[data-display-font="${family}"]`)) return;
    const query = new URLSearchParams({ family, display: 'swap' });
    if (characters) query.set('text', [...new Set(characters)].join(''));
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?' + query;
    link.dataset.displayFont = family;
    document.head.append(link);
}
