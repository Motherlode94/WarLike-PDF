// WarLike PDF — logique pure (sans navigateur), testée avec node --test.

export const LIMITS = { files: 12, bytes: 40 * 1024 * 1024, pages: 300, notes: 30, images: 10 };
export const PAGE_SIZES = { A4: [595.28, 841.89], Letter: [612, 792] };

// Déplace un ensemble de pages (indices) pour les insérer avant l'indice `to` (indice dans la liste d'origine).
// Renvoie la nouvelle liste et les nouveaux indices des pages déplacées.
export function movePages(list, indices, to) {
  const set = new Set(indices.filter(i => i >= 0 && i < list.length));
  if (!set.size) return { list: [...list], selection: [] };
  const moving = list.filter((_, i) => set.has(i)), rest = list.filter((_, i) => !set.has(i));
  const before = [...set].filter(i => i < to).length, at = Math.max(0, Math.min(rest.length, to - before));
  const out = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
  return { list: out, selection: moving.map((_, k) => at + k) };
}

// Décalage d'une sélection d'une position (haut = -1, bas = +1), en bloc.
export function nudge(list, indices, delta) {
  const s = [...new Set(indices)].sort((a, b) => a - b);
  if (!s.length) return { list: [...list], selection: [] };
  if (delta < 0 && s[0] === 0) return { list: [...list], selection: s };
  if (delta > 0 && s.at(-1) === list.length - 1) return { list: [...list], selection: s };
  return movePages(list, s, delta < 0 ? s[0] - 1 : s.at(-1) + 2);
}

// Sélection à la manière d'un explorateur : clic simple, Ctrl/Cmd pour ajouter, Maj pour une plage.
export function select(current, anchor, index, { ctrl = false, shift = false } = {}) {
  if (shift && anchor >= 0) { const [a, b] = anchor < index ? [anchor, index] : [index, anchor]; const range = Array.from({ length: b - a + 1 }, (_, k) => a + k); return { selection: ctrl ? [...new Set([...current, ...range])] : range, anchor }; }
  if (ctrl) { const has = current.includes(index); return { selection: has ? current.filter(i => i !== index) : [...current, index], anchor: index }; }
  return { selection: [index], anchor: index };
}

// Analyse « 1-3, 5, 8-10 » en indices (base 0), bornés au nombre de pages.
export function parseRanges(text, total) {
  const out = new Set();
  for (const part of String(text).split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/); if (!m) throw Error('Plage invalide : ' + part);
    let a = Number(m[1]), b = Number(m[2] ?? m[1]); if (a > b) [a, b] = [b, a];
    if (a < 1 || b > total) throw Error('Pages hors du document : ' + part);
    for (let i = a; i <= b; i++) out.add(i - 1);
  }
  return [...out].sort((x, y) => x - y);
}

// Jetons : {n}, {total}, et en option {date} et {titre}.
export function pageLabel(format, n, total, extra = {}) { return String(format || '{n}').replaceAll('{n}', n).replaceAll('{total}', total).replaceAll('{date}', extra.date ?? '').replaceAll('{titre}', extra.title ?? '').trim(); }

// Position (points PDF, origine en bas à gauche) d'un numéro de page.
export function labelPosition(where, width, height, textWidth, size, margin = 28) {
  const x = where.endsWith('left') ? margin : where.endsWith('right') ? width - margin - textWidth : (width - textWidth) / 2;
  const y = where.startsWith('top') ? height - margin - size : margin;
  return { x, y };
}

export function validateNote({ text, x, y, size, color }) {
  if (!String(text || '').trim()) return 'Saisis un texte.';
  if (String(text).length > 400) return 'Texte trop long (400 caractères maximum).';
  if (![x, y, size].every(Number.isFinite) || x < 0 || x > 100 || y < 0 || y > 100) return 'Position incorrecte (0 à 100 %).';
  if (size < 6 || size > 96) return 'Taille incorrecte (6 à 96 pt).';
  if (!/^#[0-9a-f]{6}$/i.test(color)) return 'Couleur incorrecte.';
  return '';
}

export function parseHex(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); }

