import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { destinations } from './config/content-map.ts';
import { prepareMedia, publishMedia } from './scripts/media.mjs';
import { renderResumePage } from './scripts/render-resume.mjs';
import { renderHome } from './scripts/render-home.mjs';

export default defineConfig(async () => {
    const media = await prepareMedia(destinations);
    return {
        plugins: [{
            name: 'portfolio-content',
            transformIndexHtml: {
                order: 'pre',
                handler(html) {
                    return renderHome(renderResumePage(html), destinations, media);
                },
            },
            writeBundle(options) {
                return publishMedia(media.files, options.dir);
            },
        }],
        build: {
            copyPublicDir: false,
            rollupOptions: {
                input: {
                    main: resolve(__dirname, 'index.html'),
                    resume: resolve(__dirname, 'resume/index.html'),
                },
            },
        },
    };
});
