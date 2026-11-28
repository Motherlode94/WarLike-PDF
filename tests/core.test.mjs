import test from 'node:test';
import assert from 'node:assert/strict';
import { movePages, nudge, select, parseRanges, pageLabel, labelPosition, validateNote, parseHex, createHistory, exportName, unsupportedChars } from '../core.mjs';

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