// Historique annuler / rétablir (instantanés JSON de l'état des pages).
export function createHistory(limit = 50) {
  const back = [], fwd = [];
  return {
    push(state) { back.push(JSON.stringify(state)); if (back.length > limit) back.shift(); fwd.length = 0; },
    undo(current) { if (!back.length) return null; fwd.push(JSON.stringify(current)); return JSON.parse(back.pop()); },
    redo(current) { if (!fwd.length) return null; back.push(JSON.stringify(current)); return JSON.parse(fwd.pop()); },
    get canUndo() { return back.length > 0; }, get canRedo() { return fwd.length > 0; },
    clear() { back.length = 0; fwd.length = 0; },
  };
}

export function exportName(title, suffix = '') {
  const base = String(title || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'warlike-document';
  return base + (suffix ? '-' + suffix : '') + '.pdf';
}

// Caractères que la police standard Helvetica (WinAnsi) ne peut pas écrire : signalés avant l'export.
const WINANSI_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
export function unsupportedChars(text) {
  return [...new Set([...String(text)].filter(c => { const k = c.codePointAt(0); return !(k === 10 || (k >= 32 && k <= 126) || (k >= 160 && k <= 255) || WINANSI_EXTRA.includes(c)); }))];
}

// ---- Sélection par motif, ordre, découpe et fichiers sources
// Pages impaires (1, 3, 5…) ou paires, en indices base 0.
export function parity(total, odd = true) { return Array.from({ length: Math.max(0, total) }, (_, i) => i).filter(i => (i % 2 === 0) === odd); }
export function invert(selection, total) { const set = new Set(selection); return Array.from({ length: Math.max(0, total) }, (_, i) => i).filter(i => !set.has(i)); }
// Inverse l'ordre des pages sélectionnées entre elles (ou de tout le document si moins de deux pages sont sélectionnées).
export function reverseOrder(list, indices = []) {
  const s = [...new Set(indices)].filter(i => i >= 0 && i < list.length).sort((a, b) => a - b), target = s.length >= 2 ? s : list.map((_, i) => i);
  const out = [...list]; target.forEach((pos, k) => { out[pos] = list[target[target.length - 1 - k]]; });
  return { list: out, selection: s.length >= 2 ? s : [] };
}
// Découpe une liste d'indices en paquets de `size` pages.
export function chunks(indices, size) {
  if (!Number.isInteger(size) || size < 1) throw Error('Taille de découpe incorrecte.');
  const out = []; for (let i = 0; i < indices.length; i += size) out.push(indices.slice(i, i + size)); return out;
}
// Intercale les pages de deux fichiers (rectos puis versos numérisés séparément) : A1, B1, A2, B2…
// `reverseSecond` remet d'abord le second paquet à l'endroit (versos numérisés de la dernière à la première page).
export function interleave(list, a, b, reverseSecond = false) {
  const A = [...a].sort((x, y) => x - y), B = [...b].sort((x, y) => x - y); if (reverseSecond) B.reverse();
  const used = new Set([...A, ...B]); if (!A.length || !B.length || used.size !== A.length + B.length) return { list: [...list], selection: [] };
  const merged = []; for (let i = 0; i < Math.max(A.length, B.length); i++) { if (i < A.length) merged.push(list[A[i]]); if (i < B.length) merged.push(list[B[i]]); }
  const at = Math.min(...used), before = list.filter((_, i) => i < at && !used.has(i)), after = list.filter((_, i) => i > at && !used.has(i));
  return { list: [...before, ...merged, ...after], selection: merged.map((_, k) => before.length + k) };
}
// Nombre de pages du projet venant de chaque fichier source (les pages blanches ont la source -1).
export function sourceStats(pages, count) { const out = Array.from({ length: count }, () => 0); for (const p of pages) if (p.source >= 0 && p.source < count) out[p.source]++; return out; }
// Échelle de l'aperçu : « fit » ajuste la page à la zone, sinon un pourcentage (50 à 300), sans dépasser 4000 px de côté.
export function previewScale(mode, width, height) {
  const fit = Math.min(1.6, 770 / width, 950 / height), pct = Number(mode);
  const wanted = mode === 'fit' || !Number.isFinite(pct) ? fit : Math.max(50, Math.min(300, pct)) / 100;
  return Math.min(wanted, 4000 / Math.max(width, height));
}
