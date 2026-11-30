import test from 'node:test';
import assert from 'node:assert/strict';
import { movePages, nudge, select, parseRanges, pageLabel, labelPosition, validateNote, parseHex, createHistory, exportName, unsupportedChars, parity, invert, reverseOrder, chunks, interleave, sourceStats, previewScale } from '../core.mjs';

test('drag-and-drop moves a block of pages', () => {
  const l = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(movePages(l, [3], 0), { list: ['d', 'a', 'b', 'c', 'e'], selection: [0] });
  assert.deepEqual(movePages(l, [0, 1], 4), { list: ['c', 'd', 'a', 'b', 'e'], selection: [2, 3] });
  assert.deepEqual(movePages(l, [1, 3], 5).list, ['a', 'c', 'e', 'b', 'd']);
  assert.deepEqual(movePages(l, [], 2).selection, []);
});

test('nudging a selection up and down stops at the edges', () => {
  const l = [1, 2, 3, 4];
  assert.deepEqual(nudge(l, [1, 2], -1), { list: [2, 3, 1, 4], selection: [0, 1] });
  assert.deepEqual(nudge(l, [2, 3], 1).list, [1, 2, 3, 4]);
  assert.deepEqual(nudge(l, [0], 1), { list: [2, 1, 3, 4], selection: [1] });
});

test('click, ctrl-click and shift-click selection', () => {
  assert.deepEqual(select([0], 0, 3), { selection: [3], anchor: 3 });
  assert.deepEqual(select([0], 0, 3, { ctrl: true }).selection, [0, 3]);
  assert.deepEqual(select([0, 3], 3, 3, { ctrl: true }).selection, [0]);
  assert.deepEqual(select([1], 1, 4, { shift: true }).selection, [1, 2, 3, 4]);
});

test('page ranges', () => {
  assert.deepEqual(parseRanges('1-3, 5 8-9', 10), [0, 1, 2, 4, 7, 8]);
  assert.deepEqual(parseRanges('3-1', 5), [0, 1, 2]);
  assert.throws(() => parseRanges('0', 5), /hors/); assert.throws(() => parseRanges('a', 5), /invalide/); assert.throws(() => parseRanges('6', 5), /hors/);
});

test('page numbers and positions', () => {
  assert.equal(pageLabel('Page {n} / {total}', 2, 9), 'Page 2 / 9');
  assert.deepEqual(labelPosition('bottom-center', 600, 800, 40, 10), { x: 280, y: 28 });
  assert.deepEqual(labelPosition('top-right', 600, 800, 40, 10), { x: 532, y: 762 });
});

test('note validation, colours and file names', () => {
  assert.equal(validateNote({ text: 'Ok', x: 10, y: 10, size: 16, color: '#112233' }), '');
  assert.match(validateNote({ text: ' ', x: 1, y: 1, size: 12, color: '#000000' }), /texte/);
  assert.match(validateNote({ text: 'a', x: 120, y: 1, size: 12, color: '#000000' }), /Position/);
  assert.deepEqual(parseHex('#ff0080').map(v => Math.round(v * 255)), [255, 0, 128]);
  assert.equal(exportName('Contrat été 2026', 'extrait'), 'Contrat-ete-2026-extrait.pdf');
  assert.equal(exportName(''), 'warlike-document.pdf');
  assert.deepEqual(unsupportedChars('Café — 20 € ✓ 東'), ['✓', '東']);
});

test('undo / redo history', () => {
  const h = createHistory(3); let s = { v: 1 };
  h.push(s); s = { v: 2 }; h.push(s); s = { v: 3 };
  s = h.undo(s); assert.deepEqual(s, { v: 2 }); s = h.undo(s); assert.deepEqual(s, { v: 1 }); assert.equal(h.undo(s), null);
  s = h.redo(s); assert.deepEqual(s, { v: 2 }); assert.ok(h.canRedo); h.push(s); assert.ok(!h.canRedo);
});

