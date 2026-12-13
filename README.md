# Interactive Portfolio (자기소개서 / 自己紹介書)

[Explore the landscape](https://sookyungahn.com) or [read the résumé](https://sookyungahn.com/resume/).

Use the painting or **Explore** to visit work, writing, the timeline and four photo albums. The laptop catches the light briefly on arrival. Reduced motion keeps the highlight still and turns off decorative movement. The traveler can share a photo using a fragment such as `/#travel/iceland/2`, move with the arrow keys or swipe, and close a viewer with Escape. Navigation opened from the scene also supports browser Back.

## Development

Use Node 22.18+ or 24+ for the TypeScript tests. The first dev start or production build generates WebP variants from the art and the photographs with Sharp. Later runs reuse the generated files.

```sh
npm ci
npm run dev
```

Run the browser checks against a fresh production build. Playwright starts and closes its own local preview server.

```sh
npm run check
npm test
npm run build
npx playwright install chromium webkit
npm run test:browser
```

`npm run preview` serves the last build. Deploy the resulting `dist/` directory. Preview serves static files, so the Worker tests exercise redirects separately.

## Where to make changes

- **Navigation and routes** — `config/content-map.ts` matches stable Inkscape region IDs to public fragments and viewer types. `scripts/render-home.mjs` generates the menu, identity, social links and the small inline interaction layer. Keep the original 1366 × 738 page and export the interactive group last in Inkscape.
- **Painted edges** — `scripts/ink-edges.svg` adds pools of color and scattered drops to the original painting. The portrait composition extends the sky and floor with `scripts/portrait-wash.svg`. Both canvases share the same center and interactive paths. The build renders the textures once and the browser picks one image for its orientation and size.
- **Explore** — the compass and label are in `index.html`, with a brushstroke in `components/ui/explore-stroke.svg`. The local Water Brush subset in `public/fonts/water-brush/` covers the letters in “Explore”. Update the subset if renaming the button.
- **Movement** — `style.css` defines the laptop reflection and its reduced-motion state. `components/ui/effect-controls.ts` manages user settings, motion preferences and pausing. The pointer lens uses a canvas-generated displacement map and an SVG filter on a small patch of the artwork.
- **Content** — edit the files under `public/content/`. The résumé supplies the shared profile. Keep résumé section and project IDs stable when renaming titles. Mark projects with `featured` for the printed selection. `scripts/render-resume.mjs` validates the data and renders the page as HTML before JavaScript runs.
- **Laptop résumé** — the reader follows the section order in `public/content/resume.json`. Project names open their details on the standalone page. The screen painting and the frame are separate layers in `components/viewers/laptop-viewer.css` so their irregular edges stay visible as the text scrolls.
- **Images** — add the original photo and an entry with `src`, `alt` and `caption` to its album. Use a path like `content/travel/japan/torii.jpg`. Restart the dev server after editing a manifest or artwork. `scripts/media.mjs` generates the responsive files and manifests under ignored `public/generated/`. It publishes referenced originals as image fallbacks, leaving unused photos, authoring tools and intermediary artwork out of the build. Rebuild this disposable cache after changing encoder settings.
- **Viewers** — the native dialog handles focus, cancellation, loading and errors. Web Components in `components/viewers/` handle the content. Small screens use a close-up of each original painting behind the text. In portrait, the camera frame follows the photograph’s aspect ratio. The painted markings appear only when both strips fit outside the photograph. On taller phones, a scrollable strip loads 160px previews as they come into view. The painted laptop opens the illustrated reader on every screen. Explore links directly to the standalone résumé.

## Updating the download

Run `npm run print:resume` to regenerate the two-page PDF from the same data as the web page. This replaces the tracked file. To include the optional email and portrait as in the current download, supply the original values through the environment. Keep the source portrait outside the public directory.

```sh
RESUME_EMAIL="your address" RESUME_PORTRAIT="/path/to/headshot.jpg" npm run print:resume
```

Omitting those variables produces a copy without those details. The public download contains whatever information you supply. Check both pages before publishing.

## JobScout Endpoint

The deployed Worker keeps the portfolio as the root site and redirects
`/jobscout` plus `/jobscout/*` to the dedicated JobScout OCI subdomain.
Configure the Worker environment variable `JOBSCOUT_URL` when the hosted app
URL changes. The default is `https://jobscout.sookyungahn.com`.

`npm run build` compiles `src/worker.ts` into `dist/_worker.js` so Cloudflare
Pages Git deployments activate Pages Functions advanced mode automatically.

## License
The source code for this website is licensed under the MIT License (see the LICENSE file for details).

### Exceptions:
The content of this website, including but not limited to text, images, photos, personal data, and the specific design assets, is © Soo Kyung Ahn. You may not use these assets without explicit permission.

---

*Created by Soo Kyung Ahn*
