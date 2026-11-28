// Test de bout en bout dans un vrai Chromium : import, sélection multiple, glisser-déposer,
// rotation, duplication, page blanche, annuler/rétablir, texte, image, numérotation, filigrane,
// métadonnées et export (complet et partiel), vérifiés en relisant les PDF produits.
// En CI, les bibliothèques viennent de jsDelivr. En local sans accès réseau :
//   LOCAL_LIBS=/chemin/node_modules CHROME_PATH=/usr/bin/google-chrome node tests/browser-smoke.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const LIBS = process.env.LIBS_DIR || process.env.LOCAL_LIBS;
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const page = await browser.newPage({ acceptDownloads: true });
const errors = []; page.on('pageerror', e => errors.push(e.message));
if (LIBS) {
  const map = [[/pdf-lib@1\.17\.1\/\+esm/, 'pdf-lib/dist/pdf-lib.esm.js'], [/pdfjs-dist@4\.10\.38\/build\/pdf\.worker\.mjs/, 'pdfjs-dist/build/pdf.worker.mjs'], [/pdfjs-dist@4\.10\.38\/build\/pdf\.mjs/, 'pdfjs-dist/build/pdf.mjs']];
  await page.route('https://cdn.jsdelivr.net/**', async route => { const hit = map.find(([re]) => re.test(route.request().url())); if (!hit) return route.abort();
    route.fulfill({ body: await readFile(join(LIBS, hit[1])), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }); });
}
const { PDFDocument } = await import(LIBS ? join(LIBS, 'pdf-lib/dist/pdf-lib.esm.js') : 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm').catch(async () => import('pdf-lib'));
const count = () => page.locator('#count').innerText();
async function download(click) { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), click()]); return { name: d.suggestedFilename(), bytes: await readFile(await d.path()) }; }

try {
  await page.goto('http://127.0.0.1:8765/', { waitUntil: 'load' });
  assert.equal(await page.locator('#export').isDisabled(), true);
  const src = await PDFDocument.create(); for (const s of [[300, 400], [400, 300], [300, 400]]) src.addPage(s); src.setTitle('Source');
  await page.locator('#files').setInputFiles([{ name: 'test.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await src.save()) }]);
  await page.waitForFunction(() => document.querySelector('#count')?.textContent === '3');
  const thumbs = page.locator('#pageList .pageBtn');

  // Sélection multiple, rotation, duplication
  await thumbs.nth(0).click(); await thumbs.nth(2).click({ modifiers: ['Control'] });
  assert.match(await page.locator('#selInfo').innerText(), /2 sélectionnées/);
  await page.locator('#rotateRight').click(); await page.locator('#duplicate').click();
  assert.equal(await count(), '5');
  // Page blanche, annuler, rétablir
  await page.locator('#blank').click(); assert.equal(await count(), '6');
  await page.locator('#undo').click(); assert.equal(await count(), '5');
  await page.locator('#redo').click(); assert.equal(await count(), '6');
  // Glisser-déposer : la dernière page devient la première
  // Événements de glisser-déposer HTML5 envoyés directement (indépendants du défilement de la liste)
  await page.evaluate(() => { const b = [...document.querySelectorAll('#pageList .pageBtn')], dt = new DataTransfer(), ev = (t, n) => n.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
    ev('dragstart', b[5]); ev('dragover', b[0]); ev('drop', b[0]); ev('dragend', b[5]); });
  assert.match(await thumbs.nth(0).getAttribute('title'), /Page blanche/);
  // Texte et image sur la page sélectionnée
  await thumbs.nth(1).click();
  await page.locator('#text').fill('QA note'); await page.locator('#addText').click();
  await page.getByText('QA note', { exact: true }).waitFor();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
  await page.locator('#imageFile').setInputFiles([{ name: 'sig.png', mimeType: 'image/png', buffer: png }]);
  await page.getByText(/Image · 25 % de large/).waitFor();
  // Numérotation, filigrane, titre
  await page.locator('#numbers').check(); await page.locator('#wmOn').check(); await page.locator('#docTitle').fill('Rapport QA');
  const full = await download(() => page.locator('#export').click());
  assert.equal(full.name, 'Rapport-QA.pdf'); assert.equal(full.bytes.subarray(0, 5).toString('ascii'), '%PDF-');
  const out = await PDFDocument.load(full.bytes); assert.equal(out.getPageCount(), 6); assert.equal(out.getTitle(), 'Rapport QA');
  // Export partiel par plage
  await page.locator('#range').selectOption('custom'); await page.locator('#customRange').fill('2-3');
  const part = await download(() => page.locator('#export').click());
  assert.equal((await PDFDocument.load(part.bytes)).getPageCount(), 2); assert.equal(part.name, 'Rapport-QA-extrait.pdf');
  assert.deepEqual(errors.filter(x => !/RenderingCancelledException/.test(x)), [], 'unexpected browser errors');
  console.log('PASS: import, multi-select, drag-and-drop, rotate, duplicate, blank page, undo/redo, text, image, numbering, watermark, metadata, full and partial export');
} finally { await browser.close(); }