test('odd, even and inverted selections', () => {
  assert.deepEqual(parity(5, true), [0, 2, 4]); assert.deepEqual(parity(5, false), [1, 3]); assert.deepEqual(parity(0), []);
  assert.deepEqual(invert([0, 3], 5), [1, 2, 4]); assert.deepEqual(invert([], 2), [0, 1]); assert.deepEqual(invert([0, 1], 2), []);
});

test('reverse order of the selection, or of the whole document', () => {
  const l = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(reverseOrder(l, [0, 2, 4]), { list: ['e', 'b', 'c', 'd', 'a'], selection: [0, 2, 4] });
  assert.deepEqual(reverseOrder(l, [1, 2, 3]).list, ['a', 'd', 'c', 'b', 'e']);
  assert.deepEqual(reverseOrder(l, [2]), { list: ['e', 'd', 'c', 'b', 'a'], selection: [] }); assert.deepEqual(reverseOrder(l).list, ['e', 'd', 'c', 'b', 'a']);
  assert.deepEqual(l, ['a', 'b', 'c', 'd', 'e']); assert.deepEqual(reverseOrder([], []).list, []);
});

test('split into files of N pages', () => {
  assert.deepEqual(chunks([0, 1, 2, 3, 4], 2), [[0, 1], [2, 3], [4]]); assert.deepEqual(chunks([3, 7], 5), [[3, 7]]); assert.deepEqual(chunks([], 3), []);
  assert.throws(() => chunks([1], 0)); assert.throws(() => chunks([1], 1.5));
});

test('interleave rectos and versos scanned separately', () => {
  const l = ['r1', 'r2', 'r3', 'v1', 'v2', 'v3'];
  assert.deepEqual(interleave(l, [0, 1, 2], [3, 4, 5]), { list: ['r1', 'v1', 'r2', 'v2', 'r3', 'v3'], selection: [0, 1, 2, 3, 4, 5] });
  assert.deepEqual(interleave(['r1', 'r2', 'r3', 'v3', 'v2', 'v1'], [0, 1, 2], [3, 4, 5], true).list, ['r1', 'v1', 'r2', 'v2', 'r3', 'v3']);
  assert.deepEqual(interleave(['x', 'r1', 'r2', 'y', 'v1', 'z'], [1, 2], [4]), { list: ['x', 'r1', 'v1', 'r2', 'y', 'z'], selection: [1, 2, 3] });
  assert.deepEqual(interleave(l, [], [3]).list, l); assert.deepEqual(interleave(l, [0, 1], [1, 2]).selection, []);
});

test('pages left per source file', () => {
  assert.deepEqual(sourceStats([{ source: 0 }, { source: 1 }, { source: -1 }, { source: 1 }, { source: 9 }], 3), [1, 2, 0]); assert.deepEqual(sourceStats([], 0), []);
});

test('date and title tokens in page labels', () => {
  assert.equal(pageLabel('{titre} — {n}/{total} — {date}', 2, 5, { date: '30/11/2026', title: 'Rapport' }), 'Rapport — 2/5 — 30/11/2026');
  assert.equal(pageLabel('{n} {titre}', 1, 1), '1'); assert.equal(pageLabel('', 3, 9), '3'); assert.equal(pageLabel('{n} / {total}', 3, 9), '3 / 9');
});

test('preview scale: fitted by default, bounded zoom', () => {
  assert.equal(previewScale('fit', 595, 842), Math.min(1.6, 770 / 595, 950 / 842)); assert.equal(previewScale('150', 595, 842), 1.5); assert.equal(previewScale('100', 300, 400), 1);
  assert.equal(previewScale('999', 300, 400), 3); assert.equal(previewScale('10', 300, 400), .5); assert.equal(previewScale('200', 3000, 3000), 4000 / 3000); assert.equal(previewScale('abc', 595, 842), previewScale('fit', 595, 842));
});
