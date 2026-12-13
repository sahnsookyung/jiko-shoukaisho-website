import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { renderResumePage } from './render-resume.mjs';

// These optional contact details belong only in the downloadable PDF.
const { RESUME_EMAIL: email, RESUME_PORTRAIT: portrait } = process.env;
const css = await readFile('resume/resume.css', 'utf8');
const body = renderResumePage('<!-- resume-content -->');
const photo = portrait ? await readFile(portrait, 'base64') : null;

const browser = await chromium.launch();
try {
    const page = await browser.newPage();
    await page.emulateMedia({ media: 'print' });
    await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
        <style>${css}</style><body>${body}</body></html>`);
    const download = await page.evaluate(async ({ email, photo }) => {
        document.title = document.querySelector('h1').textContent + ' | Resume';
        if (email) {
            const contact = document.createElement('a');
            contact.href = 'mailto:' + email;
            contact.textContent = email;
            document.querySelector('.print-contact').prepend(contact);
        }
        if (photo) {
            const image = new Image();
            image.alt = '';
            image.src = 'data:image/jpeg;base64,' + photo;
            await image.decode();
            document.querySelector('.masthead').prepend(image);
        }
        for (const project of document.querySelectorAll('[data-featured]')) project.open = true;
        await document.fonts.ready;
        return document.querySelector('.pdf-link').getAttribute('href');
    }, { email, photo });
    const pdf = await page.pdf({ preferCSSPageSize: true, tagged: true });
    const pageCount = pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length;
    if (pageCount !== 2) throw new Error(`Expected two pages, got ${pageCount}. Review print CSS and featured projects.`);
    await writeFile('public' + decodeURIComponent(download), pdf);
} finally {
    await browser.close();
}
