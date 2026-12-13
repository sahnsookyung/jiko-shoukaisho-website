export type ContentType = 'resume' | 'thoughts' | 'gallery' | 'timeline' | 'about';

export interface ContentConfig {
    id: string;
    type: ContentType;
    label: string;
    description: string;
    contentPath: string;
    route: string;
}

function album(id: string, name: string, label: string): ContentConfig {
    return {
        id, type: 'gallery', label, description: 'View photographs',
        contentPath: `/generated/travel/${name}.json`,
        route: `travel/${name}`,
    };
}

// IDs match the original Inkscape groups. Public routes stay stable when labels change.
export const destinations: ContentConfig[] = [
    {
        id: 'laptop', type: 'resume', label: 'Résumé', description: 'Experience and selected projects',
        contentPath: '/content/resume.json', route: 'resume',
    },
    {
        id: 'person', type: 'about', label: 'About me', description: 'Life and work',
        contentPath: '/content/about.json', route: 'about',
    },
    {
        id: 'philosopher', type: 'thoughts', label: 'Writing', description: 'Thoughts and reflections',
        contentPath: '/content/thoughts/index.json', route: 'writing',
    },
    {
        id: 'scroll', type: 'timeline', label: 'Timeline', description: 'My story so far',
        contentPath: '/content/timeline.json', route: 'timeline',
    },
    album('iceland-mountains', 'iceland', 'Iceland'),
    album('europe', 'europe', 'Europe'),
    album('japan', 'japan', 'Japan'),
    album('plane-skydiver', 'skydiving', 'Skydiving'),
];

export function getContentConfig(id: string): ContentConfig | undefined {
    return destinations.find(entry => entry.id === id);
}

export function parseRoute(hash: string) {
    const route = hash.replace(/^#/, '');
    for (const cfg of destinations) {
        if (route === cfg.route) return { cfg, index: 0 };
        if (cfg.type !== 'gallery' || !route.startsWith(cfg.route + '/')) continue;
        const photo = route.slice(cfg.route.length + 1);
        if (/^[1-9]\d{0,5}$/.test(photo)) return { cfg, index: Number(photo) - 1 };
    }
    return undefined;
}
